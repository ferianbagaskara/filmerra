import { Files } from './Files'
import { HardDrive, Play } from 'lucide-react'
import type { LibraryState } from '../store/useLibrary'
import type { RefObject } from 'react'

export function ConnectionGate({ library, switching, onResume, headingRef, onTryDemo, demoBlocked, demoError }: {
  library: LibraryState; switching: boolean; onResume: () => void; headingRef: RefObject<HTMLHeadingElement | null>;
  onTryDemo: () => void; demoBlocked: boolean; demoError: boolean
}) {
  const loading = !switching && library.phase === 'loading'
  return <main id="main-content" tabIndex={-1} className="wrap gate-wrap" aria-label={switching ? "Close or switch library" : "Filmerra welcome"}>
    <div className="gate-card">
      <h1 ref={headingRef} tabIndex={-1} >{loading ? "Opening your library" : switching ? "Close or switch library" : "Your movie and series library"}</h1>
      <p className="gate-subtitle" role={loading ? "status" : undefined}>{loading ? "Checking for emergency recovery…" : switching ? "Your file remains unchanged when switching. Keep a backup before opening another library." : "Track movies and series, build your watchlist and record your viewing progress."}</p>
      <div className="gate-body"><Files library={library} switching={switching} onResume={onResume} welcome/></div>
      {!loading && !library.candidate && <section className="gate-demo">
        <button id="try-demo" className="editor-secondary gap-2 w-full" onClick={onTryDemo} disabled={demoBlocked}
          aria-describedby="demo-entry-help"><Play size={16} aria-hidden/>Try demo</button>
        <p id="demo-entry-help" className="gate-demo-help">{demoBlocked
          ? 'Finish saving or recovering your library before trying the demo. Download a backup if needed.'
          : 'Explore the app without changing your own data.'}</p>
        {demoError && <p role="alert" className="mt-2 text-sm">The demo could not be started safely in this browser. Your library is unchanged.</p>}

      </section>}
      <div className="gate-privacy"><HardDrive size={16} aria-hidden/>
        <div className="gate-privacy-copy">
          <p>Your data stays in your JSON file. No account or automatic sync.</p>
          <p>To continue on another device, transfer the latest file or wait for cloud sync to finish. Browser storage is for recovery only. After refresh, reopen your file to edit.</p>
        </div>
      </div>
    </div>
  </main>
}
