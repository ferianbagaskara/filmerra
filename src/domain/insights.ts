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
    total, completed, movies, series, movieMinutes, seriesMinutes, completedMovies,
    coveredMovies, watchedEpisodes, coveredEpisodes,
  } = summarize(titles)
  const statusCounts = { 'Not Started': 0, Watching: 0, 'On Hold': 0, Completed: 0, Dropped: 0 }
  const ratingCounts = { S: 0, A: 0, B: 0, C: 0, D: 0 }
  const favorites: Title[] = []
  let rated = 0
  for (const title of titles) {
    statusCounts[title.watchStatus]++
    if (title.myRating === null) continue
    ratingCounts[title.myRating]++
    rated++
    if (title.myRating === 'S' || title.myRating === 'A') favorites.push(title)
  }
  const categories = tagCounts(favorites, 'category')
  const experiences = tagCounts(favorites, 'watchingExperience')
  return {
    total, completed, movies, series, movieMinutes, seriesMinutes, completedMovies,
    coveredMovies, watchedEpisodes, coveredEpisodes,
    completionRate: total === 0 ? null : completed / total,
    statusCounts, ratingCounts, rated, favorites: favorites.length,
    categories: categories.top, withCategories: categories.covered,
    experiences: experiences.top, withExperiences: experiences.covered,
  }
}
