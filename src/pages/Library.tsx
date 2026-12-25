import type { LibraryState } from '../store/useLibrary'
import type { Title } from '../domain/document'
import { Pencil } from 'lucide-react'
import { useMemo, useRef, useState, type MouseEventHandler } from 'react'
import { defaults, inWatchlist, selectTitles } from '../domain/catalog'
import { CatalogControls } from '../components/CatalogControls'

function summary(title: Title) {
  const details: (string | number | null)[] = [title.type, title.releaseYear]
  if (title.type === 'Series') {
    const last = title.seasonProgress.at(-1)
    if (last) details.push(`S${last.seasonNumber} · ${last.episodesWatched}${last.episodeCount ? ' of ' + last.episodeCount : ''} episodes`)
  } else if (title.runtimeMinutes) details.push(title.runtimeMinutes + ' min')
  return details.filter(Boolean).join(' · ')
}

export function Library({library:l, watchlist=false, onSync}: {
  library:LibraryState; watchlist?: boolean; onSync:MouseEventHandler<HTMLButtonElement>
}) {
  const [filters, setFilters] = useState(() => defaults(watchlist))
  const [error, setError] = useState('')
  const results = useRef<HTMLDivElement>(null)
  const records = l.doc?.titles
  const titles = useMemo(() => selectTitles(records ?? [], filters, watchlist), [records, filters, watchlist])
  if (!records) return null
  if (!records.length) return <section className="panel text-center py-16">
    <h2>No titles yet</h2>
    <p>Use Add title to record your first movie or series.</p>
  </section>
  const disabled = l.phase !== 'ready' || !!l.candidate
  function start(title: Title) {
    setError('')
    try {
      l.change({...title, watchStatus:'Watching'})
      results.current?.focus()
    } catch {
      setError('Unable to change status. Check the size and revision of your library.')
    }
  }
  const labels = ['Title','Category','Watching experience','Status',watchlist ? 'Priority' : 'Rating']
  return <>
    <CatalogControls titles={records} watchlist={watchlist} filters={filters}
      setFilters={setFilters} count={titles.length} onSync={onSync} syncDisabled={disabled}/>
    {error && <p role="alert">{error}</p>}
    <div ref={results} tabIndex={-1} role="region" className="catalog-results"
      aria-label={watchlist ? 'Watchlist results' : 'Library results'}>
    {!titles.length ? <section className="panel text-center py-16">
      <h2>{watchlist && !records.some(t => inWatchlist(t, filters.includeHeld))
        ? 'Your watchlist is empty' : 'No matching titles'}</h2>
      {watchlist && !filters.includeHeld && <p>Select Include On Hold to see paused titles too.</p>}
    </section> : <div className="records">
    <table>
      <caption className="sr-only">{watchlist ? 'Watchlist' : 'Library'} titles</caption>
      <thead><tr>{labels.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{titles.map(t => <tr key={t.id}>
        <th scope="row"><button disabled={disabled}
          aria-describedby={'title-details-' + t.id}
          aria-label={'Edit ' + t.title} onClick={() => l.setEditor(t)}>
          <span>{t.title} <Pencil aria-hidden className="inline align-middle text-ink-muted" size={16}/></span>
        </button><small id={'title-details-' + t.id}>{summary(t)}</small></th>
        {[t.category.join(', '),t.watchingExperience.join(', '),t.watchStatus,
          watchlist ? t.watchPriority : t.myRating].map((value,i) =>
          <td key={labels[i+1]}><span aria-hidden className="md:hidden">{labels[i+1]}</span>
            <div>{value || '—'}
              {watchlist && i === 2 && <button className="start-title" disabled={disabled}
                onClick={() => start(t)}
                aria-label={(t.watchStatus === 'On Hold' ? 'Resume ' : 'Start watching ') + t.title}>
                {t.watchStatus === 'On Hold' ? 'Resume' : 'Start watching'}
              </button>}
            </div>
          </td>)}
      </tr>)}</tbody>
    </table>
  </div>}
  </div>
  </>
}
