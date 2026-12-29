# Filmerra

Filmerra helps you track the movies and series you want to watch, what you’re watching now, and what you’ve finished. It runs in your browser and saves edits directly to a JSON file you choose. Emergency recovery is kept on the current device, not used as a separate editable library.

## What You Can Track

- **Overview** shows what you’re watching, what you added recently, and a breakdown of your viewing activity.
- **Library** holds all your movies and series. Search and filter by details like status, category, and watching experience.
- **Watchlist** shows titles you haven’t started, sorted by watch priority by default. Turn on **Include On Hold** to see paused titles too.
- **Insights** summarizes your library by status, media type, ratings, tags, P1–P5 Watchlist priorities, and known-count season progress.

## How to Use

### 1. Try Filmerra

Choose **Try demo** from the welcome or switch-library screen to explore the actual Overview, Library, Watchlist and Insights with synthetic titles. The preview is read-only, uses temporary display and filter settings, and does not open or save any real library, pending AI export or linked file. Refreshing the same tab keeps the preview isolated; use **Exit demo** to return.

To practice editing, download [example-filmerra-data.json](example-filmerra-data.json), then use **Open existing file**. This edits your downloaded sample file; the demo itself is always read-only.

### 2. Start your own library

- Use a browser with direct file access, such as Chrome or Edge on a computer. Choose **Open existing file** to reconnect an existing library, review the preview, and choose **Open library**; or choose **Create new file** to start a separate empty library. If this browser has a recovery copy, review and confirm the replacement before the new-file picker opens. The original JSON file is unchanged; the previous recovery retains the exact prior bytes. **Save recovery to new file** is different: it copies the existing library, not an empty one. Every new-file action refuses any nonempty file, including whitespace-only content. Unsupported browsers show the file actions disabled with guidance.
- After refreshing or restarting, reopen your JSON file explicitly. Filmerra retains emergency recovery but does not resume editing a browser-only copy or request file permission automatically. Browsers without direct file access can use the read-only demo and download existing recovery data, but cannot edit.
- Choose **Add title**, enter the title, media type, status and personal rating. Expand **Details & notes** or **Optional AI tags** if needed; series show their season progress. Select **Save title**. Use the file status pill to download a backup or choose **Close / Switch file** to open another library or save the current one to a new file.

### Quick edits in Library

Change **Status** or **Rating** directly in a title’s row or mobile card. The selected value saves to your connected JSON file; wait for **Saved to file** before continuing. Status changes do not reset seasons, episodes, notes or ratings. Choose **Unrated** to clear a rating. Use the pencil + **Edit** button for all other details. A failed save keeps the requested value visible and pauses editing; follow the recovery instructions before continuing. These controls are absent from the read-only demo.

### 3. Log your viewing progress

1. In **Watchlist**, choose **Start watching** for a title, or **Resume** for a title on hold.
2. In **Overview**, find it under **Continue watching**. For a series, choose **Log episode**, pick the episode, then choose **Save episode**.
3. For a movie, choose **Mark watched**, then choose **Confirm watched**.

## Priority and tags

Watch priority is separate from personal rating: **P1 Must Watch**, **P2 High**, **P3 Medium**, **P4 Low**, **P5 Optional**. Personal rating remains S, A, B, C, D (S is best; D is lowest). Priority is what you want to watch, rather than your enjoyment rating. Choose from starter categories and watching experiences or enter custom tags. Existing tags are kept. Movie tracking requires no runtime or viewing dates; series track seasons and episodes, with optional episode totals.

## AI Sync

Use your own AI tool (LLM) to suggest values for blank **Watch priority**, **Category**, and **Watching experience** fields.

1. Open **Files** and choose **AI Sync (Prompt & Merge)**, or expand **More filters** in Library and choose **AI Sync**. Use **Copy prompt + JSON** and paste it into your AI tool. You can also use **Copy prompt** and **Download enrichment JSON** separately. When the dialog says the export is saved, you may close it, refresh, or reopen the same browser later. After refresh, reopen the unchanged JSON file before continuing AI Sync.
2. Choose **Continue to import**. Paste the model’s response into **Paste response JSON** and select **Review pasted JSON**, or use **Choose response file**.
3. Check the suggestions you want to keep. Starter or existing labels are suggested by default. Approve any novel tags they need separately, then select **Apply approved fills**. Filmerra preserves existing values and rejects ambiguous or unsafe JSON before showing proposals.
4. Keep the library unchanged until you import the response. Editing or replacing it invalidates the export, including changes in another tab. **Start new export** deliberately replaces the pending export and rejects older responses. Reopening AI Sync otherwise resumes the saved export.

Only export identifiers and a library fingerprint are saved for resuming; prompts, responses and approvals are not stored. Review and approve the returned JSON each time. A storage warning means the export is available only on the current page, and applying still requires working emergency recovery storage and a writable linked file. Successful approval is reported only after the file write is verified; a failed file write pauses editing and keeps the attempted change in recovery, without a success receipt. Clearing browser data, changing browser/profile/device, or using an older export whose session was already lost cannot be recovered by changing IDs in the response.

## Quick Tips

- **Saved to file** means the linked JSON file matches the verified state. **Saving…** is still in progress. **Unsaved changes** or **File disconnected** means stop and follow the recovery instructions; it does not mean your file or another device is updated. A failed pre-save check keeps the submitted editor or progress form open so you can see your entered values.
- In Library and Watchlist, search, media type and sort stay visible with the status or Include On Hold control. Expand **More filters** for rating, priority, category and watching experience; Library also includes missing-details and AI Sync controls. Selected filters remain shown when collapsed. **Clear filters** restores the default view.
- Settings (gear button) switches between light and dark mode.
- Use **Files** → **Download backup JSON** to back up your library. Keep a backup before switching browsers or devices, clearing browser data, or opening another library.
- Choose **Files** → **Close / Switch file** to open another file. **Resume current library** returns to a still-connected, verified file without writing. Opening different content requires confirmation and retains the previous exact recovery bytes. **Recover previous copy** is read-only: download it, then open the downloaded file if you want to edit it.
- Existing browser-only drafts appear as **Recovery copy available**, not as saved files. Use **Download recovery JSON** or **Save recovery to new file** before switching. Invalid recovery remains available through **Download original**. Do not clear browser data until you have checked your saved file and backups.
- A local file does **not** sync itself. To continue on another device, transfer the latest saved JSON or use the same cloud-synced file/folder and let your sync service finish first. Filmerra does not provide cloud sync. Avoid simultaneous edits on multiple devices.
- Your selected tab is remembered for this browser session, separately from file data. Navigation keeps clean URLs; old #library/#overview/#watchlist/#insights links still select the intended tab after reconnecting.

## Privacy & Your Data

Filmerra requires an explicitly selected writable JSON file for editing. It keeps a hidden emergency journal to protect against interrupted file writes, not a browser-only editing mode. Linked saves check exact recovery and disk baselines before writing, verify readback, and check the recovery journal again. Permission denial, conflicts, unavailable storage or failed verification block further edits until explicit reconnect or recovery. Filesystem and IndexedDB transactions are separate; they cannot guarantee one atomic write against simultaneous external changes. Avoid editing the same library in multiple tabs or apps.

Reopening unchanged content does not rewrite the file, normalize legacy raw recovery bytes, or discard a valid pending AI export. Downloaded recovery preserves original bytes when no actual edit occurred. After a failed save, keep both your file and recovery until you have verified the result.

Filmerra has no accounts or tracking and does not upload your library. With **AI Sync**, you choose what to share with an external AI service. The enrichment export can include title names, ratings, priorities, and tags. It omits notes, viewing progress, timestamps and archived historical values. Library and AI JSON inputs are limited to 10 MiB of UTF-8, with bounded nesting, no duplicate object members (including escaped duplicates), and no prototype-sensitive keys. Invalid or oversized files cannot replace your library; an unreadable original browser copy remains downloadable for recovery.

## Existing libraries

Filmerra reads old schema v1 libraries and backups without removing recorded history. Old priority S–D maps to P1–P5; personal ratings are unchanged. Removed runtime and viewing-date values are retained under optional `legacy` metadata in version 2 backups. Reading existing recovery or opening a disk file does not rewrite it just to upgrade; a later actual edit saves canonical v2. Confirmed replacement preserves the previous exact raw recovery copy. Keep an original v1 backup if you need an older app version, which cannot read v2 files. AI responses from the previous contract require a fresh export.

## Shared design system

Filmerra bundles the reviewed Erra Design System 1.0.0 token file locally, with its own lavender brand and movie/series workflows. The [design contract and adoption notes](DESIGN.md) document the pinned revision, verified geometry, and intentional adaptations. `npm run check:erra` detects accidental token changes without any network access.

## Run Locally

Install the Node.js version in `.nvmrc`, then run these commands from the repository folder.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Use `npm run build` to create a production build.

See the [developer notes](docs/DEVELOPMENT.md) for verification, migration, and startup recovery.

## CI and releases

See the [release checklist](docs/RELEASE.md), [changelog](CHANGELOG.md), and [reliability and device checks](docs/RELIABILITY.md). The application version is recorded in `package.json`; JSON schema and Erra design-token versions are separate.

The shared [Erra CI contract](docs/CI.md) covers the pinned toolchain, full local gate, pull-request checks, and main-only Pages deployment. Run `npm run verify:ci` after the documented setup. Required checks must still be enabled in repository settings by a maintainer.
