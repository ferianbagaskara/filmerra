# Inline Library edits · 29 December 2026

- Status and S–D / Unrated personal rating are directly editable in Library rows and mobile cards; no store/price fields or schema changes. Updates patch the current title by ID, preserve seasons, notes, priority, classifications and legacy metadata, and use the existing verified-file path. Unchanged values do not write or advance revision. One pending operation blocks repeat edits and the full editor remains available.
- Explicit 16px pencil + visible Edit matches Gimerra, aligned right with 32px desktop /44px touch targets. Native dropdown labels include the title. Focus stays on the control after save or moves to the results when filtering removes the row. Demo has badges only, no mutation controls.
- Failed saves report the requested value, keep recovery, and never claim file success. Failed selections cannot masquerade as saved editable values after retry/reconnect. Permission, quota, external-file and stale-journal guards remain intact. No persistence, AI contract or dependency change.
- Verification: Node 22.24.0/npm 10.9.9; full nonbrowser verify, 157 unit tests and 49 fixture checks, and all 15 production Chromium scripts pass. New focused suite checks actual OPFS file bytes, all ratings/null, keyboard status, no-op/rapid/delayed actions, progress/notes/legacy preservation, full-editor draft protection, failure/retry/reopen, filtered-row focus, eight viewport/theme combinations and read-only demo. Exact prior public-main build upgrade preserved raw recovery, theme, navigation and sibling data. Dependency audit has zero known vulnerabilities.
- Limits: official version-matched headless Chromium shell used; native OS picker UI is substituted by a Chromium-backed file adapter. Physical devices, Safari/Firefox and physical cloud-sync propagation were not exercised. No remote publication in this local step.

# File-only editing update · 29 December 2026

## CI standardization (local implementation; publication pending)
- Added the shared `CI / verify` gate for PRs to main, main pushes and manual checks; Pages upload/deploy is restricted to successful current-main push runs. Manual/PR runs cannot deploy; build token is read-only and deployments are serialized separately.
- Pinned Node/npm, runner, action commits and lockfile Chromium selection; preserved all existing app-specific checks behind `npm run verify:ci`. See [CI contract](CI.md) for local setup, historical-build checks, limitations and maintainer-required branch protection.
- Combined `npm run verify:ci` passes on Node 22.24.0/npm 10.9.9: 157 unit tests, 49 fixture checks, typecheck/lint/anti-slop/build and all 15 production browser scripts using official Chromium headless shell 161.0.8219.4. Workflow event/permission/rerun tests pass; actionlint passes except its unsupported `queue: max` key, checked against current GitHub docs. Hosted Ubuntu/Pages execution remains pending; no remote publication or settings changed.


Current storage contract supersedes historical browser-editing milestones below. Normal create/open/edit uses an actual writable JSON file. Existing browser data is retained as recovery-only, exact original and previous downloads remain available, and the demo is isolated/read-only. Refresh requires explicit reconnect. Pending AI metadata survives unchanged-file reopen; approved-fill success requires verified file save. Failed preflight preserves entered forms; failed file writes retain recovery and pause editing.

Validation: clean lockfile install; typecheck, lint, 156 unit tests, 49 fixture checks, anti-slop and production build passed. All 14 production Chromium scripts passed, including native-like file flows, Chromium-backed file-byte verification, exact legacy recovery, file transfer into a clean profile, pending AI resume after browser restart, file-failure/retry, cross-tab conflicts and responsive light/dark layouts. The actual prior UX build (same tree as the previous main) upgraded in place without losing raw data or sibling storage. Dependency audit: zero known vulnerabilities. No dependency or schema change.

Limits: native OS picker dialogs, physical mobile devices, Safari/Firefox and physical cloud-sync propagation remain manual checks. Existing file handles are session-only, so refresh deliberately requires reopening the JSON file. The optional historical pre-rebrand build scenario was adapted but not rerun because that build was not available; the actual immediately previous build and seeded v1 upgrade were verified.

## Historical implementation ledger

# Filmerra progress

## UX Comfort & Read-only Demo (2026-12-29)
- Added isolated preview of the real Overview, Library, Watchlist and Insights. Explicit read-only label and exit; temporary theme/navigation/filters and only a scoped session marker. Same-tab live hook, file handle and unload guard remain; newly refreshed demo does not open IndexedDB or hydrate the live store. Unsafe copies, unresolved disk/recovery, candidates and pending file/AI activity block preview. Editable example remains a separate action only for an empty library.
- Simplified welcome and title editor: title/type/status/rating first; series-only season progress; optional year/notes and priority/classification groups with summaries, retained typed values and invalid-field reveal/focus. All existing confirmations, archival fields and notes are preserved. More filters works on desktop and mobile with accessible count/active names, clear/reset and Library missing-details/AI shortcut. Four existing KPIs, viewing and watchlist behavior, insights, storage/backup controls and clean URL remain. Erra compact Browser copy has full accessible verified status.
- Verified `npm run verify` (153 tests in 12 files; 49 fixture checks, typecheck, lint, anti-slop and build), all 12 original Chromium scripts plus 16 new UX scenarios including 6 desktop/mobile theme combinations. Exact active/previous/ticket and legacy v1 raw bytes unchanged through preview; zero live IDB opens on refreshed preview; no linked-file I/O; pending picker/export, quota/volatile and disk-unsaved safeguards; exact old export preserved; duplicate tag and year errors open collapsed fields/focus; original migration, security, clipboard/review, storage recovery, cross-tab and 16 original geometry configurations pass. Actual previous public d317c8b build upgrade in the same profile passed twice, including exact final production bundle; npm audit 0 known vulnerabilities. No schema/dependency/domain/enrichment engine/persistence adapter changes, zero page/console/CSP/external network errors in focused browser suite. Native OS file pickers, physical mobile devices and Safari/Firefox not exercised; mocked handles and seeded legacy v1. No remote publication.

## Resumable AI Sync
- One bounded versioned metadata ticket preserves the same export across dialog closure, reload and restarting the same browser profile. Reconstruct only from the unchanged full validated document fingerprint; retain contract v2, exact export ID, private-field omission, object-identity guard, blank-only diff and separate tag approvals. Explicit new export supersedes old responses; committed edits/replacements invalidate pending metadata.
- Current-ticket and exact active-raw checks share the existing IndexedDB library-write transaction. Once a metadata write is issued, wait for the actual transaction outcome rather than reporting a read timeout. Stale/regenerated exports cannot apply across tabs. A rejected or quota-failed approved write leaves the active and in-memory library unchanged; the dialog keeps the reviewed proposal for explicit retry. Metadata failures show the in-page limitation and cannot bypass persistence. No library schema, dependency or remote-call changes.
- Verified `npm run verify`: 150 unit tests across 11 files, 49 fixture checks, typecheck, lint, anti-slop and production build. All 12 Chromium `npm run check:shell` scripts passed, including real same-profile browser restart, dialog reopen/refresh, metadata privacy, cross-tab regenerate after review, stale apply rejection, fresh approvals and consumption. Separate upgrades from retained actual pre-change v2 and legacy v1 builds passed without raw rewrite or sibling-data changes. `npm audit` reported zero known vulnerabilities. Native OS file pickers, physical devices and Safari/Firefox were not exercised; no remote publication performed.

## Local data and JSON safety hardening
- Shared 10 MiB/fatal UTF-8/64-level JSON boundary for v1/v2 libraries and AI responses; reject duplicate decoded object members and prototype-sensitive keys before schema/review. Canonical output and enrichment/disk export are bounded with compact fallback; ambiguous/unreadable original bytes remain recoverable. No schema, AI contract, feature or dependency change.
- Linked save/retry compares exact current browser and disk baselines before writable acquisition and staged commit, rechecks after readback; stale/blocked browser copy requires explicit reopen and retains export. Candidate confirmation warns on older same-dataset revision and different content at same revision, revalidates external file, and preserves atomic previous-raw backup. No claim of atomicity across IDB and native file operations.
- Reproduced a stale linked retry that wrote revision 3 despite newer revision 4 in another tab; targeted regression now prevents any writable. Parser red regressions now pass. Production browser security checks pass for staged/readback timing, blocked read, ordinary retry, malformed imports/recovery, older revision confirmation/cancel, and linked/concurrent candidate guards. `npm run verify` passed (134 tests in 10 files, 49 fixture checks, typecheck, lint, anti-slop and production build). All 11 Chromium `npm run check:shell` scripts passed with retained actual v1 and latest v2 builds at the same origin, plus standalone default seeded migration and asset-upgrade regression. The security browser check exercised real shared IndexedDB with synthetic file handles, both 320px themes, and no app/console errors or external requests. `npm audit` reported zero known vulnerabilities; no new dependencies. Native OS pickers, actual out-of-process filesystem races and physical mobile devices remain unverified. No remote publication.

## Erra Standard navigation and interface
- Unified desktop/mobile shell: 1200px including 24/16px gutters, 82/76px header, 50px desktop and 62px mobile floating dock, 40/44px controls, 20px semibold heading, 30/24px KPI, 24/16px card radii and 20/16px padding, 16px gaps. Welcome and standard editor/AI/progress dialogs share 560px width and responsive safe-area clearance. Preserve Cinema Frame, lavender and all actual file, classification and viewing features.
- Primary tabs are buttons with clean base URLs and guarded per-tab `filmerra:view` session state. Exact legacy hash routes normalize in place; keep path/query/state, no app history push or hard reload. Refresh auto-resumes the validated browser copy and selected view. No disk write or permission request on hydration; preserve honest Local draft and explicit reconnection. Switch/cancel/resume keeps the current tab and copy.
- Verification: `npm run verify` passed (120 unit tests across 9 files, 49 fixture checks, lint, typecheck, anti-slop, production build). All 10 Chromium `check:shell` scripts passed: clean navigation, file switch, 16 responsive viewport/theme combinations (320–1440px), editing, progress/Insights, AI Sync, recovery, seeded v1 migration and same-profile asset upgrade. Actual prior PR5 hash build and live PR4 schema-v1 build separately upgraded in the same browser profile; preserved exact raw working copy on boot, legacy values, prior recovery, theme and sibling data. Independent short-window checks at 320×480, 390×568 and 720×450 (200%-zoom-equivalent CSS viewport) passed for menu, title editor and AI Sync footer bounds. Native OS picker, actual device OS zoom and physical mobile hardware not checked; native-file behavior covered through mocked adapter.

## Tracking simplification and safe schema v2 conversion
- Approved scope: removed active movie/episode runtime and viewing-date fields; kept season/episode count and progress, status, year, notes, all Erra shell and file/recovery features. Personal rating S–D unchanged; watch priority P1–P5.
- Strict v1→v2 reader archives meaningful retired fields and maps old priorities without boot/disk rewrite. Confirmed replacement retains exact prior raw; first real edit saves canonical v2 with unchanged identity and incremented revision. Old v1-only apps cannot read v2; preserve original backup for downgrade.
- Starter category and experience suggestions seeded for new libraries; existing custom vocabulary and assigned labels preserved with no silent expansion. AI contract v2 accepts only approved blank fills and separate approval for truly novel tags; existing responses require a fresh export.
- Overview now shows Watchlist and Recently added (createdAt). Insights includes default Watchlist priority breakdown and aggregate series progress for known-count seasons, with explicit coverage. Removed time-based metrics.
- Verification: `npm run verify` passed (117 unit tests in 9 files; 49 fixture checks, typecheck, lint, anti-slop scanner, production build). Full Chromium `npm run check:shell` passed including 16 layout/theme combinations, create/edit/filter/progress, AI review, file and quota recovery, seeded v1 and current-build upgrade. Additional actual previous build (main dbabb43f) to v2 in the same persistent Chromium profile retained exact original raw bytes on open; first edit preserved archived history and IDs/revision; previous-copy recovery, theme and sibling origin storage passed. Native OS pickers and physical mobile devices were not exercised; file behavior was also tested through the mock File System Access adapter.

## Unified Erra family layout (implemented locally)

- Adopted the approved Finerra/Gimerra/Filmerra concept geometry: 1200px container including 24px desktop/16px mobile gutters; 82px airy header and centered 50px dock with 40px desktop/44px touch controls; 20px page heading, 30px desktop metric values, 24px/16px card radius, 20px/16px padding, 16px section/grid gap. Sample disclosure shares the heading row. Four existing Filmerra metrics and all viewing actions are retained, including runtime coverage and explicit series estimate. The 156px desktop KPI baseline can grow for real data, and the catalog combines title and metadata in a compact accessible edit target. Title editor is 560px wide on desktop.
- Theme-aware status colors and 6px semantic meters, floating mobile dock, keyboard focus, responsive layouts, and the existing three-action file menu use the same family grammar. Storage, schema, domain calculations, enrichment contract, and dependencies did not change.
- `npm run verify` passed (99 unit tests, typecheck, lint, schema/JSON fixture, anti-slop, production build); full Chromium `npm run check:shell` passed. A dedicated synthetic 28-title layout regression verified exact Overview values, 16 viewport/theme combinations (320–1440px), actual 82px/50px/40px shell and 128px/156px desktop KPI rhythm at 1440px, sample labeling, touch targets, all view captures, 560px dialog, keyboard, exact exported JSON, and real forced unsaved/linked-disk warning headers at 960/390/320px. Full browser suite also exercised catalog interactions, AI Sync, conflicts, quota/recovery, and same-profile upgrade. Physical devices, native OS picker and native browser zoom remain unverified. No remote publication performed.

## Compact file menu and safe switch view (implemented locally)

- Match the Gimerra file menu: Local draft and local-browser status, filename, Download backup JSON, AI Sync (Prompt & Merge), and Close / Switch file. Linked disk saves and failures retain their distinct truthful status and actual filename.
- Close / Switch file leaves the library view without deleting or replacing the active copy; Resume current library restores the view without changing the revision, and existing validated candidate confirmation/recovery controls protect replacements. The current file link remains session-only. No document schema, storage adapter or file-link change.
- `npm run verify` and the entire Chromium `npm run check:shell` suite passed. New file-menu browser coverage checks the three actions, responsive popover in both themes at 1440/768/390/320px, keyboard focus, cancel/resume and reload without changing the document, exact JSON backup, linked file names, successful linked saves, conflict warning/retry, confirmed linked-file replacement and recovery of the prior copy using mocked file handles. Native OS pickers were not exercised.

## Gimerra visual and interaction alignment (implemented locally)

- Reworked the shell, toolbar, catalog presentation, dialogs, KPI cards and semantic chart bars using the current Gimerra visual grammar. Filmerra keeps the Cinema Frame, lavender accent and four distinct movie/series views. DESIGN.md records the revised layout.
- Domain, persistence, enrichment and startup/recovery contracts are unchanged; no dependencies added. Verified strict TypeScript, ESLint, 99 tests, JSON validation, anti-slop and production build. Full Chromium production browser suite passed, including keyboard-exclusive popovers, theme selection, 960–1200px desktop header fit, mobile filters, draft-discard confirmation, catalog editing, AI approval, quota/conflict recovery and same-profile upgrade. Independent final Chromium QA passed all 351 checks against the completed build with no recorded findings or app errors: populated views in both themes at 1440, 1200, 1120, 1024, 960, 768, 390 and 320px, simulated 200% CSS zoom, sampled small-text contrast, keyboard focus and dialog behavior, exact document export/reopen, sibling-app keys, discard protection, and an edit saved and reloaded with exactly one revision and unchanged other records.
- Physical mobile devices, native OS file pickers, and screen-reader output were not verified. Remote CI and publication remain pending.

## App-family onboarding and file parity (local draft)

- First launch uses a centered connection gate with open/create/example actions. Existing working copies open in place; no storage keys changed. A compact header status menu and Settings gear align with Finerra/Gimerra.
- Optional session-only direct JSON saving preserves the IndexedDB copy and verifies file contents before and after writes; refuses external changes and nonempty new-file targets. Browser-only import/export remains available. Persistent file handles remain deferred.
- Example data is synthetic and loads only when no working copy exists. File, permission and conflict behavior are covered by adapter tests. Browser integration and full CI are pending until the new flow can be verified.

Status: The GitHub Pages workflow is ready for review. The Pages publishing source and first hosted run still need verification.

- The Overview browser test now waits for the Log episode dialog to close after Escape and checks that the original trigger receives focus. A controlled production-build run reproduced the assertion racing the dialog's deferred focus restoration. The updated Overview check passed five consecutive runs, and `npm run verify` and `npm run check:shell` passed.
- CI uploads `dist` only after verification and browser tests pass on a push to `main`. The separate deployment job uses the same artifact and the `github-pages` environment. Set the repository's Pages publishing source to GitHub Actions if needed before the first deployment.
- Workflow YAML and the branch/event gates passed local checks. `npm run verify` passed with 85 tests, `npm run check:shell` passed against `/filmerra/`, and the retained-build regression preserved the existing library, theme, and sibling data. The dependency advisory check could not reach the npm registry.

- The catalog browser test now waits for the Watchlist results region after hash navigation and checks the exact ordered rows within it. With hash-change delivery held, the old test read the Library rows.
- `npm run verify`, the standalone production catalog test, and `npm run check:shell` passed. The shell check loaded the production assets under `/filmerra/`, and the retained-build upgrade reopened the same library after the path change.

## Filmerra rebrand

- Updated the wordmark, page titles, metadata, startup and recovery copy, download names, package metadata, README, product docs, and repo skill descriptions. Kept the Cinema Frame and lavender accent.
- Kept the legacy IndexedDB and theme keys and the v1 backup and enrichment contracts. Existing working copies, dataset IDs, and revisions require no migration. The app still uses explicit JSON import and export.
- Local verification passed typecheck, lint, 85 unit tests, synthetic JSON validation, anti-slop, and production build.
- A same-origin Chromium check opened a retained pre-rename build, saved a library, and opened Filmerra in the same profile. The working-copy JSON matched byte for byte, including dataset ID and revision. The theme preference and sibling storage and cache survived.
- `npm run check:shell` passed on the production build. Checked startup recovery, library import and export, AI Sync, and the wordmark in both themes at desktop and mobile widths.
- The production base is `/filmerra/`. The previous path is retained in the browser regression that loads a pre-rename build.

## Rename compatibility review

- Reproduced a cached pre-rename page referencing a removed entry bundle. Manual retry reached Filmerra but dropped the Library route. The startup script now reloads the current URL, preserving the view and the existing pending-edit prompt.
- `node scripts/rebrand.mjs .local/phase5-dist` passed in Chromium using the retained pre-rename production build. Same-profile recovery preserved the exact exported JSON, theme, and synthetic sibling storage and cache. A backup from the pre-rename build imported onto a different local origin and exported byte for byte after reload.
- A separate build at the test-only `/filmerra-review/` base passed the same-origin path move and the cross-origin backup import. The README documents manual migration. Live Pages routing, redirects, and cache behavior remain unverified without a confirmed target.
- Renamed the repo skills, synthetic fixture, and internal document type. The old spelling remains only in legacy storage identifiers, deployment path references, and compatibility checks. `npm run verify` and the retained-build migration check passed again.

## Decisions
- Four pages: Overview, Library, Watchlist, Insights.
- Cover-free, no recommendation dashboard or franchise tracking.
- BYO-LLM blank-only JSON enrichment included: watch priority, category and watching experience, with review and approval.
- FINANS technical foundation; Gimme library workflows; lavender anti-slop visual identity.
- Selected logo 06 Cinema Frame (four frame corners, two lavender subtitle lines).
- Existing-session upgrade reliability, static startup fallback and scoped non-destructive recovery are mandatory.
- Portable versioned local JSON; no backend or remote API.

## Library journey
- Strict v1 movie and series schema, separate vocabularies and synthetic example. Validated import previews the filename, ID, revision and count. UTF-8 JSON limit is 10 MiB.
- Add/edit, duplicate warning, confirmed delete, series seasons, responsive Library and a derived Not Started Watchlist. No AI integration.
- Browser-only working copy with atomic IndexedDB comparison against the original snapshot. Previous slot holds one replaced document, not edit history. Conflicts require export/reopen. Malformed JSON stays downloadable.
- File mode is explicit import/export. A browser save does not update an opened file. Export backups before clearing storage. No worker or automatic reload.
- Schema and storage tests preceded implementation. Browser journey initially failed at Create library. Independent review prompted visible row edit icons.
- Earlier dependency audit found zero vulnerabilities. No dependency changes for catalog controls.

## Library and Watchlist controls
- Combined normalized title search, media type, status, rating, priority, category and experience filters. Needs enrichment counts titles missing priority or either tag set. No proposals or network access.
- Title A–Z is the Library default. Watchlist defaults to S through D then unassigned, with optional On Hold. Five sorts, deterministic ties, live count and clear filters. Filters reset on view or dataset change and never enter the document.
- Start watching and Resume use the existing revisioned save path. Neither action infers progress, ratings or viewing dates.
- npm run verify passed locally including strict TypeScript, ESLint, 67 Vitest tests, synthetic JSON, anti-slop and production build.

## Browser evidence
- Chromium catalog tests passed with seven synthetic records. Combined filters, all five sorts, empty results, keyboard reset, filtered editor access and export equality passed. Start and Resume each persisted one revision across reload.
- Reviewed both themes on desktop and mobile. Checked tablet overflow, long title wrapping and mobile navigation clearance. Full shell, storage failure and same-profile upgrade regressions passed again.
- npm run check:shell passed against the legacy base in Chromium. Shell at 1440, 768, 390 and 320px in both themes. Inspected populated desktop and mobile Library and light/dark editor captures.
- Created a library, added and edited both types, reloaded, exported JSON, opened the synthetic fixture, restored the previous library, compared exported data and reopened the export. Checked duplicate, validation, type change, discard and deletion flows.
- Verified invalid version rejection, injected quota failure with export and retry, stale tab conflict, damaged copy download, blocked IndexedDB, missing scripts and manual recovery. Browser console checks caught and verified fixes for CSP font and dialog style errors.
- Swapped two same-schema production builds at the same origin in one persistent profile. Edited title, theme and sibling storage/cache survived refresh. This simulates new assets, not a migration.

## Phase 3 · Overview and viewing progress
- Overview derives title counts, active titles, the five most recent titles with recorded viewing dates, and the movie/series breakdown from the working copy.
- Known watch time combines completed movie runtime and estimated series minutes. Coverage counts completed movies and watched episodes separately. Missing runtimes are excluded.
- Log episode confirms a local viewing date and advances one episode. Unknown totals require a choice between continuing and starting the next season. Known season ends require confirming the next season. Series completion stays manual. Mark watched explicitly completes an active movie.
- Quick actions use the existing revisioned save and recovery path. No schema migration. The title editor remains available for corrections and seasons outside the quick-log choices.
- Targeted tests went from failing to six passing. npm run verify passed strict TypeScript, ESLint, 73 tests, JSON validation, anti-slop and production build.
- Chromium verified Overview in both themes at 1440, 768, 390 and 320px, keyboard focus return, local date defaults, explicit season selection, and saved revisions across reload. A forced quota failure preserved the pending episode for export and retry. npm run check:shell passed the full browser suite including same-profile production upgrade.

## Phase 4 · Insights and resilience
- Insights derives completion from all library titles and shows status, media type, known viewing time by type and personal rating counts. Series time is estimated with explicit runtime coverage.
- Taste shows the top five tags per family among S/A-rated titles, with sample and tagged-title counts. Each normalized tag counts once per title. Categories and watching experiences remain independent.
- Targeted Insights and Overview tests passed (9). npm run verify passed strict TypeScript, ESLint, 76 tests, JSON validation, anti-slop and production build.
- Chromium verified empty Insights, keyboard access, metric updates after a Library rating edit, and light/dark layouts at 1440, 768, 390 and 320px. Inspected populated desktop and mobile renders. Shell, import/export, conflict and recovery regressions passed. The initial Insights browser assertion timed out on the percentage alone. After pinning the test locale and asserting the full completion summary, the targeted browser run and same-profile production upgrade passed.
- Existing import/export and recovery satisfy this phase through the current working copy. Optional offline support remains deferred.

## Phase 5 · AI Sync
- Files and the Library enrichment filter open AI Sync. The minimal snapshot includes stable IDs, revision, rating and classification context, eligible fields and both vocabularies. The prompt and JSON can be copied together or exported separately. Users share them manually.
- Pasted or uploaded JSON is validated against the active export. Review shows blank-to-filled proposals and reasons for blocked fields. Apply requires selecting each fill and independently approving any new tags it uses. Existing values and protected fields survive. An approved batch saves as one library revision with the existing conflict and recovery flow.
- Six focused tests passed after the initial missing-module failure. npm run verify passed strict TypeScript, ESLint, 82 tests, synthetic JSON, anti-slop and the production build.
- npm run check:shell passed against the production build, including the same-profile upgrade regression. Chromium exercised copying, downloading, pasted/fenced and file responses, cancellation, stale responses and independent approvals. Verified both themes at 1440, 768, 390 and 320px, keyboard focus return, and inspected desktop/mobile renders. Replacing the inline-style overlay with the existing overlay cleared the production CSP violation.
- A simulated quota error left the durable document identical to the original and the approved changes exportable. Retry persisted exactly one revision, verified after reload. An edit from another tab between preview and apply triggered conflict recovery and preserved the newer copy.
- Focused data-integrity review fixed two reproduced defects. Duplicate JSON members were collapsed by parsing, including repeated revision keys, title IDs within a fill, and escaped equivalents of field names. Review and apply now reject them. Same-name records are distinguished by type and year, with the stable ID shown when those also match.
- Three focused regression tests were added. npm run verify passed 85 tests and all project gates. The data-only Chromium journey verified duplicate-member rejection, approval reset on re-import, stale responses, quota retry, reload and conflict protection. General visual review was outside this follow-up.

## Phase 6 · Parity QA and deployment review
- Fixed three reproduced defects. Library and Watchlist edit buttons now expose title metadata as a description so their accessible names match their visible labels. Scroll clearance keeps focused rows above the mobile navigation. Zod no longer probes runtime code generation under the production CSP. The catalog regression covers all three. The AI Sync browser test now waits for focus restoration before asserting it.
- npm run verify passed strict TypeScript, lint, 85 tests, synthetic JSON, anti-slop and the production build. An isolated npm ci from the lockfile passed. npm audit reported zero known vulnerabilities.
- Chromium, Firefox and WebKit passed all four views at 1440, 768, 720, 390 and 320px in both themes. Checked long titles, keyboard focus, dialog trapping, mobile navigation clearance, and import/export after reload. Inspected desktop and mobile captures. Axe reported zero automated WCAG A/AA violations across the audited Chromium states. Dialog focus trapping was checked separately with the keyboard.
- npm run check:shell passed under the legacy base. Verified missing entry, preload failure, manual retry without a reload loop, blocked or damaged storage, quota failure, stale-tab conflict, and AI Sync. A retained Phase 5 build upgraded to Phase 6 in one persistent profile. Its library, theme and sibling storage survived. Cancelling a retry with pending changes preserved the exportable edit, which persisted after retrying the save.
- Production assets loaded locally under the intended base path and restrictive CSP. Browser checks observed no outbound requests, and the artifact scan found no fixture records or private-key markers.
- Playwright setup pruned older cached browser binaries under D:/ai-tools. Chromium verification used Chrome 159 under D:/ai-tools/tmp.

## Limits and next milestone
- Unsubmitted drafts and failed writes remain in memory. Navigation prompts cannot protect against a process crash. Export unsaved changes before leaving. Storage access is required to start a library.
- Browser coverage was headless on Windows. Physical mobile, native browser zoom and screen-reader sessions remain unverified. Direct file handles, schema migration and offline support remain deferred.
- AI Sync keeps the active export in the initiating tab. Reloading or closing the tab requires a fresh export. No provider was contacted in verification.
- Remote CI and a hosted smoke test remain pending. No push or deployment occurred.
