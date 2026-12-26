import { Files } from './Files'
import type { LibraryState } from '../store/useLibrary'
import type { MouseEventHandler } from 'react'

export function ConnectionGate({ library, onSync }: {library: LibraryState; onSync: MouseEventHandler<HTMLButtonElement>}) {
  return <main className="wrap gate-wrap" aria-label="Filmerra welcome">
    <div className="gate-card">
      <div className="flex items-center gap-2 font-bold text-base">
        <img width="28" height="28" src={import.meta.env.BASE_URL + 'frame.svg'} alt=""/>Filmerra
      </div>
      <h1 className="mt-5">Your local-first movie and series library</h1>
      <p className="mt-2 text-ink-muted leading-relaxed">Open an existing library, start fresh, or explore with example data. Your records stay on your device.</p>
      {library.phase === 'loading' && <p role="status" className="mt-5 text-ink-muted">Opening your browser copy…</p>}
      <Files library={library} onSync={onSync} welcome/>
      <p className="gate-privacy">No account, no backend, no tracking. Export a JSON backup before moving devices or clearing browser storage.</p>
    </div>
  </main>
}
