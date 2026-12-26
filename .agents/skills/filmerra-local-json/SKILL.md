---
name: filmerra-local-json
description: Designs and verifies Filmerra local JSON, IndexedDB recovery, optional browser file saving, import/export, versioning, conflicts and app-scoped cache or service-worker cleanup. Use for persistence changes, not visual-only work.
---

# Safe local data

Read PRD.md storage requirements and inspect actual storage adapters before editing. For pre-mount, asset or deployment failures, also load filmerra-startup-recovery. All operations are local. Never use whole-origin clearing, even in repair or reset.

## Open and import
- Read bounded file size, parse, validate schema/version and unique IDs in isolation. Construct safe validated data; reject dangerous object keys. Validate persisted output. Never activate partial or invalid input, nor silently drop unknown personal data. Reject unsupported future versions; migrate only known versions with fixture tests.
- Preview file identity and count; protect unsaved draft on replace/switch. For an invalid file, active data and recoverable working copy must remain byte/logically unchanged.
- Explicit backup export is available in every supported browser. Personal JSON, backup, handles and secrets stay out of Git.

## Save and recover
- Commit working copy to Filmerra-namespaced IndexedDB. Report working-copy status separately from any connected JSON file.
- Queue external writes per dataset; before write verify revision/file identity against last observed state. Multi-tab races require a coordination strategy or conflict UX; do not promise conflict-free writes where primitives cannot guarantee it. Never overwrite newer external edits automatically.
- On denied permissions, quota, failed write or stale revision keep the recoverable working copy, surface a clear error and export/retry choice. Saved means confirmed success, not scheduled debounce.
- Recovery/reset target only explicit Filmerra database/keys/cache names and service worker registration with the exact Filmerra scope. No localStorage.clear(), sessionStorage.clear(), clearing all caches or unregistering every worker. FINANS/Gimme may share the same origin.
- Offline app cache must hold static app assets only; no personal data in CacheStorage. Test reload and permission reauthorization. Stop automatic save on unresolved conflict.

## Verification matrix
Test valid/invalid import, future schema, duplicate IDs, rapid repeated saves, reload between edits, write failure, storage quota, permission denial, externally edited file and concurrent session; verify sibling storage survives reset. Use fake adapters and synthetic data. Confirm what is covered by unit vs real browser tests. No loss or false saved UI is acceptable.


Current migration: strict v1 reader maps priority S–D to P1–P5 and retains removed nonnull historical values under validated v2 legacy metadata. Do not rewrite raw baseline or linked disk on read, advance revision only for committed mutations, retain exact previous raw before replacement, and reject over-limit conversion without truncation. Writers accept canonical v2 only. Preserve original IDs, dates, revisions, custom labels and historic archives. Verify seeded and actual prior-profile upgrades.

Keep view/navigation state outside canonical JSON and storage transactions. On refresh show honest browser draft, not a linked-file status; handles remain session-only and disk reconnection explicit. Switch, cancel and resume must not mutate or reset the saved copy.
