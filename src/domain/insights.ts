import { comparisonKey, type Title } from './document'
import { summarize } from './overview'

function tagCounts(titles: readonly Title[], field: 'category' | 'watchingExperience') {
  const counts = new Map<string, { label: string, count: number }>()
  let covered = 0
  for (const title of titles) {
    const seen = new Set<string>()
    if (title[field].length) covered++
    for (const tag of title[field]) {
      const key = comparisonKey(tag)
      const label = tag.trim()
      const entry = counts.get(key) ?? { label, count: 0 }
      if (label < entry.label) entry.label = label
      if (!seen.has(key)) entry.count++
      counts.set(key, entry)
      seen.add(key)
    }
  }
  const ranked = [...counts].sort(([a, first], [b, second]) =>
    second.count - first.count || (a < b ? -1 : 1))
  return { covered, top: ranked.slice(0, 5).map(([, entry]) => entry) }
}

export function summarizeInsights(titles: readonly Title[]) {
  const {
    total, completed, movies, series,
  } = summarize(titles)
  const statusCounts = { 'Not Started': 0, Watching: 0, 'On Hold': 0, Completed: 0, Dropped: 0 }
  const ratingCounts = { S: 0, A: 0, B: 0, C: 0, D: 0 }
  const priorityCounts = { P1: 0, P2: 0, P3: 0, P4: 0, P5: 0, Unassigned: 0 }
  const seriesProgress = { knownSeasons: 0, unknownSeasons: 0, watchedEpisodes: 0, totalEpisodes: 0, trackedSeries: 0 }
  const favorites: Title[] = []
  let rated = 0
  for (const title of titles) {
    statusCounts[title.watchStatus]++
    if (title.watchStatus === 'Not Started') priorityCounts[title.watchPriority ?? 'Unassigned']++
    if (title.type === 'Series') {
      if (title.seasonProgress.length) seriesProgress.trackedSeries++
      for (const season of title.seasonProgress) {
        if (season.episodeCount === null) seriesProgress.unknownSeasons++
        else {
          seriesProgress.knownSeasons++
          seriesProgress.watchedEpisodes += season.episodesWatched
          seriesProgress.totalEpisodes += season.episodeCount
        }
      }
    }
    if (title.myRating === null) continue
    ratingCounts[title.myRating]++
    rated++
    if (title.myRating === 'S' || title.myRating === 'A') favorites.push(title)
  }
  const categories = tagCounts(favorites, 'category')
  const experiences = tagCounts(favorites, 'watchingExperience')
  return {
    total, completed, movies, series,
    completionRate: total === 0 ? null : completed / total,
    statusCounts, ratingCounts, rated, favorites: favorites.length,
    priorityCounts, watchlistTotal: statusCounts['Not Started'],
    seriesProgress: {
      ...seriesProgress,
      rate: seriesProgress.totalEpisodes === 0 ? null : seriesProgress.watchedEpisodes / seriesProgress.totalEpisodes,
    },
    categories: categories.top, withCategories: categories.covered,
    experiences: experiences.top, withExperiences: experiences.covered,
  }
}
