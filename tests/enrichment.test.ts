import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { documentSchema, suggestedVocabularies } from '../src/domain/document'
import { applyProposal, createEnrichment, reviewProposal } from '../src/enrichment/proposal'

const fixture = () => documentSchema.parse(JSON.parse(readFileSync('example-filmerra-data.json', 'utf8')))

function setup() {
  const doc = fixture()
  const session = createEnrichment(doc)
  const { titles: [movie, series], contractVersion, datasetId, exportId, baseRevision } = session.snapshot
  assert(movie && series)
  const response = (fills: unknown[], overrides = {}) =>
    JSON.stringify({contractVersion, datasetId, exportId, baseRevision, fills, ...overrides})
  return {doc, session, movie, series, response}
}

describe('AI Sync', () => {
  it('exports minimal rated context and identifies eligible fields', () => {
    const {doc, session, movie, series} = setup()
    expect(movie).toEqual({
      id: doc.titles[0]?.id, title: 'Paper Observatory', type: 'Movie', releaseYear: 2024,
      myRating: 'A', watchPriority: null, category: ['Mystery', 'Drama'],
      watchingExperience: ['Immersive'], eligibleFields: ['watchPriority'],
    })
    expect(series.eligibleFields).toEqual(['category', 'watchingExperience'])
    expect(session.snapshot.vocabularies).toEqual(suggestedVocabularies(doc))
    expect(session.prompt).toContain(session.snapshot.exportId)
    expect(session.prompt).toContain('Filmerra enrichment snapshot')
    expect(session.prompt).toContain('Must Watch')
    expect(JSON.stringify(session.snapshot)).not.toMatch(/notes|episodesWatched|lastWatchedOn|watchStatus|updatedAt|legacy|runtimeMinutes/)
  })

  it('previews fenced JSON, blocks forbidden fields and applies only selected valid fills', () => {
    const {doc, session, movie, series, response} = setup()
    const raw = '\x60\x60\x60json\n' + response([
      {id: movie.id, myRating: 'D', watchPriority: 'P2', category: ['New']},
      {id: series.id, category: ['mystery'], watchingExperience: ['Immersive']},
    ]) + '\n\x60\x60\x60'
    const preview = reviewProposal(doc, session, raw)
    expect(preview.blocked.map(field => field.field)).toEqual(['myRating', 'category'])
    expect(preview.fills).toHaveLength(3)
    expect(preview.newTags).toEqual([])
    expect(doc).toEqual(fixture())
    const keys = new Set(preview.fills.filter(fill => fill.field !== 'watchingExperience').map(fill => fill.key))
    const updated = applyProposal(doc, session, raw, keys, new Set())!
    expect(updated.revision).toBe(doc.revision + 1)
    expect(updated.titles).toEqual([
      {...doc.titles[0], watchPriority: 'P2', updatedAt: updated.updatedAt},
      {...doc.titles[1], category: ['Mystery'], updatedAt: updated.updatedAt},
    ])
    expect(updated.vocabularies).toEqual(doc.vocabularies)
    expect(doc).toEqual(fixture())
  })

  it('requires separate approval for each vocabulary and skips fields with any unapproved tags', () => {
    const {doc, session, series, response} = setup()
    const raw = response([{id: series.id, category: ['Quiet', 'Odd'], watchingExperience: ['quiet']}])
    const {newTags, fills} = reviewProposal(doc, session, raw)
    expect(newTags.map(tag => tag.field)).toEqual(['category', 'category', 'watchingExperience'])
    const [category, , experience] = newTags
    assert(category && experience)
    const selected = new Set(fills.map(fill => fill.key))
    const partial = applyProposal(doc, session, raw, selected, new Set([category.key, experience.key]))!
    expect(partial.titles[1]?.category).toEqual([])
    expect(partial.titles[1]?.watchingExperience).toEqual(['quiet'])
    expect(partial.vocabularies.categories).toEqual(doc.vocabularies.categories)
    expect(partial.vocabularies.watchingExperiences).toEqual(['Immersive', 'quiet'])
    expect(applyProposal(doc, session, raw, selected, new Set())).toBeNull()
    expect(applyProposal(doc, session, raw, new Set(), new Set(newTags.map(tag => tag.key)))).toBeNull()
  })

  it('identifies same-name records in the approval preview without changing their IDs', () => {
    const doc = fixture()
    const [movie, series] = doc.titles
    assert(movie && series)
    const duplicate = {...movie, id: crypto.randomUUID()}
    doc.titles = [movie, duplicate, {...series, title: movie.title}]
    const session = createEnrichment(doc)
    const {contractVersion, datasetId, exportId, baseRevision} = session.snapshot
    const raw = JSON.stringify({
      contractVersion, datasetId, exportId, baseRevision,
      fills: [
        {id: movie.id, watchPriority: 'P2'},
        {id: duplicate.id, watchPriority: 'P2'},
        {id: series.id, category: ['Mystery']},
      ],
    })
    const {fills: [first, second, third]} = reviewProposal(doc, session, raw)
    assert(first && second && third)
    const fills = [first, second, third]
    expect(fills.map(fill => fill.id)).toEqual([movie.id, duplicate.id, series.id])
    expect(fills.map(fill => fill.title)).toEqual([
      'Paper Observatory (Movie, 2024, ID ' + movie.id + ')',
      'Paper Observatory (Movie, 2024, ID ' + duplicate.id + ')',
      'Paper Observatory (Series)',
    ])
    const updated = applyProposal(doc, session, raw, new Set([second.key]), new Set())
    expect(updated?.titles.map(title => [title.id, title.watchPriority])).toEqual([
      [movie.id, null], [duplicate.id, 'P2'], [series.id, 'P3'],
    ])
  })

  it('rejects malformed envelopes, mismatched exports, and duplicate or unknown IDs', () => {
    const {doc, session, movie, response} = setup()
    for (const raw of [
      'not JSON', '{}', response([], {contractVersion: 1}), response([], {extra: true}),
      response([], {exportId: crypto.randomUUID()}), response([], {datasetId: crypto.randomUUID()}),
      response([], {baseRevision: doc.revision + 1}), response([{id: movie.id}, {id: movie.id}]),
      response([{id: crypto.randomUUID()}]), response([null]), ' '.repeat(10 * 1024 * 1024 + 1),
      '\x60\x60\x60json\n' + response([]) + '\n\x60\x60\x60\nextra',
    ]) expect(() => reviewProposal(doc, session, raw)).toThrow()
  })

  it('rejects ambiguous JSON members before validating the envelope or any fill', () => {
    const {doc, session, movie, series, response} = setup()
    const valid = response([{id: movie.id, watchPriority: 'P2'}])
    const withDuplicateRevision = valid.replace('"baseRevision":', '"baseRevision":0,"baseRevision":')
    const withDuplicateId = valid.replace('"id":', '"id":' + JSON.stringify(series.id) + ',"id":')
    const withEscapedDuplicateField = valid.replace('"watchPriority":', '"watchPriorit\\u0079":"D","watchPriority":')
    const {fills: [fill]} = reviewProposal(doc, session, valid)
    assert(fill)
    for (const raw of [withDuplicateRevision, withDuplicateId, withEscapedDuplicateField]) {
      expect(() => reviewProposal(doc, session, raw)).toThrow(/duplicate object member/i)
      expect(() => applyProposal(doc, session, raw, new Set([fill.key]), new Set())).toThrow(/duplicate object member/i)
    }
    expect(doc).toEqual(fixture())
    expect(reviewProposal(doc, session, response([
      {id: movie.id, watchPriority: 'P2', notes: {category: 'ignored'}},
      {id: series.id, category: ['{ text with "category": and a backslash \\ }']},
    ])).fills).toHaveLength(2)
  })

  it('rejects unauthorized members at the response root even when named __proto__', () => {
    const {doc, session, response} = setup()
    expect(() => reviewProposal(doc, session, response([], {['__proto__']: {}}))).toThrow(/dangerous object member/i)
  })

  it('rejects dangerous keys anywhere before review, and blocks ordinary invalid fields without losing valid proposals', () => {
    const {doc, session, movie, series, response} = setup()
    const raw = response([
      {id: movie.id, watchPriority: 'High', ['__proto__']: {polluted: true}},
      {id: series.id, category: ['Quiet', 'quiet'], watchingExperience: ['Immersive']},
    ])
    expect(() => reviewProposal(doc, session, raw)).toThrow(/dangerous object member/i)
    for (const key of ['constructor','prototype','__proto__']) {
      expect(() => reviewProposal(doc, session, response([{id:movie.id, notes:{[key]:true}}]))).toThrow(/dangerous object member/i)
    }
    expect(() => reviewProposal(doc, session, response([{id:movie.id,notes:null}]).replace('"notes":null',
      '"notes":' + '['.repeat(5000) + '0' + ']'.repeat(5000)))).toThrow(/nesting/i)
    const {fills, blocked} = reviewProposal(doc, session, response([
      {id: movie.id, watchPriority: 'High'},
      {id: series.id, category: ['Quiet', 'quiet'], watchingExperience: ['Immersive']},
    ]))
    expect(fills.map(fill => fill.field)).toEqual(['watchingExperience'])
    expect(blocked.map(field => field.field)).toEqual(['watchPriority', 'category'])
    expect(reviewProposal(doc, session, response([])).fills).toEqual([])
  })

  it('requires a fresh export after edits or replacement between preview and apply', () => {
    const {doc, session, movie, response} = setup()
    const raw = response([{id: movie.id, watchPriority: 'P2'}])
    const {fills: [fill]} = reviewProposal(doc, session, raw)
    assert(fill)
    const edited = {...doc, revision: doc.revision + 1}
    const replaced = fixture()
    for (const next of [edited, replaced]) {
      expect(() => applyProposal(next, session, raw, new Set([fill.key]), new Set())).toThrow(/fresh export/i)
    }
  })
})

it('offers starter vocabulary to existing libraries and persists only approved fills', () => {
  const {doc,session,series,response}=setup()
  const raw=response([{id:series.id,category:['sci-fi'],watchingExperience:['Slow-burn','Dreamlike']}])
  const {fills,newTags}=reviewProposal(doc,session,raw)
  expect(newTags.map(tag=>tag.value)).toEqual(['Dreamlike'])
  const selected=new Set(fills.map(fill=>fill.key))
  const updated=applyProposal(doc,session,raw,selected,new Set())!
  expect(updated.titles[1]?.category).toEqual(['Sci-Fi'])
  expect(updated.titles[1]?.watchingExperience).toEqual([])
  expect(updated.vocabularies.categories).toEqual([...doc.vocabularies.categories,'Sci-Fi'])
  expect(updated.vocabularies.watchingExperiences).toEqual(doc.vocabularies.watchingExperiences)
  const all=applyProposal(doc,session,raw,selected,new Set(newTags.map(tag=>tag.key)))!
  expect(all.vocabularies.watchingExperiences).toEqual([...doc.vocabularies.watchingExperiences,'Slow-burn','Dreamlike'])
  expect(doc).toEqual(fixture())
})
