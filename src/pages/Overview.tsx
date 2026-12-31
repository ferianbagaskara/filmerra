import { useRef, useState } from 'react'
import { episodeOptions, summarize } from '../domain/overview'
import type { Title } from '../domain/document'
import type { LibraryViewState } from './libraryView'
import { ProgressDialog } from '../components/ProgressDialog'

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

export function Overview({ library, onOpenLibrary, onOpenWatchlist }: { library: LibraryViewState; onOpenLibrary: () => void; onOpenWatchlist: () => void }) {
  const [progress, setProgress] = useState<Title | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const continueHeading = useRef<HTMLHeadingElement>(null)
  const { doc, phase, candidate } = library
  const disabled = library.canEdit === false || phase !== 'ready' || !!candidate || !!library.editor || !!library.busy || !!library.dirty

  if (!doc && phase !== 'ready') return null
  if (!doc?.titles.length) return <section className="panel text-center py-16">
    <h2>No viewing activity yet</h2>
    <p>{doc ? 'Add a movie or series to start your viewing log.' : 'Create or open a library to start your viewing log.'}</p>
    {doc && library.setEditor ? <button className="primary mt-6" disabled={disabled} onClick={() => library.setEditor?.('new')}>
      Add your first title
    </button> : <button type="button" className="primary mt-6" onClick={onOpenLibrary}>View library</button>}
  </section>

  const stats = summarize(doc.titles)
  const hasHeld = doc.titles.some(title => title.watchStatus === 'On Hold')
  const metrics = [
    ['Total titles', stats.total],
    ['Completed', stats.completed],
    ['Watching', stats.active.length],
    ['Watchlist', stats.watchlist],
  ] as const

  return <>
    <section className="overview-summary" aria-label="Viewing summary">
      <dl className="overview-metrics">
        {metrics.map(([label, value], index) => <div className="metric-card" key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
          {index === 0 && <dd className="metric-detail">{stats.movies} movies · {stats.series} series</dd>}
          {index === 1 && <dd className="metric-detail">
            <meter data-status="Completed" min={0} max={stats.total} value={stats.completed} aria-label="Completion progress"/>
            {stats.completed} of {stats.total} titles
          </dd>}
          {index === 2 && <dd className="metric-detail">{stats.active.length === 1 ? 'Title' : 'Titles'} in progress</dd>}
          {index === 3 && <dd className="metric-detail">Not Started only</dd>}
        </div>)}
      </dl>
    </section>

    <section className="panel" aria-labelledby="continue-heading">
      <h2 id="continue-heading" ref={continueHeading} tabIndex={-1} className="section-heading"><span className="semantic-dot" data-status="Watching" aria-hidden/>Continue watching</h2>
      {stats.active.length === 0 ? <div>
        <p>{stats.watchlist > 0 ? 'Nothing in progress. Start a title from your Watchlist.' :
          hasHeld ? 'Nothing in progress. Open Watchlist and include on-hold titles to resume one.' :
          'Nothing in progress. Mark an existing title as Watching in Library.'}</p>
        {stats.watchlist > 0 || hasHeld ? <button className="editor-secondary mt-3" onClick={onOpenWatchlist}>View watchlist</button> :
          <button className="editor-secondary mt-3" onClick={onOpenLibrary}>View library</button>}
      </div> : <ul className="continue-list">
        {stats.active.map(title => {
          const season = title.type === 'Series' ? title.seasonProgress.at(-1) : undefined
          const action = title.type === 'Movie' ? 'Mark watched' : 'Log episode'
          const meta = season
            ? 'Season ' + season.seasonNumber + ' · ' + season.episodesWatched +
              (season.episodeCount !== null ? ' of ' + season.episodeCount : '') + ' ' +
              ((season.episodeCount ?? season.episodesWatched) === 1 ? 'episode' : 'episodes') + ' watched'
            : title.type === 'Series' ? 'No episodes logged' : 'Movie' + (title.releaseYear !== null ? ' · ' + title.releaseYear : '')
          const canLog = title.type === 'Movie' || episodeOptions(title).length > 0
          return <li key={title.id} className="continue-card">
            <div className="min-w-0">
              {library.setEditor ? <button aria-label={'Edit ' + title.title + ' ' + meta} className="continue-title"
                disabled={disabled} onClick={() => library.setEditor?.(title)}>
                <span className="continue-name">{title.title}</span>{' '}
                <span className="continue-meta">{meta}</span>
              </button> : <div className="continue-title record-readonly">
                <span className="continue-name">{title.title}</span>{' '}
                <span className="continue-meta">{meta}</span>
              </div>}
              {season?.episodeCount != null && <meter className="episode-meter" aria-label="Season progress"
                min={0} max={season.episodeCount} value={season.episodesWatched}/>}
            </div>
            {!canLog && library.setEditor && <p className="continue-meta">Add another season or adjust recorded progress in the title editor.</p>}
            {canLog && library.change && <div className="continue-footer"><button className="editor-secondary" disabled={disabled} aria-label={action + ' · ' + title.title}
              onClick={event => { trigger.current = event.currentTarget; setProgress(title) }}>{action}</button></div>}
          </li>
        })}
      </ul>}
    </section>

    <div className="overview-lower grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section className="panel" aria-labelledby="recent-heading">
        <h2 id="recent-heading">Recently added</h2>
        {stats.recent.length === 0 ? <p>No titles added yet.</p> : <ol className="overview-list">
          {stats.recent.slice(0, 5).map(title => <li key={title.id}>
            <div className="recent-copy">
              <span className="font-semibold">{title.title}</span>
              <dl className="overview-meta">
                {title.myRating && <div><dt>Rating</dt><dd>{title.myRating}</dd></div>}
                {title.category.length > 0 && <div><dt className="sr-only">Category</dt><dd>{title.category.join(', ')}</dd></div>}
                {title.watchingExperience.length > 0 &&
                  <div><dt className="sr-only">Watching experience</dt><dd>{title.watchingExperience.join(', ')}</dd></div>}
              </dl>
            </div>
            <time className="recent-date" dateTime={title.createdAt}>
              {dateFormat.format(new Date(title.createdAt))}
            </time>
          </li>)}
        </ol>}
      </section>

      <section className="panel" aria-labelledby="breakdown-heading">
        <h2 id="breakdown-heading">Viewing breakdown</h2>
        <dl className="count-breakdown">
          {([['Movies', stats.movies], ['Series', stats.series]] as const).map(([label, count]) =>
            <div key={label}>
              <dt>{label}</dt><dd className="tabular-nums">{count}</dd>
              <meter aria-hidden="true" value={count} max={stats.total} />
            </div>)}
        </dl>
      </section>
    </div>

    {progress && library.change && <ProgressDialog title={progress} currentTitle={library.doc?.titles.find(t => t.id === progress.id)}
      disabled={disabled} saveNotice={library.diskMessage || library.message} onSave={library.change}
      onClose={() => setProgress(null)} restoreFocus={() => {
        if (trigger.current?.isConnected && !trigger.current.disabled) trigger.current.focus()
        else continueHeading.current?.focus()
      }} />}
  </>
}
