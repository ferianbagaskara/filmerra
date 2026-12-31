import { Files } from './Files'
import { HardDrive, Play } from 'lucide-react'
import type { LibraryState } from '../store/useLibrary'
import { useLayoutEffect, useRef, type RefObject } from 'react'

export function ConnectionGate({ library, switching, onResume, headingRef, onTryDemo, demoBlocked, demoError }: {
  library: LibraryState; switching: boolean; onResume: () => void; headingRef: RefObject<HTMLHeadingElement | null>;
  onTryDemo: () => void; demoBlocked: boolean; demoError: boolean
}) {
  const loading = !switching && library.phase === 'loading'
  const rescue = library.rescueVisible && !library.candidate
  const previousRescue = useRef(library.rescueVisible)
  useLayoutEffect(() => {
    if (previousRescue.current !== library.rescueVisible) headingRef.current?.focus()
    previousRescue.current = library.rescueVisible
  }, [library.rescueVisible, headingRef])
  const demo = !loading && !rescue && !library.candidate ? <button id="try-demo" className="gap-2" onClick={onTryDemo} disabled={demoBlocked}
    aria-describedby="demo-entry-help"><Play size={16} aria-hidden/>Try demo</button> : null
  return <main id="main-content" tabIndex={-1} className="wrap gate-wrap" aria-label={switching ? "Close or switch library" : "Filmerra welcome"}>
    <div className="gate-card">
      <h1 ref={headingRef} tabIndex={-1} >{loading ? "Opening your library" : rescue ? "Keep your previous copy" : "Your movie and series library"}</h1>
      <p className="gate-subtitle" role={loading ? "status" : undefined}>{loading ? "Checking for emergency recovery…" : rescue ? "Your original browser data has not been removed or changed." : "Track movies and series, build your watchlist and record your viewing progress."}</p>
      <div className="gate-body"><Files library={library} switching={switching} onResume={onResume} welcome demoAction={demo}/></div>
      {demo && <div className="gate-demo-help">
        <p id="demo-entry-help">{demoBlocked
          ? 'Finish saving your library before trying the demo. Download a backup if needed.'
          : 'Explore the app without changing your own data.'}</p>
        {demoError && <p role="alert" className="mt-2 text-sm">The demo could not be started safely in this browser. Your library is unchanged.</p>}
      </div>}
      {demo && library.base === null && library.directSupported && <p id="file-start-help" className="gate-start-help mt-1">New here? Create new file and choose where to save it. Returning? Open your latest JSON file.</p>}
      <div className="gate-privacy"><HardDrive size={16} aria-hidden/>
        <div className="gate-privacy-copy">
          <p>Your data stays in your JSON file. No account or automatic sync.</p>
          <p>To continue on another device, transfer the latest file or wait for cloud sync to finish.</p>
        </div>
      </div>
    </div>
  </main>
}
