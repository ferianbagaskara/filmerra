import { titleSchema, type Title } from './document'
import { defaults, inWatchlist, selectTitles } from './catalog'

type Series = Extract<Title, { type: 'Series' }>
type Movie = Extract<Title, { type: 'Movie' }>

export function summarize(titles: readonly Title[]) {
  const active = titles.filter(title => title.watchStatus === 'Watching')
  const recent = selectTitles(titles, {...defaults(false), sort: 'added'}, false)
  const completed = titles.filter(title => title.watchStatus === 'Completed').length
  const movies = titles.filter(title => title.type === 'Movie').length
  const watchlist = titles.filter(title => inWatchlist(title, false)).length
  return { total: titles.length, completed, active, recent, movies, series: titles.length - movies, watchlist }
}

export function episodeOptions(title: Series) {
  if (title.watchStatus !== 'Watching') return []
  const last = title.seasonProgress.at(-1)
  if (!last) return [{ season: 1, episode: 1 }]

  const options: { season: number, episode: number }[] = []
  function add(season: number, watched: number, total: number | null) {
    if (Number.isSafeInteger(season) && Number.isSafeInteger(watched + 1) &&
        (total === null || watched < total)) {
      options.push({ season, episode: watched + 1 })
    }
  }
  add(last.seasonNumber, last.episodesWatched, last.episodeCount)
  if (last.episodeCount === null || last.episodesWatched === last.episodeCount) {
    const nextSeason = last.seasonNumber + 1
    const tracked = title.seasonProgress.find(season => season.seasonNumber === nextSeason)
    add(nextSeason, tracked?.episodesWatched ?? 0, tracked?.episodeCount ?? null)
  }
  return options
}

export function logEpisode(title: Series, season: number): Title {
  const choice = episodeOptions(title).find(option => option.season === season)
  if (!choice) throw new Error('Choose an available episode.')
  const previous = title.seasonProgress.find(item => item.seasonNumber === season)
  return titleSchema.parse({
    ...title,
    seasonProgress: [
      ...title.seasonProgress.filter(item => item.seasonNumber !== season),
      {
        seasonNumber: season, episodesWatched: choice.episode,
        episodeCount: previous?.episodeCount ?? null,
      },
    ],
  })
}

export function markWatched(title: Movie): Title {
  if (title.watchStatus !== 'Watching') throw new Error('This movie is no longer active.')
  return titleSchema.parse({
    ...title, watchStatus: 'Completed',
  })
}
