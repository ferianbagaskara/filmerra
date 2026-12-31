# Erra CI contract v1

Finerra, Gimerra and Filmerra use the same release rules, not the same business logic.
This document describes `.github/workflows/ci.yml`. It does not change repository
settings or make a check required by itself.

## What runs

| Event | `verify` | Upload / deploy |
| --- | --- | --- |
| Pull request targeting `main`, including forks | Full gate on the PR merge revision | Never |
| Push to this app's `main` | Same full gate on the pushed revision | Only after success, from this run |
| Manual **Run workflow**, on any branch | Same full gate | Never |
| Push to another branch or a tag | No run | Never |

There are no path filters or conditional test skips, so documentation-only PRs also
produce the required check. Replacing a PR commit cancels its older verification,
without cancelling a main deployment. Merge queues are not configured; if one is
adopted later, add and verify `merge_group` support before enabling it.

## Pinned tools and one local gate

- Runner: `ubuntu-24.04` (an OS label, not an immutable runner image).
- Node.js: **22.24.0** in `.nvmrc`; bundled npm: **10.9.9** in `packageManager`.
  CI checks both versions before installing. Update these together in a reviewed PR.
- `npm ci` uses the committed `package-lock.json`; no opportunistic lock updates.
- All three currently resolve `playwright-core` **1.66.1**. Install Chromium through
  that local package, not a floating `npx playwright` download or system Chrome.
- Actions are pinned to full commit SHAs with major-version comments. Review action
  updates explicitly; changing a tag alone will not update the pin.

POSIX shell setup (use the matching Node/npm versions in other shells):

```sh
nvm install && nvm use  # or install the exact .nvmrc version without nvm
npm ci
npx --no-install playwright-core install --with-deps chromium
export CHROMIUM_PATH="$(node --input-type=module -e 'import { chromium } from "playwright-core"; console.log(chromium.executablePath())')"
export GIMERRA_CHROME_PATH="$CHROMIUM_PATH"
npm run verify:ci
```

Linux may need permission to install browser OS libraries. The CI workflow uses the
same Chromium executable for every suite, even if the runner has another Chrome.
Only one deployable `dist` build is produced; Filmerra's existing upgrade test also
builds a deliberately different baseline under `.local`, not another deployment.

| App | `verify:ci` preserves |
| --- | --- |
| Finerra | Typecheck; quality/security/CSP/anti-slop lint; unit tests; build; all `verify:browser` suites (original, UX, file-only) |
| Gimerra | Typecheck; ESLint; unit tests; JSON fixture; anti-slop; build; all `test:browser` suites (original, AI resume, UX, file-only, inline Library) |
| Filmerra | Offline `check:release` and `check:erra`; original `verify` (typecheck, ESLint, unit, JSON fixtures, anti-slop, build), then all 21 `check:shell` scripts including migration/upgrade, file safety, inline editing, border/welcome create and alignment, independent profiles and large-library correctness; native production accessibility `verify:a11y`; production clarity regression `check:ux-clarity`; responsive daily workflow `check:ux-daily` |

No existing test or safety assertion is removed. Run narrower existing commands
while developing, then run the complete gate before asking to merge.

### UX clarity verification

`npm run check:ux-clarity` runs against the built production app. It checks complete, partial, unknown and untracked episode denominators at 320, 390, 960 and 1440px in both themes, visible coverage before the chart, 14px task guidance, optional AI sharing/review/error copy and exact unchanged temporary JSON files. It complements, not replaces, the existing welcome, keyboard, storage and AI safety gates.

`npm run check:ux-daily` checks compact filter geometry and full native option
text, result/active summary and reset, sort focus during both resize directions,
20px browser-default-font reflow, true pending/settled bundled-font compact geometry with full status visibility and no text clipping, direct Watchlist add/start/resume and Library
progress workflows, shared verified file writes and failure handling against
actual temporary synthetic JSON files. It also complements, not replaces,
the existing keyboard, file, legacy migration and AI gates.

### Accessibility verification

`npm run verify:a11y` is a required production-browser gate and needs no
external audit package or network access. It checks the actual keyboard path,
disclosures, landmarks, meaningful names/descriptions, dialog focus, error and
recovery paths, responsive reflow and exact synthetic file bytes. All previous
checks remain required. Optionally a separately obtained and integrity-verified
axe-core 4.14.1 `axe.min.js` may be supplied via `AXE_CORE_PATH`; the test
checks its exact SHA-256
`29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c`.
The external QA-only audit uses WCAG 2.0/2.1/2.2 A/AA and best-practice tags
without suppressing rules or changing production CSP. It is not an app or CI
dependency. See [RELIABILITY.md](RELIABILITY.md) for limitations.

### Historical-build and manual release checks

The default gate preserves the existing upgrade/recovery coverage. It does not
pretend to have tested every historical public release. Finerra's optional
`FINERRA_PREVIOUS_DIST=/path/to/old/dist npm run verify:upgrade` specifically needs
the retained **pre-file-only browser-editing build**, not today's PR base. Filmerra
also retains its `FILMERRA_V1_DIST`, `FILMERRA_PRE_STANDARD_DIST`,
`FILMERRA_PRE_SAFETY_DIST`, `FILMERRA_PRE_FILE_ONLY_DIST` and
`FILMERRA_PRE_INLINE_DIST` options for the matching historical fixtures. Use
`FILMERRA_PREVIOUS_DIST=/absolute/path/to/prior/dist node scripts/browser/upgrade.mjs`
for the exact preceding file-only production build; the earlier inline alias
remains supported. Run applicable actual-old-build checks for storage/schema
releases; never manufacture a passing baseline or remove these scripts.

Browser tests use synthetic records and scripted handles. The optional `npm run check:engine`
checks actual lockfile Firefox/WebKit/Chromium engines with real native capability
and explicit synthetic picker stages; see [RELIABILITY.md](RELIABILITY.md). Native
OS picker prompts, physical devices, Safari product behavior and external cloud-folder
synchronization remain manual checks. A local pass does not prove a GitHub-hosted run succeeded.

## Deployment safety

Verification has only `contents: read`, no secrets or Pages/OIDC write permission,
and checkout does not persist credentials. Fork PRs do not publish. The privileged
`deploy` job never checks out or runs app code and only accepts successful artifacts
from its own trusted `push` to `refs/heads/main` in the original repository. Each
verification attempt uploads a unique artifact name; its job output explicitly
selects that artifact on deployment and on a selective deployment rerun.

Deployments use a separate non-cancelling lock with `queue: max` (up to 100 pending
jobs), so a stale rerun cannot replace the only pending current-main deployment.
If that queue limit is reached, retry the latest main push run. Inside the lock, the workflow reads
main's current SHA and visibly skips a superseded revision (including an old run
rerun). A failed lookup fails closed. This check is not an atomic lock on the Git
branch; a newer main push can still arrive during deployment and will be tested in
its own run. Manual workflow dispatch verifies only. To retry a failed release,
rerun the original current-main push run; do not use a branch/manual run to deploy.
Artifacts expire after one day. Before expiry a failed deployment can be rerun on
its own; after expiry rerun **all jobs** to regenerate and reverify the artifact.

## Maintainer: confirm merge protection (owner-controlled)

1. On any reviewed PR, wait for the latest **CI / verify** to pass. Inspect the
   expanded steps, including Chromium checks; `deploy` should be skipped on the PR.
2. In repository Settings, create/update a branch ruleset or protection for `main`:
   require a pull request and status checks before merging; select **`verify`**
   from GitHub Actions (displayed under workflow **CI**). Use the actual green check
   shown by GitHub rather than typing an assumed combined workflow/job name.
3. Require the branch to be up to date if that is your chosen merge policy. Keep
   required checks enabled for maintainers too unless an explicit bypass is needed.
4. If an old `build` or `scaffold` check was required, replace it with `verify` only
   after the new check has appeared and passed. Avoid a stale required-check name.
5. Confirm protection with a PR containing a failing check: merging should be
   blocked; restore it, obtain a green check, then merge normally.
6. After merge, confirm the main push's `verify` and `deploy` both pass and open the
   existing Pages URL. Do not change Pages source, environment or secrets here.

Whether those protections are currently active must be checked in the repository settings.
CI alone reports failures; it is not merge protection. This document and code do not alter
owner settings, merge a PR, or change live Pages settings. See [RELEASE.md](RELEASE.md)
for the release/version checklist and [RELIABILITY.md](RELIABILITY.md) for the
production and manual device verification evidence.

Reference: [GitHub Actions concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency).
