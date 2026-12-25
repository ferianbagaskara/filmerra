import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { Moon, Sun, Plus } from 'lucide-react'
import { useLibrary } from '../store/useLibrary'
import { Library } from '../pages/Library'
import { Overview } from '../pages/Overview'
import { Insights } from '../pages/Insights'
import { Files } from './Files'
import { TitleEditor } from './TitleEditor'
import { readTheme, saveTheme } from '../lib/startup/theme'
import { currentView, views } from '../pages/views'
import { createEnrichment, type EnrichmentSession } from '../enrichment/proposal'
import { EnrichmentDialog } from './EnrichmentDialog'
import type { FilmerraDocument } from '../domain/document'

export function AppShell() {
  const library = useLibrary()
  const {doc, phase, editor} = library
  const [enrichment, setEnrichment] = useState<EnrichmentSession | null>(null)
  const [syncOpen, setSyncOpen] = useState(false)
  const [receipt, setReceipt] = useState<{doc: FilmerraDocument; count: number} | null>(null)
  const syncTrigger = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [view, setView] = useState(() => currentView(location.hash))
  const catalog = view.name === 'Library' || view.name === 'Watchlist'
  const [theme, setTheme] = useState(() =>
    readTheme(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  const [saved, setSaved] = useState(true)
  const next = theme === 'light' ? 'dark' : 'light'
  const Icon = next === 'dark' ? Moon : Sun

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    const navigate = () => setView(currentView(location.hash))
    window.addEventListener('hashchange', navigate)
    navigate()
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => { document.title = view.name + ' · Filmerra' }, [view])

  function openSync(event: MouseEvent<HTMLButtonElement>) {
    if (!doc || phase !== 'ready' || library.candidate || editor) return
    syncTrigger.current = event.currentTarget
    setEnrichment(current => current ?? createEnrichment(doc))
    setReceipt(null)
    setSyncOpen(true)
  }

  return <>
    <header className="sticky top-0 z-10 border-b border-hairline bg-surface">
      <div className="wrap grid grid-cols-[1fr_auto] items-center md:grid-cols-[1fr_auto_1fr] h-16">
        <div className="flex items-center gap-2 text-base font-bold">
          <img width="24" height="24" src={import.meta.env.BASE_URL + 'frame.svg'} alt="" />Filmerra
        </div>
        <nav aria-label="Main">
          {views.map(({name, icon: Tab}) =>
            <a key={name} href={'#' + name.toLowerCase()} aria-current={view.name === name ? 'page' : undefined}>
              <Tab className="md:hidden" size={19} aria-hidden />{name}
            </a>)}
        </nav>
        <div className="flex justify-self-end items-center gap-1">
        {(doc || (!catalog && phase === 'ready')) && <button disabled={library.busy || library.dirty || !!library.candidate}
          onClick={() => { if (!doc) location.hash = 'library'; else library.toggleFiles() }}
          aria-expanded={library.files}>Files</button>}
        <button aria-label={'Switch to ' + next + ' mode'}
          onClick={() => { setTheme(next); setSaved(saveTheme(next)) }}>
          <Icon size={19} aria-hidden />
        </button>
        {doc && <button className="primary gap-1" aria-label="Add title"
          disabled={phase !== 'ready' || !!library.candidate}
          onClick={() => library.setEditor('new')}><Plus size={17} aria-hidden/>
          <span className="hidden lg:inline">Add title</span></button>}
        </div>
      </div>
    </header>
    <main className="wrap">
      {!saved && <p role="status">Theme changed for this page only. Browser storage is unavailable.</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 ref={heading} tabIndex={-1} aria-live="polite">{view.name}</h1>
        <span className="text-xs font-medium" aria-live="polite">{library.dirty ? 'Unsaved changes' :
          phase === 'saving' ? 'Saving…' : phase === 'loading' ? 'Opening…' :
          phase === 'reading' ? 'Reading…' : doc ? 'Working copy saved' : ''}</span>
      </div>
      {phase === 'ready' && receipt && receipt.doc === doc && <p role="status">
        {receipt.count} approved {receipt.count === 1 ? 'fill' : 'fills'} saved to the browser working copy.
      </p>}
      {(library.files || library.dirty || library.candidate || phase === 'blocked' || phase === 'damaged' ||
        (!doc && catalog)) && <Files library={library} onSync={openSync}/>}
      {catalog ? <Library key={view.name + doc?.datasetId} library={library}
        watchlist={view.name === 'Watchlist'} onSync={openSync}/> :
      view.name === 'Overview' ? <Overview key={doc?.datasetId} library={library}/> :
      (doc || phase === 'ready') && <Insights titles={doc?.titles}/>}
    </main>
    {editor && doc && <TitleEditor doc={doc} title={editor === 'new' ? undefined : editor}
      onClose={() => library.setEditor(null)} onSave={library.change} onDelete={library.change}/>}
    {syncOpen && doc && enrichment && <EnrichmentDialog doc={doc} session={enrichment}
      onClose={() => setSyncOpen(false)} onRefresh={() => setEnrichment(createEnrichment(doc))}
      restoreFocus={() => {
        const trigger = syncTrigger.current
        if (trigger?.isConnected && !trigger.disabled) trigger.focus()
        else heading.current?.focus()
      }}
      onApply={(raw, approvals, count) => {
        const next = library.enrich(enrichment, raw, approvals)
        setReceipt({doc: next, count})
        setSyncOpen(false)
      }}/>}
  </>
}
