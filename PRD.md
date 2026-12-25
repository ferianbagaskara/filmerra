# Filmerra — Product Requirements Document

Status: v0.3 draft for review
Product: Filmerra

## 1. Product direction

Filmerra is a lightweight, local-first personal movie and series tracker. It is the movie/TV equivalent of Gimme, with FINANS as the technical and UI-family reference. It helps the user maintain a library, record what they have watched, track where they stopped, and understand their own viewing taste. It is a tracking tool, not a media player, streaming service, or discovery engine.

### MVP goals
- Add and edit movies and series quickly, without requiring an external catalogue or account.
- Organize titles by watch status, personal rating, user-controlled watch priority, category, and watching experience.
- Track season/episode progress, mark completion, maintain a watchlist, and view useful summaries.
- Optional Gimme-style BYO-LLM enrichment: export a JSON file and prompt, then review and apply blank-only proposed fields.
- Retain data across reloads and browser sessions, and support portable JSON backups.
- Feel like a sibling of FINANS and Gimme with a unique lavender identity.

### Out of scope (v1)
No cover art, poster images, image storage, remote metadata or streaming integrations, API calls, accounts, backend, analytics/telemetry, AI recommendations, "What to watch next", franchise grouping, social features, release reminders, or cloud sync. User-operated BYO-LLM JSON enrichment is in MVP; integrated AI APIs, background inference, and automatic uploads are not. No in-app video or automated playback progress.

## 2. Core views

Exactly four primary views. All are derived from a single library; no separate duplicate watchlist data.

| View | Required behavior |
|---|---|
| Overview | Compact metrics: total titles, completed, watching, known watch time. Continue watching lists active titles, displays recorded progress and quick log/edit actions. Recently watched lists titles by explicitly recorded last-watched date. Viewing breakdown shows library by media type. Empty data shows a direct next action, not sample stats. |
| Library | Search title, filter by media type, status, rating, priority, category and experience; combine filters; sort by title, recently added/updated, rating or priority. Desktop table; mobile cards. Open title details/edit from each row. Show matching result count, clear filters and an optional Needs enrichment filter. |
| Watchlist | Derived list of Not Started titles and optional On Hold filter; user-controlled watch priority (manually entered or approved enrichment), sorting, editing, and start watching action. No automatic title selection or recommendation section. |
| Insights | Completion counts/rate, status and media-type distribution, known viewing time by type, rating distribution, favorite categories and experiences among rated titles. Label sample size and handle missing fields; no inference or predictive recommendations. |

## 3. User workflows

### First use and file management
Create a new empty library or open a validated Filmerra JSON. A demo library is optional, clearly labeled and never mixed silently with personal data. When reopening the app, resume the last recoverable working copy. File status distinguishes working copy saved, external file saving/saved, unsaved, and error. Allow explicit export, import/open, and switch with unsaved-change protection.

### Add / edit title
Required: title and media type. Default status = Not Started. Optional fields remain unset until the user enters them. Add/Edit form uses visible labels, inline validation and accessible dialog. Show duplicate warning for matching normalized title/type/year; user may keep distinct entries. Support deleting with explicit confirmation. Optional note is plain text.

### Viewing progress
- Movie: status and optional runtime/last watched date; mark watched manually. Partial movie playback minutes are not required.
- Series: user records current/last watched season and episode; optionally enters episode totals and typical episode runtime. One "Log episode" action advances recorded progress only after user confirmation of episode/season if necessary. Never guess season transitions or totals; if unspecified, show season/episode without a percentage.
- Status may be Not Started, Watching, On Hold, Completed, Dropped. Completed is explicit, not automatic simply because a season ends. Users may correct progress or reopen a title intentionally. A series still airing may be caught up without being Completed. A rewatch can be tracked by manually reopening a title; detailed rewatch history is out of scope.
- Personal rating (experience after viewing) and watch priority (interest before/while watching) are independent. No mandatory rating on completion. Priority may be entered manually or suggested by BYO-LLM and explicitly approved by the user. Filmerra itself never automatically derives priority from rating or vice versa.

## 4. Data model (draft schema contract)

Canonical versioned `filmerra-data.json`. Store values in English independently of display locale. Zod validation is authoritative at runtime; TypeScript types are inferred from schema. Use UUIDs for IDs and UTC ISO timestamp strings for instants; local date-only strings (YYYY-MM-DD) for dates selected by the user. Use explicit null for absent optional scalar values and empty arrays for unassigned tags. Schema v1 must reject malformed data, duplicate IDs, incompatible types or future versions without changing the active library.

### Document
| Field | Type / rule |
|---|---|
| schemaVersion | integer, 1 |
| datasetId | stable UUID, created once |
| revision | nonnegative integer, increases on each committed document mutation; persist with each saved revision |
| updatedAt | valid ISO instant |
| titles | array of validated title records, unique id |
| vocabularies | categories and watchingExperiences arrays, editable and deduplicated |
| settings | optional preference object (language/theme; never hold secret or file handles) |

### Title record
| Field | Meaning |
|---|---|
| id | stable UUID |
| title | required trimmed nonempty text |
| type | Movie or Series; miniseries may use Series with category/tag if needed |
| releaseYear | integer, optional; no fabricated year |
| watchStatus | Not Started, Watching, On Hold, Completed, Dropped |
| myRating | S — Best, A — Great, B — Good, C — Bad, D — Trash, or null |
| watchPriority | S — Must Watch, A — Highly Interested, B — Worth Watching, C — Low Priority, D — Optional, or null; manually assigned or user-approved enrichment |
| category | array of unique tags, editable independent vocabulary |
| watchingExperience | array of unique tags, editable independent vocabulary |
| runtimeMinutes | positive whole number or null for Movie |
| seasonProgress | Series only: array of records containing seasonNumber, episodesWatched (zero allowed), episodeCount (optional), typicalEpisodeMinutes (optional); preserve recorded previous seasons if user tracks them |
| lastWatchedOn | optional local date string |
| completedOn | optional local date string; set/clear through explicit status action |
| notes | optional plain-text note |
| createdAt / updatedAt | valid ISO instants |

Use a discriminated union for movie/series records so movie-specific and series-specific fields cannot conflict. Treat season progress as an array of per-season records with unique positive season number; allow unknown count and runtime. Distinguish last recorded episode (episodesWatched) from next episode in UI. An explicit manual correction may jump to a later or earlier episode, but a quick-log action advances by one only. If the user changes title type and incompatible progress data would be removed, show the change and seek explicit confirmation. No episode-level viewing history or rewatch total in v1.

Example vocabularies (not fixed enums):
- Category: Action, Adventure, Animation, Comedy, Crime, Documentary, Drama, Fantasy, Horror, Mystery, Romance, Sci-fi, Thriller.
- Watching experience: Immersive, Mind-bending, Thought-provoking, Emotional, Character-driven, Lighthearted, Relaxing, Fast-paced, Tense, Epic, Unsettling.

The same title may have multiple independent category and experience tags. Never require classification to add a title; allow editing vocabularies and titles without silently deleting existing tags. On rename or removal preview affected records before applying.

## 5. Metrics and derived rules

- Total titles = number of unique library titles. Completed/Watching/Not Started counts use watchStatus. Completion rate = Completed / total titles (display 0 or empty when denominator is zero); clarify denominator.
- Watchlist = Not Started records; On Hold optionally included by user filter, not duplicated into another array.
- Known watch time = sum of runtimeMinutes for completed movies with known duration + sum(episodesWatched × typicalEpisodeMinutes) for tracked seasons where duration is known. Label series totals as estimates; omit missing runtimes and show coverage, never present unknown as measured zero. No double counting across views or repeated saves. Rewatch accounting is deferred.
- Series percentage = episodesWatched / episodeCount for that season only, when known; display "6 of 9 episodes" and clamp invalid progress by rejecting the edit, not silently mutating it.
- Taste profile: top categories/experiences among S/A rated titles; count each distinct tag once per title, show number of titles, note multi-tag totals can exceed number of titles.
- Recently watched uses lastWatchedOn (descending, deterministic tie-break); never substitute updatedAt as actual viewing date.
- All derived values are pure functions and independently tested, not persisted duplicate totals.

## 6. BYO-LLM enrichment (AI Sync)

Included in v1, following Gimme's workflow. It is a tool to complete existing records, not a recommendation feed or in-app AI service. No AI API calls, API keys, subscriptions or prompt execution inside Filmerra. The user chooses their external LLM and manually shares the exported prompt and JSON.

### Eligibility and protection

A title needs enrichment when at least one of watchPriority, category or watchingExperience is blank. Only the following fields are eligible:

| Field | Blank condition | Allowed proposal |
|---|---|---|
| watchPriority | null | One canonical priority tier |
| category | [] | Nonempty, unique category tags |
| watchingExperience | [] | Nonempty, unique experience tags |

A nonblank field is never changed or appended to by AI Sync, even if the proposed value seems better. The user may edit it manually. Other fields are always read-only in this workflow: stable IDs, title, type, release year, watch status, myRating, episode/runtime progress, watched dates, notes and document metadata. AI output must not create, remove, reorder or replace titles. Category and experience vocabularies are independent.

### Two-step workflow
1. **Export & prompt.** Show the number of eligible titles and fields, explain what is shared, and offer Copy prompt, Download enrichment JSON, and Copy prompt + JSON. The prompt instructs the external LLM to use the existing highly rated and low-rated library context to infer suitable watch priority proposals, and use separate category/experience vocabularies. Never invent metadata or force a proposal if evidence is insufficient; leave it blank. The export is a dedicated, minimal JSON snapshot, not the full private backup; include title IDs, names, type, optional release year, rating, existing classifications and priorities, blank eligibility and live vocabularies. Omit notes, personal dates, file handles and irrelevant preferences. Display privacy notice because the user may share this file outside Filmerra.
2. **Import & review.** Accept raw JSON file or pasted JSON including a single Markdown JSON fence. Validate before displaying an editable diff: eligible blank-to-filled proposals, blocked/invalid proposals, and new vocabulary tags. Show title, field, before/after; allow selecting valid fields and separately approving each new tag in its respective vocabulary. No changes happen on import. The final Apply approved fills action commits only selected eligible proposals. Declining a new tag blocks that entire field unless a revised proposal is reviewed and approved.

### Enrichment contract
- Use a separate versioned JSON contract, distinct from the library schema. Include contractVersion, datasetId, exportId, baseRevision and eligible IDs/fields in the export. Include a strict response template with contractVersion, datasetId, exportId, baseRevision and fills: an array of objects containing id and only proposed watchPriority, category and/or watchingExperience. No extra fields. A response may omit proposals for uncertain titles/fields.
- Match stable IDs only; reject unknown/duplicate IDs, wrong dataset/export identity, unsupported contract, stale baseRevision, invalid JSON and oversized input before applying any changes. Present validation errors and offer a fresh export when needed.
- For an otherwise valid response, reject unauthorized fields, nonblank-field edits, invalid enum values and malformed/duplicate tags at field level. Explain blocked proposals explicitly; no prohibited value enters the merge.
- Before commit, recheck dataset and document revision (including unsaved committed edits), stable ID, blank eligibility, field/schema validity and vocabulary approval. If anything changed since export/review, require a fresh export rather than risk a stale write.
- Apply approved additions and new vocabulary entries in one validated document mutation. Persist through the same safe local save queue; do not show saved until confirmed. Cancel, invalid input, no selection and failed persistence all preserve existing user data.

## 7. Storage and privacy

Use FINANS-inspired local-first data ownership, not Gimme's weaker transient draft mechanism:
- IndexedDB durable working copy and namespaced keys; use File System Access API only where available and authorized for optional direct file saving. The file is a portable artifact, not a remote database.
- Serialize saves, record revisions, detect external or multi-tab changes before overwriting, and retain a recoverable local working copy. Never claim file saved before write has been confirmed. Show export-only mode clearly when direct file support/permission is unavailable.
- Validate size before reading, parse and validate without mutating active data, preview import/open and require confirmation for replacing a dirty library. Reject incompatible schemas, preserve recognized data on read/write, and preserve safe unknown metadata if schema explicitly supports it. No silent truncation or dropping of user fields.
- Reset/repair only Filmerra-owned keys, database, caches and service worker registration under app scope. Never clear all origin storage/caches or unregister sibling service workers. GitHub Pages apps may share an origin.
- Filmerra itself keeps personal data on device and never transmits it; the user may explicitly export minimal enrichment data and share it outside the app. No production remote calls, external fonts, tracking, or secrets. Use a restrictive production Content Security Policy, including connect-src 'none'; allow Vite development HMR only in development. Ignore personal JSON and backups in Git. Synthetic example file is allowed.
- Browser data may be cleared; explain how to export a backup. Direct-file persistence is a progressive enhancement, not required for Safari/Firefox-like fallback.
 
### Startup and deployment recovery (mandatory)
FINANS previously experienced a blank page after updating an existing browser session. Filmerra must be resilient from its first release, including when a browser retains old assets, settings, or data.

- Render a lightweight static startup fallback in HTML independent of React; if the entry module fails, the user sees a clear recovery path instead of an empty root. Replace fallback only once the application is mounted; provide useful loading and failure states.
- Defensively load preferences, versioned JSON and persisted handles. Use safe defaults for invalid preferences, validate/migrate supported schemas, and preserve malformed or incompatible personal documents for export/recovery. Show a notice rather than silently discarding them.
- Provide accessible React ErrorBoundary with retry/reload and non-destructive recovery; show safe technical detail without leaking personal records. Handle bootstrap and asynchronous failures outside its scope.
- For deployment asset failures (e.g. Vite preload error), allow at most one guarded automatic retry per failure/build/session, only if pending data is recoverable; if a guard cannot be stored, or retry fails, show actionable fallback and manual retry. Never start a reload loop.
- Separate static asset cache repair from personal data reset. Normal recovery must preserve working copies, handles and backups. Only clear exact Filmerra-owned static caches or worker scope; no origin-wide clearing. Explicitly confirm any intentionally destructive personal-data reset.
- PWA is optional. If enabled, match its scope and start URL to the verified deployment base and namespace app caches, stage updates safely, and do not reload while pending changes are unsafe. Verify application asset/version compatibility across deployments.

## 8. Quality / acceptance

- Add, edit, filter, rate, log progress, delete, export, and reopen sample synthetic data without losing edits.
- AI Sync exports eligible IDs and minimal context, accepts raw/fenced JSON, previews the diff, applies only approved blank fills and explicitly approved vocabulary additions. Test bad/mismatched/stale responses, immutable fields, nonblank protection, duplicate/unknown IDs, cancellations, and changes occurring between review and apply.
- Validate schema and duplicate IDs before activating an import; invalid import leaves active data unchanged.
- Test no-data, partial data, unknown duration, series season boundaries, all statuses, date/timezone, and multi-tag metrics.
- Verify save failure, quota/permission errors, conflict, rapid edits/reload, and sibling storage isolation.
- Mandatory upgrade regression: serve a previous build, create/edit synthetic records and preferences in a persistent browser profile, serve the next build at the same origin/base path, refresh/reopen without clearing browser state. Verify app opens, data survives, and sibling app storage is unchanged. Simulate missing entry script/chunk, stale assets, blocked/corrupted storage, denied permission, pending edits, failed retry and no reload loop.
- Verify desktop 1440px, tablet, mobile ~390px, both themes and keyboard; no horizontal page overflow or hidden content beneath bottom nav.
- No network calls or personal records in build artifacts; compile, tests, production build and anti-slop checks pass.

## 9. Suggested implementation phases

1. Scaffold: dependency lockfile, CI, shared shell, theme, static startup fallback/error boundary and recovery test seams, four view stubs, root docs and skills, synthetic fixture, no deceptive working features.
2. Library: domain schema, repository adapter, working copy, Add/Edit, filters and Watchlist.
3. Overview and progress: metrics, log episode/status updates, recent activity.
4. Insights, import/export, resilient storage conflict/recovery, startup update regression, optional offline handling and accessibility.
5. BYO-LLM enrichment contract, prompt, diff/approval, protected merge and adversarial tests.
6. Full parity QA and deployment review. Do not publish until data-safety and build gates pass.

English is default; use typed locale strings where useful. Bahasa Indonesia localization is a proposed parity improvement, not a launch blocker unless explicitly approved. No external API or metadata dependency is needed for Filmerra itself; the optional enrichment uses the user’s chosen external LLM manually.

