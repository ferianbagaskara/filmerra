import { useRef, type MouseEventHandler } from 'react'
import type { LibraryState } from '../store/useLibrary'

export function Files({library:l, onSync}: {library:LibraryState; onSync:MouseEventHandler<HTMLButtonElement>}) {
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
  return <section className="panel">
    {phase === 'damaged' ? <div role="alert">
      <h2>This browser copy can’t be opened</h2>
      <p>It may be damaged or from a newer version. Download the original before replacing it.</p>
      <button className="primary" onClick={l.exportJSON}>Download original</button>
    </div> : <h2>{doc ? 'Library files' : 'Start your library'}</h2>}
    {doc && <p>{doc.titles.length} titles · Revision {doc.revision} · ID {doc.datasetId}</p>}
    <p>Changes save in this browser only. Export JSON for a backup before clearing browser data.
      Opened files stay unchanged.</p>
    <input hidden type="file" ref={input} accept=".json,application/json" onChange={event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (file) void l.preview(file)
    }}/>
    <div className="actions">
      {doc && <button className="primary" onClick={l.exportJSON}>Export JSON</button>}
      {doc && <button disabled={phase !== 'ready'} onClick={onSync}>AI Sync</button>}
      <button className={doc ? '' : 'primary'} disabled={l.busy} onClick={l.create}>Create library</button>
      <button disabled={l.busy} onClick={() => input.current?.click()}>Open JSON</button>
      <button disabled={l.busy} onClick={() => void l.preview()}>Recover previous copy</button>
    </div>
    {l.message && <p role="alert">{l.message}</p>}
    {l.downloadPrevious && <button onClick={l.downloadPrevious}>Download unreadable previous copy</button>}
  </section>
}
