import { Files } from './Files'
import { Play } from 'lucide-react'
import type { LibraryState } from '../store/useLibrary'
import type { RefObject } from 'react'

export function ConnectionGate({ library, switching, onResume, headingRef, onTryDemo, demoBlocked, demoError }: {
  library: LibraryState; switching: boolean; onResume: () => void; headingRef: RefObject<HTMLHeadingElement | null>;
  onTryDemo: () => void; demoBlocked: boolean; demoError: boolean
}) {
  const loading = !switching && library.phase === 'loading'
  return <main className="wrap gate-wrap" aria-label={switching ? "Close or switch library" : "Filmerra welcome"}>
    <div className="gate-card">
      <h1 ref={headingRef} tabIndex={-1} >{loading ? "Opening your library" : switching ? "Close or switch library" : "Your movie and series library"}</h1>
      <p className="mt-2 text-ink-muted leading-relaxed" role={loading ? "status" : undefined}>{loading ? "Checking for emergency recovery…" : switching ? "Your file remains unchanged when switching. Keep a backup before opening another library." : "Track what you watch, plan to watch and enjoy. Your library stays on your device."}</p>
      <Files library={library} switching={switching} onResume={onResume} welcome/>
      {!loading && !library.candidate && <section className="gate-demo">
        <button id="try-demo" className="editor-secondary gap-2 w-full" onClick={onTryDemo} disabled={demoBlocked}
          aria-describedby="demo-entry-help"><Play size={16} aria-hidden/>Try demo</button>
        <p id="demo-entry-help" className="text-xs text-ink-muted mt-2">{demoBlocked
          ? 'Finish saving or recovering your library before trying the demo. Download a backup if needed.'
          : 'Preview the app without opening, creating or changing your own file.'}</p>
        {demoError && <p role="alert" className="mt-2 text-sm">The demo could not be started safely in this browser. Your library is unchanged.</p>}

      </section>}
      <p className="gate-privacy">No account needed. A local file does not sync itself. On another device, open the latest transferred JSON or the same cloud-synced file after your sync service finishes.</p>
    </div>
  </main>
}
