import { useEffect, useRef, useState } from 'react'
import { createDocument, deleteTitle, upsertTitle, type FilmerraDocument, type Title } from '../domain/document'
import { assertCurrentCopy, hasVerifiedFile, recordVerifiedFile, readPreservedCopies, countPreservedCopies, BrowserCopyError, ConflictError, MigrationSizeError, MAX_BYTES, parseDocument, PendingExportError, readCopy, readPrevious, replaceCopy, writeCopy } from '../storage/workingCopy'
import { applyProposal, type Approvals, type EnrichmentSession } from '../enrichment/proposal'
import { downloadJSON } from '../lib/downloadJSON'
import { JsonInputError } from '../lib/strictJSON'
import { pickNew, pickOpen, saveLinked, supportsFileLink, verifyLinked, type FileLink } from '../storage/fileLink'
import demo from '../../example-filmerra-data.json'

type Candidate = { doc: FilmerraDocument; source: string; raw: string; link?: FileLink }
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
  const [fileLink, setFileLink] = useState<FileLink | null>(null)
  const [diskMessage, setDiskMessage] = useState('')
  const [needsRescue, setNeedsRescue] = useState(false)
  const [preservedCount, setPreservedCount] = useState(0)
  const [preservedNotice, setPreservedNotice] = useState('')
  const [acknowledgedRescue, setAcknowledgedRescue] = useState<string | null>(null)
  const operation = useRef(false)
  const busy = ['loading','reading','saving'].includes(phase)
  const dirty = ['failed','conflict','stale'].includes(phase) || !!diskMessage
  const canEdit = phase === 'ready' && !!fileLink && !diskMessage && !candidate && supportsFileLink()
  const current = useRef({canEdit, doc, fileLink, base})
  current.current = {canEdit, doc, fileLink, base}

  async function load() {
    setPhase('loading')
    setMessage('')
    setDoc(null)
    setFileLink(null)
    setDiskMessage('')
    setFiles(false)
    setCandidate(null)
    setAcknowledgedRescue(null)
    setNeedsRescue(false)
    try {
      const raw = await readCopy()
      setBase(raw)
      setPreservedCount(await countPreservedCopies().catch(() => -1))
      setNeedsRescue(raw !== null && !await hasVerifiedFile(raw))
      try {
        setDoc(raw === null ? null : parseDocument(raw))
        setPhase('ready')
      } catch (error) {
        if (error instanceof MigrationSizeError || error instanceof JsonInputError) setMessage(error.message)
        setPhase('damaged')
      }
    } catch { setPhase('blocked') }
  }

  useEffect(() => { void load() }, [])
  useEffect(() => {
    if (!editor && !dirty && phase !== 'saving') return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [editor, dirty, phase])

  function browserConflict(error: unknown, detail: string) {
    setMessage((error instanceof Error ? error.message : 'The recovery copy could not be verified.') + ' ' + detail + ' Download recovery JSON before reopening.')
    setFiles(false)
    setPhase('stale')
    window.scrollTo(0, 0)
  }

  async function finishDisk(expected: string, operation: () => Promise<FileLink>): Promise<boolean> {
    let verified = false
    try {
      const link = await operation()
      verified = true
      await assertCurrentCopy(expected)
      await recordVerifiedFile(expected, link.baseline)
      setNeedsRescue(false)
      setFileLink(link)
      setDiskMessage('')
      setPhase('ready')
      return true
    } catch (error) {
      if (error instanceof BrowserCopyError) {
        browserConflict(error, verified ? 'The file write was verified, but this tab is now stale.' : 'No file write was committed for this action.')
        return false
      }
      try { await assertCurrentCopy(expected) }
      catch (checkError) { browserConflict(checkError, 'The file could not be verified.'); return false }
      setDiskMessage(verified ? 'The file write was verified, but its recovery receipt could not be confirmed. Editing is paused. Reopen the file and keep a backup.' : 'Changes are kept for emergency recovery, but were not saved or verified in your file. Editing is paused. Retry, download recovery JSON, or save recovery to a new file.')
      setPhase('ready')
      return false
    }
  }

  async function save(next: FilmerraDocument, pendingExport?: string | null) {
    if (operation.current || !current.current.canEdit || !current.current.fileLink) throw new Error('Open a writable JSON file before editing.')
    operation.current = true
    const link = current.current.fileLink
    const expected = current.current.base
    let committed = false
    setPhase('saving')
    setMessage('')
    try {
      // Never accept a mutation into the recovery journal when the file is already
      // disconnected, externally changed, or this tab is stale.
      await Promise.all([verifyLinked(link), assertCurrentCopy(expected)])
      const raw = JSON.stringify(next)
      await writeCopy(raw, expected, false, pendingExport)
      committed = true
      setDoc(next)
      setBase(raw)
      setNeedsRescue(true)
      setFiles(false)
      setEditor(null)
      if (!await finishDisk(raw, () => saveLinked(link, next, () => assertCurrentCopy(raw)))) {
        throw new Error('These changes are retained for recovery, but are not saved to the file. Editing is paused until the file is saved or reconnected.')
      }
    } catch (error) {
      if (!committed) {
        if (error instanceof ConflictError || error instanceof BrowserCopyError) {
          browserConflict(error, 'Your file was not changed by this action.')
        } else if (error instanceof PendingExportError) {
          setPhase('ready')
        } else {
          setDiskMessage('The file or emergency recovery storage is unavailable. Your file was not changed. Editing is paused; reopen the file or download recovery JSON.')
          setPhase('ready')
        }
      }
      throw error
    } finally { operation.current = false }
  }

  async function change(value: Title | string): Promise<boolean> {
    if (!doc || !canEdit || operation.current) return false
    let next: FilmerraDocument
    try {
      next = typeof value === 'string' ? deleteTitle(doc, value) : upsertTitle(doc, value)
      if (new Blob([JSON.stringify(next)]).size > MAX_BYTES) throw new Error('The library exceeds 10 MiB. Shorten the entry before saving.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not prepare the change.')
      return false
    }
    try { await save(next); return true }
    // save owns the detailed failure state, including a verified disk write
    // followed by a cross-tab conflict. Do not replace it with generic failure.
    catch { return false }
  }

  async function enrich(session: EnrichmentSession, raw: string, approvals: Approvals, pendingExport: string | null) {
    if (!doc || !canEdit || editor) throw new Error('Open a writable JSON file before applying fills.')
    const next = applyProposal(doc, session, raw, approvals.selected, approvals.tags)
    if (!next) throw new Error('Select at least one fill and approve any new tags it requires.')
    if (new Blob([JSON.stringify(next)]).size > MAX_BYTES) throw new Error('These fills would make the library larger than 10 MiB. Select fewer fills.')
    try { await save(next, pendingExport) }
    catch (error) { throw new Error('Could not save approved fills to the file. Close AI Sync and follow the recovery instructions. ' + (error instanceof Error ? error.message : ''), {cause:error}) }
    return next
  }

  async function preview() {
    if (operation.current || busy || dirty || editor) return
    operation.current = true
    const previousPhase = phase
    setPhase('reading'); setMessage(''); setUnreadable(null)
    try {
      const raw = await readPrevious()
      if (raw === null) { setMessage('There is no previous recovery copy.'); return }
      try { setCandidate({doc:parseDocument(raw), raw, source:'Previous recovery copy'}) }
      catch { setUnreadable(raw); setMessage('The previous recovery copy cannot be opened. Its original bytes are available to download.') }
    } catch { setMessage('Could not read the previous recovery copy. No data was changed.') }
    finally { setPhase(previousPhase); operation.current = false }
  }

  async function openLinked() {
    if (operation.current || busy || ['stale','conflict','failed'].includes(phase) || editor || !supportsFileLink()) return
    operation.current = true
    const previousPhase = phase
    setMessage(''); setPhase('reading')
    try {
      const chosen = await pickOpen()
      if (chosen) setCandidate({doc:chosen.doc, source:chosen.link.handle.name, raw:chosen.link.baseline, link:chosen.link})
    } catch (error) {
      setMessage((error instanceof MigrationSizeError || error instanceof JsonInputError || (error instanceof Error && error.message === 'Invalid or unsupported Filmerra library.')) ? error.message + ' Your recovery copy is unchanged.' : 'Could not open a writable JSON file. Check file permission and use a browser with direct file access.')
    } finally { setPhase(previousPhase); operation.current = false }
  }

  async function acceptLink(next: FilmerraDocument, link: FileLink, raw: string, onRecoveryReplaced?: () => void) {
    await Promise.all([verifyLinked(link), assertCurrentCopy(base)])
    // Reconnecting the unchanged document is not a data edit. Preserve exact
    // legacy recovery bytes and the pending AI export identity without rewriting.
    if (!doc || JSON.stringify(next) !== JSON.stringify(doc)) {
      await replaceCopy(raw, base)
      onRecoveryReplaced?.()
      setBase(raw)
      setNeedsRescue(true)
      setAcknowledgedRescue(null)
      setDoc(next)
      // A successful journal replacement is a state transition even when the
      // following disk check fails. Never leave the old file paired with it.
      setFileLink(null)
      setDiskMessage('The selected file has not been verified. Your recovery copy is retained; reopen the file before editing.')
      setPreservedCount(await countPreservedCopies().catch(() => -1))
    }
    await assertCurrentCopy(doc && JSON.stringify(next) === JSON.stringify(doc) ? base : raw)
    await verifyLinked(link)
    const expected = doc && JSON.stringify(next) === JSON.stringify(doc) ? base : raw
    if (expected !== null) await recordVerifiedFile(expected, link.baseline)
    setNeedsRescue(false)
    setAcknowledgedRescue(null)
    setDoc(next); setFileLink(link); setDiskMessage(''); setMessage(''); setCandidate(null); setFiles(false)
  }

  // Fresh creation and saving a copy are different user intentions. Both
  // share the existing empty-target, exact-baseline and verified-write gates.
  async function createLinkedFile(fresh: boolean, approvedBase?: string | null): Promise<boolean> {
    if (operation.current || busy || (phase !== 'ready' && phase !== 'damaged') || candidate || editor || !supportsFileLink()) return false
    if (fresh && (approvedBase !== base || current.current.base !== base)) {
      setMessage('The recovery copy changed. Review it before creating a new library.')
      return false
    }
    operation.current = true
    const previousPhase = phase
    let validRecovery = previousPhase === 'ready'
    setMessage(''); setPhase('reading')
    try {
      const next = fresh ? createDocument() : doc ?? createDocument()
      // Save recovery / Save as preserves the original raw legacy bytes.
      // Create new file always initializes a separate, empty dataset instead.
      const original = !fresh && doc && base !== null && JSON.stringify(parseDocument(base)) === JSON.stringify(doc) ? base : undefined
      const link = await pickNew(next, () => assertCurrentCopy(base), original)
      if (!link) return false
      // Fresh creation with prior recovery reaches here only after explicit
      // confirmation. acceptLink retains exact previous bytes atomically and
      // never connects editing until both stores are verified.
      await acceptLink(next, link, link.baseline, () => { validRecovery = true })
      validRecovery = true
      return true
    } catch (error) {
      const nonempty = error instanceof Error && error.message.includes('already contains data')
      if (!nonempty) {
        setFileLink(null)
        setNeedsRescue(true)
        setAcknowledgedRescue(null)
        setDiskMessage('File connection could not be verified. Reopen a file before editing; keep recovery until the saved result is checked.')
      }
      setMessage(nonempty ? 'Choose a new empty file; the selected file was not changed.'
        : error instanceof BrowserCopyError || error instanceof ConflictError
          ? 'The recovery copy changed or could not be verified. Editing is paused. Keep recovery and check the chosen file before retrying; it may already contain data.'
          : 'Could not complete a verified file connection. Keep your recovery copy. Check the chosen file before retrying; it may already contain the saved data.')
      return false
    } finally { setPhase(validRecovery ? 'ready' : previousPhase); operation.current = false }
  }

  async function retryDisk() {
    if (operation.current || !doc || !fileLink || base === null || busy || ['stale','conflict','failed'].includes(phase) || editor) return
    operation.current = true
    setPhase('saving')
    try { await finishDisk(base, () => saveLinked(fileLink, doc, () => assertCurrentCopy(base))) }
    finally { operation.current = false }
  }

  async function openCandidate(): Promise<boolean> {
    if (operation.current || !candidate?.link || busy || ['stale','conflict','failed'].includes(phase)) return false
    operation.current = true
    const previousPhase = phase
    let validRecovery = previousPhase === 'ready'
    setPhase('reading'); setMessage('')
    try {
      // Keep the damaged-recovery state (and exact original download) until
      // the selected valid document has actually replaced the journal.
      await acceptLink(candidate.doc, candidate.link, candidate.raw, () => { validRecovery = true })
      validRecovery = true
      return true
    } catch (error) {
      setFileLink(null)
      setNeedsRescue(true)
      setAcknowledgedRescue(null)
      setDiskMessage('File connection could not be verified. Editing is paused; reopen the file or download recovery JSON.')
      setMessage(error instanceof BrowserCopyError || error instanceof ConflictError ? error.message + ' Cancel and reopen. Your recovery bytes are retained.' : 'The selected file changed or cannot be verified. Cancel and reopen it. Your recovery copy is retained.')
      return false
    } finally { setPhase(validRecovery ? 'ready' : previousPhase); operation.current = false }
  }

  return {
    doc, base, phase, busy, dirty, canEdit, candidate, message, files, editor,
    needsRescue, preservedCount, preservedNotice, rescueVisible: needsRescue && acknowledgedRescue !== base && !fileLink,
    acknowledgeRescue() { setAcknowledgedRescue(base) },
    async exportPreserved() {
      setPreservedNotice('')
      try {
        const originals = await readPreservedCopies()
        if (!originals.length) { setPreservedNotice('There are no older preserved copies.'); return }
        downloadJSON(JSON.stringify({format: 'filmerra-preserved-originals-v1', originals}, null, 2), 'filmerra-preserved-originals.json')
      } catch { setPreservedNotice('Preserved copies could not be read. No data was changed. Retry before clearing browser storage.') }
    },
    setEditor(value: Title | 'new' | null) { if (!operation.current && (value === null || canEdit)) setEditor(value) },
    change, enrich, preview,
    fileStatus: phase === 'saving' ? 'Saving…' : ['stale','conflict','failed'].includes(phase) ? 'File disconnected' : fileLink ? (diskMessage ? 'Unsaved changes' : 'Saved to file') : doc ? 'Recovery copy' : 'File disconnected',
    fileName: fileLink?.handle.name ?? 'filmerra-data.json', diskMessage, linked: !!fileLink,
    directSupported: supportsFileLink(), openLinked,
    createLinked: () => createLinkedFile(false),
    createFreshLinked: (approvedBase: string | null) => createLinkedFile(true, approvedBase), retryDisk,
    sample: doc?.datasetId === demo.datasetId,
    dismissFiles() { setFiles(false) },
    downloadPrevious: unreadable === null ? null : () => downloadJSON(unreadable,'filmerra-previous-recovery.json'),
    downloadCandidate() { if (candidate && !candidate.link) downloadJSON(candidate.raw,'filmerra-previous-recovery.json') },
    toggleFiles() { if (!files) window.scrollTo(0, 0); setFiles(!files); setMessage(''); setCandidate(null); setUnreadable(null) },
    cancel() { setCandidate(null); setMessage('') },
    open: openCandidate,
    reload() {
      if (editor || operation.current) return
      if (!dirty || window.confirm('Reopen emergency recovery? Download recovery JSON first to keep this tab’s version. Editing will stay paused until a file is opened.')) void load()
    },
    exportJSON() {
      // Unchanged migrated views must export the exact original recovery bytes.
      const raw = doc && (base === null || JSON.stringify(parseDocument(base)) !== JSON.stringify(doc)) ? JSON.stringify(doc) : base
      if (raw !== null) downloadJSON(raw, fileLink && !dirty ? 'filmerra-data.json' : 'filmerra-recovery.json')
    },
  }
}
export type LibraryState = ReturnType<typeof useLibrary>
