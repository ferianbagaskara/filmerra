import { Files } from './Files'
import type { LibraryState } from '../store/useLibrary'
import type { RefObject } from 'react'

export function ConnectionGate({ library, switching, onResume, headingRef }: {
  library: LibraryState; switching: boolean; onResume: () => void; headingRef: RefObject<HTMLHeadingElement | null>
}) {
  const loading = !switching && library.phase === 'loading'
  return <main className="wrap gate-wrap" aria-label={switching ? "Close or switch library" : "Filmerra welcome"}>
    <div className="gate-card">
      <div className="flex items-center gap-2 text-base font-semibold">
        <img width="24" height="24" src={import.meta.env.BASE_URL + 'frame.svg'} alt=""/>Filmerra
      </div>
      <h1 ref={headingRef} tabIndex={-1} className="mt-5">{loading ? "Opening your library" : switching ? "Close or switch library" : "Your local-first movie and series library"}</h1>
      <p className="mt-2 text-ink-muted leading-relaxed" role={loading ? "status" : undefined}>{loading ? "Checking for your saved browser copy…" : switching ? "Your current browser copy is kept. Resume it, or choose another library to open. Export a backup before replacing your library." : "Open an existing library, start fresh, or explore with example data. Your records stay on your device."}</p>
      <Files library={library} switching={switching} onResume={onResume} welcome/>
      <p className="gate-privacy">No account, no backend, no tracking. Export a JSON backup before moving devices or clearing browser storage.</p>
    </div>
  </main>
}
