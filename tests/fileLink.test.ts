import { afterEach, expect, test, vi } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import v1 from './fixtures/legacy-v1.json'
import fixture from '../example-filmerra-data.json'
import { pickNew as guardedPickNew, pickOpen, verifyLinked, saveLinked as guardedSaveLinked, supportsFileLink, type FileHandleLike } from '../src/storage/fileLink'
import { assertCurrentCopy, BrowserCopyError, ConflictError, MAX_BYTES, parseDocument, readCopy, writeCopy } from '../src/storage/workingCopy'

const noGuard = async () => {}
const pickNew = (doc: Parameters<typeof guardedPickNew>[0]) => guardedPickNew(doc,noGuard)
const saveLinked = (link: Parameters<typeof guardedSaveLinked>[0],doc: Parameters<typeof guardedSaveLinked>[1]) => guardedSaveLinked(link,doc,noGuard)

const initial = JSON.stringify(fixture)
const doc = parseDocument(initial)
const next = { ...doc, revision: doc.revision + 1 }

function fakeFile(raw = initial) {
  let current = raw
  let staged = ''
  const stream = {
    write: vi.fn(async (value: string) => { staged = value }),
    close: vi.fn(async () => { current = staged }),
    abort: vi.fn(async () => {}),
  }
  const handle = {
    name: 'filmerra-data.json',
    getFile: vi.fn(async () => new Blob([current])),
    queryPermission: vi.fn<NonNullable<FileHandleLike['queryPermission']>>(async () => 'granted'),
    requestPermission: vi.fn<NonNullable<FileHandleLike['requestPermission']>>(async () => 'granted'),
    createWritable: vi.fn(async () => stream),
  }
  return { handle, stream, read: () => current, replace: (value: string) => { current = value } }
}

function pickers(open: FileHandleLike, save = open) {
  const showOpenFilePicker = vi.fn(async () => [open])
  const showSaveFilePicker = vi.fn(async () => save)
  vi.stubGlobal('window', { showOpenFilePicker, showSaveFilePicker })
  return { showOpenFilePicker, showSaveFilePicker }
}

afterEach(() => vi.unstubAllGlobals())

test('open validates the document and preserves the exact raw baseline', async () => {
  const file = fakeFile(initial + '\n')
  pickers(file.handle)
  expect(supportsFileLink()).toBe(true)
  expect(await pickOpen()).toEqual({ link: { handle: file.handle, baseline: initial + '\n' }, doc })
  expect(file.handle.createWritable).not.toHaveBeenCalled()
})

test('only explicit new-file picker writes and verifies the serialized initial document', async () => {
  const file = fakeFile('')
  const picker = pickers(file.handle)
  const link = await pickNew(doc)
  expect(picker.showSaveFilePicker).toHaveBeenCalledWith(expect.objectContaining({ suggestedName: 'filmerra-data.json' }))
  expect(file.handle.createWritable).toHaveBeenCalledWith({ keepExistingData: false, mode: 'exclusive' })
  expect(link).toEqual({ handle: file.handle, baseline: file.read() })
  expect(parseDocument(file.read())).toEqual(doc)
})

test('external modifications, even whitespace-only, block overwrite before opening a stream', async () => {
  const file = fakeFile()
  file.replace(initial + '\n')
  await expect(saveLinked({ handle: file.handle, baseline: initial }, next)).rejects.toThrow(ConflictError)
  expect(file.handle.createWritable).not.toHaveBeenCalled()
  expect(file.read()).toBe(initial + '\n')
})

test('external modification after stream acquisition aborts rather than writing', async () => {
  const file = fakeFile()
  file.handle.createWritable.mockImplementationOnce(async () => {
    file.replace(initial + '\n')
    return file.stream
  })
  await expect(saveLinked({ handle: file.handle, baseline: initial }, next)).rejects.toThrow(ConflictError)
  expect(file.stream.write).not.toHaveBeenCalled()
  expect(file.stream.abort).toHaveBeenCalledOnce()
  expect(file.read()).toBe(initial + '\n')
})

test('lost permissions never request permission or write in autosave', async () => {
  const file = fakeFile()
  file.handle.queryPermission.mockResolvedValueOnce('prompt')
  await expect(saveLinked({ handle: file.handle, baseline: initial }, next)).rejects.toMatchObject({ name: 'NotAllowedError' })
  expect(file.handle.requestPermission).not.toHaveBeenCalled()
  expect(file.handle.createWritable).not.toHaveBeenCalled()
  expect(file.read()).toBe(initial)
})

test('successful save returns only the verified new baseline, with original link unchanged', async () => {
  const file = fakeFile()
  const original = { handle: file.handle, baseline: initial }
  const saved = await saveLinked(original, next)
  expect(saved.baseline).toBe(file.read())
  expect(parseDocument(saved.baseline)).toEqual(next)
  expect(original.baseline).toBe(initial)
  expect(file.handle.requestPermission).not.toHaveBeenCalled()
})

test('failed staged write aborts, preserving the original file', async () => {
  const file = fakeFile()
  file.stream.write.mockRejectedValueOnce(new Error('disk full'))
  await expect(saveLinked({ handle: file.handle, baseline: initial }, next)).rejects.toThrow('disk full')
  expect(file.stream.abort).toHaveBeenCalledOnce()
  expect(file.stream.close).not.toHaveBeenCalled()
  expect(file.read()).toBe(initial)
})

test('readback mismatch after close rejects rather than reporting saved', async () => {
  const file = fakeFile()
  file.stream.close.mockImplementationOnce(async () => { file.replace(initial + '\n') })
  await expect(saveLinked({ handle: file.handle, baseline: initial }, next)).rejects.toThrow(/could not be verified/)
  expect(file.read()).toBe(initial + '\n')
})

test('rejects another dataset, stale revisions, and changed contents at same revision', async () => {
  const file = fakeFile()
  const link = { handle: file.handle, baseline: initial }
  const changed = { ...doc, vocabularies: { ...doc.vocabularies, categories: ['New category'] } }
  for (const incompatible of [
    { ...next, datasetId: '00000000-0000-4000-8000-000000000002' },
    changed,
  ]) {
    await expect(saveLinked(link, incompatible)).rejects.toThrow(ConflictError)
  }
  file.replace(JSON.stringify(next))
  await expect(saveLinked({ handle: file.handle, baseline: file.read() }, doc)).rejects.toThrow(ConflictError)
  expect(file.handle.createWritable).not.toHaveBeenCalled()
})

test('oversized input rejects before reading its contents', async () => {
  const file = fakeFile()
  const tooLarge = { size: MAX_BYTES + 1, arrayBuffer: vi.fn() } as unknown as Blob
  file.handle.getFile.mockResolvedValueOnce(tooLarge)
  pickers(file.handle)
  await expect(pickOpen()).rejects.toThrow(/size limit/)
  expect(tooLarge.arrayBuffer).not.toHaveBeenCalled()
})

test('cancelling either picker makes no changes and returns null', async () => {
  const file = fakeFile()
  const picker = pickers(file.handle)
  picker.showOpenFilePicker.mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'))
  picker.showSaveFilePicker.mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'))
  expect(await pickOpen()).toBeNull()
  expect(await pickNew(doc)).toBeNull()
  expect(file.handle.createWritable).not.toHaveBeenCalled()
})

test('an external edit while data is staged prevents commit', async () => {
  const file = fakeFile()
  file.stream.write.mockImplementationOnce(async () => { file.replace(initial + '\n') })
  await expect(saveLinked({ handle: file.handle, baseline: initial }, next)).rejects.toThrow(ConflictError)
  expect(file.stream.abort).toHaveBeenCalledOnce()
  expect(file.stream.close).not.toHaveBeenCalled()
  expect(file.read()).toBe(initial + '\n')
})

test('an unchanged document does not rewrite its original formatting', async () => {
  const file = fakeFile(initial + '\n')
  const link = { handle: file.handle, baseline: file.read() }
  expect(await saveLinked(link, doc)).toBe(link)
  expect(file.handle.createWritable).not.toHaveBeenCalled()
})


test('new-file action never overwrites an existing nonempty file', async () => {
  const file = fakeFile()
  pickers(file.handle)
  await expect(pickNew(doc)).rejects.toThrow(/already contains data/)
  expect(file.read()).toBe(initial)
  expect(file.handle.createWritable).not.toHaveBeenCalled()
})

test('v1 linked file is not rewritten on open or same revision; actual edit writes verified v2 history',async()=>{
  const raw=JSON.stringify(v1)+'\n',file=fakeFile(raw)
  pickers(file.handle)
  const opened=(await pickOpen())!
  expect(opened.link.baseline).toBe(raw)
  expect(opened.doc.schemaVersion).toBe(2)
  expect(await saveLinked(opened.link,opened.doc)).toBe(opened.link)
  expect(file.read()).toBe(raw)
  expect(file.handle.createWritable).not.toHaveBeenCalled()
  const changed={...opened.doc,revision:opened.doc.revision+1}
  await saveLinked(opened.link,changed)
  expect(JSON.parse(file.read())).toEqual(changed)
})
test('a v1 linked file changing exact bytes blocks first canonical edit',async()=>{
  const raw=JSON.stringify(v1),file=fakeFile(raw)
  pickers(file.handle)
  const opened=(await pickOpen())!
  file.replace(raw+'\n')
  await expect(saveLinked(opened.link,{...opened.doc,revision:opened.doc.revision+1})).rejects.toThrow(ConflictError)
  expect(file.handle.createWritable).not.toHaveBeenCalled()
})

test('stale exact browser copy and unavailable storage fail closed before writing', async () => {
  vi.stubGlobal('indexedDB',new IDBFactory())
  const file=fakeFile(), expected=JSON.stringify(next)
  const newer=JSON.stringify({...next,revision:next.revision+1})
  await writeCopy(expected,null,false)
  await writeCopy(newer,expected,false)
  const guard=()=>assertCurrentCopy(expected)
  await expect(guardedSaveLinked({handle:file.handle,baseline:initial},next,guard)).rejects.toThrow(BrowserCopyError)
  expect(file.handle.createWritable).not.toHaveBeenCalled()
  expect(await readCopy()).toBe(newer)
  vi.stubGlobal('indexedDB',{open:()=>{throw new DOMException('Denied','SecurityError')}})
  await expect(guardedSaveLinked({handle:file.handle,baseline:initial},next,guard)).rejects.toThrow(/could not be verified/i)
  expect(file.handle.createWritable).not.toHaveBeenCalled()
  expect(file.read()).toBe(initial)
})

test('normal linked save aborts staged bytes if a newer browser revision becomes durable before close',async()=>{
  vi.stubGlobal('indexedDB',new IDBFactory())
  const file=fakeFile(),expected=JSON.stringify(next),newer=JSON.stringify({...next,revision:next.revision+1})
  await writeCopy(expected,null,false)
  file.stream.write.mockImplementationOnce(async()=>{await writeCopy(newer,expected,false)})
  await expect(guardedSaveLinked({handle:file.handle,baseline:initial},next,()=>assertCurrentCopy(expected))).rejects.toThrow(BrowserCopyError)
  expect(file.stream.abort).toHaveBeenCalledOnce()
  expect(file.stream.close).not.toHaveBeenCalled()
  expect(file.read()).toBe(initial)
  expect(await readCopy()).toBe(newer)
})

test('same revision with different exact browser bytes also fails closed',async()=>{
  vi.stubGlobal('indexedDB',new IDBFactory())
  const file=fakeFile(),expected=JSON.stringify(next)
  await writeCopy(expected+'\n',null,false)
  await expect(guardedSaveLinked({handle:file.handle,baseline:initial},next,()=>assertCurrentCopy(expected))).rejects.toThrow(BrowserCopyError)
  expect(file.handle.createWritable).not.toHaveBeenCalled()
})

test('fresh linked save and deliberate creation are guarded and verified',async()=>{
  vi.stubGlobal('indexedDB',new IDBFactory())
  const expected=JSON.stringify(next),guard=()=>assertCurrentCopy(expected)
  await writeCopy(expected,null,false)
  const file=fakeFile()
  const updated=await guardedSaveLinked({handle:file.handle,baseline:initial},next,guard)
  expect(updated.baseline).toBe(file.read())
  expect(parseDocument(updated.baseline)).toEqual(next)
  const empty=fakeFile('')
  pickers(empty.handle)
  await expect(guardedPickNew(next,()=>assertCurrentCopy(initial))).rejects.toThrow(BrowserCopyError)
  expect(empty.handle.createWritable).not.toHaveBeenCalled()
  expect(empty.read()).toBe('')
  expect(await guardedPickNew(next,guard)).toEqual({handle:empty.handle,baseline:empty.read()})
})

test('UTF-8 BOM remains part of exact linked baseline and is never rewritten on read',async()=>{
  const raw='\uFEFF'+initial+'\n',file=fakeFile(raw)
  pickers(file.handle)
  const opened=(await pickOpen())!
  expect(opened.doc).toEqual(doc)
  expect(opened.link.baseline).toBe(raw)
  expect(await saveLinked(opened.link,doc)).toBe(opened.link)
  expect(file.read()).toBe(raw)
  expect(file.handle.createWritable).not.toHaveBeenCalled()
})


test('preflight rejects revoked permission without prompting or staging a write', async () => {
  const file = fakeFile()
  file.handle.queryPermission.mockResolvedValue('denied')
  await expect(verifyLinked({handle:file.handle, baseline:initial})).rejects.toMatchObject({name:'NotAllowedError'})
  expect(file.handle.requestPermission).not.toHaveBeenCalled()
  expect(file.handle.createWritable).not.toHaveBeenCalled()
})

test('recovery save-as preserves original v1 bytes and rejects mismatched recovery', async () => {
  const raw = JSON.stringify(v1, null, 2) + ' \n'
  const file = fakeFile('')
  const picker = pickers(file.handle)
  await guardedPickNew(parseDocument(raw), noGuard, raw)
  expect(file.read()).toBe(raw)
  await expect(guardedPickNew(doc, noGuard, raw)).rejects.toThrow(/does not match/)
  expect(picker.showSaveFilePicker).toHaveBeenCalledOnce()
})
