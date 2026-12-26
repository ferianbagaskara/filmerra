import { useEffect, useState } from 'react'
import { createDocument, deleteTitle, upsertTitle, type FilmerraDocument, type Title } from '../domain/document'
import { ConflictError, MigrationSizeError, MAX_BYTES, parseDocument, readCopy, readPrevious, writeCopy } from '../storage/workingCopy'
import { applyProposal, type Approvals, type EnrichmentSession } from '../enrichment/proposal'
import { downloadJSON } from '../lib/downloadJSON'
import { pickNew, pickOpen, saveLinked, supportsFileLink, type FileLink } from '../storage/fileLink'
import demo from '../../example-filmerra-data.json'

type Candidate = { doc: FilmerraDocument, source: string, link?: FileLink }
type Phase = 'loading' | 'ready' | 'reading' | 'saving' | 'failed' | 'conflict' | 'blocked' | 'damaged'

export function useLibrary() {
  const [phase, setPhase] = useState<Phase>('loading')
  const [doc, setDoc] = useState<FilmerraDocument | null>(null)
  const [base, setBase] = useState<string | null>(null)
  const [candidate, setCandidate] = useState<Candidate | null>(null)
  const [message, setMessage] = useState('')
  const [unreadable, setUnreadable] = useState<string | null>(null)
  const [files, setFiles] = useState(false)
  const [editor, setEditor] = useState<Title | 'new' | null>(null)
  const [replacement, setReplacement] = useState(false)
  const [fileLink, setFileLink] = useState<FileLink | null>(null)
  const [diskMessage, setDiskMessage] = useState('')
  const [pendingLink, setPendingLink] = useState<FileLink | null>(null)
  const busy = ['loading','reading','saving'].includes(phase)
  const dirty = phase === 'failed' || phase === 'conflict'

  async function load() {
    setPhase('loading')
    setMessage('')
    setFileLink(null)
    setDiskMessage('')
    setFiles(false)
    try {
      const raw = await readCopy()
      setBase(raw)
      try {
        setDoc(raw === null ? null : parseDocument(raw))
        setPhase('ready')
      } catch (error) {
        if (error instanceof MigrationSizeError) setMessage(error.message)
        setDoc(null)
        setPhase('damaged')
      }
    } catch {
      setPhase('blocked')
    }
  }

  useEffect(() => { void load() }, [])
  useEffect(() => {
    if (!editor && !dirty && phase !== 'saving') return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [editor, dirty, phase])

  // Never advance the comparison baseline until the transaction has committed.
  async function save(next: FilmerraDocument, replace: boolean, nextLink: FileLink | null = replace ? null : fileLink) {
    const raw = JSON.stringify(next)
    setCandidate(null)
    setDoc(next)
    setReplacement(replace)
    setPendingLink(nextLink)
    setPhase('saving')
    setMessage('')
    setFiles(false)
    setEditor(null)
    try {
      await writeCopy(raw, base, replace)
      setBase(raw)
      setFileLink(nextLink)
      if (replace) setDiskMessage('')
      if (!replace && nextLink && !diskMessage) {
        try { setFileLink(await saveLinked(nextLink, next)) }
        catch { setDiskMessage('Browser copy saved. Disk file not saved: check access or external edits. Export a backup or reconnect.') }
      }
      setPhase('ready')
    } catch (error) {
      setPhase(error instanceof ConflictError ? 'conflict' : 'failed')
      window.scrollTo(0, 0)
    }
  }

  function change(value: Title | string) {
    if (!doc || phase !== 'ready') return
    const next = typeof value === 'string' ? deleteTitle(doc, value) : upsertTitle(doc, value)
    if (new Blob([JSON.stringify(next)]).size > MAX_BYTES)
      throw new Error('The library exceeds 10 MiB. Shorten the entry before saving.')
    void save(next, false)
  }

  function enrich(session: EnrichmentSession, raw: string, approvals: Approvals) {
    if (!doc || phase !== 'ready' || candidate || editor) {
      throw new Error('Wait until the working copy is ready before applying fills.')
    }
    const next = applyProposal(doc, session, raw, approvals.selected, approvals.tags)
    if (!next) throw new Error('Select at least one fill and approve any new tags it requires.')
    if (new Blob([JSON.stringify(next)]).size > MAX_BYTES) {
      throw new Error('These fills would make the library larger than 10 MiB. Select fewer fills.')
    }
    void save(next, false)
    return next
  }

  async function preview(file?: File) {
    const previousPhase = phase
    setPhase('reading')
    setMessage('')
    setUnreadable(null)
    try {
      if (file && file.size > MAX_BYTES) {
        setMessage('Choose a Filmerra JSON file up to 10 MiB.')
        return
      }
      const raw = file
        ? new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
        : await readPrevious()
      if (raw === null) {
        setMessage('There is no previous working copy.')
        return
      }
      try {
        const opened = parseDocument(raw)
        if (new Blob([JSON.stringify(opened)]).size > MAX_BYTES) {
          setMessage('This library exceeds 10 MiB after decoding. The working copy is unchanged.')
          return
        }
        setCandidate({doc:opened, source:file?.name ?? 'Previous working copy'})
      } catch (error) {
        setMessage(error instanceof MigrationSizeError ? error.message : 'Invalid or unsupported Filmerra JSON. The working copy is unchanged.')
        if (!file) setUnreadable(raw)
      }
    } catch {
      setMessage('Could not read the document. Check access and try again.')
    } finally {
      setPhase(previousPhase)
    }
  }

  function activate(next: FilmerraDocument, link: FileLink | null = null) {
    location.hash = !doc && location.hash === '' ? 'overview' : 'library'
    void save(next, true, link)
  }

  async function openLinked() {
    if (busy || dirty) return
    const previousPhase = phase
    setMessage('')
    setPhase('reading')
    try {
      const chosen = await pickOpen()
      if (chosen) setCandidate({doc:chosen.doc, source:chosen.link.handle.name, link:chosen.link})
    } catch (error) {
      setMessage(error instanceof MigrationSizeError ? error.message : 'Could not open a writable JSON file. You can import a copy instead.')
    }
    finally { setPhase(previousPhase) }
  }

  async function createLinked() {
    if (busy || dirty || candidate) return
    const previousPhase = phase
    const next = doc ?? createDocument()
    setMessage('')
    setPhase('reading')
    try {
      const link = await pickNew(next)
      if (!link) { setPhase(previousPhase); return }
      if (!doc) { activate(next, link); return }
      setFileLink(link)
      setDiskMessage('')
      setPhase(previousPhase)
    } catch (error) {
      setMessage(error instanceof Error && error.message.includes('already contains data')
        ? 'Choose a new empty file; the selected file was not changed.'
        : 'Could not write the selected file. Your browser copy has not been changed.')
      setPhase(previousPhase)
    }
  }

  async function retryDisk() {
    if (!doc || !fileLink || busy || dirty) return
    setPhase('saving')
    try { setFileLink(await saveLinked(fileLink, doc)); setDiskMessage('') }
    catch { setDiskMessage('Browser copy saved. Disk file not saved: check access or external edits. Export a backup or reconnect.') }
    finally { setPhase('ready') }
  }


  return {
    doc, phase, busy, dirty, candidate, message, files, editor, setEditor, change, enrich, preview,
    fileStatus: fileLink ? (diskMessage ? 'Disk unsaved' : 'Saved to disk') : 'Local draft',
    fileName: fileLink?.handle.name ?? 'filmerra-data.json', diskMessage, directSupported: supportsFileLink(),
    openLinked, createLinked, retryDisk, sample:doc?.datasetId === demo.datasetId,
    loadExample() { if (!doc && base === null && phase === 'ready') activate(parseDocument(JSON.stringify(demo))) },
    dismissFiles() { setFiles(false) },
    downloadPrevious: unreadable === null ? null : () => downloadJSON(unreadable,'filmerra-previous-recovery.json'),
    toggleFiles() {
      if (!files) window.scrollTo(0, 0)
      setFiles(!files)
      setMessage('')
      setCandidate(null)
      setUnreadable(null)
    },
    cancel() { setCandidate(null); setMessage('') },
    open() { if (candidate) activate(candidate.doc, candidate.link ?? null) },
    create() {
      const next = createDocument()
      if (base !== null) setCandidate({doc:next, source:'New library'})
      else activate(next)
    },
    retry() { if (doc && phase === 'failed') void save(doc, replacement, pendingLink) },
    reload() {
      if (!dirty || window.confirm('Discard unsaved changes and reopen the browser copy? Export JSON first to keep your edits.')) {
        setDoc(null)
        void load()
      }
    },
    exportJSON() {
      if (doc) downloadJSON(JSON.stringify(doc), 'filmerra-data.json')
      else if (base !== null) downloadJSON(base,'filmerra-recovery.json')
    },
  }
}
export type LibraryState = ReturnType<typeof useLibrary>
