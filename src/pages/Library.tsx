import type { LibraryViewState } from './libraryView'
import type { Title } from '../domain/document'
import { Pencil, Plus } from 'lucide-react'
import { useMemo, useRef, useState, type MouseEventHandler } from 'react'
import { defaults, inWatchlist, selectTitles } from '../domain/catalog'
import { CatalogControls } from '../components/CatalogControls'
import { StatusPill, TierBadge, Tags } from '../components/TitleBadges'

function summary(title: Title) {
  const details: (string | number | null)[] = [title.type, title.releaseYear]
  if (title.type === 'Series') {
    const last = title.seasonProgress.at(-1)
    if (last) details.push(`S${last.seasonNumber} · ${last.episodesWatched}${last.episodeCount ? ' of ' + last.episodeCount : ''} episodes`)
  }
  return details.filter(Boolean).join(' · ')
}

export function Library({library:l, watchlist=false, onSync, onOpenLibrary}: {
  library:LibraryViewState; watchlist?: boolean; onSync?:MouseEventHandler<HTMLButtonElement>; onOpenLibrary:()=>void
}) {
  const [filters, setFilters] = useState(() => defaults(watchlist))
  const [error, setError] = useState('')
  const results = useRef<HTMLDivElement>(null)
  const records = l.doc?.titles
  const titles = useMemo(() => selectTitles(records ?? [], filters, watchlist), [records, filters, watchlist])
  if (!records) return null
  const disabled = l.canEdit === false || l.phase !== 'ready' || !!l.candidate
  if (!records.length) return <section className="panel text-center py-16">
    <h2>No titles yet</h2>
    <p>Start with any movie or series you want to track. You only need its title and media type.</p>
    {l.setEditor && <button className="primary mt-5 gap-2" disabled={disabled} onClick={() => l.setEditor?.('new')}>
      <Plus size={16} aria-hidden/>Add your first title
    </button>}
  </section>
  async function start(title: Title) {
    if (!l.change) return
    setError('')
    try {
      if (await l.change({...title, watchStatus:'Watching'})) results.current?.focus()
      else setError('The status was not saved to the file. Reconnect or recover before trying again.')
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
      {watchlist && !records.some(t => inWatchlist(t, filters.includeHeld))
        ? <><p>{filters.includeHeld ? 'Add titles or change a title’s status in Library.' :
          'Select Include On Hold to see paused titles too.'}</p>
          <button type="button" className="editor-secondary mt-4" onClick={onOpenLibrary}>View library</button></>
        : <><p>Adjust your search or filters to find a title.</p>
          <button className="editor-secondary mt-4" onClick={() => {
            setFilters(defaults(watchlist))
            results.current?.focus()
          }}>Reset filters</button></>}
    </section> : <div className="records">
    <table>
      <caption className="sr-only">{watchlist ? 'Watchlist' : 'Library'} titles</caption>
      <thead><tr>{labels.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{titles.map(t => <tr key={t.id}>
        <th scope="row">{l.setEditor ? <button className="record-title" disabled={disabled}
          aria-describedby={'title-details-' + t.id}
          aria-label={'Edit ' + t.title} onClick={() => l.setEditor?.(t)}>
          <span className="record-title-name">{t.title} <Pencil aria-hidden className="inline align-middle text-ink-muted" size={16}/></span>
          <small id={'title-details-' + t.id}>{summary(t)}</small>
        </button> : <div className="record-title record-readonly">
          <span className="record-title-name">{t.title}</span>
          <small>{summary(t)}</small>
        </div>}</th>
        <td><span className="cell-label" aria-hidden>Category</span><Tags tags={t.category}/></td>
        <td><span className="cell-label" aria-hidden>Watching experience</span><Tags tags={t.watchingExperience}/></td>
        <td><span className="cell-label" aria-hidden>Status</span><div className="row-status">
          <StatusPill status={t.watchStatus}/>
          {watchlist && l.change && <button className="start-title" disabled={disabled}
            onClick={() => start(t)}
            aria-label={(t.watchStatus === 'On Hold' ? 'Resume ' : 'Start watching ') + t.title}>
            {t.watchStatus === 'On Hold' ? 'Resume' : 'Start watching'}
          </button>}
        </div></td>
        <td><span className="cell-label" aria-hidden>{watchlist ? 'Priority' : 'Rating'}</span>
          <div>{watchlist ? <TierBadge tier={t.watchPriority} priority/> : <TierBadge tier={t.myRating}/>}</div>
        </td>
      </tr>)}</tbody>
    </table>
  </div>}
  </div>
  </>
}
