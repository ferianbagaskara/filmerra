# Filmerra

Filmerra helps you track the movies and series you want to watch, what you’re watching now, and what you’ve finished. It runs in your browser and saves your library there.

## What You Can Track

- **Overview** shows what you’re watching, what you watched recently, and a breakdown of your viewing activity.
- **Library** holds all your movies and series. Search and filter by details like status, category, and watching experience.
- **Watchlist** shows titles you haven’t started, sorted by watch priority by default. Turn on **Include On Hold** to see paused titles too.
- **Insights** summarizes your library by status, media type, known viewing time, ratings, and tags.

## How to Use

### 1. Try the example library

Download [example-filmerra-data.json](example-filmerra-data.json) from this repository. In **Library**, choose **Open JSON**, pick the example file, then choose **Open library** in the preview. If you already have a library, export a backup before replacing it.

### 2. Start your own library

- To start fresh, choose **Create library**. Then choose **Add title**, enter your movie or series details, and select **Save title**.
- To open a backup, choose **Open JSON**, review the preview, and choose **Open library**. If you already have a library open, use **Files** to find these controls.

### 3. Log your viewing progress

1. In **Watchlist**, choose **Start watching** for a title, or **Resume** for a title on hold.
2. In **Overview**, find it under **Continue watching**. For a series, choose **Log episode**, pick the episode and viewing date, then choose **Save episode**.
3. For a movie, choose **Mark watched**, check the viewing date, and choose **Confirm watched**.

## AI Sync

Use your own AI tool (LLM) to suggest values for blank **Watch priority**, **Category**, and **Watching experience** fields.

1. Open **Files** and choose **AI Sync**. Use **Copy prompt + JSON** and paste it into your AI tool. You can also use **Copy prompt** and **Download enrichment JSON** separately. Keep the Filmerra tab open.
2. Choose **Continue to import**. Paste the model’s response into **Paste response JSON** and select **Review pasted JSON**, or use **Choose response file**.
3. Check the suggestions you want to keep. Approve any new tags they need separately, then select **Apply approved fills**. Filmerra preserves existing values.
4. If the library changed while you were waiting for a response, use **Create fresh export** and request a new response.

## Quick Tips

- Look for **Working copy saved** before closing the tab.
- Use **Files** → **Export JSON** to back up your library. Keep a backup before switching browsers or devices, clearing browser data, or opening another library.
- Use **Recover previous copy** to preview the most recently replaced browser copy.

## Privacy & Your Data

Filmerra saves changes in this browser profile. Files you open stay unchanged. To take your library with you, export it as JSON and open the backup in the other browser or device.

Filmerra has no accounts or tracking and does not upload your library. With **AI Sync**, you choose what to share with an external AI service. The enrichment export can include title names, ratings, priorities, and tags. It omits notes and viewing dates.

## Run Locally

Install Node.js 22, then run these commands from the repository folder.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Use `npm run build` to create a production build.

See the [developer notes](docs/DEVELOPMENT.md) for verification, migration, and startup recovery.
