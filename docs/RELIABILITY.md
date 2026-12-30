# Filmerra reliability and device checks

The JSON file is the portable library. An IndexedDB journal is a local emergency recovery mechanism, **not** a synchronized browser copy. Use synthetic records for testing; do not copy personal JSON into source, CI, bug reports or benchmark output.

## Automated evidence and limits

Run `npm run verify:ci` with the pinned Node/npm/Chromium toolchain in [CI.md](CI.md). The gate includes release metadata/Erra pin verification, the original unit/fixture/build checks and 21 production browser scripts. It preserves the existing file-only, strict JSON, recovery, same-origin sibling-data, startup, migration, AI approval/resume, responsive/welcome/dialog/inline and border-role tests. The reliability pass adds two gaps, rather than duplicating the existing UI suites:

- `portable-profiles.mjs`: independent browser contexts and recovery journals backed by actual temporary synthetic JSON files. Both open the same bytes; A's verified write becomes visible to B, whose stale save is refused without another write. B downloads its prior exact recovery, explicitly reopens the latest file and keeps previous bytes. A same-revision external note/raw modification also refuses a stale edit; preview warning/cancel preserves the old journal, explicit acceptance uses the current file. A real downloaded backup then transfers to a different filename and clean third profile, where another edit preserves all other fields and affects only that file. The unsupported browser remains read-only. The existing OPFS-backed browser scripts separately exercise real browser file-data writes and injected write/permission failures.
- `large-library.mjs`: 1,000 movie/series records with real filters/sort, Overview/Watchlist/Insights, full editor on a narrow viewport, verified inline saving and large AI export. It checks the actual rendered row and control counts, data and file outcomes, not machine-speed thresholds. `npm run benchmark:local` builds the app and reports three diagnostic runs by default; `FILMERRA_PERF_RUNS=1..10` adjusts repetitions. CI runs one correctness pass and prints measurements without asserting a timing target.

Cross-profile shared-file access in the new test is a **sequential materialized-bytes simulation**, not a physical cloud provider or an atomic filesystem/IndexedDB transaction. The app compares exact file and journal baselines and verifies readback; it cannot make simultaneous writes safe while another device is offline or when new cloud bytes have not reached this device. A rejected preflight edit is not committed to disk or journal. The failed selection/recovery guidance remains visible; download the recoverable existing version, reopen the latest file, then review/reenter the intended change. Never blindly overwrite a newer file.

Portable backups retain the full library. Original imported raw bytes (including supported v1 whitespace and archived values) are retained on unchanged reconnect; a deliberate edit can use canonical compact journal JSON and pretty-printed disk JSON. Compare parsed data, identity and revision rather than expecting generated backups to use the same whitespace after mutation. Pending AI export metadata is **browser-profile local**. Reopen the unchanged file in the same profile to resume a pending export; on a different device/profile, start a fresh export. The test verifies that a different-profile response is rejected even when the transferred file contains the same dataset/revision, and that fresh approved blank-only enrichment saves correctly.

The existing design gate exercises 320/390/768/1024/1440 (and intermediary) CSS widths in both light and dark themes, actual navigation/header/control geometry, keyboard/focus, dialogs, long content/bottom-dock clearance and no horizontal page overflow. Inline-library tests cover full option labels/arrow and Edit-cell fit across 20 viewport/theme combinations; welcome tests cover supported/unsupported creation and recovery at eight theme/viewport combinations. The additional welcome-layout contract checks real 320×480 and larger viewports, both themes, a 20px Chromium default font (including the rem breakpoint), coarse-pointer desktop targets, exact action/frame/typography geometry, natural scroll, focus and synthetic file open/create/recovery/switch; it also covers damaged/previous/blocked and unsupported states. The default upgrade test swaps two real asset graphs from one source tree. For an actual previous file-only production release use `FILMERRA_PREVIOUS_DIST=/absolute/path/to/prior/dist node scripts/browser/upgrade.mjs` after building the current app; older historical fixture options remain in [DEVELOPMENT.md](DEVELOPMENT.md). Do not equate the same-source marker graph with a different historical source release.

## Cross-engine release-candidate checks

After building, run the optional gate for each lockfile-matched engine in addition to the required Chromium CI. Install the official Playwright browser binaries and normal host dependencies; no production library or runtime service is added.

```sh
npx --no-install playwright-core install --with-deps chromium firefox webkit
npm run build
FILMERRA_ENGINE=chromium npm run check:engine
FILMERRA_ENGINE=firefox npm run check:engine
FILMERRA_ENGINE=webkit npm run check:engine
```

On PowerShell, set `$env:FILMERRA_ENGINE = 'firefox'` (or another engine) before `npm run check:engine`. `CHROMIUM_PATH`, `FIREFOX_PATH` and `WEBKIT_PATH` can select exact installed executables; omit them for the lockfile browsers. Run from repository root. Missing runtimes or an engine failure must be reported, not silently counted as a pass. Normal `verify:ci` remains the full required Chromium gate; this optional command does not require two extra engine downloads for each PR.

- `scripts/browser/cross-engine.mjs` observes actual native picker availability before installing any test adapter. Unsupported engines must keep Open/Create disabled with explanation, support exact retained recovery downloads, and offer a read-only demo. It verifies both themes and normal/short widths at 320, 390, 768, 959, 960, 1024, 1200, 1280 and 1440px. The second stage uses a test-only picker backed by actual temporary JSON to test the linked UI, meaningful borders and native select text/arrow fit, menus, editor/progress dialogs, keyboard focus, bottom-dock clearance, reload and unchanged file bytes. This does **not** establish native writable file-picker support on an unsupported engine.
- The existing `portable-profiles.mjs` and `resumable-enrichment.mjs` journeys run through the selected engine, preserving exact synthetic file saves and raw recovery semantics, separate-profile transfer and stale-save refusal after new bytes materialize, same-profile browser restart and AI export identity/regeneration/approval guards. The damaged candidate-confirmation regression in the required Chromium gate verifies original raw download availability after permission, external-file and journal failures, and valid recovery after a post-replacement verification failure.
- Strict console, page, CSP and unexpected outbound request assertions are not weakened. Playwright's WebKit screenshot utility itself was isolated to cause an inline stylesheet CSP violation even with caret masking disabled; ordinary app actions did not. Automated screenshots are therefore omitted only for WebKit in this gate while all actual geometry, keyboard, native capability and app CSP checks remain. Diagnostic visual captures are separate from verification; there is no change to the app CSP.

### Observed maturity candidate evidence · 30 December 2026

Pinned Node 22.24.0/npm 10.9.9 and Playwright 1.66.1 on the Linux cloud test host; actual production build at `/filmerra/`, prior public-main baseline `3bb45ce98fcc4845d5ba670c4e251a179d7914a5`. All three optional engine gates passed on the maturity candidate:

| Actual headless engine | Native open/save picker APIs | Responsive and keyboard checks | Synthetic shared-file and AI restart |
| --- | --- | --- | --- |
| Chromium 161.0.8219.4 | Both available; no native dialog invoked | 36 configurations pass | Pass |
| Firefox 162.0.1 | Neither available; disabled write actions, recovery/demo pass | 36 configurations pass | Pass |
| WebKit 27.2 | Neither available; disabled write actions, recovery/demo pass | 36 configurations pass | Pass |

All 108 configurations retained the Erra frame, visible full fixed status/sort/rating/priority option labels, real native interaction, editor/footer reachability, focus and final-row clearance. Long custom tag values remain fully described by visible active-filter summaries. WebKit's extra gray native select bevel was reproduced and removed without relaxing CSP or replacing the actual native `<select>`. Chromium/Firefox automated screenshots and separate WebKit diagnostic captures were visually reviewed. The required Chromium regression also reproduced and corrected the damaged-recovery candidate confirmation failure before/after journal replacement. All evidence is synthetic; no personal library, native OS picker UI or physical device/provider interaction was used.

On real supported desktop browsers, verify the native picker and permission dialogs manually before claiming those OS/device combinations. Playwright Firefox and WebKit are browser engine coverage on a Linux test host, not a promise that physical Firefox, Safari, iOS or another OS exposes writable file pickers. Record exact engine version/capability, QA commit and limitations; never reinterpret synthetic picker success as supported native editing.

## Baseline performance (informational)

Measured on 29 December 2026 from reviewed public-main `3fff35c3b63df9525fd846a8a3b99a56b12dc5c6`, Linux cloud executor, Node 22.24.0/npm 10.9.9, official Chromium headless shell 161.0.8219.4, local production preview under `/filmerra/`, no CPU/network throttling. Three fresh browser contexts within an already running headless process, 1440×900 main measurements, both themes, actual temporary synthetic files behind the picker adapter (not native picker dialogs or network latency). The generated 657,860-byte UTF-8 file includes 1,000 titles (600 movies, 400 series, 1,200 season records with known/unknown totals, notes/tags/ratings/status/priority). Measured elapsed wall time includes scripted UI action/readiness and adapter overhead. Values are medians, not a performance promise or gate:

| Phase | Median |
| --- | ---: |
| Cold-profile welcome ready | 143 ms |
| Open and verify file + Overview | 519 ms |
| Populate Library | 912 ms |
| Sort complete library | 647 ms |
| Search to one title | 212 ms |
| Verified inline file save | 877 ms |
| Clear search to all titles | 755 ms |
| Watchlist view | 372 ms |
| Insights view | 57 ms |
| Prepare AI export | 117 ms |

Library had 44,032 total DOM elements and exactly 2,000 inline selects for 1,000 rows, a **single** responsive record tree, not duplicate desktop/mobile trees. The AI export was 377,334 bytes and omitted private notes/progress/archive fields. One pinned build measured 0.939 s wall time (Vite reported 394 ms for its build); built JavaScript was 455,025 bytes (136,799 bytes with Node's default gzip), CSS 56,392 bytes (9,916 gzip); fonts bundled locally. No production-code performance optimization introduced in this pass: measurements identify no hidden duplicate render or correctness issue warranting new pagination/virtualization or relaxing file verification. Revisit with comparable measurements if larger libraries or real low-end devices demonstrate unacceptable latency; preserve accessible controls and file integrity rather than optimizing a synthetic metric.

## Manual device checklist (not run on physical devices in this pass)

Use a disposable synthetic file. Keep both original and backup until the full round trip is confirmed.

| Target | What to verify manually |
| --- | --- |
| Windows desktop | Supported Chrome or Edge: actual Open/Create picker, writable file in a local or fully synchronized folder, save/readback, cancel and permission denial. Confirm actual file path and bytes in File Explorer. Use `Get-FileHash path-to-file.json -Algorithm SHA256` if exact bytes must be compared. |
| macOS desktop | A browser exposing both writable file pickers (e.g. supported Chrome/Edge configuration): actual picker permission, local/synced folder, save/readback/reopen; confirm file in Finder. `shasum -a 256 path-to-file.json` can compare actual transferred bytes. Safari capability/behavior remains unverified; if unsupported, editing must remain disabled. |
| Android/mobile or other engines | Confirm actual capability. If both pickers are unavailable, Open/Create must be visibly disabled with guidance, Try demo read-only, and recovery downloads available if present. No editable browser fallback. If a device genuinely supports both, perform the same synthetic real-file/permission test before claiming support. Transfer the actual JSON to a supported desktop for editing if necessary. |
| Cross-device or shared cloud folder | Test actual sync propagation, file chooser location, revision/identity and explicit reconnect using the procedure below. Do not assume a sync provider has uploaded/downloaded the latest file or serializes writes; verify it. No simultaneous/offline-edit safety claim. |
| Real zoom/touch/assistive tech | Test text scaling, 200% browser zoom, keyboard Tab/Shift+Tab/Enter/Escape focus restoration, screen reader labels, touch controls, long status/rating/title and short modal footer. Existing CSS viewport simulations are not physical-device/browser-zoom or screen-reader tests. |

### Safe file-transfer and stale-file drill

1. On a supported source browser, create/open a synthetic JSON file. Add a movie and a series, including season/episode progress, rating, priority, tags and notes. Make an inline change; wait for **Saved to file**. Download backup JSON in **Files** and keep the actual saved file. Record its dataset ID, revision, title count and a few known values. On a cloud folder, wait for the provider to finish synchronization and verify the intended latest file's contents; no pending edits.
2. Close/switch the source app to avoid concurrent editing. Transfer the **actual saved JSON** or its full exported backup; don't rely on browser storage. On a supported destination browser, choose **Open existing file**, inspect the file preview (title count, ID, revision), then **Open library**. If recovery warns about older or different same-revision data, download that recovery first and choose deliberately. Confirm the rich fields, edit one title and wait for a verified save. Reload/reopen the transferred file, verify its values and revision, then transfer the latest file back to the supported source only after synchronization finishes. Theme and browser-local AI metadata may require re-selection; the library does not carry those browser records.
3. On two isolated test profiles/devices using only synthetic data, open the same baseline file. Let A finish one verified write and **ensure the new bytes have materialized on B** (compare a hash or read the actual file). Without reopening B's stale app, attempt an edit. B must block saving and offer recovery; verify the actual file retains A's revision. Download B's recovery, reopen the latest file, and reenter any still-intended change after review. A file that is still old on B because synchronization has not finished cannot be reliably detected as stale; avoid this situation in everyday use. Do not test simultaneous/offline writing on valuable libraries.
4. For BYO-LLM, retain a prompt/JSON export in an unchanged same browser profile; close the dialog and refresh/reconnect, confirm the export identity resumes. In a different profile use a fresh export; do not paste another profile's response and expect it to apply. Confirm approved blank-only fills and actual file verification, and no changes to personal ratings/notes/progress. On any failure, keep recovery and verify before continuing.
5. Before a release, repeat on desktop/tablet and narrow mobile CSS widths (320, 390, 768, 1024, 1440), light/dark, welcome/open/create/switch, modal/cancel/discard, Library status/rating and filters, AI and error/recovery states. Check current file/revision, no clipped controls or hidden focus, and no unexpected network requests. If checking a real prior public version, preserve its exact build and exact recovery, not just a different build marker.

Record device/browser version, file/storage method, exact tested release commit, pass/fail/not-run and any blocker. Keep physical-device, file-picker, cloud-sync, Safari/Firefox and assistive-technology evidence separate from local Chromium and hosted CI results. See [RELEASE.md](RELEASE.md) before an owner-approved release.

## Future origin separation (owner-controlled, not implemented)

The Erra apps currently share the `https://ferianbagaskara.github.io` origin under separate paths. Namespaced IndexedDB/localStorage keys reduce accidental collisions but are not a security boundary against another same-origin script. Distinct per-app HTTPS hostnames would provide separate browser origins. Do not change DNS, Pages custom domains, base paths or redirects until the owner approves and the new HTTPS endpoints are verified.

Before any approved move:

1. Reconnect the latest real JSON on the old origin and confirm **Saved to file** and actual readback. Download a separate full backup, plus the exact current/previous recovery or unreadable original if different. Record dataset ID, revision and a SHA-256 hash of each actual saved/backup file where possible; keep each version separately and close all editing sessions. Do not assume the file and recovery bytes match merely because one is newer.
2. Keep the old origin available until every needed recovery is downloaded. A redirect alone cannot transfer browser storage and could strand recovery. Never delete all origin storage, caches or journal keys to force a migration.
3. On the verified new HTTPS origin, explicitly open the intended latest JSON, compare dataset ID, revision, counts and known fields, then verify a deliberate synthetic save/reopen. Reopen your real file only after checking the backups. No programmatic cross-origin journal transfer or automatic file connection; select theme again and regenerate any pending AI Sync export from the unchanged file on the new origin. Do not reuse an old profile's AI ticket/response.
4. After the owner confirms data and recovery on the destination, decide separately when to retire the old path. Keep the old backup and exact raw recovery until that decision.

No DNS, domain, redirect or storage migration is performed by this maturity pass.

## Accessibility and onboarding regression

The required `verify:a11y` gate opens the actual production base path and
covers both light/dark themes at desktop 1440×900 and narrow 320×480 CSS viewports, a real Chromium 20px
browser default font preference, keyboard skip and navigation, clipped focus inside short modal scroll bodies, native file
and appearance disclosures and ordinary Tab departure without focus theft, recovery-first action order, focus after opening/creating/cancelling, Library
controls, progress/editor/confirmation and AI Sync modal keyboard loops,
visible validation/error associations, approval diff descriptions, recovery
and unsupported-browser guidance. It reads actual synthetic temporary JSON
files and asserts that review/cancellation does not mutate them; fresh
creation writes an empty verified document. The existing cross-device,
file-only, large-library and prior-build gates remain required.

An optional separately obtained external axe-core 4.14.1 audit, invoked by
the pinned `AXE_CORE_PATH` listed in [CI.md](CI.md), checks the same production
screens. It reports violations and incomplete checks without disabling rules.
Dynamic modal focus/hidden-background relationships and contrast under
overlapping surfaces need manual assessment even if the automated check has
no violations; the actual keyboard loops and measured visible controls
provide separate evidence, not screen-reader certification. These test
viewports and font settings are reflow evidence, not a physical device,
actual browser UI 200/400% zoom or assistive-technology audit. Exercise native
picker, screen reader, browser zoom and device touch using synthetic data before
a release; record results and any unresolved issue. No automatic sync,
writable browser-copy fallback, storage/schema or AI approval change.
