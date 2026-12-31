---
name: filmerra-local-json
description: Designs and verifies Filmerra local JSON, IndexedDB recovery, required direct file editing, import/export, versioning, conflicts and portable file safety. Use for persistence changes, not visual-only work.
---

# Safe local data

Read PRD.md storage requirements and inspect actual storage adapters before editing. For pre-mount, asset or deployment failures, also load filmerra-startup-recovery. All operations are local. Never use whole-origin clearing, even in repair or reset.

## Open and import
- Use `src/lib/strictJSON.ts` for bounded fatal UTF-8 reads, shared strict parsing and generated JSON sizing, not direct JSON.parse on untrusted data. Check Blob.size before reading and actual bytes afterward. Reject duplicate decoded member names at every depth, prototype-sensitive keys and excessive nesting before schema/version and unique ID validation. Keep raw bytes separately from parsed objects. Validate persisted output. Never activate partial or invalid input, nor silently drop unknown personal data. Reject unsupported future versions; migrate only known versions with fixture tests.
- Preview file identity, count and revision; warn on older same-dataset revision or same-revision different content. Revalidate linked raw bytes on confirm; replace plus prior raw backup only by exact IDB CAS. Protect unsaved draft on replace/switch. For an invalid file, active data and recoverable working copy must remain byte/logically unchanged.
- Explicit backup export is available in every supported browser. Bound generated JSON (compact fallback, no truncation); always allow raw unreadable/oversized recovery export. Personal JSON, backup, handles and secrets stay out of Git.

## Save and recover
- Require an explicitly chosen writable JSON file. Preflight permission and exact file/journal baselines before accepting a mutation. Commit to the emergency journal, then verified disk write. Preserve forms on preflight/journal failure; preserve recovery and pause all mutations after file failure. Report success only for the verified file.
- Guard each linked write/retry with exact active IndexedDB raw and disk baseline comparisons before writable acquisition, after acquisition and before staged commit; verify disk readback and recheck active copy afterward. Stale/unverifiable browser copy stops writes, leaves in-memory export and requires explicit reopen; distinguish a verified disk write followed by a browser conflict from a failed/unverified save. Native file/IDB transactions are independent; do not promise atomic cross-store writes. Never overwrite newer external edits automatically.
- On denied permissions, quota, failed write or stale revision keep the recoverable working copy, surface a clear error and export/retry choice. Saved means confirmed success, not scheduled debounce.
- Recovery/reset target only explicit Filmerra database/keys/cache names and service worker registration with the exact Filmerra scope. No localStorage.clear(), sessionStorage.clear(), clearing all caches or unregistering every worker. FINANS/Gimme may share the same origin.
- No app-managed offline cache. Test reload and explicit permission reauthorization. Stop automatic save on unresolved conflict.

## Verification matrix
Test valid/invalid import, future schema, duplicate IDs, rapid repeated saves, reload between edits, write failure, storage quota, permission denial, externally edited file and concurrent session; verify sibling storage survives reset. Use fake adapters and synthetic data. Confirm what is covered by unit vs real browser tests. No loss or false saved UI is acceptable.


Current migration: strict v1 reader maps priority S–D to P1–P5 and retains removed nonnull historical values under validated v2 legacy metadata. Do not rewrite raw baseline or linked disk on read, advance revision only for committed mutations, retain exact previous raw before replacement, and reject over-limit conversion without truncation. Writers accept canonical v2 only. Preserve original IDs, dates, revisions, custom labels and historic archives. Verify seeded and actual prior-profile upgrades.

Keep view/navigation state outside canonical JSON and storage transactions. On refresh use the PRD three-action/verified-receipt contract, with genuine legacy rescue separate and nonediting; handles remain session-only and disk reconnection explicit. Switch, cancel and Back must not mutate or reset the saved copy. Test receipt invalidation, delayed/stale receipt CAS, genuine-original preservation and clean-switch archive non-growth.

## Demo safety
Try demo uses only a scoped session marker and validated sample views. Never activate the sample working copy or invoke live persistence/AI/file APIs during preview. Same-tab live hook retains unload protection; a refreshed demo does not mount it. Refuse preview during unresolved recovery or disk error, unacknowledged legacy gate, candidate, editor, save, picker or AI activity. Sample editing requires downloading and opening an actual JSON file; no editable browser sample.

Reconnection of unchanged canonical content preserves exact raw recovery (including v1) and pending AI ticket without a write. Replacement uses raw CAS plus previous backup; detach the old handle as soon as replacement commits, even if final verification fails. Previous recovery is download-only. Nonempty save-as always refuses, including whitespace. Unsupported browsers never expose mutation routes.
