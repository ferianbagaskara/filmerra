import { expect, test } from 'vitest'
import v1 from './fixtures/legacy-v1.json'
import v2 from '../example-filmerra-data.json'
import { documentSchema, legacyDocumentSchema, migrateV1, titleSchema, upsertTitle } from '../src/domain/document'
import { createEnrichment, reviewProposal, applyProposal } from '../src/enrichment/proposal'
import { MAX_BYTES, MigrationSizeError, parseDocument } from '../src/storage/workingCopy'

const [oldMovie,oldSeries]=v1.titles
const [movie,series]=v2.titles

test('strict v1 conversion retains all meaningful historical values and exact stable document identity',()=>{
  const raw=JSON.stringify(v1)
  const expected={...v2,titles:[
    {...movie,legacy:{runtimeMinutes:102,lastWatchedOn:'2025-12-30',completedOn:'2025-12-30'}},
    {...series,legacy:{seasonRuntimes:[{seasonNumber:1,typicalEpisodeMinutes:44}]}},
  ]}
  expect(parseDocument(raw)).toEqual(expected)
  expect(migrateV1(v1)).toEqual(expected)
  expect(legacyDocumentSchema.parse(v1)).toEqual(v1)
  expect(JSON.stringify(v1)).toBe(raw)
  expect(documentSchema.parse(JSON.parse(JSON.stringify(expected)))).toEqual(expected)
})
test.each([['S','P1'],['A','P2'],['B','P3'],['C','P4'],['D','P5'],[null,null]])('converts only legacy priority %s to %s',(before,after)=>{
  const result=migrateV1({...v1,titles:[{...oldMovie,watchPriority:before}]}).titles[0]!
  expect(result.watchPriority).toBe(after)
  expect(result.myRating).toBe(oldMovie!.myRating)
})
test('strict old and current readers reject incompatible versions, fields and invalid archival data',()=>{
  for(const title of [{...oldMovie,runtimeMinutes:-1},{...oldMovie,lastWatchedOn:'2025-02-30'},
    {...oldMovie,watchStatus:'Watching'},{...oldSeries,seasonProgress:[{seasonNumber:1,episodesWatched:5,episodeCount:4,typicalEpisodeMinutes:8}]},
    {...oldMovie,watchPriority:'P1'},{...oldMovie,secret:true}]) {
    expect(()=>parseDocument(JSON.stringify({...v1,titles:[title]}))).toThrow()
  }
  expect(()=>parseDocument(JSON.stringify({...v2,schemaVersion:3}))).toThrow()
  for(const legacy of [{runtimeMinutes:0},{lastWatchedOn:'2025-02-30'}, {},
    {seasonRuntimes:[{seasonNumber:1,typicalEpisodeMinutes:30},{seasonNumber:1,typicalEpisodeMinutes:40}]},
    JSON.parse('{"__proto__":{}}')]) expect(titleSchema.safeParse({...movie,legacy}).success).toBe(false)
  expect(titleSchema.safeParse({...movie,runtimeMinutes:90}).success).toBe(false)
  expect(titleSchema.safeParse({...movie,watchPriority:'S'}).success).toBe(false)
})
test('domain upsert preserves old history despite edited type/status and reconstructed payload',()=>{
  const doc=migrateV1(v1), first=doc.titles[0]!, second=doc.titles[1]!
  const edited=upsertTitle(doc,titleSchema.parse({...movie,id:first.id,type:'Series',seasonProgress:[],watchStatus:'Watching',watchPriority:'P5'}))
  expect(edited.revision).toBe(doc.revision+1)
  expect(edited.titles[0]).toMatchObject({createdAt:first.createdAt,legacy:first.legacy,type:'Series',watchPriority:'P5'})
  const further=upsertTitle(edited,titleSchema.parse({...movie,id:second.id,legacy:{runtimeMinutes:99}}))
  expect(further.titles[1]?.legacy).toEqual(second.legacy)
  expect(upsertTitle(doc,titleSchema.parse({...movie,id:crypto.randomUUID(),legacy:{runtimeMinutes:123}})).titles[2]).not.toHaveProperty('legacy')
})
test('v2 enrichment blocks old contract, S–D priority, archive writes and nonblank replacements',()=>{
  const doc=migrateV1(v1),[first,second]=doc.titles,session=createEnrichment(doc)
  const {contractVersion,datasetId,exportId,baseRevision}=session.snapshot
  const response=(fills:unknown[],version:number=contractVersion)=>JSON.stringify({contractVersion:version,datasetId,exportId,baseRevision,fills})
  expect(contractVersion).toBe(2)
  expect(session.prompt).toContain('P1 — Must Watch');expect(session.prompt).toContain('P5 — Optional')
  expect(JSON.stringify(session.snapshot)).not.toMatch(/legacy|runtimeMinutes|lastWatchedOn|completedOn/)
  expect(()=>reviewProposal(doc,session,response([],1))).toThrow(/envelope/i)
  expect(reviewProposal(doc,session,response([{id:first!.id,watchPriority:'S'}])).fills).toEqual([])
  const raw=response([{id:first!.id,watchPriority:'P5',legacy:{runtimeMinutes:1},myRating:'D'},{id:second!.id,watchPriority:'P1'}])
  const review=reviewProposal(doc,session,raw)
  expect(review.fills).toHaveLength(1);expect(review.blocked.map(f=>f.field)).toEqual(['legacy','myRating','watchPriority'])
  const next=applyProposal(doc,session,raw,new Set(review.fills.map(f=>f.key)),new Set())!
  expect(next.titles[0]).toMatchObject({watchPriority:'P5',myRating:first!.myRating,legacy:first!.legacy})
  expect(next.titles[1]).toEqual(second);expect(next.revision).toBe(doc.revision+1)
})
test('near-limit v1 expansion is rejected without truncation',()=>{
  const original={...v1,titles:[{...oldMovie,watchPriority:'S',notes:''}]}
  const baseSize=new TextEncoder().encode(JSON.stringify(original)).length
  const raw=JSON.stringify({...original,titles:[{...original.titles[0],notes:'x'.repeat(MAX_BYTES-baseSize)}]})
  expect(new TextEncoder().encode(raw).length).toBe(MAX_BYTES)
  expect(()=>parseDocument(raw)).toThrow(MigrationSizeError)
})
