import { useRef, type MouseEventHandler } from 'react'
import { Database, FileDown, FilePlus, FolderOpen, History, RefreshCw, Sparkles, FileUp } from 'lucide-react'
import type { LibraryState } from '../store/useLibrary'

export function Files({library:l, onSync, welcome=false, menu=false}: {library:LibraryState; onSync:MouseEventHandler<HTMLButtonElement>; welcome?:boolean; menu?:boolean}) {
  const input = useRef<HTMLInputElement>(null)
  const {doc, candidate, phase} = l
  if (phase === 'blocked') return <section className="panel" role="alert">
    <h2>Browser storage unavailable</h2>
    <p>Allow storage for Filmerra or close other Filmerra tabs, then retry. No copy has been replaced.</p>
    <button className="primary" onClick={l.reload}>Retry opening</button>
  </section>
  if (l.dirty) return <section className="panel" role="alert">
    <h2>{phase === 'conflict' ? 'Another tab changed this library' : 'Could not save the working copy'}</h2>
    <p>Your unsaved version is in this tab. Export it before leaving or reopening the browser copy.
      {phase === 'failed' && ' Check available browser storage and retry.'}</p>
    <div className="actions">
      <button className="primary" onClick={l.exportJSON}>Export JSON</button>
      {phase === 'failed' && <button onClick={l.retry}>Retry save</button>}
      <button onClick={l.reload}>Reopen browser copy</button>
    </div>
  </section>
  if (phase === 'loading' || phase === 'saving') return null
  if (candidate) return <section className="panel" aria-live="polite">
    <h2>Open {candidate.source}?</h2>
    <p>{candidate.doc.titles.length} titles · Revision {candidate.doc.revision} · ID {candidate.doc.datasetId}</p>
    {(doc || phase === 'damaged') && <p>This replaces the browser copy. Only the most recent replaced copy is kept for recovery.
      Export a backup first.</p>}
    <div className="actions">
      <button className="primary" onClick={l.open}>Open library</button>
      <button onClick={l.cancel}>Cancel</button>
      {(doc || phase === 'damaged') && <button onClick={l.exportJSON}>Export current copy</button>}
    </div>
  </section>
  const chooseImport = () => input.current?.click()
  return <section className={welcome || menu ? 'file-controls' : 'panel'} aria-label={menu ? 'Library file actions' : undefined}>
    {phase === 'damaged' ? <div role="alert">
      <h2>This browser copy can’t be opened</h2>
      <p>It may be damaged or from a newer version. Download the original before replacing it.</p>
      <button className="primary" onClick={l.exportJSON}>Download original</button>
    </div> : !welcome && <h2 className="font-semibold">{doc ? l.fileName : 'Start your library'}</h2>}
    {doc && <p>{l.sample ? 'Example library · ' : ''}{doc.titles.length} titles · Revision {doc.revision}</p>}
    {l.diskMessage && <p role="alert">{l.diskMessage}</p>}
    <input hidden type="file" ref={input} accept=".json,application/json" onChange={event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (file) void l.preview(file)
    }}/>
    {welcome && phase === 'ready' && <div className="actions">
      <button className="primary gap-2" disabled={l.busy} onClick={l.directSupported ? l.openLinked : chooseImport}>
        <FolderOpen size={17} aria-hidden/>Open filmerra-data.json
      </button>
      {l.directSupported && <button className="gap-2" disabled={l.busy} onClick={l.createLinked}><FilePlus size={17} aria-hidden/>Create new file</button>}
      {!l.directSupported && <button className="gap-2" disabled={l.busy} onClick={l.create}>Create library</button>}
      <button className="gap-2" disabled={l.busy} onClick={l.loadExample}><Database size={17} aria-hidden/>Load example library</button>
    </div>}
    {welcome && phase === 'ready' && <div className="flex flex-wrap gap-x-3 mt-2">
      {l.directSupported && <><button className="gate-link" disabled={l.busy} onClick={l.create}>Create library</button>
      <button className="gate-link" disabled={l.busy} onClick={chooseImport}>Import JSON as browser copy</button></>}
      <button className="gate-link gap-1" disabled={l.busy} onClick={() => void l.preview()}><History size={14} aria-hidden/>Recover previous copy</button>
    </div>}
    {menu && <p>{l.fileStatus === 'Saved to disk' ? 'Linked file and browser working copy saved.' :
      l.diskMessage ? 'Browser copy saved; linked file needs attention.' :
      'Browser working copy only. Export JSON for a portable backup.'}</p>}
    {!welcome || phase !== 'ready' ? <div className="actions">
      {doc && <button className="gap-2" onClick={l.exportJSON}><FileDown size={16} aria-hidden/>Export JSON</button>}
      {doc && <button disabled={phase !== 'ready'} onClick={onSync}><Sparkles size={16} aria-hidden/>AI Sync</button>}
      {doc && l.directSupported && <button className="file-group-start" disabled={l.busy} onClick={l.createLinked}><FilePlus size={16} aria-hidden/>Save as new file</button>}
      {l.diskMessage && <button disabled={l.busy} onClick={l.retryDisk}><RefreshCw size={16} aria-hidden/>Retry disk save</button>}
      {l.directSupported && <button disabled={l.busy} onClick={l.openLinked}><FolderOpen size={16} aria-hidden/>Open existing file</button>}
      <button disabled={l.busy} onClick={chooseImport}><FileUp size={16} aria-hidden/>Open JSON</button>
      <button disabled={l.busy} onClick={l.create}><Database size={16} aria-hidden/>Create library</button>
      <button className="file-group-start" disabled={l.busy} onClick={() => void l.preview()}><History size={16} aria-hidden/>Recover previous copy</button>
    </div> : null}
    {welcome && phase === 'ready' && <p className="mt-3 text-xs text-ink-muted">Create library stores changes in this browser. {l.directSupported ? 'Create new file enables direct file saving for this session.' : 'Export JSON to back up or move to another device.'}</p>}
    {menu && l.directSupported && <p>Reopen a file to reconnect direct saving after a reload.</p>}
    {l.message && <p role="alert">{l.message}</p>}
    {l.downloadPrevious && <button onClick={l.downloadPrevious}>Download unreadable previous copy</button>}
  </section>
}
