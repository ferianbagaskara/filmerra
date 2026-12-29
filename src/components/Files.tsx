import { useLayoutEffect, useRef } from 'react'
import { FileDown, FilePlus, FolderOpen, History, RefreshCw } from 'lucide-react'
import type { LibraryState } from '../store/useLibrary'

export function Files({library:l, welcome=false, switching=false, onResume}: {
  library: LibraryState; welcome?: boolean; switching?: boolean; onResume?: () => void
}) {
  const {doc, candidate, phase} = l
  const candidateHeading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => { if (candidate) candidateHeading.current?.focus() }, [candidate])
  if (phase === 'blocked') return <section className="panel" role="alert">
    <h2>Recovery storage unavailable</h2>
    <p>Allow storage for Filmerra or close other Filmerra tabs, then retry. File editing requires a safe emergency recovery journal. No copy has been replaced.</p>
    <button className="primary" onClick={l.reload}>Retry opening</button>
  </section>
  if (['failed','conflict','stale'].includes(phase)) return <section className="panel" role="alert">
    <h2>Recovery needs attention</h2>
    <p>{l.message || 'Your version is retained in this tab. Download recovery JSON before leaving. Editing is paused.'}</p>
    <div className="actions"><button className="primary" onClick={l.exportJSON}>Download recovery JSON</button>
      <button onClick={l.reload}>Reopen recovery</button></div>
  </section>
  if (phase === 'loading' || phase === 'saving') return null
  if (candidate) return <section className="panel" aria-live="polite">
    <h2 ref={candidateHeading} tabIndex={-1}>{candidate.link ? 'Open ' + candidate.source + '?' : 'Previous recovery copy'}</h2>
    <p>{candidate.doc.titles.length} titles · Revision {candidate.doc.revision} · ID {candidate.doc.datasetId}</p>
    {candidate.link ? <>
      {(doc || phase === 'damaged') && <p>Opening different content replaces the active recovery copy. Only the most recent replaced copy is retained. Download recovery JSON first if needed.</p>}
      {doc && candidate.doc.datasetId === doc.datasetId && candidate.doc.revision < doc.revision && <p role="alert"><strong>Older revision.</strong> Revision {candidate.doc.revision} is older than recovery revision {doc.revision}. Opening it intentionally uses that older file; it does not merge your recovery changes.</p>}
      {doc && candidate.doc.datasetId === doc.datasetId && candidate.doc.revision === doc.revision && JSON.stringify(candidate.doc) !== JSON.stringify(doc) && <p role="alert"><strong>Different content at the same revision.</strong> Download recovery JSON first to keep both versions.</p>}
    </> : <p>Recovery is read-only. Download this original JSON, then open it as a file to edit. The current library remains unchanged.</p>}
    {l.message && <p role="alert">{l.message}</p>}
    <div className="actions">
      {candidate.link ? <button className="primary" disabled={l.busy} onClick={() => void l.open().then(opened => { if (opened && switching) onResume?.() })}>Open library</button> :
        <button className="primary" onClick={l.downloadCandidate}>Download previous recovery JSON</button>}
      <button onClick={l.cancel} disabled={l.busy}>Cancel</button>
      {(doc || phase === 'damaged') && <button onClick={l.exportJSON} disabled={l.busy}>Download recovery JSON</button>}
    </div>
  </section>
  return <section className={welcome ? 'file-controls' : 'panel'} aria-label={switching ? 'Switch library actions' : undefined}>
    {phase === 'damaged' ? <div role="alert">
      <h2>This recovery copy can’t be opened</h2><p>It may be damaged or from a newer version. Download the original before opening another file.</p>
      <button className="primary" onClick={l.exportJSON}>Download original</button>
    </div> : doc && !l.linked ? <div className="mb-3">
      <h2>Recovery copy available</h2><p>{doc.titles.length} titles · Revision {doc.revision}. Open your JSON file to edit. This device’s recovery copy is not a synced file.</p>
      <div className="actions"><button onClick={l.exportJSON}><FileDown size={16} aria-hidden/>Download recovery JSON</button>
      {l.directSupported && <button disabled={l.busy} onClick={l.createLinked}><FilePlus size={16} aria-hidden/>Save recovery to new file</button>}</div>
    </div> : null}
    {l.diskMessage && l.linked && <div role="alert"><h2>File save needs attention</h2><p>{l.diskMessage}</p>
      <div className="actions"><button onClick={l.exportJSON}>Download recovery JSON</button><button disabled={l.busy || !!l.editor} onClick={l.retryDisk}><RefreshCw size={16} aria-hidden/>Retry file save</button>
        {l.directSupported && <button disabled={l.busy || !!l.editor} onClick={l.createLinked}>Save recovery to new file</button>}</div></div>}
    {switching && doc && l.linked && <div className="panel switch-current"><h2>{l.fileName}</h2><p>{l.fileStatus} · {doc.titles.length} titles</p>
      <div className="actions"><button className="primary" disabled={!l.canEdit} onClick={onResume}>Resume current library</button>
        <button onClick={l.exportJSON}>Download backup JSON</button><button disabled={l.busy} onClick={l.createLinked}>Save as new file</button></div></div>}
    {l.directSupported ? <div className="actions">
      <button className="primary gap-2" disabled={l.busy || !!l.editor} onClick={l.openLinked}><FolderOpen size={17} aria-hidden/>Open existing file</button>
      {!doc && <button className="gap-2" disabled={l.busy} onClick={l.createLinked}><FilePlus size={17} aria-hidden/>Create new file</button>}
    </div> : <p role="status" className="mt-3">This browser cannot save directly to a local file. Use a browser with direct file access, such as Chrome or Edge on a computer, to edit. You can still try the read-only demo and download recovery JSON.</p>}
    <button className="gate-link gap-1 mt-2" disabled={l.busy || l.dirty || !!l.editor} onClick={() => void l.preview()}><History size={14} aria-hidden/>Recover previous copy</button>
    {l.message && <p role="alert">{l.message}</p>}
    {l.downloadPrevious && <button onClick={l.downloadPrevious}>Download unreadable previous copy</button>}
    <p className="mt-3 text-xs text-ink-muted">Changes must be saved to your linked JSON file. After refresh, reopen the file to continue editing. Recovery copies are only a safety net.</p>
  </section>
}
