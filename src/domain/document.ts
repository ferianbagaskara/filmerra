import { z } from 'zod'

// Production CSP blocks Zod's runtime code-generation probe.
z.config({ jitless: true })

export const statuses = ['Not Started', 'Watching', 'On Hold', 'Completed', 'Dropped'] as const
export const tiers = ['S', 'A', 'B', 'C', 'D'] as const
export const priorities = ['P1', 'P2', 'P3', 'P4', 'P5'] as const
export const priorityLabels = {
  P1: 'Must Watch', P2: 'High', P3: 'Medium', P4: 'Low', P5: 'Optional',
}
export const starterCategories = [
  'Action', 'Adventure', 'Animation', 'Biography', 'Comedy', 'Crime', 'Documentary', 'Drama',
  'Family', 'Fantasy', 'History', 'Horror', 'Music', 'Musical', 'Mystery', 'Romance', 'Sci-Fi',
  'Sports', 'Thriller', 'War',
] as const
export const starterExperiences = [
  'Fast-paced', 'Slow-burn', 'Immersive', 'Epic', 'Tense', 'Suspenseful', 'Emotional', 'Heartwarming',
  'Character-driven', 'Mind-bending', 'Thought-provoking', 'Lighthearted', 'Relaxing', 'Disturbing',
  'Feel-good',
] as const
const legacyPriorityMap = { S: 'P1', A: 'P2', B: 'P3', C: 'P4', D: 'P5' } as const

// Normalize comparison keys only. Import must never silently rewrite the source.
export function comparisonKey(text: string) {
  return text.normalize().trim().replace(/\s+/g, ' ').toLowerCase()
}

const label = z.string().min(1).refine(value => value === value.trim(), 'Remove surrounding spaces.')
export const tags = z.array(label).refine(
  items => new Set(items.map(comparisonKey)).size === items.length, 'Enter each tag once.',
)
const positive = z.int().positive()
const instant = z.iso.datetime()

const seasonFields = {
  seasonNumber: positive,
  episodesWatched: z.int().nonnegative(),
  episodeCount: positive.nullable(),
}
const withinSeasonTotal = (season: {episodeCount: number | null; episodesWatched: number}) =>
  season.episodeCount === null || season.episodesWatched <= season.episodeCount
const seasonTotalIssue = { path: ['episodesWatched'], message: 'Episodes watched cannot exceed the season total.' }
export const seasonSchema = z.strictObject(seasonFields).refine(withinSeasonTotal, seasonTotalIssue)
const legacySeasonSchema = z.strictObject({ ...seasonFields, typicalEpisodeMinutes: positive.nullable() })
  .refine(withinSeasonTotal, seasonTotalIssue)
export type SeasonProgress = z.infer<typeof seasonSchema>

function uniqueSeasons<T extends {seasonNumber: number}>(seasons: T[], context: z.RefinementCtx) {
  const seen = new Set<number>()
  seasons.forEach(({ seasonNumber }, index) => {
    if (seen.has(seasonNumber)) {
      context.addIssue({ code: 'custom', path: [index, 'seasonNumber'], message: 'Enter each season once.' })
    }
    seen.add(seasonNumber)
  })
}
const seasonProgress = z.array(seasonSchema).superRefine(uniqueSeasons)
const legacySeasonProgress = z.array(legacySeasonSchema).superRefine(uniqueSeasons)

// Historical v1 values stay attached to original title/season identifiers even when
// later edits change media type, season numbering, or status. Never create for new titles.
export const legacyMetadataSchema = z.strictObject({
  runtimeMinutes: positive.optional(),
  lastWatchedOn: z.iso.date().optional(),
  completedOn: z.iso.date().optional(),
  seasonRuntimes: z.array(z.strictObject({ seasonNumber: positive, typicalEpisodeMinutes: positive }))
    .min(1).superRefine(uniqueSeasons).optional(),
}).refine(value => Object.values(value).some(item => item !== undefined), 'Historical metadata cannot be empty.')
type LegacyMetadata = z.infer<typeof legacyMetadataSchema>

const common = {
  id: z.uuid(),
  title: label,
  releaseYear: positive.nullable(),
  watchStatus: z.enum(statuses),
  myRating: z.enum(tiers).nullable(),
  category: tags,
  watchingExperience: tags,
  notes: z.string().nullable(),
  createdAt: instant,
  updatedAt: instant,
}
const legacyCommon = {
  ...common, watchPriority: z.enum(tiers).nullable(),
  lastWatchedOn: z.iso.date().nullable(), completedOn: z.iso.date().nullable(),
}
const legacyTitleSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...legacyCommon, type: z.literal('Movie'), runtimeMinutes: positive.nullable() }),
  z.strictObject({ ...legacyCommon, type: z.literal('Series'), seasonProgress: legacySeasonProgress }),
]).refine(title => title.watchStatus === 'Completed' || title.completedOn === null,
  { path: ['completedOn'], message: 'Only completed titles can have a completion date.' })
const currentCommon = { ...common, watchPriority: z.enum(priorities).nullable(), legacy: legacyMetadataSchema.optional() }
export const titleSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...currentCommon, type: z.literal('Movie') }),
  z.strictObject({ ...currentCommon, type: z.literal('Series'), seasonProgress }),
])
export type Title = z.infer<typeof titleSchema>

const documentFields = {
  datasetId: z.uuid(),
  revision: z.int().nonnegative(),
  updatedAt: instant,
  vocabularies: z.strictObject({ categories: tags, watchingExperiences: tags }),
  settings: z.strictObject({ language: label.optional(), theme: z.enum(['light', 'dark']).optional() }).optional(),
}
function uniqueTitles(titles: {id: string}[]) {
  return new Set(titles.map(title => title.id.toLowerCase())).size === titles.length
}
export const legacyDocumentSchema = z.strictObject({
  schemaVersion: z.literal(1), ...documentFields,
  titles: z.array(legacyTitleSchema).refine(uniqueTitles, 'Title IDs must be unique.'),
})
export const documentSchema = z.strictObject({
  schemaVersion: z.literal(2), ...documentFields,
  titles: z.array(titleSchema).refine(uniqueTitles, 'Title IDs must be unique.'),
})
export type FilmerraDocument = z.infer<typeof documentSchema>

// Strict, pure deterministic migration: never generate or rewrite identity/revision/timestamps.
export function migrateV1(value: unknown): FilmerraDocument {
  const doc = legacyDocumentSchema.parse(value)
  const titles: Title[] = doc.titles.map(record => {
    const { lastWatchedOn, completedOn, watchPriority, ...rest } = record
    const legacy: LegacyMetadata = {}
    if (lastWatchedOn !== null) legacy.lastWatchedOn = lastWatchedOn
    if (completedOn !== null) legacy.completedOn = completedOn
    const priority = watchPriority === null ? null : legacyPriorityMap[watchPriority]
    if (rest.type === 'Movie') {
      const { runtimeMinutes, ...movie } = rest
      if (runtimeMinutes !== null) legacy.runtimeMinutes = runtimeMinutes
      return { ...movie, watchPriority: priority, ...(Object.keys(legacy).length ? {legacy} : {}) }
    }
    const { seasonProgress: oldSeasons, ...series } = rest
    const seasonRuntimes = oldSeasons.flatMap(season => season.typicalEpisodeMinutes === null ? [] :
      [{seasonNumber: season.seasonNumber, typicalEpisodeMinutes: season.typicalEpisodeMinutes}])
    if (seasonRuntimes.length) legacy.seasonRuntimes = seasonRuntimes
    const seasons = oldSeasons.map(({ seasonNumber, episodesWatched, episodeCount }) => ({seasonNumber, episodesWatched, episodeCount}))
    return { ...series, watchPriority: priority, seasonProgress: seasons, ...(Object.keys(legacy).length ? {legacy} : {}) }
  })
  return documentSchema.parse({ ...doc, schemaVersion: 2, titles })
}

export function createDocument(): FilmerraDocument {
  return {
    schemaVersion: 2,
    datasetId: crypto.randomUUID(),
    revision: 0,
    updatedAt: new Date().toISOString(),
    titles: [],
    vocabularies: { categories: [...starterCategories], watchingExperiences: [...starterExperiences] },
  }
}

export function hasDuplicateTitle(
  titles: readonly Title[],
  candidate: Pick<Title, 'id' | 'title' | 'type' | 'releaseYear'>,
): boolean {
  const name = comparisonKey(candidate.title)
  return titles.some(title =>
    title.id !== candidate.id && title.type === candidate.type &&
    title.releaseYear === candidate.releaseYear && comparisonKey(title.title) === name,
  )
}

export function extendVocabulary(existing: readonly string[], additions: readonly string[]) {
  const known = new Set(existing.map(comparisonKey))
  const result = [...existing]
  for (const tag of additions) {
    const key = comparisonKey(tag)
    if (!known.has(key)) {
      known.add(key)
      result.push(tag)
    }
  }
  return result
}

// Suggestions never mutate existing stored vocabularies or assigned labels.
export function suggestedVocabularies(doc: FilmerraDocument) {
  return {
    categories: extendVocabulary(doc.vocabularies.categories,
      [...doc.titles.flatMap(title => title.category), ...starterCategories]),
    watchingExperiences: extendVocabulary(doc.vocabularies.watchingExperiences,
      [...doc.titles.flatMap(title => title.watchingExperience), ...starterExperiences]),
  }
}

export function upsertTitle(doc: FilmerraDocument, title: Title): FilmerraDocument {
  const updatedAt = new Date().toISOString()
  const titles = [...doc.titles]
  const index = titles.findIndex(item => item.id === title.id)
  const record = { ...title, createdAt: titles[index]?.createdAt ?? updatedAt, updatedAt }
  const legacy = titles[index]?.legacy
  if (legacy) record.legacy = legacy
  else delete record.legacy
  if (index < 0) titles.push(record)
  else titles[index] = record

  return documentSchema.parse({
    ...doc, titles, updatedAt, revision: doc.revision + 1,
    vocabularies: {
      categories: extendVocabulary(doc.vocabularies.categories, title.category),
      watchingExperiences: extendVocabulary(doc.vocabularies.watchingExperiences, title.watchingExperience),
    },
  })
}

export function deleteTitle(doc: FilmerraDocument, id: string): FilmerraDocument {
  const titles = doc.titles.filter(title => title.id !== id)
  if (titles.length === doc.titles.length) return doc
  return documentSchema.parse({
    ...doc, titles, updatedAt: new Date().toISOString(), revision: doc.revision + 1,
  })
}
