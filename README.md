# Filmerra

Filmerra helps you track the movies and series you want to watch, what you’re watching now, and what you’ve finished. It runs in your browser, with a durable browser copy and optional direct JSON file saving on supported browsers.

## What You Can Track

- **Overview** shows what you’re watching, what you added recently, and a breakdown of your viewing activity.
- **Library** holds all your movies and series. Search and filter by details like status, category, and watching experience.
- **Watchlist** shows titles you haven’t started, sorted by watch priority by default. Turn on **Include On Hold** to see paused titles too.
- **Insights** summarizes your library by status, media type, ratings, tags, P1–P5 Watchlist priorities, and known-count season progress.

## How to Use

### 1. Try Filmerra

Choose **Try demo** from the welcome or switch-library screen to explore the actual Overview, Library, Watchlist and Insights with synthetic titles. The preview is read-only, uses temporary display and filter settings, and does not open or save any real library, pending AI export or linked file. Refreshing the same tab keeps the preview isolated; use **Exit demo** to return.

To practice adding or editing titles, choose **Load example library** when no library is open. This is a separate editable browser library. You can also download [example-filmerra-data.json](example-filmerra-data.json) and import it yourself; export your current library first.

### 2. Start your own library

- On a browser that supports direct file access, choose **Create new file** or **Open filmerra-data.json**. Direct saves update the selected file after each successful browser save. The file link is for this session; after reload Filmerra resumes your browser copy as **Saved in browser**. Reopen the file to reconnect explicitly.
- To work in the browser only, choose **Create library** or **Import JSON as browser copy** (in other browsers, **Open filmerra-data.json** uses the file import flow). Review the preview and choose **Open library**.
- Choose **Add title**, enter the title, media type, status and personal rating. Expand **Details & notes** or **Optional AI tags** if needed; series show their season progress. Select **Save title**. Use the file status pill to download a backup or choose **Close / Switch file** to open another library or save the current one to a new file.

### 3. Log your viewing progress

1. In **Watchlist**, choose **Start watching** for a title, or **Resume** for a title on hold.
2. In **Overview**, find it under **Continue watching**. For a series, choose **Log episode**, pick the episode, then choose **Save episode**.
3. For a movie, choose **Mark watched**, then choose **Confirm watched**.

## Priority and tags

Watch priority is separate from personal rating: **P1 Must Watch**, **P2 High**, **P3 Medium**, **P4 Low**, **P5 Optional**. Personal rating remains S, A, B, C, D (S is best; D is lowest). Priority is what you want to watch, rather than your enjoyment rating. Choose from starter categories and watching experiences or enter custom tags. Existing tags are kept. Movie tracking requires no runtime or viewing dates; series track seasons and episodes, with optional episode totals.

## AI Sync

Use your own AI tool (LLM) to suggest values for blank **Watch priority**, **Category**, and **Watching experience** fields.

1. Open **Files** and choose **AI Sync (Prompt & Merge)**, or expand **More filters** in Library and choose **AI Sync**. Use **Copy prompt + JSON** and paste it into your AI tool. You can also use **Copy prompt** and **Download enrichment JSON** separately. When the dialog says the export is saved, you may close it, refresh, or reopen the same browser later.
2. Choose **Continue to import**. Paste the model’s response into **Paste response JSON** and select **Review pasted JSON**, or use **Choose response file**.
3. Check the suggestions you want to keep. Starter or existing labels are suggested by default. Approve any novel tags they need separately, then select **Apply approved fills**. Filmerra preserves existing values and rejects ambiguous or unsafe JSON before showing proposals.
4. Keep the library unchanged until you import the response. Editing or replacing it invalidates the export, including changes in another tab. **Start new export** deliberately replaces the pending export and rejects older responses. Reopening AI Sync otherwise resumes the saved export.

Only export identifiers and a library fingerprint are saved for resuming; prompts, responses and approvals are not stored. Review and approve the returned JSON each time. A storage warning means the export is available only on the current page, and applying still requires working browser storage. Clearing browser data, changing browser/profile/device, or using an older export whose session was already lost cannot be recovered by changing IDs in the response.

## Quick Tips

- **Saved in browser** (compact **Browser copy**) means the library is saved in this browser (the menu displays the default backup name, `filmerra-data.json`); **Saved to disk** means the linked JSON file was written and verified. **Disk unsaved** means to keep or export the browser copy and check the file connection. **Browser conflict** means another tab may have changed the active browser copy, or storage could not be verified. Export this tab’s JSON if needed, then reopen the browser copy before editing or saving to disk again.
- In Library and Watchlist, search, media type and sort stay visible with the status or Include On Hold control. Expand **More filters** for rating, priority, category and watching experience; Library also includes missing-details and AI Sync controls. Selected filters remain shown when collapsed. **Clear filters** restores the default view.
- Settings (gear button) switches between light and dark mode.
- Use **Files** → **Download backup JSON** to back up your library. Keep a backup before switching browsers or devices, clearing browser data, or opening another library.
- Choose **Files** → **Close / Switch file** to leave the library view. The saved browser copy is retained. **Resume current library** returns without modifying it; opening or creating a different library requires confirmation. **Recover previous copy** previews the most recently replaced browser copy. An older revision of the same library displays a warning; export the current copy before intentionally replacing it. Reloading resumes the validated browser copy and your last selected tab in the same browsing session. Tabs keep the clean app URL; old #library/#overview/#watchlist/#insights links still open the intended tab and are normalized without a reload.

## Privacy & Your Data

Filmerra preserves a browser working copy and can update a linked JSON file when supported and explicitly selected. Imported files remain unchanged. Export JSON to back up or move your library, and reopen the direct file after a browser reload to reconnect it. Linked saves check exact browser and disk copies before writing, and recheck after saving. Two separate storage systems cannot guarantee an atomic write against simultaneous external changes; avoid editing the same library in multiple tabs or apps.

Filmerra has no accounts or tracking and does not upload your library. With **AI Sync**, you choose what to share with an external AI service. The enrichment export can include title names, ratings, priorities, and tags. It omits notes, viewing progress, timestamps and archived historical values. Library and AI JSON inputs are limited to 10 MiB of UTF-8, with bounded nesting, no duplicate object members (including escaped duplicates), and no prototype-sensitive keys. Invalid or oversized files cannot replace your library; an unreadable original browser copy remains downloadable for recovery.

## Existing libraries

Filmerra reads old schema v1 libraries and backups without removing recorded history. Old priority S–D maps to P1–P5; personal ratings are unchanged. Removed runtime and viewing-date values are retained under optional `legacy` metadata in version 2 backups. Opening an existing browser copy or disk file does not rewrite it just to upgrade; a later actual edit saves canonical v2. Confirmed imports preserve the previous browser copy for recovery. Keep an original v1 backup if you need an older app version, which cannot read v2 files. AI responses from the previous contract require a fresh export.

## Run Locally

Install Node.js 22, then run these commands from the repository folder.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Use `npm run build` to create a production build.

See the [developer notes](docs/DEVELOPMENT.md) for verification, migration, and startup recovery.
