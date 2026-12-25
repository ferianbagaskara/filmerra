# Filmerra

Filmerra is a local-first tracker for movies and series. Keep a personal library and watchlist, log viewing progress, and see insights from your own records.

## Run locally

Use Node.js 22 and install the locked dependencies.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Run `npm run verify` for typecheck, lint, unit tests, fixture validation, interface checks, and the production build. Run `npm run check:shell` after building to exercise the production app in Chromium. Set `CHROMIUM_PATH` if using an existing Chromium executable.

## Library and backups

Filmerra keeps the active working copy in your browser. Existing backups use the same format. A path change on the same origin can reopen the existing browser copy. Moving to a different origin requires exporting and importing the library.

1. In the original browser profile, open **Files → Export JSON** and keep the downloaded backup.
2. Open Filmerra on the new site and use **Open JSON** in Library. Check the title count, dataset ID, and revision in the preview before choosing **Open library**. If the destination already has a library, export it first.
3. Reload Filmerra and confirm that your titles are present. Keep the original backup and browser copy until you've verified the move. Set your theme again on the new origin if needed.

To verify the rename locally, build Filmerra and run `node scripts/rebrand.mjs <old-build-directory>` with a retained pre-rename production build and Chromium available. The check creates a synthetic library and uses an isolated browser profile.

AI Sync lets you share an enrichment snapshot with an external model of your choice. You review and approve proposed fills for blank fields before they are saved. The same versioned enrichment format and active-export checks apply to existing enrichment files.

See the [product requirements](PRD.md), [design system](DESIGN.md), and [progress ledger](docs/PROGRESS.md).
