# Filmerra developer notes

## Verification

Use the exact Node/npm versions in `.nvmrc` and `packageManager` and install dependencies with `npm ci`. Run `npm run verify:ci` for the entire release gate, including version metadata, pinned Erra tokens, original `verify` (typecheck, lint, unit tests, fixtures, interface checks, production build) and all production Chromium scripts. Run `npm run check:shell` after building for browser-only checks. Set `CHROMIUM_PATH` if using an existing Chromium executable. The production navigation regression covers exact legacy fragments, in-place URL normalization, per-tab refresh, storage/history denial, clean navigation without history entries, switch/cancel and exact library/sibling state.

The production build goes to `dist` and uses the GitHub Pages base path `/filmerra/`. CI runs verification and browser tests before uploading the Pages artifact on a push to `main`.

## Library compatibility and migration

The emergency recovery journal lives in IndexedDB. Editing requires a native writable JSON file. Preserve the legacy storage keys, dataset IDs, revisions, timestamps, historical values and exact raw baselines across upgrades. Version 2 is canonical; strict v1 conversion is read-compatible, without writing at boot. Linked v1 files remain unchanged until a real edit. Confirmed replacement preserves previous raw bytes. Existing v1 backups remain valid; older v1-only releases cannot read v2 exports. Enrichment contract v2 requires a fresh export; v1 responses are rejected. See PRD for the archival shape and migration/size rules.

A path change on the same origin can find the emergency journal in the same profile; explicit file reconnect is still required. For a move to another origin or browser profile, transfer the library manually. The independent-profile shared-file regression and physical-device procedure are documented in [RELIABILITY.md](RELIABILITY.md); they do not guarantee simultaneous/offline cloud-folder writes.

1. In the original browser profile, open **Files** → **Download backup JSON** and keep the downloaded backup.
2. At the destination, export any library already open there first. Use **Close / Switch file** and the open/import controls to select the original backup. Check the title count, dataset ID, and revision in the preview before choosing **Open library**.
3. Reload, reopen the transferred file, and confirm that the titles are present. Keep the original backup and browser copy until you’ve verified the move. Set your theme again if needed.

The normal browser suite includes a synthetic v1 IndexedDB-profile migration and same-profile production asset-graph upgrade. To test an exact preceding file-only production build, set `FILMERRA_PREVIOUS_DIST=/absolute/path/to/prior/dist` and run `node scripts/browser/upgrade.mjs` after building the new app. This is distinct from the default synthetic asset-graph test. For the actual prior hash-routing production build, set `FILMERRA_PRE_STANDARD_DIST=/absolute/path/to/prior/dist` and run `node scripts/browser/upgrade.mjs` after building the new app; verify the old selected fragment becomes a clean URL without rewriting the browser copy. For an actual prior build, set `FILMERRA_V1_DIST=/absolute/path/to/prior/dist` and run `node scripts/browser/migration.mjs` after building the new app. It checks exact raw baseline preservation, first edit, recovery, theme and sibling storage.

To verify the rename locally, build Filmerra and run `node scripts/browser/rebrand.mjs <old-build-directory>` with a retained pre-rename production build and Chromium available. The check creates a synthetic library in an isolated browser profile.

## URL-clean navigation

The primary views are selected by accessible navigation buttons, not URL fragments. Their namespaced `filmerra:view` sessionStorage value is validated and guarded; it is not library data. Recognized old hashes are migrated with History API replacement preserving path/query/state and no reload, including in existing browser profiles. New navigation must not push entries. Unknown or unavailable preferences never block the app. The recovery gate appears after refresh until the file is reopened; linked handles stay session-only.

## Startup and storage recovery

The static startup fallback runs independently of React and offers a user-initiated retry if the app or its assets fail to load. Preserve the fallback and the React error boundary. Recovery must preserve IndexedDB data and must never clear origin-wide storage, caches, or service workers.

If a save fails or another tab changes the library, export unsaved edits from the affected tab before explicitly reopening the file. If the browser copy is unreadable, use **Download original** before replacing it. **Check for previous copy** previews the most recently replaced recovery bytes for download only; it never activates a browser editing session.

See the [product requirements](../PRD.md), [design system](../DESIGN.md), and [progress ledger](PROGRESS.md).

## Resumable AI Sync

`src/enrichment/pending.ts` validates bounded export tickets and fingerprints the full canonical document with Web Crypto SHA-256. The existing Filmerra IndexedDB `documents` store holds only ticket metadata at `ai-sync:pending:v1`; there is no database or library-schema upgrade. `workingCopy.ts` performs ticket CAS/regeneration, and compares the expected ticket with the active raw baseline before the approved library write in one transaction. Ordinary committed edits/replacements invalidate the ticket. Keep native disk-write safety checks unchanged.

Run `scripts/browser/resumable-enrichment.mjs` against the production build to cover dialog close/reopen, page refresh, a real browser restart with the same persistent profile, cross-tab regeneration between review/apply, unchanged data after rejection, fresh approval and ticket consumption. Metadata unit tests cover bounded/corrupt records, full-content divergence at the same revision, concurrent first open and storage failure. The ticket is a correlation/integrity guard, not encryption or a boundary against other same-origin scripts.

- `npm run check:ux-daily` verifies the compact catalog, direct viewing actions, responsive sort focus, and exact file mutation or safe failure against synthetic JSON. Included in `npm run verify:ci`.
- `npm run check:ux` targets the read-only demo, editor/filter disclosure, exact pending AI ticket and unchanged data, historical raw safety and responsive behavior on the production bundle. Included in `npm run check:shell`.

## Performance and file-only upgrade verification

`npm run benchmark:local` builds production and reports diagnostic timings/DOM size for three isolated 1,000-title profile runs; set `FILMERRA_PERF_RUNS` to choose 1–10 repetitions. The same large-library correctness check runs once in CI, without a timing threshold. Use [RELEASE.md](RELEASE.md) for the version/changelog and owner release checklist.

Set `FILMERRA_PRE_FILE_ONLY_DIST=/absolute/path/to/previous/dist` for `node scripts/browser/upgrade.mjs` to exercise the prior browser-editing release. Confirm its exact raw journal survives the new recovery-only gate, the original file must be opened explicitly, and no rewrite occurs merely for reconnect. The existing shell suite now exercises supported file picker adapters, with no production test backdoor. `scripts/browser/file-only-safety.mjs` uses real Chromium Origin Private File System bytes behind the picker interface to cover exact write/readback. Use `npm run check:engine` after building for optional Chromium/Firefox/WebKit capability, visual and portable-file/AI-restart checks. See [RELIABILITY.md](RELIABILITY.md) for exact setup/evidence. Native OS dialogs, physical Safari/Firefox devices and actual cross-device/cloud-sync propagation are not proven by headless engine tests.

## Repository layout

Root product/design/agent documents, package and framework configuration, the public example JSON and served assets remain stable. Offline check scripts are in `scripts/checks/`; production-browser gates and local helpers are together in `scripts/browser/`. Run public npm commands from repository root. The optional large-library benchmark shares its correctness gate in `scripts/browser/large-library.mjs`. The current progress ledger points to preserved historical milestones under `docs/history/`.
