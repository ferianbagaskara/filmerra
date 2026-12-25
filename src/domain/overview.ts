import { z } from 'zod'
import { titleSchema, type Title } from './document'

type Series = Extract<Title, { type: 'Series' }>
type Movie = Extract<Title, { type: 'Movie' }>

export function summarize(titles: readonly Title[]) {
  const active: Title[] = []
  const recent: (Title & { lastWatchedOn: string })[] = []
  let completed = 0
  let movies = 0
  let completedMovies = 0
  let coveredMovies = 0
  let movieMinutes = 0
  let watchedEpisodes = 0
  let coveredEpisodes = 0
  let seriesMinutes = 0

  for (const title of titles) {
    if (title.watchStatus === 'Completed') completed++
    if (title.watchStatus === 'Watching') active.push(title)
    if (title.lastWatchedOn !== null) recent.push({ ...title, lastWatchedOn: title.lastWatchedOn })

    if (title.type === 'Movie') {
      movies++
      if (title.watchStatus !== 'Completed') continue
      completedMovies++
      if (title.runtimeMinutes === null) continue
      coveredMovies++
      movieMinutes += title.runtimeMinutes
    } else {
      for (const season of title.seasonProgress) {
        watchedEpisodes += season.episodesWatched
        if (season.typicalEpisodeMinutes === null) continue
        coveredEpisodes += season.episodesWatched
        seriesMinutes += season.episodesWatched * season.typicalEpisodeMinutes
      }
    }
  }

  recent.sort((a, b) => b.lastWatchedOn.localeCompare(a.lastWatchedOn) || a.id.localeCompare(b.id))
  return {
    total: titles.length, completed, active, recent, movies, series: titles.length - movies,
    completedMovies, coveredMovies, movieMinutes, watchedEpisodes, coveredEpisodes, seriesMinutes,
  }
}

export function localDate(date: Date) {
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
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

const viewingDate = z.iso.date()

function latestDate(title: Title, watchedOn: string) {
  if (!viewingDate.safeParse(watchedOn).success) throw new Error('Enter a valid viewing date.')
  return title.lastWatchedOn && title.lastWatchedOn > watchedOn ? title.lastWatchedOn : watchedOn
}

export function logEpisode(title: Series, season: number, watchedOn: string): Title {
  const choice = episodeOptions(title).find(option => option.season === season)
  if (!choice) throw new Error('Choose an available episode.')
  const previous = title.seasonProgress.find(item => item.seasonNumber === season)
  return titleSchema.parse({
    ...title,
    lastWatchedOn: latestDate(title, watchedOn),
    seasonProgress: [
      ...title.seasonProgress.filter(item => item.seasonNumber !== season),
      {
        seasonNumber: season, episodesWatched: choice.episode,
        episodeCount: previous?.episodeCount ?? null,
        typicalEpisodeMinutes: previous?.typicalEpisodeMinutes ?? null,
      },
    ],
  })
}

export function markWatched(title: Movie, watchedOn: string): Title {
  if (title.watchStatus !== 'Watching') throw new Error('This movie is no longer active.')
  return titleSchema.parse({
    ...title, watchStatus: 'Completed', completedOn: watchedOn, lastWatchedOn: latestDate(title, watchedOn),
  })
}
