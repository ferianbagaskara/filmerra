import type { FilmerraDocument } from '../domain/document'
import { ConflictError, parseDocument } from './workingCopy'
import { formatBoundedJSON, readJsonBlob } from '../lib/strictJSON'

// Structural types keep this adapter independent of browser-specific ambient declarations.
export interface FileWritableLike {
  write(data: string): Promise<void>
  close(): Promise<void>
  abort(reason?: unknown): Promise<void>
}

type FilePermission = { mode: 'readwrite' }
type FilePermissionState = 'granted' | 'denied' | 'prompt'

export interface FileHandleLike {
  readonly name: string
  getFile(): Promise<Blob>
  queryPermission?(options: FilePermission): Promise<FilePermissionState>
  requestPermission?(options: FilePermission): Promise<FilePermissionState>
  createWritable(options: { keepExistingData: false, mode: 'exclusive' }): Promise<FileWritableLike>
}

export interface FileLink {
  handle: FileHandleLike
  baseline: string
}

interface PickerHost {
  showOpenFilePicker?(options: { multiple: false, types: PickerType[] }): Promise<FileHandleLike[]>
  showSaveFilePicker?(options: { suggestedName: string, types: PickerType[] }): Promise<FileHandleLike>
}

type PickerType = { description: string, accept: Record<string, string[]> }
const jsonTypes: PickerType[] = [{ description: 'Filmerra JSON', accept: { 'application/json': ['.json'] } }]
const readwrite: FilePermission = { mode: 'readwrite' }

function pickerHost(): PickerHost | null {
  return typeof window === 'undefined' ? null : window as unknown as PickerHost
}

export function supportsFileLink(): boolean {
  const host = pickerHost()
  return typeof host?.showOpenFilePicker === 'function' && typeof host.showSaveFilePicker === 'function'
}

function isCancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

async function checkPermission(handle: FileHandleLike, explicit: boolean): Promise<void> {
  let state = await handle.queryPermission?.(readwrite)
  // Permission prompts belong to explicit user file-picker actions, never background saves.
  if (state !== 'granted' && explicit && handle.requestPermission) {
    state = await handle.requestPermission(readwrite)
  }
  if (state !== 'granted') {
    throw new DOMException('Write permission is not granted. Reopen the file or export a copy.', 'NotAllowedError')
  }
}

async function readRaw(handle: FileHandleLike): Promise<string> {
  return readJsonBlob(await handle.getFile())
}

function serialize(doc: FilmerraDocument): string {
  const raw = formatBoundedJSON(doc, 'The library', true)
  parseDocument(raw, false)
  return raw
}

async function assertBaseline(handle: FileHandleLike, baseline: string): Promise<void> {
  if (await readRaw(handle) !== baseline) throw new ConflictError()
}

export async function verifyLinked(link: FileLink): Promise<void> {
  await checkPermission(link.handle, false)
  await assertBaseline(link.handle, link.baseline)
}

type VerifyWorkingCopy = () => Promise<void>

async function writeVerified(handle: FileHandleLike, baseline: string, raw: string, verifyCopy: VerifyWorkingCopy): Promise<FileLink> {
  await Promise.all([assertBaseline(handle, baseline), verifyCopy()])
  // Request an exclusive staging stream. Older browsers may ignore `mode`; this
  // cannot guarantee an atomic compare-and-swap against out-of-process writers.
  const stream = await handle.createWritable({ keepExistingData: false, mode: 'exclusive' })
  try {
    await Promise.all([assertBaseline(handle, baseline), verifyCopy()])
    await stream.write(raw)
    // Recheck after staging, before committing, to catch changes during the write.
    // A newer active browser copy must not be replaced by a stale disk save.
    // Check both stores concurrently to narrow (not eliminate) the gap before
    // committing the independent filesystem transaction.
    await Promise.all([assertBaseline(handle, baseline), verifyCopy()])
    await stream.close()
  } catch (error) {
    try { await stream.abort(error) } catch { /* Preserve the original failure. */ }
    throw error
  }
  if (await readRaw(handle) !== raw) {
    throw new Error('The saved file could not be verified. Export a recovery copy or reopen the file.')
  }
  return { handle, baseline: raw }
}

export async function pickOpen(): Promise<{ link: FileLink, doc: FilmerraDocument } | null> {
  const host = pickerHost()
  if (!host?.showOpenFilePicker) throw new Error('Direct file access is unavailable in this browser.')
  let handle: FileHandleLike | undefined
  try {
    const handles = await host.showOpenFilePicker({ multiple: false, types: jsonTypes })
    handle = handles[0]
  } catch (error) {
    if (isCancelled(error)) return null
    throw error
  }
  if (!handle) return null
  await checkPermission(handle, true)
  const baseline = await readRaw(handle)
  const doc = parseDocument(baseline)
  return { link: { handle, baseline }, doc }
}

export async function pickNew(doc: FilmerraDocument, verifyCopy: VerifyWorkingCopy, originalRaw?: string): Promise<FileLink | null> {
  const raw = originalRaw ?? serialize(doc)
  if (originalRaw !== undefined && JSON.stringify(parseDocument(originalRaw)) !== JSON.stringify(doc)) throw new Error('Recovery does not match this library.')
  const host = pickerHost()
  if (!host?.showSaveFilePicker) throw new Error('Direct file access is unavailable in this browser.')
  let handle: FileHandleLike
  try {
    handle = await host.showSaveFilePicker({ suggestedName: 'filmerra-data.json', types: jsonTypes })
  } catch (error) {
    if (isCancelled(error)) return null
    throw error
  }
  // New-file action never overwrites a nonempty file, even after a native save picker confirmation.
  await checkPermission(handle, true)
  const baseline = await readRaw(handle)
  if (baseline.length !== 0) throw new Error('Choose a new empty file; the selected file already contains data.')
  return writeVerified(handle, baseline, raw, verifyCopy)
}

export async function saveLinked(link: FileLink, doc: FilmerraDocument, verifyCopy: VerifyWorkingCopy): Promise<FileLink> {
  const raw = serialize(doc)
  const baselineDoc = parseDocument(link.baseline)
  const next = parseDocument(raw, false)
  if (next.datasetId !== baselineDoc.datasetId || next.revision < baselineDoc.revision) {
    throw new ConflictError()
  }
  if (next.revision === baselineDoc.revision && JSON.stringify(next) !== JSON.stringify(baselineDoc)) {
    throw new ConflictError()
  }
  await checkPermission(link.handle, false)
  // Do not rewrite an unchanged document solely to normalize whitespace.
  if (next.revision === baselineDoc.revision) {
    await Promise.all([assertBaseline(link.handle, link.baseline), verifyCopy()])
    return link
  }
  return writeVerified(link.handle, link.baseline, raw, verifyCopy)
}
