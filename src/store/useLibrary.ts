import { useEffect, useState } from 'react'
import { createDocument, deleteTitle, upsertTitle, type FilmerraDocument, type Title } from '../domain/document'
import { assertCurrentCopy, BrowserCopyError, ConflictError, MigrationSizeError, MAX_BYTES, parseDocument, PendingExportError, readCopy, readPrevious, writeCopy } from '../storage/workingCopy'
import { applyProposal, type Approvals, type EnrichmentSession } from '../enrichment/proposal'
import { downloadJSON } from '../lib/downloadJSON'
import { JsonInputError, readJsonBlob } from '../lib/strictJSON'
import { pickNew, pickOpen, saveLinked, supportsFileLink, verifyLinked, type FileLink } from '../storage/fileLink'
import demo from '../../example-filmerra-data.json'

type Candidate = { doc: FilmerraDocument, source: string, link?: FileLink }
type Phase = 'loading' | 'ready' | 'reading' | 'saving' | 'failed' | 'conflict' | 'stale' | 'blocked' | 'damaged'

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
  const dirty = phase === 'failed' || phase === 'conflict' || phase === 'stale'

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
        if (error instanceof MigrationSizeError || error instanceof JsonInputError) setMessage(error.message)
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

  function browserConflict(error: BrowserCopyError, diskDetail: string) {
    setMessage(error.message + ' ' + diskDetail + ' Export this tab’s JSON if needed, then reopen the browser copy before continuing.')
    setFiles(false)
    setPhase('stale')
    window.scrollTo(0, 0)
  }

  // Disk and IndexedDB cannot be one atomic transaction. The adapter checks
  // the exact browser baseline before writable acquisition and commit; check it
  // once more after verified readback before presenting this file as current.
  async function finishDisk(expected: string, operation: () => Promise<FileLink>) {
    let verified = false
    try {
      setFileLink(await operation())
      verified = true
      await assertCurrentCopy(expected)
      setDiskMessage('')
      setPhase('ready')
    } catch (error) {
      if (error instanceof BrowserCopyError) {
        browserConflict(error, verified ? 'The disk file was verified for this tab.' : 'No disk write was committed for this action.')
        return
      }
      // Even permission/external-edit failures must not report a stale browser
      // copy as current, or invite a retry that would overwrite from this tab.
      try { await assertCurrentCopy(expected) }
      catch (checkError) {
        if (checkError instanceof BrowserCopyError) {
          browserConflict(checkError, 'The disk file could not be verified.')
          return
        }
        throw checkError
      }
      setDiskMessage('Browser copy saved. Disk file not saved or verified: check access or external edits. Export a backup or reconnect.')
      setPhase('ready')
    }
  }

  // Never advance the comparison baseline until the transaction has committed.
  async function save(next: FilmerraDocument, replace: boolean, nextLink: FileLink | null = replace ? null : fileLink, pendingExport?: string | null) {
    const raw = JSON.stringify(next)
    setCandidate(null)
    if (pendingExport === undefined) setDoc(next)
    setReplacement(replace)
    setPendingLink(nextLink)
    setPhase('saving')
    setMessage('')
    setFiles(false)
    setEditor(null)
    try {
      await writeCopy(raw, base, replace, pendingExport)
      if (pendingExport !== undefined) setDoc(next)
      setBase(raw)
      setFileLink(nextLink)
      if (replace) setDiskMessage('')
      if (nextLink && (replace || !diskMessage)) {
        await finishDisk(raw, replace
          ? async () => { await verifyLinked(nextLink); return nextLink }
          : () => saveLinked(nextLink, next, () => assertCurrentCopy(raw)))
      } else setPhase('ready')
    } catch (error) {
      if (pendingExport !== undefined) {
        setPhase('ready')
        if (error instanceof ConflictError || error instanceof PendingExportError || error instanceof BrowserCopyError) throw error
        throw new Error('Could not save approved fills. Your library is unchanged. Keep this dialog open and try applying again.', {cause: error})
      }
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

  async function enrich(session: EnrichmentSession, raw: string, approvals: Approvals, pendingExport: string | null) {
    if (!doc || phase !== 'ready' || candidate || editor) {
      throw new Error('Wait until the working copy is ready before applying fills.')
    }
    const next = applyProposal(doc, session, raw, approvals.selected, approvals.tags)
    if (!next) throw new Error('Select at least one fill and approve any new tags it requires.')
    if (new Blob([JSON.stringify(next)]).size > MAX_BYTES) {
      throw new Error('These fills would make the library larger than 10 MiB. Select fewer fills.')
    }
    await save(next, false, fileLink, pendingExport)
    return next
  }

  async function preview(file?: File) {
    const previousPhase = phase
    setPhase('reading')
    setMessage('')
    setUnreadable(null)
    try {
      const raw = file
        ? await readJsonBlob(file)
        : await readPrevious()
      if (raw === null) {
        setMessage('There is no previous working copy.')
        return
      }
      try {
        const opened = parseDocument(raw)
        setCandidate({doc:opened, source:file?.name ?? 'Previous working copy'})
      } catch (error) {
        setMessage((error instanceof MigrationSizeError || error instanceof JsonInputError) ? error.message + ' The working copy is unchanged.' : 'Invalid or unsupported Filmerra JSON. The working copy is unchanged.')
        if (!file) setUnreadable(raw)
      }
    } catch (error) {
      setMessage(error instanceof JsonInputError ? error.message + ' The working copy is unchanged.' : 'Could not read the document. Check access and try again.')
    } finally {
      setPhase(previousPhase)
    }
  }

  function activate(next: FilmerraDocument, link: FileLink | null = null) {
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
      setMessage((error instanceof MigrationSizeError || error instanceof JsonInputError) ? error.message + ' The working copy is unchanged.' : 'Could not open a writable JSON file. You can import a copy instead.')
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
      const link = await pickNew(next, () => assertCurrentCopy(base))
      if (!link) { setPhase(previousPhase); return }
      if (!doc) { activate(next, link); return }
      setFileLink(link)
      try { await assertCurrentCopy(base) }
      catch (error) {
        if (error instanceof BrowserCopyError) {
          browserConflict(error, 'The new disk file was verified for this tab.')
          return
        }
        throw error
      }
      setDiskMessage('')
      setPhase(previousPhase)
    } catch (error) {
      if (error instanceof BrowserCopyError && doc) {
        browserConflict(error, 'No disk write was committed for this action.')
        return
      }
      if (doc) {
        try { await assertCurrentCopy(base) }
        catch (checkError) {
          if (checkError instanceof BrowserCopyError) {
            browserConflict(checkError, 'The new disk file could not be verified.')
            return
          }
          throw checkError
        }
      }
      setMessage(error instanceof BrowserCopyError ? error.message : error instanceof Error && error.message.includes('already contains data')
        ? 'Choose a new empty file; the selected file was not changed.'
        : 'Could not write the selected file. Your browser copy has not been changed.')
      setPhase(previousPhase)
    }
  }

  async function retryDisk() {
    if (!doc || !fileLink || base === null || busy || dirty) return
    setPhase('saving')
    await finishDisk(base, () => saveLinked(fileLink, doc, () => assertCurrentCopy(base)))
  }

  async function openCandidate(): Promise<boolean> {
    if (!candidate || busy || dirty) return false
    if (candidate.link) {
      setPhase('reading')
      setMessage('')
      try { await verifyLinked(candidate.link) }
      catch {
        setMessage('The selected disk file changed or cannot be verified. Cancel and reopen it. Your browser copy is unchanged.')
        setPhase(phase)
        return false
      }
    }
    activate(candidate.doc, candidate.link ?? null)
    return true
  }


  return {
    doc, base, phase, busy, dirty, candidate, message, files, editor, setEditor, change, enrich, preview,
    fileStatus: fileLink ? (diskMessage ? 'Disk unsaved' : 'Saved to disk') : 'Saved in browser',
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
    open: openCandidate,
    create() {
      const next = createDocument()
      if (base !== null) setCandidate({doc:next, source:'New library'})
      else activate(next)
    },
    retry() { if (doc && phase === 'failed') void save(doc, replacement, pendingLink) },
    reload() {
      const warning = phase === 'stale'
        ? 'Reopen the current browser copy? Export this tab’s JSON first if you need to keep it.'
        : 'Discard unsaved changes and reopen the browser copy? Export JSON first to keep your edits.'
      if (!dirty || window.confirm(warning)) {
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
