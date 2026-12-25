import { describe, expect, it } from 'vitest'
import fixture from '../example-filmerra-data.json'
import { documentSchema } from '../src/domain/document'
import { episodeOptions, localDate, logEpisode, markWatched, summarize } from '../src/domain/overview'

const [movie, series] = documentSchema.parse(fixture).titles
if (movie?.type !== 'Movie' || series?.type !== 'Series') throw new Error('Unexpected fixture')
const [firstSeason, secondSeason] = series.seasonProgress
if (!firstSeason || !secondSeason) throw new Error('Unexpected fixture seasons')

describe('Overview', () => {
  it('counts only completed movies and estimates series time with separate coverage', () => {
    const summary = summarize([
      movie, series,
      { ...movie, runtimeMinutes: null },
      { ...movie, watchStatus: 'Watching', completedOn: null },
    ])
    expect(summary).toMatchObject({
      total: 4, completed: 2, active: [series, expect.objectContaining({ watchStatus: 'Watching' })],
      movies: 3, series: 1, movieMinutes: 102, seriesMinutes: 352,
      coveredMovies: 1, completedMovies: 2, coveredEpisodes: 8, watchedEpisodes: 11,
    })
    expect(summarize([])).toMatchObject({ total: 0, coveredMovies: 0, coveredEpisodes: 0 })
  })

  it('orders dates explicitly recorded even when edit timestamps disagree, breaking ties by ID', () => {
    const older = { ...movie, updatedAt: '2030-01-01T00:00:00Z' }
    const newer = { ...series, lastWatchedOn: '2026-01-02' }
    const tied = { ...older, id: newer.id }
    expect(summarize([tied, older, { ...series, lastWatchedOn: null }, newer]).recent)
      .toEqual([newer, older, tied])
  })

  it('uses the browser calendar date without UTC conversion', () => {
    expect(localDate(new Date(2025, 11, 31, 23, 59))).toBe('2025-12-31')
  })

  it('increments one episode, retaining previous seasons, dates and existing fields', () => {
    expect(episodeOptions(series)).toEqual([{ season: 2, episode: 4 }, { season: 3, episode: 1 }])
    expect(logEpisode(series, 2, '2026-01-02')).toEqual({
      ...series, lastWatchedOn: '2026-01-02',
      seasonProgress: [firstSeason, { ...secondSeason, episodesWatched: 4 }],
    })
    expect(logEpisode(series, 3, '2026-01-03')).toMatchObject({
      seasonProgress: [...series.seasonProgress,
        { seasonNumber: 3, episodesWatched: 1, episodeCount: null, typicalEpisodeMinutes: null }],
    })
  })

  it('requires a valid choice at a season boundary and never completes the series', () => {
    const atEnd = { ...series, seasonProgress: [firstSeason] }
    expect(episodeOptions(atEnd)).toEqual([{ season: 2, episode: 1 }])
    expect(() => logEpisode(atEnd, 1, '2026-01-02')).toThrow()
    expect(() => logEpisode(atEnd, 2, '2026-02-30')).toThrow()
    expect(logEpisode(atEnd, 2, '2026-01-02').watchStatus).toBe('Watching')
    expect(episodeOptions({ ...series, seasonProgress: [] })).toEqual([{ season: 1, episode: 1 }])
    expect(episodeOptions({ ...series, seasonProgress: [...series.seasonProgress].reverse() }))
      .toEqual([{ season: 2, episode: 4 }])
  })

  it('marks an active movie completed with the confirmed date and preserves rating', () => {
    const active = { ...movie, watchStatus: 'Watching' as const, completedOn: null, lastWatchedOn: null }
    expect(markWatched(active, '2026-01-02')).toEqual({
      ...active, watchStatus: 'Completed', completedOn: '2026-01-02', lastWatchedOn: '2026-01-02',
    })
    expect(() => markWatched(movie, '2026-01-02')).toThrow()
    expect(logEpisode({ ...series, lastWatchedOn: '2026-02-01' }, 2, '2026-01-02').lastWatchedOn)
      .toBe('2026-02-01')
  })
})
