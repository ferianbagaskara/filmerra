import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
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
import { views } from '../pages/views'
import { useView } from '../pages/useView'
import { assertPendingEnrichment, openPendingEnrichment, type PendingEnrichment } from '../enrichment/pending'
import { EnrichmentDialog } from './EnrichmentDialog'
import type { FilmerraDocument } from '../domain/document'

export function AppShell() {
  const library = useLibrary()
  const {doc, phase, editor} = library
  const [enrichment, setEnrichment] = useState<PendingEnrichment | null>(null)
  const [syncOpen, setSyncOpen] = useState(false)
  const [syncBusy, setSyncBusy] = useState(false)
  const [syncError, setSyncError] = useState('')
  const syncOperation = useRef(0)
  const latest = useRef({doc, phase, enrichment, editor, candidate: library.candidate})
  latest.current = {doc, phase, enrichment, editor, candidate: library.candidate}
  const [receipt, setReceipt] = useState<{doc: FilmerraDocument; count: number} | null>(null)
  const syncTrigger = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const {view, navigate} = useView()
  const catalog = view.name === 'Library' || view.name === 'Watchlist'
  const [theme, setTheme] = useState(() =>
    readTheme(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  const [saved, setSaved] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [switching, setSwitching] = useState(false)
  const switchHeading = useRef<HTMLHeadingElement>(null)
  const returnFocus = useRef(false)
  const welcome = switching || (!doc && !library.dirty)
  const recovery = library.dirty || !!library.candidate || phase === 'blocked' || phase === 'damaged'
  const status = phase === 'stale' ? 'Browser conflict' : library.dirty ? 'Unsaved changes' : phase === 'blocked' ? 'Storage unavailable' :
    phase === 'damaged' ? 'Copy unavailable' : phase === 'saving' ? 'Saving…' : phase === 'reading' ? 'Reading…' : library.fileStatus
  const statusTone = library.dirty || phase === 'blocked' || phase === 'damaged' ? 'warning' :
    library.busy ? 'pending' : library.diskMessage ? 'warning' : library.fileStatus === 'Saved to disk' ? 'saved' : 'local'
  const fileMenu = doc && library.files && !recovery
  const fileTrigger = useRef<HTMLButtonElement>(null)
  const fileArea = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => { document.title = welcome ? 'Filmerra' : view.name + ' · Filmerra' }, [view, welcome])
  useEffect(() => {
    if (!fileMenu || syncOpen || editor) return
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !fileArea.current?.contains(event.target)) library.dismissFiles()
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { library.dismissFiles(); fileTrigger.current?.focus() }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [fileMenu, library, syncOpen, editor])

  useLayoutEffect(() => {
    if (switching) switchHeading.current?.focus()
    else if (returnFocus.current) {
      returnFocus.current = false
      if (fileTrigger.current && !fileTrigger.current.disabled) fileTrigger.current.focus()
      else heading.current?.focus()
    }
  }, [switching])

  function startSwitch() {
    if (!doc || phase !== 'ready' || library.candidate || editor) return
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

  function openLibrary() {
    navigate('Library')
    // The empty-state action disappears after navigating. Return keyboard focus
    // to the destination heading instead of leaving it on the document body.
    requestAnimationFrame(() => heading.current?.focus({preventScroll:true}))
  }

  async function prepareSync(fresh = false) {
    if (!doc || phase !== 'ready' || library.candidate || editor || syncBusy) return
    const operation = ++syncOperation.current
    setSyncBusy(true)
    setSyncError('')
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
      if (operation === syncOperation.current) setSyncBusy(false)
    }
  }

  function openSync(event: MouseEvent<HTMLButtonElement>) {
    syncTrigger.current = event.currentTarget
    void prepareSync()
  }

  async function validateSync() {
    if (!doc || !enrichment) throw new Error('Reopen AI Sync to continue.')
    await assertPendingEnrichment(doc, enrichment)
    if (latest.current.doc !== doc || latest.current.enrichment !== enrichment) {
      throw new Error('The library or pending export changed. Reopen AI Sync to continue.')
    }
  }

  return <>
    <header className="app-header">
      <div className={welcome ? "wrap welcome-header" : "wrap shell-grid"}>
        <div className="brand-lockup">
          <img width="24" height="24" src={import.meta.env.BASE_URL + 'frame.svg'} alt="" />Filmerra
        </div>
        {!welcome && <nav aria-label="Main">
          {views.map(({name, icon: Tab}) =>
            <button type="button" key={name} onClick={() => navigate(name)} aria-current={view.name === name ? 'page' : undefined}>
              <Tab className="nav-icon" size={18} strokeWidth={1.75} aria-hidden />{name}
            </button>)}
        </nav>}
        <div className="header-utilities">
        {!welcome && <div className="relative" ref={fileArea}>
          <button ref={fileTrigger} aria-label="Files" aria-describedby="file-status-text" className="file-status" disabled={library.busy || library.dirty || !!library.candidate}
            onClick={() => { setSettingsOpen(false); library.toggleFiles() }} aria-expanded={!!fileMenu}>
            <span className="file-dot" data-tone={statusTone} aria-hidden/><span id="file-status-text" aria-live="polite">{status}</span><ChevronDown className="text-ink-muted shrink-0" size={16} strokeWidth={1.75} aria-hidden/>
          </button>
          {fileMenu && <div className="header-menu file-menu"><FileMenu library={library} onSync={openSync} onSwitch={startSwitch}/></div>}
        </div>}
        <SettingsMenu theme={theme} open={settingsOpen} setOpen={open => {
          if (open) library.dismissFiles()
          setSettingsOpen(open)
        }} choose={(next: Theme) => { setTheme(next); setSaved(saveTheme(next)) }}/>
        {!welcome && doc && <button className="primary add-action" aria-label="Add title"
          disabled={phase !== 'ready' || !!library.candidate}
          onClick={() => library.setEditor('new')}><Plus size={16} strokeWidth={1.75} aria-hidden/>
          <span className="add-label">Add title</span></button>}
        </div>
      </div>
    </header>
    {!saved && welcome && <p role="status" className="wrap">Theme changed for this page only. Browser storage is unavailable.</p>}
    {welcome ? <ConnectionGate library={library} switching={switching} onResume={resumeLibrary} headingRef={switchHeading}/> : <main className="wrap app-content">
      {!saved && <p role="status">Theme changed for this page only. Browser storage is unavailable.</p>}
      <div className="page-heading">
        <h1 ref={heading} tabIndex={-1} aria-live="polite">{view.name}</h1>
        {library.sample && <p className="sample-label">Example library · synthetic records</p>}
      </div>
      {phase === 'ready' && receipt && receipt.doc === doc && <p role="status">
        {receipt.count} approved {receipt.count === 1 ? 'fill' : 'fills'} saved to the browser working copy.
      </p>}
      {library.diskMessage && !recovery && !fileMenu && <section className="panel" role="alert">
        <h2>Disk save needs attention</h2><p>{library.diskMessage}</p>
        <div className="actions"><button className="primary" onClick={library.exportJSON}>Export JSON</button>
          <button disabled={library.busy} onClick={library.retryDisk}>Retry disk save</button></div>
      </section>}
      {recovery && <Files library={library}/>}
      {catalog ? <Library key={view.name + doc?.datasetId} library={library}
        watchlist={view.name === 'Watchlist'} onSync={openSync} onOpenLibrary={openLibrary}/> :
      view.name === 'Overview' ? <Overview key={doc?.datasetId} library={library} onOpenLibrary={openLibrary}/> :
      (doc || phase === 'ready') && <Insights titles={doc?.titles} onOpenLibrary={openLibrary}/>}
    </main>}
    {editor && doc && <TitleEditor doc={doc} title={editor === 'new' ? undefined : editor}
      onClose={() => library.setEditor(null)} onSave={library.change} onDelete={library.change}/>}
    {syncBusy && !syncOpen && <p className="wrap" role="status">Preparing AI Sync…</p>}
    {syncError && !syncOpen && <p className="wrap" role="alert">{syncError}</p>}
    {syncOpen && doc && enrichment && <EnrichmentDialog key={enrichment.session.snapshot.exportId}
      doc={doc} session={enrichment.session} pendingNotice={enrichment.notice} onValidate={validateSync}
      preparing={syncBusy} preparationError={syncError}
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
