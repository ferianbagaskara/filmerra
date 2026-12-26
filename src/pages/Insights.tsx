import { useMemo } from 'react'
import { statuses, tiers, type Title } from '../domain/document'
import { summarizeInsights } from '../domain/insights'

const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 })
const number = new Intl.NumberFormat()

function CountBars({ rows, max, semantic }: {
  rows: readonly { label: string, count: number }[]
  max: number
  semantic?: 'status' | 'rating'
}) {
  return <dl className="count-breakdown">
    {rows.map(({ label, count }) => <div key={label}>
      <dt>{label}</dt>
      <dd>{number.format(count)}</dd>
      <meter aria-hidden="true" value={count} max={max}
        data-status={semantic === 'status' ? label : undefined} data-tier={semantic === 'rating' ? label : undefined}/>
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

export function Insights({ titles }: { titles: readonly Title[] | undefined }) {
  const stats = useMemo(() => summarizeInsights(titles ?? []), [titles])
  if (stats.completionRate === null) return <section className="panel text-center py-16">
    <h2>No titles to summarize</h2>
    <p>{titles ? 'Add titles in Library to see your viewing patterns.' : 'Create or open a library to see your viewing patterns.'}</p>
    <a href="#library" className="primary mt-6">View library</a>
  </section>

  return <>
    <div className="grid gap-x-5 md:grid-cols-2">
      <section className="panel" aria-labelledby="insights-status">
        <h2 id="insights-status">Completion and status</h2>
        <p><strong className="insight-rate">{percent.format(stats.completionRate)}</strong> complete ·{' '}
          {stats.completed} of {stats.total} library titles</p>
        <CountBars rows={statuses.map(label => ({ label, count: stats.statusCounts[label] }))} max={stats.total} semantic="status" />
      </section>
      <section className="panel" aria-labelledby="insights-media">
        <h2 id="insights-media">Media types</h2>
        <CountBars rows={[{ label: 'Movies', count: stats.movies }, { label: 'Series', count: stats.series }]}
          max={stats.total} />
      </section>
      <section className="panel" aria-labelledby="insights-time">
        <h2 id="insights-time">Known viewing time</h2>
        <dl className="count-breakdown">
          <div>
            <dt>Movies</dt>
            <dd>{stats.coveredMovies > 0 ? number.format(stats.movieMinutes) + ' min' : 'No recorded runtime'}</dd>
          </div>
          <div>
            <dt>Series estimate</dt>
            <dd>{stats.coveredEpisodes > 0 ? number.format(stats.seriesMinutes) + ' min' : 'No recorded runtime'}</dd>
          </div>
        </dl>
        <p className="text-xs">Runtime coverage · {stats.coveredMovies} of {stats.completedMovies} completed movies ·{' '}
          {stats.coveredEpisodes} of {stats.watchedEpisodes} watched episodes</p>
      </section>
      <section className="panel" aria-labelledby="insights-ratings">
        <h2 id="insights-ratings">Personal ratings</h2>
        <p>{stats.rated} of {stats.total} titles rated</p>
        {stats.rated === 0 ? <p>No personal ratings recorded.</p> :
          <CountBars rows={tiers.map(label => ({ label, count: stats.ratingCounts[label] }))} max={stats.rated} semantic="rating" />}
      </section>
    </div>
    <section className="panel" aria-labelledby="insights-taste">
      <h2 id="insights-taste">Taste profile</h2>
      {stats.favorites === 0 ? <p>No titles rated S or A yet.</p> : <>
        <p>{stats.favorites} {stats.favorites === 1 ? 'title' : 'titles'} rated S or A.
          Each list shows up to five tags. A title can count toward multiple tags.</p>
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <TasteGroup label="Top categories" tags={stats.categories} covered={stats.withCategories} sample={stats.favorites} />
          <TasteGroup label="Top watching experiences" tags={stats.experiences} covered={stats.withExperiences}
            sample={stats.favorites} />
        </div>
      </>}
    </section>
  </>
}
