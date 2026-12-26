import { expect, test } from 'vitest'
import fixture from '../example-filmerra-data.json'
import {
  createDocument, deleteTitle, documentSchema, hasDuplicateTitle, starterCategories, starterExperiences, statuses, suggestedVocabularies, titleSchema, upsertTitle,
} from '../src/domain/document'

const [movie, series] = fixture.titles
const season = { seasonNumber: 1, episodesWatched: 0, episodeCount: null }

test('synthetic movie and series survive a portable JSON round trip', () => {
  expect(fixture.datasetId).toBe('00000000-0000-4000-8000-000000000001')
  expect(fixture.titles.map(title => title.type)).toEqual(['Movie', 'Series'])
  const data = { ...fixture, settings: { language: 'en', theme: 'dark' } }
  expect(documentSchema.parse(JSON.parse(JSON.stringify(data)))).toEqual(data)
})

test('the scaffold v2 file is still valid and new datasets start empty with independent IDs', () => {
  const empty = { ...fixture, titles: [], revision: 0, vocabularies: { categories: [], watchingExperiences: [] } }
  expect(documentSchema.parse(empty)).toEqual(empty)
  const first = createDocument()
  expect(documentSchema.parse(first)).toMatchObject({ revision: 0, titles: [], schemaVersion: 2 })
  expect(createDocument().datasetId).not.toBe(first.datasetId)
  expect(first.vocabularies).toEqual({categories: [...starterCategories], watchingExperiences: [...starterExperiences]})
})

test.each([
  { schemaVersion: 3 }, { revision: -1 }, { revision: 0.5 }, { datasetId: 'bad' },
  { secret: true }, { updatedAt: '2025-02-29T12:00:00Z' }, { settings: { handle: {} } },
  { titles: [movie, {}] }, { titles: [movie, movie] },
  { titles: [movie, { ...series, id: movie!.id.toUpperCase() }] },
  { vocabularies: { ...fixture.vocabularies, categories: ['Mystery', 'mystery'] } },
  { settings: JSON.parse('{"__proto__":{}}') },
])('reject incompatible documents %#', change => {
  expect(documentSchema.safeParse({ ...fixture, ...change }).success).toBe(false)
})

test.each([
  { id: 'bad' }, { title: '  ' }, { title: ' Untrimmed' }, { type: 'Film' },
  { releaseYear: 2020.5 }, { watchStatus: 'Paused' }, { myRating: 'F' }, { watchPriority: 2 },
  { runtimeMinutes: 0 }, { runtimeMinutes: 1.5 }, { runtimeMinutes: '90' }, { seasonProgress: [] },
  { watchPriority: 'S' }, { myRating: 'P1' },
  { category: ['Drama', 'drama'] }, { category: [''] }, { watchingExperience: [' Tense'] },
  { notes: undefined }, { notes: 3 }, { lastWatchedOn: '2025-02-29' }, { completedOn: '2024-04-31' },
  { createdAt: '2025-12-01' }, { updatedAt: '2025-12-01T18:00:00+01:00' },
])('reject malformed movie fields %j', change => {
  expect(titleSchema.safeParse({ ...movie, ...change }).success).toBe(false)
})

test('local leap days, unassigned fields and independent tags survive every watch status', () => {
  for (const watchStatus of statuses) {
    const value = {
      ...movie, watchStatus,
      myRating: null, watchPriority: 'P1', category: ['Quiet'], watchingExperience: ['Quiet'],
    }
    expect(titleSchema.parse(value)).toEqual(value)
  }
})

test('series allow untracked seasons and zero episodes, with known totals enforced per season', () => {
  for (const seasonProgress of [[], [season], [{ ...season, episodeCount: 1, episodesWatched: 1 }]]) {
    expect(titleSchema.parse({ ...series, seasonProgress })).toMatchObject({ seasonProgress, watchStatus: 'Watching' })
  }
  expect(titleSchema.safeParse({ ...series, runtimeMinutes: null }).success).toBe(false)
  expect(titleSchema.safeParse({ ...series, seasonProgress: [season, season] }).success).toBe(false)
})

test.each([
  { seasonNumber: 0 }, { episodesWatched: -1 }, { episodesWatched: 1.5 }, { episodeCount: 0 },
  { episodeCount: 3, episodesWatched: 4 }, { typicalEpisodeMinutes: -1 }, { episodeCount: undefined },
])('reject invalid season fields %j', change => {
  expect(titleSchema.safeParse({ ...series, seasonProgress: [{ ...season, ...change }] }).success).toBe(false)
})

test('duplicate warning allows an intentional distinct copy and excludes the edited record', () => {
  const doc = documentSchema.parse(fixture)
  const original = doc.titles[0]!
  const copy = { ...original, title: 'PAPER   Observatory', id: crypto.randomUUID() }
  expect(hasDuplicateTitle(doc.titles, original)).toBe(false)
  expect(hasDuplicateTitle(doc.titles, copy)).toBe(true)
  expect(hasDuplicateTitle(doc.titles, { ...copy, releaseYear: null })).toBe(false)
  expect(hasDuplicateTitle(doc.titles, { ...copy, type: 'Series' })).toBe(false)
  expect(upsertTitle(doc, copy).titles).toHaveLength(3)
})

test('add, edit and delete commit one revision each and keep vocabulary and prior records intact', () => {
  const start = createDocument()
  const added = upsertTitle(start, titleSchema.parse(movie))
  const both = upsertTitle(added, titleSchema.parse(series))
  const first = both.titles[0]!
  const edited = upsertTitle(both, {
    ...first, createdAt: '2000-01-01T00:00:00Z', title: 'Revised',
    category: ['drama', 'New'], watchingExperience: ['New'],
  })
  expect(start.titles).toEqual([])
  expect(added.titles[0]!.createdAt).toBe(added.updatedAt)
  expect(edited).toMatchObject({
    revision: 3, datasetId: start.datasetId,
    vocabularies: { categories: [...starterCategories, 'New'], watchingExperiences: [...starterExperiences, 'New'] },
  })
  expect(edited.titles[0]).toMatchObject({ createdAt: first.createdAt, updatedAt: edited.updatedAt, title: 'Revised' })
  expect(edited.titles[1]).toEqual(both.titles[1])
  expect(() => upsertTitle(both, { ...first, title: '' })).toThrow()
  expect(both.titles[0]!.title).toBe(movie!.title)
  const deleted = deleteTitle(edited, first.id)
  expect(deleted).toMatchObject({ revision: 4, titles: [both.titles[1]], vocabularies: edited.vocabularies })
  expect(deleteTitle(deleted, first.id)).toBe(deleted)
})

test('existing custom vocabularies receive suggestions without silently modifying data', () => {
  const doc = documentSchema.parse({...fixture, vocabularies: {categories: ['drama','Film Noir'],watchingExperiences:['immersive','Dreamlike']}})
  const before=structuredClone(doc), suggestions=suggestedVocabularies(doc)
  expect(suggestions.categories.slice(0,3)).toEqual(['drama','Film Noir','Mystery'])
  expect(suggestions.categories).toContain('Sci-Fi')
  expect(suggestions.categories).not.toContain('Drama')
  expect(suggestions.watchingExperiences).toContain('Slow-burn')
  expect(suggestions.watchingExperiences).not.toContain('Immersive')
  expect(doc).toEqual(before)
  const next=upsertTitle(doc,{...doc.titles[0]!,category:['Drama','War']})
  expect(next.vocabularies.categories).toEqual(['drama','Film Noir','War'])
  expect(next.vocabularies.watchingExperiences).toEqual(doc.vocabularies.watchingExperiences)
})
