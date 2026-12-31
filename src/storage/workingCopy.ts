import { documentSchema, migrateV1, type FilmerraDocument } from '../domain/document'

import { assertJsonSize, MAX_JSON_BYTES, parseStrictJSON } from '../lib/strictJSON'

export const MAX_BYTES = MAX_JSON_BYTES
const storeName = 'documents'
const timeoutMs = 5000

export class ConflictError extends Error {
  constructor() {
    super('The file or recovery copy changed. Reopen it before saving again.')
    this.name = 'ConflictError'
  }
}

export class BrowserCopyError extends Error {
  constructor(reason: 'changed' | 'unavailable') {
    super(reason === 'changed'
      ? 'The recovery copy changed in another tab.'
      : 'The current recovery copy could not be verified.')
    this.name = 'BrowserCopyError'
  }
}

export class MigrationSizeError extends Error {
  constructor() {
    super('This older library exceeds 10 MiB after conversion. Keep the original JSON; no data was removed.')
    this.name = 'MigrationSizeError'
  }
}

export function parseDocument(raw: string, allowLegacy = true): FilmerraDocument {
  const value = parseStrictJSON(raw)
  const result = documentSchema.safeParse(value)
  if (result.success) {
    assertJsonSize(JSON.stringify(result.data), 'The decoded library')
    return result.data
  }
  if (allowLegacy && value !== null && typeof value === 'object' && 'schemaVersion' in value && value.schemaVersion === 1) {
    let migrated: FilmerraDocument
    try { migrated = migrateV1(value) }
    catch { throw new Error('Invalid or unsupported Filmerra library.') }
    if (new TextEncoder().encode(JSON.stringify(migrated)).length > MAX_BYTES) throw new MigrationSizeError()
    return migrated
  }
  throw new Error('Invalid or unsupported Filmerra library.')
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // Retain the original database name so pre-rebrand working copies open in place.
    const request = indexedDB.open('filmmi', 1)
    let cancelled = false
    function fail(error: unknown) {
      cancelled = true
      clearTimeout(timer)
      reject(error)
    }
    const timer = setTimeout(() => fail(new Error('Opening browser storage timed out.')), timeoutMs)
    request.onerror = () => fail(request.error)
    request.onblocked = () => fail(new Error('Close other Filmerra tabs and try again.'))
    request.onupgradeneeded = () => {
      if (cancelled) request.transaction?.abort()
      else request.result.createObjectStore(storeName)
    }
    request.onsuccess = () => {
      clearTimeout(timer)
      if (cancelled) request.result.close()
      else resolve(request.result)
    }
  })
}

type Update = { raw: string, expected: string | null, backup: boolean, pendingExport?: string | null }
const pendingExportKey = 'ai-sync:pending:v1'
const verifiedFileKey = 'verified-file:v1'
const preservedCopiesPrefix = 'preserved-original:v1:'
const previousReceiptKey = 'previous-verified-file:v1'

export class PendingExportError extends Error {
  constructor() {
    super('The pending AI Sync export changed. Reopen AI Sync to resume the current export.')
    this.name = 'PendingExportError'
  }
}

// Keep the comparison and both writes in one readwrite transaction across tabs.
// Never parse the stored value on read: even broken JSON must remain exportable.
async function access(key: 'active' | 'previous', update?: Update): Promise<string | null> {
  const previousRaw = update?.backup ? await access('previous') : null
  const [currentHash, previousHash] = update?.backup ? await Promise.all([
    update.expected === null ? null : digest(update.expected),
    previousRaw === null ? null : digest(previousRaw),
  ]) : [null, null]
  const db = await openDatabase()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(storeName, update ? 'readwrite' : 'readonly')
      const store = tx.objectStore(storeName)
      const request = store.openCursor(key)
      let current: string | null = null
      let failure: unknown
      timer = setTimeout(() => {
        request.onsuccess = null
        reject(new Error('Reading browser storage timed out.'))
        try { tx.abort() } catch { /* A read-only transaction may already have finished. */ }
      }, timeoutMs)
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('Browser storage was interrupted.'))
      tx.oncomplete = () => resolve(current)
      request.onsuccess = () => {
        try {
          if (request.result) {
            const value: unknown = request.result.value
            if (typeof value !== 'string') throw new Error('Unexpected working copy format.')
            current = value
          }
          if (!update) return
          if (current !== update.expected) throw new ConflictError()
          const commit = () => {
            const finish = () => {
              clearTimeout(timer)
              store.put(update.raw, 'active')
              store.delete(verifiedFileKey)
              store.delete(pendingExportKey)
            }
            if (!update.backup || current === null) { finish(); return }
            // Preserve only unverified originals. Clean verified A/B/C switches
            // still use a rolling previous slot, not an unbounded private history.
            const previous = store.get('previous')
            previous.onsuccess = () => {
              if ((previous.result ?? null) !== previousRaw) { failure = new ConflictError(); tx.abort(); return }
              const receipts = store.get(verifiedFileKey)
              receipts.onsuccess = () => {
                const currentReceipt: unknown = receipts.result
                const oldReceipt = store.get(previousReceiptKey)
                oldReceipt.onsuccess = () => {
                  try {
                    if (previousRaw !== null && previousHash !== null && !receiptMatches(oldReceipt.result, previousHash)) {
                      store.put(previousRaw, preservedCopiesPrefix + previousHash)
                    }
                    if (currentHash !== null && !receiptMatches(currentReceipt, currentHash)) {
                      store.put(current, preservedCopiesPrefix + currentHash)
                    }
                    store.put(current, 'previous')
                    if (receiptMatches(currentReceipt, currentHash)) store.put(currentReceipt, previousReceiptKey)
                    else store.delete(previousReceiptKey)
                    finish()
                  } catch (error) { failure = error; tx.abort() }
                }
              }
            }
          }
          if (update.pendingExport === undefined) commit()
          else {
            const pending = store.get(pendingExportKey)
            pending.onsuccess = () => {
              if ((pending.result ?? null) !== update.pendingExport) {
                failure = new PendingExportError()
                tx.abort()
              } else {
                try { commit() } catch (error) { failure = error; tx.abort() }
              }
            }
          }
        } catch (error) {
          failure = error
          tx.abort()
        }
      }
    })
  } finally {
    clearTimeout(timer)
    db.close()
  }
}

export function readCopy() {
  return access('active')
}

// Exact raw equality also checks the validated dataset ID and revision without
// accepting same-revision competing edits or normalization of legacy bytes.
export async function assertCurrentCopy(expected: string | null): Promise<void> {
  let actual: string | null
  try { actual = await readCopy() }
  catch { throw new BrowserCopyError('unavailable') }
  if (actual !== expected) throw new BrowserCopyError('changed')
}

export function readPrevious() {
  return access('previous')
}

export async function writeCopy(raw: string, expected: string | null, backup: boolean, pendingExport?: string | null): Promise<void> {
  const next = parseDocument(raw, false)
  if (!backup && expected !== null) {
    const last = parseDocument(expected)
    if (next.datasetId !== last.datasetId || next.revision <= last.revision) throw new ConflictError()
  }
  await access('active', { raw, expected, backup, pendingExport })
}


// Explicit file activation retains exact imported bytes, including supported v1.
export async function replaceCopy(raw: string, expected: string | null): Promise<void> {
  parseDocument(raw)
  await access('active', {raw, expected, backup: true})
}

// Only AI export metadata lives at this key. Library writes invalidate it in
// their existing transaction; no separate cache can revive an obsolete export.
async function pendingAccess(expectedActive: string | null, update?: {expected: string | null; next: string}) {
  const db = await openDatabase()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(storeName, update ? 'readwrite' : 'readonly')
      const store = tx.objectStore(storeName)
      let result: string | null = null
      let failure: unknown
      timer = setTimeout(() => {
        reject(new Error('Reading AI Sync metadata timed out.'))
        try { tx.abort() } catch { /* The transaction may already be finished. */ }
      }, timeoutMs)
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('AI Sync metadata is unavailable.'))
      tx.oncomplete = () => resolve(result)
      const active = store.get('active')
      active.onsuccess = () => {
        if ((active.result ?? null) !== expectedActive) {
          failure = new BrowserCopyError('changed')
          tx.abort()
          return
        }
        const request = store.get(pendingExportKey)
        request.onsuccess = () => {
          const value: unknown = request.result
          // Non-string metadata is corrupt, not a working-copy failure.
          // Its sentinel cannot be mistaken for a valid pending export.
          result = value === undefined ? null : typeof value === 'string' ? value : '!invalid-ai-sync-metadata'
          if (!update) return
          if (result !== update.expected) {
            failure = new PendingExportError()
            tx.abort()
            return
          }
          try {
            // Once the write is issued, only the transaction can confirm its outcome.
            clearTimeout(timer)
            store.put(update.next, pendingExportKey)
            result = update.next
          } catch (error) { failure = error; tx.abort() }
        }
      }
    })
  } finally {
    clearTimeout(timer)
    db.close()
  }
}

export function readPendingExport(expectedActive: string | null) {
  return pendingAccess(expectedActive)
}

export function writePendingExport(expectedActive: string | null, expected: string | null, next: string) {
  return pendingAccess(expectedActive, {expected, next})
}


// A receipt is not a file handle and never resumes editing. It binds the exact
// journal bytes to the exact disk bytes that the file adapter already read back.
// JSON formatting can differ, but every parsed field must match. It contains no
// raw library, filename, prompt or title. A new journal write deletes it atomically.
async function digest(raw: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function receiptAccess(expected: string, receipt?: string): Promise<string | null> {
  const db = await openDatabase()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(storeName, receipt === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore(storeName)
      let result: string | null = null
      let failure: unknown
      timer = setTimeout(() => { reject(new Error('File receipt verification timed out.')); try { tx.abort() } catch { /* already closed */ } }, timeoutMs)
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('File receipt unavailable.'))
      tx.oncomplete = () => resolve(result)
      const active = store.get('active')
      active.onsuccess = () => {
        if (active.result !== expected) { failure = new BrowserCopyError('changed'); tx.abort(); return }
        const stored = store.get(verifiedFileKey)
        stored.onsuccess = () => {
          result = typeof stored.result === 'string' ? stored.result : null
          if (receipt !== undefined) {
            try { store.put(receipt, verifiedFileKey); result = receipt }
            catch (error) { failure = error; tx.abort() }
          }
        }
      }
    })
  } finally { clearTimeout(timer); db.close() }
}

function receiptMatches(raw: unknown, journal: string | null): boolean {
  if (typeof raw !== 'string' || journal === null) return false
  try {
    const receipt = JSON.parse(raw) as Record<string, unknown> | null
    return !!receipt && receipt.version === 1 && receipt.journal === journal &&
      typeof receipt.disk === 'string' && /^[a-f0-9]{64}$/.test(receipt.disk)
  } catch { return false }
}

export async function hasVerifiedFile(expected: string): Promise<boolean> {
  try { return receiptMatches(await receiptAccess(expected), await digest(expected)) }
  catch { return false }
}

// Call only after verifyLinked/writeVerified completed. Hash before opening the
// transaction, then compare active bytes inside it: a delayed receipt cannot
// accidentally bless a newer or competing journal, including same-revision edits.
export async function recordVerifiedFile(expected: string, verifiedDisk: string): Promise<void> {
  if (JSON.stringify(parseDocument(expected)) !== JSON.stringify(parseDocument(verifiedDisk))) throw new BrowserCopyError('changed')
  const [journal, disk] = await Promise.all([digest(expected), digest(verifiedDisk)])
  await receiptAccess(expected, JSON.stringify({version: 1, journal, disk}))
}

async function preservedCopies(count: true): Promise<number>
async function preservedCopies(count: false): Promise<string[]>
async function preservedCopies(count: boolean): Promise<number | string[]> {
  const db = await openDatabase()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly')
      const range = IDBKeyRange.bound(preservedCopiesPrefix, preservedCopiesPrefix + '\uffff')
      const store = tx.objectStore(storeName)
      const request = count ? store.count(range) : store.getAll(range)
      let result: number | string[] = count ? 0 : []
      timer = setTimeout(() => { reject(new Error('Preserved originals unavailable.')); try { tx.abort() } catch { /* already closed */ } }, timeoutMs)
      tx.onabort = () => reject(tx.error ?? new Error('Preserved originals unavailable.'))
      request.onsuccess = () => {
        const value: unknown = request.result
        if (count ? typeof value !== 'number' : !Array.isArray(value) || !value.every(raw => typeof raw === 'string')) { tx.abort(); return }
        result = value as number | string[]
      }
      tx.oncomplete = () => resolve(result)
    })
  } finally { clearTimeout(timer); db.close() }
}

async function unverifiedPrevious(): Promise<string | null> {
  const db = await openDatabase()
  let timer: ReturnType<typeof setTimeout> | undefined
  let previous: unknown, receipt: unknown
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly'), store = tx.objectStore(storeName)
      timer = setTimeout(() => { reject(new Error('Previous original unavailable.')); try { tx.abort() } catch { /* already closed */ } }, timeoutMs)
      const raw = store.get('previous'), saved = store.get(previousReceiptKey)
      raw.onsuccess = () => { previous = raw.result }
      saved.onsuccess = () => { receipt = saved.result }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('Previous original unavailable.'))
    })
  } finally { clearTimeout(timer); db.close() }
  if (previous === undefined) return null
  if (typeof previous !== 'string') throw new Error('Previous original has an unsupported format.')
  return receiptMatches(receipt, await digest(previous)) ? null : previous
}

export async function readPreservedCopies() {
  const [originals, previous] = await Promise.all([preservedCopies(false), unverifiedPrevious()])
  return previous !== null && !originals.includes(previous) ? [...originals, previous] : originals
}
export async function countPreservedCopies() {
  const [count, previous] = await Promise.all([preservedCopies(true), unverifiedPrevious()])
  return count + (previous === null ? 0 : 1)
}
