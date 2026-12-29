---
name: filmerra-llm-sync
description: Implements or reviews Filmerra BYO-LLM prompts, enrichment JSON contracts, proposal validation, diff previews, blank-only merge and independent vocabulary approval. Use for AI Sync work, not ordinary library edits.
---

# Filmerra BYO-LLM enrichment

Read PRD.md section 6 and inspect the current schema. Keep the enrichment contract distinct from backup JSON. Use pure, testable prompt/validation/diff/merge functions in src/enrichment/; the UI coordinates file selection and explicit approval.

## Export
- Produce versioned enrichment snapshot plus prompt describing eligible blank fields, contractVersion 2, canonical P1–P5 priority tiers and existing/starter category and experience suggestions. Include stable IDs, datasetId, exportId and baseRevision of the actual working document.
- Include minimal title/rating/classification context needed for taste-based priority proposals, not notes, historical metadata, timestamps, progress, file handles or unrelated preferences. Explain user sharing outside Filmerra.
- Ask the LLM for strict response JSON only, echoing contract identifiers and only proposed fields per stable ID. Uncertain values remain blank. No external API or automatic transfer.

## Resume
- Follow the pending-export lifecycle in PRD section 6. Preserve one bounded versioned metadata ticket across dialog closure/reload/browser restart and explicit unchanged-file reconnect, and reconstruct only from the unchanged full canonical document. Keep prompts, snapshots, responses and approvals out of this ticket.
- Revalidate the current durable ticket before copy/download, review and apply. Explicit new export supersedes older responses; committed library changes consume/invalidate the ticket through the same IndexedDB transaction. Keep exact active raw and current-ticket CAS at commit, including cross-tab races. Failed metadata persistence shows the in-page limitation; no bypass or incoming-ID rewrite.

## Import and diff
- Use the shared strict JSON boundary for bounded raw JSON or a single JSON code fence; reject invalid UTF-8, duplicate decoded object members, prototype-sensitive keys, excessive depth, oversized or malformed data, unsupported envelope, identity/revision mismatch and unknown/duplicate IDs before mutation. Bound generated enrichment JSON, with compact fallback rather than truncation; never block original library recovery export.
- Validate allowed field values, canonical priority and independent tag vocabularies. Block read-only modifications, any nonblank overwrites/append, invalid values and proposed record mutations; display why.
- Preview each valid field before/after and require selection. New category and experience tags need independent opt-in. Declining any required new tag blocks that field unless a revised proposal is reviewed.
- No data changes on import, preview or cancellation.

## Commit
- Recheck dataset, export/revision, ID and blank eligibility immediately before apply; stale data requires a fresh export. Revalidate proposed values and approvals.
- Apply only while linked-file editing is available. Apply selected valid fills and approved vocabulary additions through the normal guarded journal + verified file-save contract. The journal transaction consumes the ticket atomically with its new revision; a later file failure must retain recovery and throw, never show a success receipt. Preserve IDs, records, personal ratings/status/progress and all nonblank values. Never claim file saved before confirmed persistence.

## Tests
Use synthetic fixtures. Cover valid partial fill, existing value and immutable-field protection, unauthorized/malformed fields, duplicate/unknown IDs, wrong dataset/export/version, stale revisions and edits between preview/apply, independent vocabularies, starter label acceptance, declined/novel tag approval, selective approval, cancellation, zero changes, malformed/fenced JSON and save failure. Verify no forbidden mutation enters active document. Run project checks and an actual export → import → review → apply synthetic journey where possible.

Run the resumable-enrichment browser regression for close/reopen, reload, same-profile browser restart, explicit regeneration and cross-tab stale-apply rejection.

Done when only approved eligible blank fields can change, and the app can recover safely from storage failure.

Reject v1 response envelopes and S–D watch priorities (personal rating stays S–D). Existing/default labels may be selected directly; truly novel ones require separate approval. Persist only tags from approved fills; never silently expand existing stored vocabularies or send legacy metadata.
