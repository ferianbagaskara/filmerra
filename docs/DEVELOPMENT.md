# Filmerra developer notes

## Verification

Use Node.js 22 and install dependencies with `npm ci`. Run `npm run verify` for typecheck, lint, unit tests, fixture validation, interface checks, and the production build. Run `npm run check:shell` after building to exercise the production app in Chromium. Set `CHROMIUM_PATH` if using an existing Chromium executable.

The production build goes to `dist` and uses the GitHub Pages base path `/filmerra/`. CI runs verification and browser tests before uploading the Pages artifact on a push to `main`.

## Library compatibility and migration

The active working copy lives in IndexedDB. Preserve the legacy storage keys, JSON formats, dataset IDs, and revisions across upgrades. Existing backups remain valid. Existing enrichment files still have to match the active export, dataset, and revision checks.

A path change on the same origin can reopen the browser copy in the same profile. For a move to another origin or browser profile, transfer the library manually.

1. In the original browser profile, open **Files** → **Export JSON** and keep the downloaded backup.
2. At the destination, export any library already open there first. Use **Open JSON** in **Library** or **Files** to select the original backup. Check the title count, dataset ID, and revision in the preview before choosing **Open library**.
3. Reload and confirm that the titles are present. Keep the original backup and browser copy until you’ve verified the move. Set your theme again if needed.

To verify the rename locally, build Filmerra and run `node scripts/rebrand.mjs <old-build-directory>` with a retained pre-rename production build and Chromium available. The check creates a synthetic library in an isolated browser profile.

## Startup and storage recovery

The static startup fallback runs independently of React and offers a user-initiated retry if the app or its assets fail to load. Preserve the fallback and the React error boundary. Recovery must preserve IndexedDB data and must never clear origin-wide storage, caches, or service workers.

If a save fails or another tab changes the library, export unsaved edits from the affected tab before reopening the browser copy. If the browser copy is unreadable, use **Download original** before replacing it. **Recover previous copy** previews the most recently replaced browser copy.

See the [product requirements](../PRD.md), [design system](../DESIGN.md), and [progress ledger](PROGRESS.md).
