import { describe, expect, it } from 'vitest'
import fixture from '../example-filmerra-data.json'
import { documentSchema } from '../src/domain/document'
import { episodeOptions, logEpisode, markWatched, summarize } from '../src/domain/overview'

const [movie, series] = documentSchema.parse(fixture).titles
if (movie?.type !== 'Movie' || series?.type !== 'Series') throw new Error('Unexpected fixture')
const [firstSeason, secondSeason] = series.seasonProgress
if (!firstSeason || !secondSeason) throw new Error('Unexpected fixture seasons')

describe('Overview', () => {
  it('counts status and default Watchlist without treating On Hold as Not Started', () => {
    expect(summarize([movie,series,{...movie,watchStatus:'Not Started'},{...movie,watchStatus:'On Hold'}]))
      .toMatchObject({total:4,completed:1,active:[series],movies:3,series:1,watchlist:1})
    expect(summarize([])).toMatchObject({total:0,completed:0,watchlist:0,active:[],recent:[]})
  })
  it('uses real creation instants with fractional precision, not updatedAt', () => {
    const older={...movie,createdAt:'2026-01-01T00:00:00Z',updatedAt:'2030-01-01T00:00:00Z'}
    const newer={...series,createdAt:'2026-01-01T00:00:00.0001Z'}
    const tied={...older,id:'00000000-0000-4000-8000-00000000000c'}
    expect(summarize([tied,older,newer]).recent).toEqual([newer,older,tied])
  })
  it('increments exactly one episode and retains prior season records and archived data', () => {
    const historical={...series,legacy:{seasonRuntimes:[{seasonNumber:1,typicalEpisodeMinutes:44}]}}
    expect(episodeOptions(historical)).toEqual([{season:2,episode:4},{season:3,episode:1}])
    expect(logEpisode(historical,2)).toEqual({...historical,seasonProgress:[firstSeason,{...secondSeason,episodesWatched:4}]})
    expect(logEpisode(historical,3)).toEqual({...historical,seasonProgress:[...historical.seasonProgress,{seasonNumber:3,episodesWatched:1,episodeCount:null}]})
  })
  it('requires explicit available episode and does not complete series automatically', () => {
    const atEnd={...series,seasonProgress:[firstSeason]}
    expect(episodeOptions(atEnd)).toEqual([{season:2,episode:1}])
    expect(()=>logEpisode(atEnd,1)).toThrow()
    expect(logEpisode(atEnd,2).watchStatus).toBe('Watching')
    expect(episodeOptions({...series,seasonProgress:[]})).toEqual([{season:1,episode:1}])
    expect(episodeOptions({...series,seasonProgress:[...series.seasonProgress].reverse()})).toEqual([{season:2,episode:4}])
  })
  it('marks an active movie Completed without fabricating dates or rating', () => {
    const active={...movie,watchStatus:'Watching' as const,legacy:{runtimeMinutes:102,lastWatchedOn:'2025-12-30'}}
    expect(markWatched(active)).toEqual({...active,watchStatus:'Completed'})
    expect(()=>markWatched(movie)).toThrow()
  })
})
