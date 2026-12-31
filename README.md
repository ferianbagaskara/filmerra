# Filmerra

A local-first movie and series tracker. Keep your watchlist, track what you're watching and record your viewing progress and ratings. Your library lives in a JSON file you choose, not an online account.

**[Open Filmerra](https://ferianbagaskara.github.io/filmerra/)**

## What it does

- **Overview** — Viewing activity, recently added titles and quick access to what you're watching.
- **Library** — Search, filter and edit your movies and series, including status, ratings, priority and tags.
- **Watchlist** — Titles you have not started, sorted by watch priority. Include titles on hold when you want to resume them.
- **Insights** — Your library by status, media type, rating, tags, watch priority and series progress where episode totals are known. Episode progress shows its season coverage; 100% of known episodes is not a claim that the whole series is complete.

Filmerra tracks your own viewing. It does not stream titles, require a cover image or fetch movie metadata from another service.

## Getting started

1. **Try demo** to explore the actual app with synthetic titles. The demo is read-only and does not open or change your real library. Choose **Exit demo** to leave it. To practice editing, download the [example JSON](example-filmerra-data.json) and open your downloaded file instead.
2. Use a desktop browser with direct writable-file access, such as a supported Chrome or Edge configuration. Choose **Open existing file**, review the preview, then **Open library**; or choose **Create new file** to start an empty library. Browsers without the required file pickers show disabled file actions with guidance, but can still use the read-only demo when recovery is safe and download existing recovery data.
3. Select **Add title**. Enter the title and media type, choose a status and optionally a rating; add season and episode progress for series. Expand **Details & notes** or **Optional AI tags** for more information. Choose **Save title** and wait for **Saved to file**.
4. After a refresh or browser restart, explicitly reopen the JSON file to continue editing. A browser recovery copy is not an editable library or a synced file.

## Data ownership & safety

- **One real JSON file.** Edits require a verified writable file. Filmerra checks the current file and emergency journal before a save, verifies the written result, and stops editing when a file changes externally or cannot be verified.
- **Know your save status.** **Saved to file** means the save was verified. **Saving…** is still in progress. **Unsaved changes** or **File disconnected** means stop and follow the recovery instructions. A failed pre-save check keeps entered editor or progress details; a failed file write retains the attempted change for recovery without claiming success.
- **Keep backups.** Use **Files → Download backup JSON**. An unverified older browser copy opens a separate export-only safety screen: **Download recovery JSON** (or **Download original** for unreadable bytes), then **Back to file choices** and explicitly open the exported file. Downloading alone is not a verified file save. Preserved older originals are also available through **Settings → Download preserved originals** when present; that archive contains original JSON strings and is not a library file. Never clear browser data before checking your actual saved file and backups.
- **Switch or create safely.** **Files → Close / Switch file** opens another library. It shows the same three choices: **Open existing file**, **Create new file**, and **Try demo**. Reopen a file explicitly; there is no Continue/Resume shortcut. If recovery exists, creating a new empty library requires explicit confirmation and keeps the previous exact raw recovery. Export-only legacy recovery is separate from ordinary welcome. In-session failed file saves still offer emergency export/retry/save-as without enabling browser-only editing. New-file actions refuse every nonempty target, including whitespace-only files.
- **No automatic sync.** To use another device, transfer the latest saved JSON or a full backup, or reopen the same cloud-synced file after your sync service finishes. Avoid simultaneous or offline edits on multiple devices. Filesystem and browser-journal transactions are separate; Filmerra cannot guarantee safe concurrent external writes.

Filmerra has no account, analytics or automatic upload. The emergency journal stays in the current browser profile and is only a safety net. Reopening unchanged data preserves original recovery bytes, including legacy data and a valid pending AI export. Namespaced browser storage on shared GitHub Pages paths is not an independent security boundary. See [reliability and device checks](docs/RELIABILITY.md) for transfer, recovery and planned origin-isolation precautions.

Library and AI JSON reads are limited to 10 MiB UTF-8, with strict schema and depth checks, unique object members and safeguards against dangerous keys. Invalid files do not replace the recovery copy. Keep the original unreadable recovery for troubleshooting rather than discarding it.

## Key features

### Quick edits and viewing progress

- Change **Status** or **Rating** directly in Library rows and mobile cards. Status changes keep seasons, watched episodes, notes and ratings. Choose **Unrated** to clear a rating; use **Edit** for other details. If an edit fails, its requested value and recovery instructions remain visible until you reconnect or recover.
- In **Watchlist**, choose **Start watching** or **Resume**. For a title you are watching, use **Log episode → Save episode** for series or **Mark watched → Confirm watched** for movies in **Overview → Continue watching** or the title’s **Library** row.
- Watch priority is separate from personal rating: **P1 Must Watch**, **P2 High**, **P3 Medium**, **P4 Low**, **P5 Optional**. Rating S–D reflects your enjoyment. Choose starter categories and watching experiences or use custom tags. Existing tags remain intact.
- Search and filter by status and media type; expand **More filters** for rating, priority, category, watching experience and the missing-details count. On narrow screens the same **Filters & sort** disclosure also contains Sort by; the chosen order and active filter summaries stay visible when it is closed. Clear filters resets the view without changing your file. Settings switches light/dark theme; the app remembers the selected view in the current browser session and uses clean navigation URLs.

### Optional AI Sync (BYO-LLM)

Use an AI tool you choose to suggest blank **Watch priority**, **Category** and **Watching experience** fields. No built-in AI service, key or automatic upload is required.

**What leaves the app:** only when you share the export, your chosen AI service receives every title, not only those with blank fields: names, types, release years, ratings, priorities, tags, vocabulary lists and matching IDs. Notes, timestamps, viewing progress and archived history are omitted. Check the service’s privacy policy before sharing.

1. **Export and prompt.** Open **Files → AI Sync (Prompt & Merge)** (also available from Library filters). Use **Copy prompt + JSON**, or copy the prompt and download enrichment JSON separately. Share the export with your AI tool only if you choose.
2. **Import and review.** Select **Continue to import**. Paste the response JSON and **Review pasted JSON** or choose a response file. Select the fills you want and separately approve any novel tags they require. **Apply approved fills** saves only those blank fields through the verified linked-file path. Existing values, ratings, viewing progress and notes are preserved.
4. Keep your library unchanged until reviewing the response. A saved pending export resumes in the same browser/profile after dialog closure, refresh and restart; reconnect the unchanged file first. **Start new export**, a committed library edit or different data invalidates older responses. A different profile/device needs a fresh export. Do not edit export IDs to bypass a mismatch.

The enrichment export may include titles, ratings, priorities and tags, but omits personal notes, viewing progress, timestamps and archived history. Only export identifiers and a library fingerprint are stored to resume an export, not prompts, responses or approvals. If a storage warning says the export is page-only, keep that page open. Applying still requires a working recovery journal and verified writable file. A failed file write pauses editing and keeps recovery without a success receipt.

### Existing libraries

Filmerra reads supported schema v1 JSON without rewriting it just to upgrade. Older watch priorities S–D map to P1–P5; personal ratings are unchanged. Removed runtime/viewing-date data remains in optional v2 `legacy` metadata. An actual edit produces canonical v2; retain a v1 backup for any older version that cannot read v2. AI contract v1 responses need a fresh export.

## Development & verification

Use Node and npm pinned in `.nvmrc` and `package.json`.

```sh
npm ci
npm run dev
```

For the production release gate, install the lockfile Chromium as described in [CI](docs/CI.md), then run:

```sh
npm run verify:ci
```

This checks release metadata, the pinned Erra tokens, typechecking, lint, unit tests, JSON fixtures, anti-slop, production build and all required Chromium browser gates. `npm run build` produces one portable build using relative `./` assets, tested at both `/` and `/filmerra/`; `npm run check:shell` runs browser-only verification after build. For optional lockfile Firefox/WebKit/Chromium checks, use `npm run check:engine` after building as described in [reliability](docs/RELIABILITY.md). `npm run benchmark:local` measures a synthetic 1,000-title library without timing-based CI failures.

### Project documentation

| Area | Reference |
| --- | --- |
| Product scope and data contract | [PRD.md](PRD.md) |
| Shared Erra design and app UI | [DESIGN.md](DESIGN.md) |
| Coding workflow | [AGENTS.md](AGENTS.md), [developer notes](docs/DEVELOPMENT.md) |
| Verification, device/file safety and releases | [CI](docs/CI.md), [reliability](docs/RELIABILITY.md), [release checklist](docs/RELEASE.md), [changelog](CHANGELOG.md) |
| Progress | [current progress](docs/PROGRESS.md) and linked historical ledger |

`src/` contains domain, storage, enrichment and UI code; `public/` contains stable served assets; `tests/` contains unit and fixture checks; `scripts/checks/` contains offline verification; `scripts/browser/` contains production-browser checks and helpers. Synthetic fixtures include the root example JSON and legacy v1 fixture. Filmerra vendors Erra 1.0.0 tokens locally, with its own lavender brand and movie/series workflows.

## License

No explicit project license file is present in this repository.

### Portable deployment and returning users

The same `dist/` can be hosted at a root or trailing-slash project path. No custom domain, DNS, GitHub Pages setting or live URL is changed by the build. Filmerra has no PWA, service worker, install manifest or app-managed offline cache; it never unregisters sibling apps’ workers or clears shared-origin storage.

After a verified file save, refresh returns to the simple three-action welcome. No file permission prompt, automatic reopen or disk write happens on startup. An older client’s journal may already be saved, but without a matching verified-file receipt the app cannot know; it offers a separate nonediting export screen rather than silently losing those bytes. Back leaves the original intact, and a later refresh checks it again. The app does not sync your file between devices.
