import { IDBFactory, IDBObjectStore, IDBOpenDBRequest } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import v1 from './fixtures/legacy-v1.json'
import fixture from '../example-filmerra-data.json'
import {
  ConflictError, MAX_BYTES, parseDocument, readCopy, readPrevious, replaceCopy, writeCopy,
} from '../src/storage/workingCopy'

const initial = JSON.stringify(fixture)
const edit = JSON.stringify({ ...fixture, revision: fixture.revision + 1 })
const replacement = JSON.stringify({ ...fixture, datasetId: '00000000-0000-4000-8000-000000000002' })

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory())
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function seed(database: string, raw: string) {
  return new Promise<void>((resolve, reject) => {
    const open = indexedDB.open(database, 1)
    open.onupgradeneeded = () => open.result.createObjectStore('documents').put(raw, 'active')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      open.result.close()
      resolve()
    }
  })
}

test('round trips exact bytes and retains the replaced library through subsequent edits', async () => {
  expect(await readCopy()).toBeNull()
  expect(await readPrevious()).toBeNull()
  await writeCopy(replacement, null, false)
  await writeCopy(initial, replacement, true)
  await writeCopy(edit, initial, false)
  expect(await readCopy()).toBe(edit)
  expect(await readPrevious()).toBe(replacement)
  expect(parseDocument(initial)).toEqual(fixture)
})

test('only one competing tab commits, including when revisions match', async () => {
  await writeCopy(initial, null, false)
  const alternatives = [edit, edit + '\n']
  const results = await Promise.allSettled(alternatives.map(raw => writeCopy(raw, initial, false)))
  const winner = results.findIndex(result => result.status === 'fulfilled')
  expect(results[1 - winner]).toMatchObject({ status: 'rejected', reason: expect.any(ConflictError) })
  expect(await readCopy()).toBe(alternatives[winner])
  await expect(writeCopy(replacement, alternatives[1 - winner]!, true)).rejects.toThrow(ConflictError)
  expect(await readPrevious()).toBeNull()
})

test('edits require the same library and a newer revision', async () => {
  await writeCopy(edit, null, false)
  for (const proposed of [replacement, initial, edit]) {
    await expect(writeCopy(proposed, edit, false)).rejects.toThrow(ConflictError)
  }
  expect(await readCopy()).toBe(edit)
})

test('invalid or oversized input cannot replace an active copy', async () => {
  await writeCopy(initial, null, false)
  for (const invalid of ['{', JSON.stringify({ ...fixture, schemaVersion: 3 }),
    initial.replace('{', '{"__proto__":{},')]) {
    await expect(writeCopy(invalid, initial, true)).rejects.toThrow()
  }
  expect(() => parseDocument('é'.repeat(MAX_BYTES / 2 + 1))).toThrow(/size|large|limit/i)
  expect(await readCopy()).toBe(initial)
  expect(await readPrevious()).toBeNull()
})

test('malformed data remains available for recovery after explicit replacement', async () => {
  await seed('filmmi', '{bad')
  expect(await readCopy()).toBe('{bad')
  await expect(writeCopy(initial, null, true)).rejects.toThrow(ConflictError)
  await writeCopy(initial, '{bad', true)
  expect(await readPrevious()).toBe('{bad')
})

test('a quota error after staging the backup rolls back both slots', async () => {
  await writeCopy(initial, null, false)
  const put = IDBObjectStore.prototype.put
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, raw, key) {
    if (key === 'active') throw new DOMException('Full', 'QuotaExceededError')
    return put.call(this, raw, key)
  })
  await expect(writeCopy(replacement, initial, true)).rejects.toMatchObject({ name: 'QuotaExceededError' })
  expect(await readPrevious()).toBeNull()
  expect(await readCopy()).toBe(initial)
})

test('a transaction abort after both requests are issued cannot be reported as saved', async () => {
  await writeCopy(initial, null, false)
  const put = IDBObjectStore.prototype.put
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, raw, key) {
    const request = put.call(this, raw, key)
    if (key === 'active') this.transaction.abort()
    return request
  })
  await expect(writeCopy(replacement, initial, true)).rejects.toThrow()
  expect(await readCopy()).toBe(initial)
  expect(await readPrevious()).toBeNull()
})

test('permission denial remains distinct from an empty library', async () => {
  vi.spyOn(indexedDB, 'open').mockImplementation(() => { throw new DOMException('Denied', 'SecurityError') })
  await expect(readCopy()).rejects.toMatchObject({ name: 'SecurityError' })
})

test('blocked and stalled opens reject in bounded time', async () => {
  vi.useFakeTimers()
  const request = new IDBOpenDBRequest()
  vi.spyOn(indexedDB, 'open').mockReturnValue(request)
  const pending = readCopy()
  request.onblocked?.(new Event('blocked') as IDBVersionChangeEvent)
  await expect(pending).rejects.toThrow()
  const stalled = expect(readCopy()).rejects.toThrow()
  await vi.advanceTimersByTimeAsync(10000)
  await stalled
})

test('a stalled read cannot leave startup waiting after storage opens', async () => {
  await writeCopy(initial, null, false)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const cursor = IDBObjectStore.prototype.openCursor
  vi.spyOn(IDBObjectStore.prototype, 'openCursor').mockImplementationOnce(function (this: IDBObjectStore, key) {
    queueMicrotask(() => vi.advanceTimersByTime(10000))
    return cursor.call(this, key)
  })
  await expect(readCopy()).rejects.toThrow(/timed out/)
  expect(await readCopy()).toBe(initial)
})

test('another app with the same store and key stays isolated', async () => {
  await seed('sibling', 'untouched')
  await writeCopy(initial, null, false)
  const open = indexedDB.open('sibling')
  const result = await new Promise<string>((resolve, reject) => {
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const read = open.result.transaction('documents').objectStore('documents').get('active')
      read.onsuccess = () => resolve(read.result)
      open.result.close()
    }
  })
  expect(result).toBe('untouched')
})

test('v1 raw browser baseline is unchanged on read and first canonical edit requires exact compare-and-swap',async()=>{
  const raw=JSON.stringify(v1)+'\n'
  await seed('filmmi',raw)
  const converted=parseDocument((await readCopy())!)
  expect(await readCopy()).toBe(raw)
  expect(await readPrevious()).toBeNull()
  await expect(writeCopy(raw,null,false)).rejects.toThrow()
  const next=JSON.stringify({...converted,revision:converted.revision+1})
  await expect(writeCopy(next,raw.trim(),false)).rejects.toThrow(ConflictError)
  await writeCopy(next,raw,false)
  expect(parseDocument((await readCopy())!).titles).toEqual(converted.titles)
})
test('confirmed replacement keeps exact prior v1 bytes recoverable',async()=>{
  const raw=JSON.stringify(v1)+'\n'
  await seed('filmmi',raw)
  await writeCopy(initial,raw,true)
  expect(await readPrevious()).toBe(raw)
  expect(parseDocument((await readPrevious())!).titles[0]?.legacy).toMatchObject({runtimeMinutes:102})
})

test('both library versions reject duplicate members before decoding, including escaped and nested keys', async () => {
  const rawV1 = JSON.stringify(v1)
  for (const raw of [initial, rawV1]) {
    const repeated = [
      raw.replace('"schemaVersion":', '"schemaVersion":999,"schemaVersion":'),
      raw.replace('"revision":', '"revisi\\u006fn":0,"revision":'),
      raw.replace('"title":', '"title":"Shadowed","title":'),
      raw.replace('"notes":', '"not\\u0065s":"Shadowed","notes":'),
      raw.replace('"seasonNumber":', '"seasonNumber":99,"seasonNumber":'),
    ]
    for (const value of repeated) expect(() => parseDocument(value)).toThrow(/duplicate object member/i)
  }
  await writeCopy(initial, null, false)
  const duplicate = edit.replace('"revision":', '"revision":0,"revision":')
  await expect(writeCopy(duplicate, initial, true)).rejects.toThrow(/duplicate object member/i)
  expect(await readCopy()).toBe(initial)
  expect(await readPrevious()).toBeNull()
})
test('untrusted library rejects dangerous keys even inside otherwise unknown nested values', () => {
  for (const key of ['__proto__','constructor','prototype','\\u005f_proto__']) {
    const raw = initial.replace('"notes":', '"extra":{"' + key + '":{}},"notes":')
    expect(() => parseDocument(raw)).toThrow(/dangerous object member/i)
  }
  const nested = '['.repeat(5000) + '0' + ']'.repeat(5000)
  expect(() => parseDocument(initial.replace('"notes":', '"extra":' + nested + ',"notes":'))).toThrow(/nesting/i)
})

test('ambiguous legacy raw bytes remain available without normalizing or throwing away recovery', async () => {
  const old = JSON.stringify(v1).replace('"revision":','"revision":0,"revision":')
  await seed('filmmi',old)
  expect(await readCopy()).toBe(old)
  expect(()=>parseDocument(old)).toThrow(/duplicate object member/)
  await writeCopy(initial,old,true)
  expect(await readPrevious()).toBe(old)
  expect(await readCopy()).toBe(initial)
})

test('a raw v2 file must still fit when numbers are serialized canonically', () => {
  const smaller=initial.replace('"revision":'+fixture.revision,'"revision":9e15').replace('"notes":'+JSON.stringify(fixture.titles[0]!.notes),'"notes":""')
  const nearLimit=smaller.replace('"notes":""','"notes":"'+'x'.repeat(MAX_BYTES-smaller.length)+'"')
  expect(new TextEncoder().encode(nearLimit).length).toBe(MAX_BYTES)
  expect(()=>parseDocument(nearLimit)).toThrow(/decoded library.*size limit/i)
})


test('explicit raw replacement preserves legacy bytes, backs up previous and fails closed on stale input', async () => {
  const legacy = JSON.stringify(v1, null, 2) + ' \n'
  await writeCopy(initial, null, false)
  await replaceCopy(legacy, initial)
  expect(await readCopy()).toBe(legacy)
  expect(await readPrevious()).toBe(initial)
  await expect(replaceCopy(replacement, initial)).rejects.toThrow(ConflictError)
  await expect(replaceCopy('{bad', legacy)).rejects.toThrow()
  expect(await readCopy()).toBe(legacy)
  expect(await readPrevious()).toBe(initial)
})
