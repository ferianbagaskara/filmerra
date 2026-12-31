---
name: filmerra-verify
description: Verifies a Filmerra implementation, regression fix or release against product scope, runtime schema, typecheck, tests, production build, anti-slop and responsive data-safety checks.
---

# Verification gate

Start from package.json, PRD.md and DESIGN.md. Do not claim commands passed unless run.

1. Run project typecheck (verify referenced tsconfigs are actually checked), unit tests, production build, anti-slop scanner and synthetic JSON validator when available. For the scaffold, establish these scripts and wire them into CI.
2. For domain edits, verify canonical schema, expected status/progress, tags and derived metrics. For storage edits, load filmerra-local-json and run its failure/conflict/isolation matrix. For AI Sync changes, load filmerra-llm-sync and verify blank-only enrichment, diff, approval, rejected tampering and stale responses.
3. For UI changes verify desktop, tablet and narrow mobile, light/dark, keyboard, focus and meaningful empty/error/disabled states. Confirm filters and editing using a synthetic title through the real entry point; check no overflow or bottom-nav overlap.
4. For release, preview built output under target base path; verify app asset requests and optional offline/scope handling. Run the existing-browser upgrade regression in filmerra-startup-recovery (old/new build, same persistent profile); a fresh browser alone is not adequate. Inspect network requests for unintended outbound calls and inspect build/commit for personal data or secrets. Run dependency advisory scan and review material findings.
5. Report commands + pass/fail, manual checks, limitations. Fix failures within scope or record the exact blocker; never waive a data-safety or build gate to claim completion.

No deploy or public repo change is implied by verification.


For schema/priority changes, verify both legacy and canonical fixtures, exact raw baseline/no boot rewrite, first real edit, existing-profile and previous-copy recovery, linked file conflicts, stale AI envelope rejection, vocabulary approvals, and derived metrics with unknown episode totals.

Erra Standard regression: exact legacy hash -> clean URL (path/query/state preserved), keyboard button navigation and no history pushes/hard reload, last-tab refresh, storage/history denial, sibling storage intact, switch and cancel, and honest linked-file reload. Assert header 82/76px, KPI 30/24px, 560px welcome/dialog, long status and safe-area/overflow checks in both themes.

Safety regression: run the strict JSON, fake-indexeddb and file-link tests and production `scripts/browser/security.mjs`. Assert no disk writable for stale retry or failed browser read, abort staged bytes on newer browser commit, honest post-write conflict, valid retry, old-revision cancel/confirm/recovery, exact previous raw and changed linked candidate. Test actual old builds using `FILMERRA_V1_DIST`, `FILMERRA_PRE_STANDARD_DIST` or `FILMERRA_PRE_SAFETY_DIST` as applicable; no sibling data changes or outbound network/CSP errors.

- Run the focused `npm run check:ux` in the production gate (also in check:shell): marker failure, exact active/previous/ticket bytes through preview, legacy raw copy, pending picker/AI/volatile/link guards, editor disclosure with visible validation and compose/clear filters, mobile/desktop both themes.

File-only release: run scripts/browser/file-only-safety.mjs (Chromium-backed file bytes) plus the entire check:shell gate. Cover unsupported browsers/read-only demo, legacy exact recovery download/save-as, nonempty-file refusal, denied/failed/preflight writes, retained forms, post-replacement failure detaching old handles, no fake success, same-content ticket reconnect and previous raw export. Use FILMERRA_PRE_FILE_ONLY_DIST for the actual prior browser-editing production build upgrade. Native OS picker dialogs and physical multi-device cloud sync remain separate manual checks.

When changing portable paths or file entry, run `scripts/browser/portable-welcome.mjs`: it mounts the same dist separately at root and project prefix and rejects out-of-mount requests. Preserve all existing safety gates. For a true previous-production-build upgrade, supply `FILMERRA_OLD_DIST` to the same test in addition to synthetic legacy fixtures. Report the prior commit and distinguish native picker boundary shims from real OS picker UI.
