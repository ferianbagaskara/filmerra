import { z } from 'zod'

// Production CSP blocks Zod's runtime code-generation probe.
z.config({ jitless: true })

export const statuses = ['Not Started', 'Watching', 'On Hold', 'Completed', 'Dropped'] as const
export const tiers = ['S', 'A', 'B', 'C', 'D'] as const
export const priorityLabels = {
  S: 'Must Watch', A: 'Highly Interested', B: 'Worth Watching', C: 'Low Priority', D: 'Optional',
}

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

export const seasonSchema = z.strictObject({
  seasonNumber: positive,
  episodesWatched: z.int().nonnegative(),
  episodeCount: positive.nullable(),
  typicalEpisodeMinutes: positive.nullable(),
}).refine(
  season => season.episodeCount === null || season.episodesWatched <= season.episodeCount,
  { path: ['episodesWatched'], message: 'Episodes watched cannot exceed the season total.' },
)
export type SeasonProgress = z.infer<typeof seasonSchema>

const seasonProgress = z.array(seasonSchema).superRefine((seasons, context) => {
  const seen = new Set<number>()
  seasons.forEach(({ seasonNumber }, index) => {
    if (seen.has(seasonNumber)) {
      context.addIssue({
        code: 'custom', path: [index, 'seasonNumber'], message: 'Enter each season once.',
      })
    }
    seen.add(seasonNumber)
  })
})

const common = {
  id: z.uuid(),
  title: label,
  releaseYear: positive.nullable(),
  watchStatus: z.enum(statuses),
  myRating: z.enum(tiers).nullable(),
  watchPriority: z.enum(tiers).nullable(),
  category: tags,
  watchingExperience: tags,
  lastWatchedOn: z.iso.date().nullable(),
  completedOn: z.iso.date().nullable(),
  notes: z.string().nullable(),
  createdAt: instant,
  updatedAt: instant,
}

export const titleSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...common, type: z.literal('Movie'), runtimeMinutes: positive.nullable() }),
  z.strictObject({ ...common, type: z.literal('Series'), seasonProgress }),
]).refine(
  title => title.watchStatus === 'Completed' || title.completedOn === null,
  { path: ['completedOn'], message: 'Only completed titles can have a completion date.' },
)
export type Title = z.infer<typeof titleSchema>

export const documentSchema = z.strictObject({
  schemaVersion: z.literal(1),
  datasetId: z.uuid(),
  revision: z.int().nonnegative(),
  updatedAt: instant,
  titles: z.array(titleSchema).refine(
    titles => new Set(titles.map(title => title.id.toLowerCase())).size === titles.length,
    'Title IDs must be unique.',
  ),
  vocabularies: z.strictObject({
    categories: tags,
    watchingExperiences: tags,
  }),
  settings: z.strictObject({
    language: label.optional(),
    theme: z.enum(['light', 'dark']).optional(),
  }).optional(),
})
export type FilmerraDocument = z.infer<typeof documentSchema>

export function createDocument(): FilmerraDocument {
  return {
    schemaVersion: 1,
    datasetId: crypto.randomUUID(),
    revision: 0,
    updatedAt: new Date().toISOString(),
    titles: [],
    vocabularies: { categories: [], watchingExperiences: [] },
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

function extendVocabulary(existing: string[], additions: string[]) {
  const known = new Set(existing.map(comparisonKey))
  return [...existing, ...additions.filter(tag => !known.has(comparisonKey(tag)))]
}

export function upsertTitle(doc: FilmerraDocument, title: Title): FilmerraDocument {
  const updatedAt = new Date().toISOString()
  const titles = [...doc.titles]
  const index = titles.findIndex(item => item.id === title.id)
  const record = { ...title, createdAt: titles[index]?.createdAt ?? updatedAt, updatedAt }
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
