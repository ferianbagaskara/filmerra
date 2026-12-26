import { documentSchema, migrateV1, type FilmerraDocument } from '../domain/document'

import { assertJsonSize, MAX_JSON_BYTES, parseStrictJSON } from '../lib/strictJSON'

export const MAX_BYTES = MAX_JSON_BYTES
const storeName = 'documents'
const timeoutMs = 5000

export class ConflictError extends Error {
  constructor() {
    super('The working copy changed. Reload it before saving again.')
    this.name = 'ConflictError'
  }
}

export class BrowserCopyError extends Error {
  constructor(reason: 'changed' | 'unavailable') {
    super(reason === 'changed'
      ? 'The browser working copy changed in another tab.'
      : 'The current browser working copy could not be verified.')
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

type Update = { raw: string, expected: string | null, backup: boolean }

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
          // Once writes begin only the transaction outcome can confirm their status.
          clearTimeout(timer)
          if (update.backup && current !== null) store.put(current, 'previous')
          store.put(update.raw, 'active')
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

export async function writeCopy(raw: string, expected: string | null, backup: boolean): Promise<void> {
  const next = parseDocument(raw, false)
  if (!backup && expected !== null) {
    const last = parseDocument(expected)
    if (next.datasetId !== last.datasetId || next.revision <= last.revision) throw new ConflictError()
  }
  await access('active', { raw, expected, backup })
}
