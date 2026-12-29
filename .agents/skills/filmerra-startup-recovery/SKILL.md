---
name: filmerra-startup-recovery
description: Handles Filmerra pre-React bootstrap, deployment blank screens, asset/chunk failures, ErrorBoundary, stale browser sessions, scoped cache repair and optional service-worker updates. Use when changing startup or deployment recovery.
---

# Filmerra startup and deployment recovery

Read PRD.md Startup and deployment recovery, and inspect the current entry, recovery and deployment configuration. Use filmerra-local-json for document schemas/migrations and persistence.

## Locate the failure
Identify a failing phase: entry module unavailable, bootstrap/hydration, dynamic chunk load, React render, or service-worker/update. Inspect browser errors, served asset paths and version. Reproduce with a synthetic existing browser profile; do not use personal data or clear its storage.

## Maintain a resilient bootstrap
- Static HTML fallback must work without React; remove it only after successful mount. Guard preference and storage access, validate old data and handles, handle blocked storage and async failures. Show actionable states and a non-destructive accessible ErrorBoundary.
- For deployment asset errors use a release/session-bounded retry guard. Retry at most once only when edits are safely persisted or recoverable. If guard storage fails or automatic reload is unsafe, render a manual recovery path instead. Do not assume the ErrorBoundary catches errors that occur before mount.
- Ordinary recovery repairs static Filmerra assets only. Keep user documents, working copies and valid handles intact. Preserve malformed/unsupported data, including ambiguous duplicate-member JSON rejected by the shared strict parser, for raw export or recovery. Never clear the entire origin, all caches, or unrelated service workers.
- PWA optional; if enabled, match the verified deployment scope and use an app-specific cache namespace, coordinate update activation with safe save state, and verify version consistency under deployment base path.

## Upgrade regression
Serve old build, load synthetic document/preferences in persistent browser, edit and persist, deploy/serve new build at same origin/base, reopen/refresh same profile without storage reset. Verify expected version mounts, records and settings survive, and sibling-app sentinel keys/caches remain. Test failed entry/chunk, corrupted/blocked storage, denied permissions, update during pending saves, retry guard and failed retry. A fresh-browser smoke test is not a substitute.

Finish using filmerra-verify; report actual browser and test evidence. Done when failures show useful recovery rather than a blank page, with no silent data loss or cross-app changes.

For v1 libraries, load a validated v2 in-memory view without rewriting the raw working copy or linked file; preserve original archive/identity/revision and test first deliberate edit plus previous-copy recovery.

Keep tab state separate from data; namespaced validated session preference and supported legacy fragments are safe to normalize using guarded history.replaceState. No forced history reload or hard navigation, sibling key change, file permission request or disk write on refresh. Verify existing profiles retain exact recovery bytes and show the recovery gate under route/asset upgrades. Require explicit writable-file reconnect before editing, then restore the prior tab. Blocked navigation storage does not prevent use; no automatic file prompts or browser-edit fallback.
