import { useMemo } from 'react'
import { priorities, statuses, tiers, type Title } from '../domain/document'
import { summarizeInsights } from '../domain/insights'

const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 })
const number = new Intl.NumberFormat()

function CountBars({ rows, max, semantic }: {
  rows: readonly { label: string, count: number }[]
  max: number
  semantic?: 'status' | 'rating' | 'priority'
}) {
  return <dl className="count-breakdown">
    {rows.map(({ label, count }) => <div key={label}>
      <dt>{label}</dt>
      <dd>{number.format(count)}</dd>
      <meter aria-hidden="true" value={count} max={max}
        data-status={semantic === 'status' ? label : undefined} data-tier={semantic === 'rating' ? label : undefined}
        data-priority={semantic === 'priority' && label !== 'Unassigned' ? label : undefined}/>
    </div>)}
  </dl>
}

function TasteGroup({ label, tags, covered, sample }: {
  label: string
  tags: readonly { label: string, count: number }[]
  covered: number
  sample: number
}) {
  return <div>
    <h3 className="text-sm font-semibold">{label}</h3>
    {tags.length === 0 ? <p>No tags recorded for these titles.</p> : <>
      <p>{covered} of {sample} titles tagged</p>
      <CountBars rows={tags} max={sample} />
    </>}
  </div>
}

export function Insights({ titles, onOpenLibrary }: { titles: readonly Title[] | undefined; onOpenLibrary: () => void }) {
  const stats = useMemo(() => summarizeInsights(titles ?? []), [titles])
  if (stats.completionRate === null) return <section className="panel text-center py-16">
    <h2>No titles to summarize</h2>
    <p>{titles ? 'Add titles in Library to see your viewing patterns.' : 'Create or open a library to see your viewing patterns.'}</p>
    <button type="button" className="primary mt-6" onClick={onOpenLibrary}>View library</button>
  </section>

  return <>
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <section className="panel" aria-labelledby="insights-status">
        <h2 id="insights-status">Completion and status</h2>
        <p><strong className="insight-rate">{percent.format(stats.completionRate)}</strong> complete ·{' '}
          {stats.completed} of {stats.total} library titles</p>
        <CountBars rows={statuses.map(label => ({ label, count: stats.statusCounts[label] }))} max={stats.total} semantic="status" />
      </section>
      <section className="panel" aria-labelledby="insights-media">
        <h2 id="insights-media">Media types</h2>
        <p>{stats.total} {stats.total === 1 ? 'title' : 'titles'} in your library</p>
        <CountBars rows={[{ label: 'Movies', count: stats.movies }, { label: 'Series', count: stats.series }]}
          max={stats.total} />
      </section>
      <section className="panel" aria-labelledby="insights-ratings">
        <h2 id="insights-ratings">Personal ratings</h2>
        <p>{stats.rated} of {stats.total} titles rated</p>
        {stats.rated === 0 ? <p>No personal ratings recorded. Rate a title from S (best) to D (lowest) in Library.</p> :
          <CountBars rows={tiers.map(label => ({ label, count: stats.ratingCounts[label] }))} max={stats.rated} semantic="rating" />}
      </section>
    </div>
    <div className="grid gap-4 md:grid-cols-2">
      <section className="panel" aria-labelledby="insights-priority">
        <h2 id="insights-priority">Watchlist priorities</h2>
        <p>{stats.watchlistTotal} not started {stats.watchlistTotal === 1 ? 'title' : 'titles'} · P1 is highest</p>
        {stats.watchlistTotal === 0 ? <p>No titles marked Not Started. Add titles or change their status in Library.</p> :
          <CountBars rows={[...priorities, 'Unassigned' as const].map(label => ({label, count: stats.priorityCounts[label]}))}
            max={stats.watchlistTotal} semantic="priority" />}
      </section>
      <section className="panel" aria-labelledby="insights-series">
        <h2 id="insights-series">Series progress</h2>
        {stats.seriesProgress.rate === null ? <p>No tracked seasons with a known episode count. Enter a season total when you know it.</p> : <>
          <p className="series-progress-summary"><strong className="insight-rate">{percent.format(stats.seriesProgress.rate)}</strong> of known episodes watched</p>
          <p className="series-progress-coverage"><strong>{stats.seriesProgress.knownSeasons} of {stats.seriesProgress.knownSeasons + stats.seriesProgress.unknownSeasons} tracked seasons have episode totals.</strong>{' '}
            {stats.seriesProgress.unknownSeasons > 0 ? 'Partial coverage, not whole-series completion.' : 'This measures recorded episodes, not whole-series completion.'}</p>
          <p>{number.format(stats.seriesProgress.watchedEpisodes)} of {number.format(stats.seriesProgress.totalEpisodes)} known episodes watched</p>
          <CountBars rows={[{label: 'Watched', count: stats.seriesProgress.watchedEpisodes},
            {label: 'Remaining', count: stats.seriesProgress.totalEpisodes - stats.seriesProgress.watchedEpisodes}]}
            max={stats.seriesProgress.totalEpisodes}/>
        </>}
        <p>{stats.seriesProgress.rate === null && <>{stats.seriesProgress.knownSeasons} of {stats.seriesProgress.knownSeasons + stats.seriesProgress.unknownSeasons} tracked seasons have episode totals. </>}Seasons without a known count are excluded from the episode total.</p>
        <p>{stats.seriesProgress.trackedSeries} of {stats.series} series have season records.</p>
      </section>
    </div>
    <section className="panel" aria-labelledby="insights-taste">
      <h2 id="insights-taste">Taste profile</h2>
      {stats.favorites === 0 ? <p>No favorites yet. Rate titles S or A to see your most enjoyed categories and watching experiences.</p> : <>
        <p>{stats.favorites} {stats.favorites === 1 ? 'title' : 'titles'} rated S or A.
          Each list shows up to five tags. A title can count toward multiple tags.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <TasteGroup label="Top categories" tags={stats.categories} covered={stats.withCategories} sample={stats.favorites} />
          <TasteGroup label="Top watching experiences" tags={stats.experiences} covered={stats.withExperiences}
            sample={stats.favorites} />
        </div>
      </>}
    </section>
  </>
}
