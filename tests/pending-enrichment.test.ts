import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fixture from '../example-filmerra-data.json'
import { documentSchema } from '../src/domain/document'
import { assertPendingEnrichment, documentFingerprint, openPendingEnrichment } from '../src/enrichment/pending'
import { applyProposal, reviewProposal } from '../src/enrichment/proposal'
import { readCopy, readPendingExport, readPrevious, writeCopy, writePendingExport } from '../src/storage/workingCopy'

const raw = JSON.stringify(fixture)
const document = () => documentSchema.parse(fixture)
beforeEach(async () => { vi.stubGlobal('indexedDB', new IDBFactory()); await writeCopy(raw, null, false) })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

function response(session: Awaited<ReturnType<typeof openPendingEnrichment>>['session']) {
  const {contractVersion, datasetId, exportId, baseRevision} = session.snapshot
  return JSON.stringify({contractVersion, datasetId, exportId, baseRevision,
    fills: [{id: fixture.titles[0]!.id, watchPriority: 'P1'}]})
}

describe('resumable AI Sync metadata', () => {
  it('restores identical export and prompt on dialog reopen and a new parsed document after reload', async () => {
    const doc = document()
    const pending = await openPendingEnrichment(doc, raw, null)
    expect(pending.ticket).not.toBeNull()
    const reopened = await openPendingEnrichment(doc, raw, pending)
    const reloadedDoc = document()
    const reloaded = await openPendingEnrichment(reloadedDoc, raw, null)
    expect(reopened.session.snapshot).toEqual(pending.session.snapshot)
    expect(reloaded.session.snapshot).toEqual(pending.session.snapshot)
    expect(reloaded.session.prompt).toBe(pending.session.prompt)
    expect(reloaded.session.source).toBe(reloadedDoc)
    await assertPendingEnrichment(reloadedDoc, reloaded)
    expect(reviewProposal(reloadedDoc, reloaded.session, response(pending.session)).fills).toHaveLength(1)
    expect(await readCopy()).toBe(raw)
    expect(await readPrevious()).toBeNull()
  })

  it('stores only bounded versioned identifiers and fingerprint, never user fields or approvals', async () => {
    const pending = await openPendingEnrichment(document(), raw, null)
    const saved = JSON.parse(pending.ticket!)
    expect(Object.keys(saved)).toEqual(['version','contractVersion','datasetId','baseRevision','exportId','fingerprint'])
    expect(pending.ticket!.length).toBeLessThan(512)
    expect(pending.ticket).not.toMatch(/Paper|Cloudline|notes|prompt|titles|myRating|selected/)
  })

  it('fingerprints the full validated document and detects same-revision divergence', async () => {
    const doc = document()
    const changed = {...doc, titles: doc.titles.map((title, index) => index ? title : {...title, notes: 'changed private note'})}
    expect(changed.revision).toBe(doc.revision)
    expect(await documentFingerprint(changed)).not.toBe(await documentFingerprint(doc))
    const pending = await openPendingEnrichment(doc, raw, null)
    const changedRaw = JSON.stringify(changed)
    await writeCopy(changedRaw, raw, true)
    await expect(assertPendingEnrichment(doc, pending)).rejects.toThrow(/recovery copy changed/i)
    const next = await openPendingEnrichment(changed, changedRaw, null)
    expect(next.session.snapshot.exportId).not.toBe(pending.session.snapshot.exportId)
    expect(() => reviewProposal(changed, next.session, response(pending.session))).toThrow(/different export/)
  })

  it('keeps the in-page object-identity guard even when another object is identical', async () => {
    const pending = await openPendingEnrichment(document(), raw, null)
    await expect(assertPendingEnrichment(document(), pending)).rejects.toThrow(/library changed/)
  })

  it('regenerates explicitly, rejects the previous response and invalidates a competing tab', async () => {
    const doc = document()
    const first = await openPendingEnrichment(doc, raw, null)
    const second = await openPendingEnrichment(doc, raw, first, true)
    expect(second.session.snapshot.exportId).not.toBe(first.session.snapshot.exportId)
    await expect(assertPendingEnrichment(doc, first)).rejects.toThrow(/pending AI Sync export changed/)
    await assertPendingEnrichment(doc, second)
    expect(() => reviewProposal(doc, second.session, response(first.session))).toThrow(/different export/)
  })

  it('guards export regeneration and library apply atomically in IndexedDB', async () => {
    const doc = document()
    const first = await openPendingEnrichment(doc, raw, null)
    const proposed = response(first.session)
    const review = reviewProposal(doc, first.session, proposed)
    const next = applyProposal(doc, first.session, proposed, new Set(review.fills.map(fill => fill.key)), new Set())!
    await openPendingEnrichment(doc, raw, first, true)
    await expect(writeCopy(JSON.stringify(next), raw, false, first.ticket)).rejects.toThrow(/pending AI Sync export changed/)
    expect(await readCopy()).toBe(raw)
    expect(await readPrevious()).toBeNull()
  })

  it('invalidates the ticket only on successful library commit and prevents replay', async () => {
    const doc = document()
    const pending = await openPendingEnrichment(doc, raw, null)
    const proposed = response(pending.session)
    const review = reviewProposal(doc, pending.session, proposed)
    const next = applyProposal(doc, pending.session, proposed, new Set(review.fills.map(fill => fill.key)), new Set())!
    const nextRaw = JSON.stringify(next)
    await writeCopy(nextRaw, raw, false, pending.ticket)
    expect(await readPendingExport(nextRaw)).toBeNull()
    await expect(writeCopy(nextRaw, raw, false, pending.ticket)).rejects.toThrow()
    expect(await readCopy()).toBe(nextRaw)
  })

  it('rejects a stale browser baseline before creating or resuming metadata', async () => {
    const next = JSON.stringify({...fixture, revision: fixture.revision + 1})
    await writeCopy(next, raw, false)
    await expect(openPendingEnrichment(document(), raw, null)).rejects.toThrow(/recovery copy changed/)
    expect(await readPendingExport(next)).toBeNull()
  })

  it('preserves a winning export when simultaneous first opens race', async () => {
    const attempts = await Promise.allSettled([
      openPendingEnrichment(document(), raw, null), openPendingEnrichment(document(), raw, null),
    ])
    const saved = await readPendingExport(raw)
    expect(saved).not.toBeNull()
    const successes = attempts.filter(item => item.status === 'fulfilled')
    for (const item of successes) expect(item.value.ticket).toBe(saved)
    expect(successes.length).toBeGreaterThan(0)
  })

  it.each(['not json','{"version":1,"version":1}', JSON.stringify({version:999}), ' '.repeat(3000)])(
    'replaces unusable metadata without modifying library/backup: %s', async value => {
      await writePendingExport(raw, null, value)
      const pending = await openPendingEnrichment(document(), raw, null)
      expect(pending.notice).toContain('previous export no longer matches')
      expect(await readPendingExport(raw)).toBe(pending.ticket)
      expect(await readCopy()).toBe(raw)
      expect(await readPrevious()).toBeNull()
    })

  it('falls back truthfully to in-page-only export on metadata quota failure without weakening apply checks', async () => {
    const put = IDBObjectStore.prototype.put
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function(this: IDBObjectStore, value, key) {
      if (key === 'ai-sync:pending:v1') throw new DOMException('Quota exceeded', 'QuotaExceededError')
      return put.call(this, value, key)
    })
    const doc = document()
    const pending = await openPendingEnrichment(doc, raw, null)
    expect(pending.ticket).toBeNull()
    expect(pending.notice).toContain('Keep this page open')
    expect(await readCopy()).toBe(raw)
    vi.restoreAllMocks()
    const reopened = await openPendingEnrichment(doc, raw, pending)
    expect(reopened.session.snapshot.exportId).toBe(pending.session.snapshot.exportId)
    const competing = await openPendingEnrichment(doc, raw, reopened, true)
    expect(competing.ticket).not.toBeNull()
    await expect(assertPendingEnrichment(doc, pending)).rejects.toThrow(/export changed/)
  })

  it('waits for transaction completion once a ticket write has been issued', async () => {
    const doc = document()
    const first = await openPendingEnrichment(doc, raw, null)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const put = IDBObjectStore.prototype.put
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function(this: IDBObjectStore, value, key) {
      const request = put.call(this, value, key)
      if (key === 'ai-sync:pending:v1') queueMicrotask(() => vi.advanceTimersByTime(10000))
      return request
    })
    const second = await openPendingEnrichment(doc, raw, first, true)
    expect(second.ticket).not.toBe(first.ticket)
    expect(await readPendingExport(raw)).toBe(second.ticket)
    expect(await readCopy()).toBe(raw)
    expect(await readPrevious()).toBeNull()
  })

  it('does not claim a new durable export when regenerating fails', async () => {
    const doc = document()
    const first = await openPendingEnrichment(doc, raw, null)
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new Error('quota') })
    await expect(openPendingEnrichment(doc, raw, first, true)).rejects.toThrow('quota')
    vi.restoreAllMocks()
    expect(await readPendingExport(raw)).toBe(first.ticket)
    await assertPendingEnrichment(doc, first)
  })
})
