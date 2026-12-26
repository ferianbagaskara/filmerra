import { describe, expect, it } from 'vitest'
import fixture from '../example-filmerra-data.json'
import { documentSchema, type Title } from '../src/domain/document'
import { summarizeInsights } from '../src/domain/insights'

const [movie, series] = documentSchema.parse(fixture).titles
if (!movie || !series) throw new Error('Missing synthetic titles')

describe('Insights', () => {
  it('leaves the completion rate undefined for an empty library', () => {
    expect(summarizeInsights([])).toMatchObject({
      completionRate: null, rated: 0, favorites: 0, categories: [], experiences: [],
    })
  })

  it('uses every title in the completion denominator and keeps ratings separate from priorities', () => {
    const records: Title[] = [
      movie, series,
      { ...movie, watchStatus: 'Not Started', myRating: null, watchPriority: 'P1' },
      { ...movie, watchStatus: 'On Hold', myRating: 'D' },
      { ...movie, watchStatus: 'Dropped', myRating: 'B' },
    ]
    expect(summarizeInsights(records)).toMatchObject({
      total: 5, completed: 1, completionRate: 0.2, movies: 4, series: 1,
      statusCounts: { Completed: 1, Watching: 1, 'Not Started': 1, 'On Hold': 1, Dropped: 1 },
      ratingCounts: { S: 0, A: 1, B: 1, C: 0, D: 1 }, rated: 3, favorites: 1,
    })
  })

  it('counts normalized tags once per favorite title and keeps tag families independent', () => {
    const records: Title[] = [
      { ...movie, category: ['Drama', ' drama ', 'Mystery'], watchingExperience: ['Drama'] },
      { ...series, myRating: 'S', category: ['drama'], watchingExperience: ['Quiet'] },
      { ...series, myRating: 'A', category: [], watchingExperience: [] },
      { ...series, myRating: 'B', category: ['Other'], watchingExperience: ['Other'] },
    ]
    const expected = {
      favorites: 3, withCategories: 2, withExperiences: 2,
      categories: [{ label: 'Drama', count: 2 }, { label: 'Mystery', count: 1 }],
      experiences: [{ label: 'Drama', count: 1 }, { label: 'Quiet', count: 1 }],
    }
    expect(summarizeInsights(records)).toMatchObject(expected)
    expect(summarizeInsights([...records].reverse())).toMatchObject(expected)
  })
})

it('counts only Not Started priorities and aggregates only known episode counts', () => {
  if (series.type !== 'Series') throw Error('Expected series fixture')
  const records: Title[]=[
    {...movie,watchStatus:'Not Started',watchPriority:'P1'},
    {...movie,watchStatus:'Not Started',watchPriority:'P5'},
    {...movie,watchStatus:'Not Started',watchPriority:null},
    {...movie,watchStatus:'On Hold',watchPriority:'P1'}, series,
    {...series,seasonProgress:[{seasonNumber:1,episodesWatched:1,episodeCount:4}]},
    {...series,seasonProgress:[]},
  ]
  expect(summarizeInsights(records)).toMatchObject({
    watchlistTotal:3,priorityCounts:{P1:1,P2:0,P3:0,P4:0,P5:1,Unassigned:1},
    seriesProgress:{rate:0.75,knownSeasons:2,unknownSeasons:1,watchedEpisodes:9,totalEpisodes:12,trackedSeries:2},
  })
  expect(summarizeInsights([{...series,seasonProgress:[{seasonNumber:1,episodesWatched:50,episodeCount:null}]}]).seriesProgress)
    .toMatchObject({rate:null,watchedEpisodes:0,totalEpisodes:0,knownSeasons:0,unknownSeasons:1})
})
