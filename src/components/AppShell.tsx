import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import { useLibrary } from '../store/useLibrary'
import { Library } from '../pages/Library'
import { Overview } from '../pages/Overview'
import { Insights } from '../pages/Insights'
import { Files } from './Files'
import { FileMenu } from './FileMenu'
import { ConnectionGate } from './ConnectionGate'
import { SettingsMenu } from './SettingsMenu'
import { TitleEditor } from './TitleEditor'
import { readTheme, saveTheme, type Theme } from '../lib/startup/theme'
import { ShellHeader } from './BrandNavigation'
import { DemoPreview } from './DemoPreview'
import { demoIsActive, setDemoActive } from '../lib/demoPreview'
import { useView } from '../pages/useView'
import type { ViewName } from '../pages/views'
import { assertPendingEnrichment, openPendingEnrichment, type PendingEnrichment } from '../enrichment/pending'
import { EnrichmentDialog } from './EnrichmentDialog'
import type { FilmerraDocument } from '../domain/document'

export function AppShell() {
  const [demo, setDemo] = useState<Theme | null>(() => demoIsActive()
    ? readTheme(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : null)
  // Keep the original live hook/handle and unload guard mounted on a
  // same-tab preview. A fresh demo boot never mounts it or reads IndexedDB.
  const [liveMounted, setLiveMounted] = useState(() => !demoIsActive())
  function enterDemo(theme: Theme) {
    if (!setDemoActive(true)) return false
    setDemo(theme)
    return true
  }
  function exitDemo() {
    if (!setDemoActive(false)) return false
    setLiveMounted(true)
    setDemo(null)
    return true
  }
  return <>
    {liveMounted && <LiveShell previewActive={demo !== null} enterDemo={enterDemo}/>}
    {demo && <DemoPreview initialTheme={demo} onExit={exitDemo}/>}
  </>
}

function LiveShell({ previewActive, enterDemo }: {
  previewActive: boolean; enterDemo: (theme: Theme) => boolean
}) {
  const library = useLibrary()
  const {doc, phase, editor} = library
  const [enrichment, setEnrichment] = useState<PendingEnrichment | null>(null)
  const [syncOpen, setSyncOpen] = useState(false)
  const [syncBusy, setSyncBusy] = useState(false)
  const [syncError, setSyncError] = useState('')
  const syncOperation = useRef(0)
  const syncActivity = useRef(0)
  const [pendingSyncActivity, setPendingSyncActivity] = useState(0)
  const trackSyncActivity = useCallback((delta: 1 | -1) => {
    syncActivity.current += delta
    setPendingSyncActivity(syncActivity.current)
  }, [])
  const latest = useRef({doc, phase, enrichment, editor, candidate: library.candidate})
  latest.current = {doc, phase, enrichment, editor, candidate: library.candidate}
  const [receipt, setReceipt] = useState<{doc: FilmerraDocument; count: number} | null>(null)
  const syncTrigger = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const {view, navigate} = useView(!previewActive)
  const [viewAnnouncement, setViewAnnouncement] = useState('')
  const catalog = view.name === 'Library' || view.name === 'Watchlist'
  const [theme, setTheme] = useState(() =>
    readTheme(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  const [saved, setSaved] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [demoError, setDemoError] = useState(false)
  const wasPreview = useRef(false)
  const switchHeading = useRef<HTMLHeadingElement>(null)
  const returnFocus = useRef(false)
  const welcome = switching || !library.linked
  const previousGate = useRef({ welcome, switching })
  const recovery = !!library.diskMessage || library.dirty || !!library.candidate || phase === 'blocked' || phase === 'damaged'
  const status = phase === 'stale' ? 'File disconnected' : phase === 'saving' ? 'Saving…' : phase === 'reading' ? 'Reading…' :
    library.dirty ? 'Unsaved changes' : phase === 'blocked' ? 'Storage unavailable' : phase === 'damaged' ? 'Copy unavailable' : library.fileStatus
  const statusTone = library.busy ? 'pending' : library.dirty || phase === 'blocked' || phase === 'damaged' ? 'warning' : library.diskMessage ? 'warning' : library.fileStatus === 'Saved to file' ? 'saved' : 'local'
  const fileMenu = doc && library.files && !recovery
  const demoBlocked = phase !== 'ready' || !!library.candidate || !!editor || library.dirty ||
    !!library.diskMessage || syncOpen || syncBusy || pendingSyncActivity > 0 ||
    (doc ? library.base === null : library.base !== null)
  const handleDemo = () => {
    if (demoBlocked || syncActivity.current > 0) return
    setSettingsOpen(false)
    library.dismissFiles()
    setDemoError(!enterDemo(theme))
  }
  const fileTrigger = useRef<HTMLButtonElement>(null)
  const fileArea = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => { if (!previewActive) document.title = welcome ? 'Filmerra' : view.name + ' · Filmerra' }, [view, welcome, previewActive])
  useEffect(() => {
    if (previewActive || !fileMenu || syncBusy || syncOpen || editor) return
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !fileArea.current?.contains(event.target)) library.dismissFiles()
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && event.target instanceof Node && fileArea.current?.contains(event.target)) { library.dismissFiles(); fileTrigger.current?.focus() }
    }
    function focusOutside(event: FocusEvent) {
      if (event.target instanceof Node && !fileArea.current?.contains(event.target)) library.dismissFiles()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', focusOutside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', focusOutside); document.removeEventListener('keydown', escape) }
  }, [fileMenu, library, syncBusy, syncOpen, editor, previewActive])

  useLayoutEffect(() => {
    const previous = previousGate.current
    previousGate.current = {welcome, switching}
    if (previous.welcome && !welcome && !previous.switching && !previewActive) heading.current?.focus({preventScroll:true})
  }, [welcome, switching, previewActive])

  useLayoutEffect(() => {
    if (switching) switchHeading.current?.focus()
    else if (returnFocus.current) {
      returnFocus.current = false
      if (fileTrigger.current && !fileTrigger.current.disabled) fileTrigger.current.focus()
      else heading.current?.focus()
    }
  }, [switching])

  useLayoutEffect(() => {
    if (wasPreview.current && !previewActive) document.getElementById('try-demo')?.focus()
    wasPreview.current = previewActive
  }, [previewActive])

  function startSwitch() {
    if (!doc || !library.canEdit || library.candidate || editor || syncBusy || syncOpen || syncActivity.current > 0) return
    library.dismissFiles()
    setSettingsOpen(false)
    returnFocus.current = true
    setSwitching(true)
    window.scrollTo(0, 0)
  }

  function resumeLibrary() {
    setSwitching(false)
    window.scrollTo(0, 0)
  }

  function selectView(name: ViewName) {
    if (name !== view.name) setViewAnnouncement(name + ' page')
    navigate(name)
  }

  function openWatchlist() {
    navigate('Watchlist')
    requestAnimationFrame(() => heading.current?.focus({preventScroll:true}))
  }

  function openLibrary() {
    navigate('Library')
    // The empty-state action disappears after navigating. Return keyboard focus
    // to the destination heading instead of leaving it on the document body.
    requestAnimationFrame(() => heading.current?.focus({preventScroll:true}))
  }

  async function prepareSync(fresh = false) {
    if (!doc || !library.canEdit || library.candidate || editor || syncBusy || syncActivity.current > 0) return
    const operation = ++syncOperation.current
    setSyncBusy(true)
    setSyncError('')
    trackSyncActivity(1)
    try {
      const next = await openPendingEnrichment(doc, library.base, enrichment, fresh)
      if (operation !== syncOperation.current) return
      if (latest.current.doc !== doc || latest.current.phase !== 'ready' || latest.current.editor || latest.current.candidate) {
        throw new Error('The library changed. Reopen AI Sync to create a fresh export.')
      }
      setEnrichment(next)
      setReceipt(null)
      setSyncOpen(true)
    } catch (error) {
      if (operation === syncOperation.current) setSyncError(error instanceof Error ? error.message : 'Could not prepare AI Sync.')
    } finally {
      trackSyncActivity(-1)
      if (operation === syncOperation.current) setSyncBusy(false)
    }
  }

  function openSync(event: MouseEvent<HTMLButtonElement>) {
    syncTrigger.current = event.currentTarget
    void prepareSync()
  }

  async function validateSync() {
    if (!doc || !library.canEdit || !enrichment) throw new Error('Reopen AI Sync to continue.')
    await assertPendingEnrichment(doc, enrichment)
    if (latest.current.doc !== doc || latest.current.enrichment !== enrichment) {
      throw new Error('The library or pending export changed. Reopen AI Sync to continue.')
    }
  }

  if (previewActive) return null

  return <>
    <ShellHeader navigation={welcome ? undefined : {view: view.name, navigate: selectView}}>
        {!welcome && <div className="relative" ref={fileArea}>
          <button ref={fileTrigger} aria-label={'Files: ' + status} aria-controls="file-actions-panel" className="file-status" disabled={library.busy || library.dirty || !!library.candidate}
            onClick={() => { setSettingsOpen(false); library.toggleFiles() }} aria-expanded={!!fileMenu}>
            <span className="file-dot" data-tone={statusTone} aria-hidden/><span id="file-status-text">{status}</span><ChevronDown className="text-ink-muted shrink-0" size={16} strokeWidth={1.75} aria-hidden/>
          </button>
          <div id="file-actions-panel" className="header-menu file-menu" hidden={!fileMenu}>{fileMenu && <FileMenu library={library} onSync={openSync} onSwitch={startSwitch} syncPending={syncBusy || pendingSyncActivity > 0}/>}</div>
        </div>}
        <SettingsMenu theme={theme} preservedNotice={library.preservedNotice} exportPreserved={library.preservedCount !== 0 ? () => void library.exportPreserved() : undefined} open={settingsOpen} setOpen={open => {
          if (open) library.dismissFiles()
          setSettingsOpen(open)
        }} choose={(next: Theme) => { setTheme(next); setSaved(saveTheme(next)) }}/>
        {!welcome && doc && <button className="primary add-action" aria-label="Add title"
          disabled={!library.canEdit}
          onClick={() => library.setEditor('new')}><Plus size={16} strokeWidth={1.75} aria-hidden/>
          <span className="add-label">Add title</span></button>}
    </ShellHeader>
    <p role="status" aria-atomic="true" className="sr-only">{welcome ? '' : 'File status: ' + status}</p>
    <p role="status" aria-atomic="true" className="sr-only">{welcome ? '' : viewAnnouncement}</p>
    {!saved && welcome && <p role="status" className="wrap">Theme changed for this page only. Browser storage is unavailable.</p>}
    {welcome ? <ConnectionGate library={library} switching={switching} onResume={resumeLibrary} headingRef={switchHeading} onTryDemo={handleDemo} demoBlocked={demoBlocked} demoError={demoError}/> : <main id="main-content" tabIndex={-1} className="wrap app-content">
      {!saved && <p role="status">Theme changed for this page only. Browser storage is unavailable.</p>}
      <div className="page-heading">
        <h1 ref={heading} tabIndex={-1}>{view.name}</h1>
        {library.sample && <p className="sample-label">Example library · synthetic records</p>}
      </div>
      {library.canEdit && receipt && receipt.doc === doc && <p role="status">
        {receipt.count} approved {receipt.count === 1 ? 'fill' : 'fills'} saved to the linked JSON file.
      </p>}
      {recovery && <Files library={library}/>}
      {catalog ? <Library key={view.name + doc?.datasetId} library={library}
        watchlist={view.name === 'Watchlist'} onSync={openSync} onOpenLibrary={openLibrary}/> :
      view.name === 'Overview' ? <Overview key={doc?.datasetId} library={library} onOpenLibrary={openLibrary} onOpenWatchlist={openWatchlist}/> :
      (doc || phase === 'ready') && <Insights titles={doc?.titles} onOpenLibrary={openLibrary}/>}
    </main>}
    {editor && doc && <TitleEditor doc={doc} title={editor === 'new' ? undefined : editor}
      saving={library.busy} saveNotice={library.diskMessage || library.message} savingDisabled={!library.canEdit}
      restoreFocus={() => heading.current?.focus()}
      onClose={() => library.setEditor(null)} onSave={library.change} onDelete={library.change}/>}
    {syncBusy && !syncOpen && <p className="wrap" role="status">Preparing AI Sync…</p>}
    {syncError && !syncOpen && <p className="wrap" role="alert">{syncError}</p>}
    {syncOpen && doc && enrichment && <EnrichmentDialog key={enrichment.session.snapshot.exportId}
      doc={doc} session={enrichment.session} pendingNotice={enrichment.notice} onValidate={validateSync}
      preparing={syncBusy} fileWritable={library.canEdit} preparationError={syncError} onPendingActivityChange={trackSyncActivity}
      onClose={() => { ++syncOperation.current; setSyncBusy(false); setSyncOpen(false) }}
      onRefresh={() => prepareSync(true)}
      restoreFocus={() => {
        const trigger = syncTrigger.current
        if (trigger?.isConnected && !trigger.disabled) trigger.focus()
        else heading.current?.focus()
      }}
      onApply={async (raw, approvals, count) => {
        await validateSync()
        const next = await library.enrich(enrichment.session, raw, approvals, enrichment.ticket)
        setReceipt({doc: next, count})
        setSyncOpen(false)
      }}/>}
  </>
}
