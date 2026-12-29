import { expect, test } from 'vitest'
import fixture from '../example-filmerra-data.json'
import { defaults, inlineTitleChange, needsEnrichment, selectTitles, tagOptions } from '../src/domain/catalog'
import { titleSchema, type Title } from '../src/domain/document'

const started = titleSchema.parse({
  ...fixture.titles[0], title: 'Café  Observatory', watchStatus: 'Not Started',
  myRating: null, watchPriority: 'P3', category: ['Mystery', 'Space  Opera'],
})
const held = titleSchema.parse({
  ...fixture.titles[1], title: 'Cloudline Café', watchStatus: 'On Hold',
  myRating: 'S', watchPriority: 'P2', category: ['mystery'], watchingExperience: ['Quiet'],
})
const watching = titleSchema.parse({
  ...fixture.titles[1], id: '00000000-0000-4000-8000-00000000000c', watchPriority: 'P1',
})
const dropped = titleSchema.parse({
  ...fixture.titles[0], id: '00000000-0000-4000-8000-00000000000d', title: 'Drift',
  watchStatus: 'Dropped',
})
const titles: readonly Title[] = Object.freeze([watching, held, started, dropped])

test('combines title substring search with the independent Library filters', () => {
  const library = defaults(false)
  expect(selectTitles(titles, {
    ...library, search: '  CAFE\u0301   Observ ', type: 'Movie', status: 'Not Started',
    rating: 'unset', priority: 'P3', category: 'SPACE opera', experience: 'immersive',
  }, false)).toEqual([started])
  expect(selectTitles(titles, { ...library, search: 'café', type: 'Series' }, false)).toEqual([held])
  expect(selectTitles(titles, { ...library, search: 'telescope' }, false)).toEqual([])
  expect(selectTitles(titles, { ...library, rating: 'A', priority: 'unset' }, false)).toEqual([dropped])
  expect(selectTitles(titles, { ...library, category: 'Quiet' }, false)).toEqual([])
  expect(selectTitles(titles, { ...library, category: 'space' }, false)).toEqual([])
  expect(selectTitles(titles, { ...library, search: '   ' }, false)).toEqual(selectTitles(titles, library, false))
})

test('derives Watchlist membership from status and optionally includes held titles', () => {
  const watchlist = defaults(true)
  expect(watchlist.sort).toBe('priority')
  expect(selectTitles(titles, watchlist, true)).toEqual([started])
  expect(selectTitles(titles, { ...watchlist, includeHeld: true, status: 'Watching' }, true)).toEqual([held, started])
  expect(selectTitles(titles, { ...watchlist, includeHeld: true, sort: 'title' }, true)).toEqual([started, held])
  expect(selectTitles(titles, { ...watchlist, includeHeld: true, type: 'Movie' }, true)).toEqual([started])
  expect(selectTitles(titles, { ...defaults(false), includeHeld: true }, false)).toHaveLength(4)
})

test('uses the same blank conditions for the enrichment predicate and filter', () => {
  expect(needsEnrichment({ ...started, myRating: null })).toBe(false)
  expect(needsEnrichment({ ...started, watchPriority: null })).toBe(true)
  expect(needsEnrichment({ ...started, category: [] })).toBe(true)
  expect(needsEnrichment({ ...started, watchingExperience: [] })).toBe(true)
  expect(selectTitles(titles, { ...defaults(false), needsEnrichment: true }, false)).toEqual([watching, dropped])
  expect(selectTitles(titles, { ...defaults(true), needsEnrichment: true }, true)).toEqual([])
})

test('lists only assigned tags with one original label per normalized key', () => {
  expect(tagOptions([started, held, dropped], 'category')).toEqual(['Drama', 'Mystery', 'Space  Opera'])
  expect(tagOptions([started, held, dropped], 'watchingExperience')).toEqual(['Immersive', 'Quiet'])
  expect(tagOptions([], 'category')).toEqual([])
})

test('orders title, rating and priority independently with unassigned tiers last', () => {
  const library = defaults(false)
  expect(library.sort).toBe('title')
  expect(selectTitles(titles, library, false)).toEqual([started, held, watching, dropped])
  expect(selectTitles(titles, { ...library, sort: 'rating' }, false)).toEqual([held, dropped, started, watching])
  expect(selectTitles(titles, { ...library, sort: 'priority' }, false)).toEqual([watching, held, started, dropped])
  expect(titles).toEqual([watching, held, started, dropped])
})

test('sorts added and updated timestamps newest first and breaks equivalent values by title and ID', () => {
  const early = titleSchema.parse({
    ...started, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T01:00:00.1Z',
  })
  const later = titleSchema.parse({
    ...held, title: early.title, createdAt: '2026-01-01T00:00:00.0001Z', updatedAt: '2026-01-01T01:00:00.100Z',
  })
  const same = titleSchema.parse({
    ...dropped, title: early.title, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  })
  const records = [same, later, early]
  const library = defaults(false)
  expect(selectTitles(records, library, false)).toEqual([early, later, same])
  expect(selectTitles(records, { ...library, sort: 'added' }, false)).toEqual([later, early, same])
  expect(selectTitles(records, { ...library, sort: 'updated' }, false)).toEqual([early, later, same])
  expect(selectTitles([], library, false)).toEqual([])
})


test('inline edits only patch the current status or nullable rating, preserving series/legacy details', () => {
  const current = {...held, notes: 'Keep this', legacy: {completedOn: '2026-01-01'}}
  for (const watchStatus of ['Not Started', 'Watching', 'Completed', 'Dropped']) {
    expect(inlineTitleChange([current], current.id, 'watchStatus', watchStatus)).toEqual({...current, watchStatus})
  }
  expect(inlineTitleChange([current], current.id, 'myRating', 'B')).toEqual({...current, myRating: 'B'})
  expect(inlineTitleChange([current], current.id, 'myRating', '')).toEqual({...current, myRating: null})
  expect(inlineTitleChange([current], current.id, 'myRating', 'S')).toBeNull()
  expect(inlineTitleChange([current], current.id, 'watchStatus', 'On Hold')).toBeNull()
  expect(() => inlineTitleChange([current], current.id, 'watchStatus', '')).toThrow()
  expect(() => inlineTitleChange([current], current.id, 'myRating', 'P1')).toThrow()
  expect(() => inlineTitleChange([current], 'missing', 'myRating', 'A')).toThrow()
  expect(current).toEqual({...held, notes: 'Keep this', legacy: {completedOn: '2026-01-01'}})
})
