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

export class PendingExportError extends Error {
  constructor() {
    super('The pending AI Sync export changed. Reopen AI Sync to resume the current export.')
    this.name = 'PendingExportError'
  }
}

// Keep the comparison and both writes in one readwrite transaction across tabs.
// Never parse the stored value on read: even broken JSON must remain exportable.
async function access(key: 'active' | 'previous', update?: Update): Promise<string | null> {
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
            // The export guard and library update share one cross-tab transaction.
            clearTimeout(timer)
            if (update.backup && current !== null) store.put(current, 'previous')
            store.put(update.raw, 'active')
            store.delete(pendingExportKey)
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
