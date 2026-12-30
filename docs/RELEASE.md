# Filmerra release checklist

This is the same release policy used for the Erra app family. It defines an explicit owner-controlled release, not a new publication mechanism.

## Version and changelog

- `package.json` is the single app-version source. `package-lock.json` top-level/root package versions must match. `npm run check:release` enforces stable SemVer `major.minor.patch` and the Unreleased changelog section offline. Filmerra does not currently render an app-version label, so there is no second UI version to update. No version bump is implied by routine PRs or deployments.
- Patch: backwards-compatible fixes. Minor: compatible features. Major: incompatible changes; document migrations and upgrade safety, including during 0.x evolution (do not hide breaking behavior in a patch). The file `schemaVersion`, AI contract version and pinned Erra design-token version are separate contracts; never change those just to match an app release number.
- Add meaningful user/maintainer changes to `CHANGELOG.md` under **[Unreleased]** (`Added`, `Changed`, `Fixed`, `Security`, as applicable). Do not invent older releases, tags, dates or historical changes.
- A deliberate release/version bump is a separate owner decision. Update `package.json` and lockfile together (for example `npm version <approved-version> --no-git-tag-version`, from a clean reviewed checkout), move verified Unreleased notes into the approved version/date section, and leave a new Unreleased heading. Do not create a tag or GitHub Release until the owner authorizes it. A tag push does not deploy this app.

## Before merging

1. Confirm intended scope and oldest supported file/AI contracts; no personal JSON or secrets in commits, tests, artifacts or AI examples. Keep original backup and cross-origin/profile storage behavior intact.
2. Install the exact Node/npm versions in `.nvmrc`/`packageManager`, `npm ci`, then the pinned Chromium from the lockfile. Run `npm run verify:ci` (see [CI.md](CI.md)) and review dependency advisories (`npm audit`). Do not waive a failed data safety or accessibility check.
3. Review both themes, focus, responsive table/cards, file actions, errors and recovery. Run the optional `npm run check:engine` on installed lockfile Chromium, Firefox and WebKit where feasible; record actual picker capability, synthetic file/AI safety results, any not-run engine and physical-device limitations in the [device and data checklist](RELIABILITY.md). For a storage, startup or navigation change, retain an exact previous public-main production build and run the applicable actual previous-build upgrade script. The default synthetic asset-graph upgrade does not prove an actual historical release.
4. Run `npm run benchmark:local` when behavior or data size changes materially. Compare diagnostics under comparable conditions; no timing-only CI failure is permitted. Review performance changes that affect feature behavior, reachability, accessibility or file saving, not just a faster benchmark number.
5. Open a PR and wait for GitHub-hosted **CI / verify** on its actual latest tested revision. The owner controls branch protection and merge; the settings are not changed by this repository. The `deploy` job must be skipped for a PR or manual dispatch. Never replace an old required check with an assumed name.

## Release-candidate readiness

A reviewed local candidate is ready for PR verification when the full required gate, known data-safety regressions, previous-build upgrade, optional engine checks and dependency review are documented against its exact revision. Distinguish unavailable engines and physical-device/native-picker/cloud-provider/assistive-technology checks from passing scripted checks. Confirm the remaining device risk with the owner before an actual release. The candidate keeps the existing package version; it is not an announcement of a release or a tag.

The shared-origin limitation and an explicit backup/transfer plan are documented in [RELIABILITY.md](RELIABILITY.md#future-origin-separation-owner-controlled-not-implemented). No domain or redirect changes are part of a routine release; a separate owner-approved move requires that checklist.

## After owner-approved merge / release

- Confirm the exact main-push `verify` and trusted Pages `deploy` are successful. The verified artifact from that attempt is the one deployed; a manual or tag run is verify-only. Check the deployed `/filmerra/` entry, static assets, welcome/demo and theme without touching any real library. If a newer main supersedes it, wait for that revision's gate/deployment instead.
- Record the verified commit, hosted run and version/date only for a deliberately approved release. Keep the versioned changelog accurate. Do not claim a release, deployment or native-device result merely because local CI passed.
- If the deployment fails, rerun the appropriate current-main push verification/deployment per [CI.md](CI.md) or prepare an explicit rollback PR. Preserve user-owned JSON; never recommend clearing all browser/site storage. On schema-changing rollback, use a compatible original backup and confirm before replacing data.
