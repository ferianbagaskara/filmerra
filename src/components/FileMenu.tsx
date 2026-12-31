import type { MouseEventHandler } from 'react'
import { FileDown, FolderOutput, Sparkles } from 'lucide-react'
import type { LibraryState } from '../store/useLibrary'

export function FileMenu({ library, onSync, onSwitch, syncPending }: {
  library: LibraryState
  onSync: MouseEventHandler<HTMLButtonElement>
  onSwitch: () => void
  syncPending: boolean
}) {
  const tone = library.diskMessage ? 'warning' : library.fileStatus === 'Saved to file' ? 'saved' : 'local'
  const detail = library.diskMessage ? 'File save not confirmed. Recovery is available.' :
    library.fileStatus === 'Saved to file' ? 'Linked JSON file saved' : 'Open your JSON file to edit.'
  return <section aria-label="Library file actions">
    <h2 className="font-semibold">{library.fileName}</h2>
    <p className="file-menu-detail"><span className="file-dot" data-tone={tone} aria-hidden/>{detail}</p>
    {tone === 'saved' && <p>On another device, open the latest transferred or cloud-synced JSON file. Filmerra does not sync devices.</p>}
    <div className="actions">
      <button onClick={library.exportJSON}><FileDown size={16} aria-hidden/>Download backup JSON</button>
      <button disabled={!library.canEdit || syncPending} onClick={onSync}><Sparkles size={16} aria-hidden/>AI Sync (Prompt &amp; Merge)</button>
      <div className="file-menu-divider" aria-hidden/>
      <button disabled={syncPending} onClick={onSwitch}><FolderOutput size={16} aria-hidden/>Close / Switch file</button>
    </div>
  </section>
}
