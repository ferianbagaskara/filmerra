import { z } from 'zod'
import { documentSchema, type FilmerraDocument } from '../domain/document'
import { parseStrictJSON } from '../lib/strictJSON'
import { BrowserCopyError, PendingExportError, readPendingExport, writePendingExport } from '../storage/workingCopy'
import { createEnrichment, isCurrentExport, type EnrichmentSession } from './proposal'

const ticketSchema = z.strictObject({
  version: z.literal(1), contractVersion: z.literal(2), datasetId: z.uuid(),
  baseRevision: z.int().nonnegative(), exportId: z.uuid(), fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
})
export type PendingEnrichment = {
  session: EnrichmentSession
  ticket: string | null
  baseline: string | null
  notice: string
}

// Canonical schema parsing gives stable key order and retains every validated
// field, including notes/history excluded from the public enrichment snapshot.
export async function documentFingerprint(doc: FilmerraDocument) {
  const bytes = new TextEncoder().encode(JSON.stringify(documentSchema.parse(doc)))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

function decode(raw: string | null) {
  if (raw === null || raw.length > 2048) return null
  try { return ticketSchema.parse(parseStrictJSON(raw, {label: 'Saved AI Sync export'})) }
  catch { return null }
}

export async function openPendingEnrichment(
  doc: FilmerraDocument, baseline: string | null, current: PendingEnrichment | null, fresh = false,
): Promise<PendingEnrichment> {
  const fingerprint = await documentFingerprint(doc)
  const make = (exportId: string = crypto.randomUUID()) => createEnrichment(doc, exportId)
  let previous: string | null
  try { previous = await readPendingExport(baseline) }
  catch (error) {
    if (error instanceof BrowserCopyError || fresh && current?.ticket) throw error
    // This cannot supersede a durable export. Applying still requires the
    // normal browser-copy transaction and an absent pending-ticket guard.
    return {
      session: current && isCurrentExport(doc, current.session) && !fresh ? current.session : make(),
      ticket: null, baseline,
      notice: 'AI Sync cannot save this export in browser storage. Keep this page open; refreshing or closing the browser will lose it. Applying fills still requires working browser storage.',
    }
  }
  const saved = decode(previous)
  if (!fresh && saved && saved.datasetId === doc.datasetId && saved.baseRevision === doc.revision && saved.fingerprint === fingerprint) {
    return {session: make(saved.exportId), ticket: previous, baseline,
      notice: 'Pending export resumed. You can close this dialog, refresh or reopen this browser. Review and approve the response when you return.'}
  }
  const session = !fresh && previous === null && current?.ticket === null && isCurrentExport(doc, current.session)
    ? current.session : make()
  const ticket = JSON.stringify({version: 1, contractVersion: 2, datasetId: doc.datasetId,
    baseRevision: doc.revision, exportId: session.snapshot.exportId, fingerprint})
  try { await writePendingExport(baseline, previous, ticket) }
  catch (error) {
    if (error instanceof BrowserCopyError || error instanceof PendingExportError || previous !== null) throw error
    return {session, ticket: null, baseline,
      notice: 'AI Sync cannot save this export in browser storage. Keep this page open; refreshing or closing the browser will lose it. Applying fills still requires working browser storage.'}
  }
  return {session, ticket, baseline, notice: fresh
    ? 'New export started. Responses from the previous export will not be accepted.'
    : previous !== null
      ? 'The previous export no longer matches this library. A new export is ready; use its prompt and JSON.'
      : 'Export saved in this browser. You can close this dialog, refresh or reopen this browser while waiting for your response.'}
}

export async function assertPendingEnrichment(doc: FilmerraDocument, pending: PendingEnrichment) {
  if (!isCurrentExport(doc, pending.session)) throw new Error('The library changed. Create a fresh export.')
  if (pending.ticket !== null) {
    const saved = decode(pending.ticket)
    if (!saved || saved.fingerprint !== await documentFingerprint(doc)) {
      throw new Error('The library changed. Create a fresh export.')
    }
  }
  const current = await readPendingExport(pending.baseline)
  if (current !== pending.ticket) throw new PendingExportError()
}
