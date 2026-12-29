import { comparisonKey, priorities, statuses, tiers, type Title } from './document'

export type Filters = {
  search: string
  type: '' | Title['type']
  status: string
  rating: string
  priority: string
  category: string
  experience: string
  needsEnrichment: boolean
  includeHeld: boolean
  sort: 'title' | 'added' | 'updated' | 'rating' | 'priority'
}

export function defaults(watchlist: boolean): Filters {
  return {
    search: '', type: '', status: '', rating: '', priority: '', category: '', experience: '',
    needsEnrichment: false, includeHeld: false, sort: watchlist ? 'priority' : 'title',
  }
}

export function needsEnrichment(title: Title): boolean {
  return title.watchPriority === null || title.category.length === 0 || title.watchingExperience.length === 0
}

const collator = new Intl.Collator('en')
type TagField = 'category' | 'watchingExperience'

export function tagOptions(titles: readonly Title[], field: TagField): string[] {
  const labels = new Map<string, string>()
  for (const title of titles) {
    for (const label of title[field]) {
      const key = comparisonKey(label)
      if (!labels.has(key)) labels.set(key, label)
    }
  }
  return [...labels.entries()]
    .sort(([left], [right]) => collator.compare(left, right))
    .map(([, label]) => label)
}

function matchesTier(value: Title['myRating'] | Title['watchPriority'], filter: string): boolean {
  return filter === '' || value === (filter === 'unset' ? null : filter)
}

function tierRank(value: Title['myRating']): number {
  return value === null ? tiers.length : tiers.indexOf(value)
}

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

function timestampKey(instant: string): string {
  // Keep all fractional precision and give equal UTC instants the same sort key.
  const [whole = '', fraction = ''] = instant.slice(0, -1).split('.')
  return whole + fraction.replace(/0+$/, '')
}

function compareSort(left: Title, right: Title, sort: Filters['sort']): number {
  switch (sort) {
    case 'added': return compareStrings(timestampKey(right.createdAt), timestampKey(left.createdAt))
    case 'updated': return compareStrings(timestampKey(right.updatedAt), timestampKey(left.updatedAt))
    case 'rating': return tierRank(left.myRating) - tierRank(right.myRating)
    case 'priority': return (left.watchPriority === null ? priorities.length : priorities.indexOf(left.watchPriority)) -
      (right.watchPriority === null ? priorities.length : priorities.indexOf(right.watchPriority))
    case 'title': return 0
  }
}

export function inWatchlist(title: Title, includeHeld: boolean): boolean {
  return title.watchStatus === 'Not Started' || (includeHeld && title.watchStatus === 'On Hold')
}

export function selectTitles(titles: readonly Title[], filters: Filters, watchlist: boolean): Title[] {
  const search = comparisonKey(filters.search)
  const category = comparisonKey(filters.category)
  const experience = comparisonKey(filters.experience)

  return titles.filter(title => {
    if (watchlist) {
      if (!inWatchlist(title, filters.includeHeld)) return false
    } else if (filters.status && title.watchStatus !== filters.status) {
      return false
    }

    return (!search || comparisonKey(title.title).includes(search)) &&
      (!filters.type || title.type === filters.type) &&
      matchesTier(title.myRating, filters.rating) &&
      matchesTier(title.watchPriority, filters.priority) &&
      (!category || title.category.some(tag => comparisonKey(tag) === category)) &&
      (!experience || title.watchingExperience.some(tag => comparisonKey(tag) === experience)) &&
      (!filters.needsEnrichment || needsEnrichment(title))
  }).sort((left, right) =>
    compareSort(left, right, filters.sort) ||
    collator.compare(comparisonKey(left.title), comparisonKey(right.title)) ||
    compareStrings(left.id, right.id),
  )
}

export type InlineTitleField = 'watchStatus' | 'myRating'

// Patch the current record, not a stale table snapshot. Status never resets
// episodes or ratings; the regular save path still owns revision and validation.
export function inlineTitleChange(titles: readonly Title[], id: string, field: InlineTitleField, value: string): Title | null {
  const title = titles.find(item => item.id === id)
  if (!title) throw new Error('This title is no longer in the library. Reopen the library before editing.')
  if (field === 'watchStatus') {
    const status = statuses.find(item => item === value)
    if (!status) throw new Error('Choose a valid watch status.')
    return title.watchStatus === status ? null : {...title, watchStatus: status}
  }
  const rating = value === '' ? null : tiers.find(item => item === value)
  if (rating === undefined) throw new Error('Choose a valid personal rating.')
  return title.myRating === rating ? null : {...title, myRating: rating}
}
