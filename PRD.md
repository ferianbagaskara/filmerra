# Filmerra — Product Requirements Document

Status: approved MVP requirements, schema v2 | Erra Standard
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

Exactly four primary views. All are derived from a single library; no separate duplicate watchlist data. Tabs use the clean app base URL: navigation updates the selected in-memory view and a guarded per-tab `filmerra:view` session preference, not the library or browser history. Valid old #overview/#library/#watchlist/#insights links are accepted and normalized in place, preserving path/query/history state. Ignore unknown preferences/fragments; default to Overview when no valid tab exists. Blocked storage or History API must not prevent navigation.

| View | Required behavior |
|---|---|
| Overview | Compact metrics: total titles, completed, watching, watchlist (Not Started). Continue watching lists active titles, displays recorded progress and quick log/edit actions. Recently added lists titles by actual creation timestamp. Viewing breakdown shows library by media type. Empty data shows a direct next action, not sample stats. |
| Library | Search title, filter by media type, status, rating, priority, category and experience; combine filters; sort by title, recently added/updated, rating or priority. Desktop table; mobile cards. Open title details/edit from each row. Show matching result count, clear filters and an optional Needs enrichment filter. |
| Watchlist | Derived list of Not Started titles and optional On Hold filter; user-controlled watch priority (manually entered or approved enrichment), sorting, editing, and start watching action. No automatic title selection or recommendation section. |
| Insights | Completion counts/rate, status and media-type distribution, rating distribution, favorite categories and experiences among S/A-rated titles, Watchlist priority breakdown, and aggregate series progress with known episode-count coverage. Label sample size and handle missing fields; no inference or predictive recommendations. |

## 3. User workflows

### First use and file management
Create a new JSON file or open a validated writable file with the native picker. Editing requires direct file access; unsupported browsers offer the read-only demo and recovery downloads only. After refresh, show the three-action welcome for a verified saved journal and require explicit file reopen before editing. An unknown/failed legacy journal uses a distinct export-only safety gate; Back retains all raw bytes and does not enable editing. Remember the selected tab separately. Reconnect unchanged canonical content without rewriting raw legacy bytes or invalidating the pending AI export. Different content requires preview/confirmation, exact recovery CAS and previous raw backup. Preserve entered forms on pre-save failure; after a journaled file-write failure keep recovery and block mutations. File status distinguishes Saving…, Saved to file, Unsaved changes, File disconnected and Recovery copy. New-file/save-as refuses all nonempty files. No browser-only create/import/edit/resume mode or editable sample action.

### Create a new empty file versus recover an existing file
The welcome and close/switch screens always expose separate Open existing file and Create new file actions when safe; unsupported browsers display disabled controls with guidance, never editable browser fallback. Creating a new file starts a separate empty dataset with a fresh ID and initial revision. If valid or damaged recovery exists, require explicit confirmation and offer a recovery download before invoking the native save picker. Refuse every nonempty target, including the original file and whitespace. Verified new file initialization precedes activation; exact recovery CAS and previous-raw backup remain atomic in IndexedDB. Cancel or declined confirmation changes no active/previous copy or AI export. Legacy rescue is export-only, then explicit Open existing file. In-session failed-save Save recovery to new file retains the existing dataset and exact archival bytes. A new-file failure never claims a verified connection; a file may already contain the newly initialized bytes if later journal verification failed.

### Add / edit title
Required: title and media type. Default status = Not Started. Optional fields remain unset until the user enters them. Add/Edit form uses visible labels, inline validation and accessible dialog. Show duplicate warning for matching normalized title/type/year; user may keep distinct entries. Support deleting with explicit confirmation. Optional note is plain text.

### Inline Library edits
Status and personal rating are native dropdowns in Library rows and mobile cards. Each actual change patches only that field on the current title and uses the existing verified file save. An unchanged value does not create a revision. Status does not reset series progress or alter rating, priority, notes or archived metadata. No new store or price field. Block concurrent, dirty, disconnected, conflicted and full-editor mutations; keep an unsuccessful requested value visible with recovery guidance. The explicit pencil + Edit action opens the existing full form. Read-only demo exposes badges, not mutation controls.

### Viewing progress
- Movie: status; mark watched manually. Do not require runtime or viewing dates.
- Series: user records current/last watched season and episode; optionally enters episode totals. One "Log episode" action advances recorded progress only after user confirmation of episode/season if necessary. Never guess season transitions or totals; if unspecified, show season/episode without a percentage.
- Status may be Not Started, Watching, On Hold, Completed, Dropped. Completed is explicit, not automatic simply because a season ends. Users may correct progress or reopen a title intentionally. A series still airing may be caught up without being Completed. A rewatch can be tracked by manually reopening a title; detailed rewatch history is out of scope.
- Personal rating (experience after viewing) and watch priority (interest before/while watching) are independent. No mandatory rating on completion. Priority may be entered manually or suggested by BYO-LLM and explicitly approved by the user. Filmerra itself never automatically derives priority from rating or vice versa.

## 4. Data model (draft schema contract)

Canonical versioned `filmerra-data.json`. Store values in English independently of display locale. Zod validation is authoritative at runtime; TypeScript types are inferred from schema. Use UUIDs for IDs and UTC ISO timestamps for createdAt/updatedAt. Archived v1 viewing dates retain their original date-only values. Use explicit null for absent optional scalar values and empty arrays for unassigned tags. Both strict supported readers must reject malformed data, duplicate IDs, incompatible types or future versions without changing the active library. Libraries and AI responses share one strict bounded JSON decoder: 10 MiB UTF-8, at most 64 nested object/array levels, no duplicate object members (including escaped equivalents), and no prototype-sensitive object member names (`__proto__`, `constructor`, `prototype`) anywhere. A leading UTF-8 BOM is accepted without changing the raw comparison baseline.

### Document
| Field | Type / rule |
|---|---|
| schemaVersion | integer, 2 (canonical); version 1 is read-compatible via explicit conversion |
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
| watchPriority | P1 — Must Watch, P2 — High, P3 — Medium, P4 — Low, P5 — Optional, or null; manually assigned or user-approved enrichment |
| category | array of unique tags, editable independent vocabulary |
| watchingExperience | array of unique tags, editable independent vocabulary |
| seasonProgress | Series only: array of records containing seasonNumber, episodesWatched (zero allowed), episodeCount (optional); preserve recorded previous seasons if user tracks them |
| legacy | optional archival metadata from v1: nonnull historical runtimeMinutes, lastWatchedOn, completedOn, and seasonRuntimes keyed by original seasonNumber; not a user-editable field |
| notes | optional plain-text note |
| createdAt / updatedAt | valid ISO instants |

Use a discriminated union for movie/series records so movie-specific and series-specific fields cannot conflict. Treat season progress as an array of per-season records with unique positive season number; allow unknown count. Distinguish last recorded episode (episodesWatched) from next episode in UI. An explicit manual correction may jump to a later or earlier episode, but a quick-log action advances by one only. If the user changes title type and incompatible progress data would be removed, show the change and seek explicit confirmation. No episode-level viewing history or rewatch total. Runtime and viewing dates are not active entry fields or metrics.

Starter vocabulary (suggestions, not closed enums):
- Category: Action, Adventure, Animation, Biography, Comedy, Crime, Documentary, Drama, Family, Fantasy, History, Horror, Music, Musical, Mystery, Romance, Sci-Fi, Sports, Thriller, War.
- Watching experience: Fast-paced, Slow-burn, Immersive, Epic, Tense, Suspenseful, Emotional, Heartwarming, Character-driven, Mind-bending, Thought-provoking, Lighthearted, Relaxing, Disturbing, Feel-good.

New libraries start with these two independent vocabularies but no assigned tags. Existing libraries retain their exact stored vocabulary, assigned tags, spelling and order. Offer normalized-deduplicated suggestions from the existing stored vocabulary, assigned labels and starter set, preferring existing spelling. Only persist labels through an actual edit or selected approved AI fill. Custom tags remain free-form. Never require classification or silently relabel or remove existing tags.

### Read compatibility and migration (v1 to v2)
Strictly validate version 1 before conversion. Map priority S/A/B/C/D to P1/P2/P3/P4/P5, preserving null; personal ratings never change. Copy nonnull removed runtime/date values into optional strict per-title `legacy`: positive `runtimeMinutes`, original date-only `lastWatchedOn` and `completedOn`, and nonempty unique `seasonRuntimes` records containing original positive `seasonNumber` and `typicalEpisodeMinutes`. Preserve all other record fields, season counts and identifiers, dataset ID, revision, timestamp, settings and vocabularies. Null historical values need no archive. Archive survives ordinary edits, media/status transitions and progress; only explicit title deletion removes that record. New titles never generate archival metadata. Never expose/archive historical values in AI Sync.

Decode into canonical v2 in memory without a boot-time data write; exact raw v1 bytes remain the working-copy and linked-file comparison baseline. Export v2; explicit confirmed replacements save validated v2 browser copies and keep the previous raw bytes for recovery. An opened linked v1 file is not rewritten merely to normalize it; a later authorized actual edit increments revision and writes validated v2 through existing exact-baseline checks. Reject unsupported future versions, malformed v1/v2, and migrations exceeding 10 MiB without truncation or replacing the original. Earlier releases that only support schema v1 cannot read canonical v2; keep an original v1 backup if downgrade is needed.

## 5. Metrics and derived rules

- Total titles = number of unique library titles. Completed/Watching/Not Started counts use watchStatus. Completion rate = Completed / total titles (display 0 or empty when denominator is zero); clarify denominator.
- Watchlist = Not Started records; On Hold optionally included by user filter, not duplicated into another array.
- Watchlist priority distribution: count P1–P5 and Unassigned across all Not Started titles; explicitly label denominator and exclude On Hold.
- Aggregate series progress: sum watched and total episodes only across tracked seasons with a known total; show watched/remaining, percentage and covered/total tracked seasons plus series with records/total series. Unknown season counts do not contribute to either episode sum. No percentage when no known episode totals. Do not estimate time or date-based trends.
- Series percentage = episodesWatched / episodeCount for that season only, when known; display "6 of 9 episodes" and clamp invalid progress by rejecting the edit, not silently mutating it.
- Taste profile: top categories/experiences among S/A rated titles; count each distinct tag once per title, show number of titles, note multi-tag totals can exceed number of titles.
- Recently added uses actual createdAt (descending with precise UTC instants and deterministic title/ID tie-break); edits and progress do not alter creation time.
- All derived values are pure functions and independently tested, not persisted duplicate totals.

## 6. BYO-LLM enrichment (AI Sync)

Included in v1, following Gimme's workflow. It is a tool to complete existing records, not a recommendation feed or in-app AI service. No AI API calls, API keys, subscriptions or prompt execution inside Filmerra. The user chooses their external LLM and manually shares the exported prompt and JSON.

### Eligibility and protection

A title needs enrichment when at least one of watchPriority, category or watchingExperience is blank. Only the following fields are eligible:

| Field | Blank condition | Allowed proposal |
|---|---|---|
| watchPriority | null | One canonical P1–P5 priority |
| category | [] | Nonempty, unique category tags |
| watchingExperience | [] | Nonempty, unique experience tags |

A nonblank field is never changed or appended to by AI Sync, even if the proposed value seems better. The user may edit it manually. Other fields are always read-only in this workflow: stable IDs, title, type, release year, watch status, myRating, season/episode progress, historical legacy metadata, notes, timestamps and document metadata. AI output must not create, remove, reorder or replace titles. Category and experience vocabularies are independent.

### Two-step workflow
1. **Export & prompt.** Show the number of eligible titles and fields, explain what is shared, and offer Copy prompt, Download enrichment JSON, and Copy prompt + JSON. The prompt instructs the external LLM to use the existing highly rated and low-rated library context to infer suitable watch priority proposals, and prefer existing and starter labels from separate category/experience vocabularies. Never invent metadata or force a proposal if evidence is insufficient; leave it blank. The export is a dedicated, minimal JSON snapshot, not the full private backup; include title IDs, names, type, optional release year, rating, existing classifications and priorities, blank eligibility and effective vocabulary suggestions. Omit notes, timestamps, legacy metadata, progress, file handles and irrelevant preferences. Display privacy notice because the user may share this file outside Filmerra. Generated enrichment JSON must fit the same 10 MiB budget; use compact JSON if needed, or explain the size error without truncating or uploading data.
2. **Import & review.** Accept raw JSON file or pasted JSON including a single Markdown JSON fence. Validate before displaying an editable diff: eligible blank-to-filled proposals, blocked/invalid proposals, and new vocabulary tags. Show title, field, before/after; allow selecting valid fields and separately approving each new tag in its respective vocabulary. No changes happen on import. The final Apply approved fills action commits only selected eligible proposals. Declining a new tag blocks that entire field unless a revised proposal is reviewed and approved.

### Pending export lifecycle
- Keep one pending export for the current library in this browser profile across dialog closure, refresh and browser restart. Persist only a bounded versioned ticket with contract/dataset/export/revision identifiers and SHA-256 of the full validated canonical document. Reconstruct the minimal export and prompt only after confirming the fingerprint, including fields omitted from the enrichment snapshot. Preserve the original export ID; keep in-page document-identity guards.
- Offer explicit **Start new export**, with a warning that earlier responses will be rejected. Validate the current durable ticket before export, review and apply. Any committed edit/replacement invalidates it. Check the pending ticket and active raw baseline in the same IndexedDB transaction as an approved library write, and consume the ticket only on successful commit. Another tab cannot regenerate a session while an old one commits unnoticed.
- Store no response, prompt, snapshot, notes, or approvals in the ticket. Reopened reviews always require fresh selection and vocabulary approval. Invalid/corrupt metadata may be replaced only as metadata, without touching active/previous library bytes. Storage failure is explicit; an in-page-only export never bypasses library persistence or current-ticket checks. Lost historical exports, other browser profiles/devices and cleared browser data are not recoverable by rewriting response identifiers.

### Enrichment contract
- Use separate enrichment contractVersion 2, distinct from the library schema; prior contractVersion 1 responses must be regenerated. Include contractVersion, datasetId, exportId, baseRevision and eligible IDs/fields in the export. Include a strict response template with contractVersion, datasetId, exportId, baseRevision and fills: an array of objects containing id and only proposed watchPriority, category and/or watchingExperience. No extra fields. A response may omit proposals for uncertain titles/fields.
- Match stable IDs only; reject unknown/duplicate IDs, wrong dataset/export identity, unsupported contract, stale baseRevision, invalid JSON, duplicate or dangerous object members, excessive nesting, invalid UTF-8 and oversized input before applying any changes. Present validation errors and offer a fresh export when needed.
- For an otherwise valid response, reject unauthorized fields, nonblank-field edits, invalid enum values and malformed/duplicate tags at field level. Explain blocked proposals explicitly; no prohibited value enters the merge.
- Before commit, recheck dataset and document revision (including unsaved committed edits), stable ID, blank eligibility, field/schema validity and vocabulary approval. If anything changed since export/review, require a fresh export rather than risk a stale write.
- Apply approved additions and new vocabulary entries in one validated document mutation. Persist through the same safe local save queue; do not show saved until confirmed. Cancel, invalid input, no selection and failed persistence all preserve existing user data.

## 7. Storage and privacy

Use FINANS-inspired local-first data ownership, not Gimme's weaker transient draft mechanism:
- IndexedDB is an emergency journal, not the authoritative editable library. Require an explicitly selected writable file through File System Access for all mutations. JSON remains portable; the app is not a remote database or sync service.
- Serialize saves, record revisions, detect external or multi-tab changes before overwriting, and retain a recoverable local working copy. An ordinary linked save or retry must compare the exact current IndexedDB raw baseline with the tab’s validated copy before opening a writable and again before committing staged bytes, alongside the exact disk baseline. Recheck the browser copy after verified disk readback. A changed or unreadable browser copy blocks further disk writes from that tab; keep the tab’s export and require explicit reopen, without silently discarding edits. Distinguish an already verified disk write from an uncommitted or unverifiable write. IndexedDB and the native file system cannot be one atomic transaction; these checks narrow the cross-tab/external-writer race but do not guarantee an atomic cross-store lock. Never claim file saved before write has been confirmed. When direct file support/permission is unavailable, block edits and offer explicit recovery export or reconnect. Preflight file permission and exact disk/recovery baselines before accepting mutations into the journal; retain submitted form values if this fails. If journal commit succeeds but the file fails, preserve the committed recovery and report no file-save success. Post-replacement verification failure must detach the old file handle immediately.
- Check Blob size before reading and byte length after reading; decode UTF-8 fatally, then use the strict JSON boundary and schema. Preview without mutating either raw slot. For a selected older revision of the same dataset, show both revisions and an explicit replacement warning before confirmation; also warn for different content at the same revision. Revalidate selected linked-file bytes on confirmation. Perform replacement and previous-raw backup atomically using the exact active comparison baseline; cancel and invalid input perform no writes. Generated library/disk copies fit the byte budget, using compact JSON when pretty output is too large; original unreadable/oversized recovery bytes remain exportable regardless of the limit. Reject incompatible schemas, strictly decode supported v1 on read without rewriting its baseline, preserve recognized v2 data on read/write, and preserve safe unknown metadata if schema explicitly supports it. No silent truncation or dropping of user fields.
- Reset/repair only Filmerra-owned keys, database, caches and service worker registration under app scope. Never clear all origin storage/caches or unregister sibling service workers. GitHub Pages apps may share an origin.
- Filmerra itself keeps personal data on device and never transmits it; the user may explicitly export minimal enrichment data and share it outside the app. No production remote calls, external fonts, tracking, or secrets. Use a restrictive production Content Security Policy, including connect-src 'none'; allow Vite development HMR only in development. Ignore personal JSON and backups in Git. Synthetic example file is allowed.
- Browser data may be cleared; explain backup and recovery downloads. A local file does not sync itself: users transfer latest JSON or wait for an external sync service before opening the same cloud-synced file on another device. Direct file access is required for editing, not a progressive enhancement.
 
### Startup and deployment recovery (mandatory)
FINANS previously experienced a blank page after updating an existing browser session. Filmerra must be resilient from its first release, including when a browser retains old assets, settings, or data.

- Render a lightweight static startup fallback in HTML independent of React; if the entry module fails, the user sees a clear recovery path instead of an empty root. Replace fallback only once the application is mounted; provide useful loading and failure states.
- Defensively load preferences, versioned JSON and persisted handles. Use safe defaults for invalid preferences, validate/migrate supported schemas, and preserve malformed or incompatible personal documents for export/recovery. Show a notice rather than silently discarding them.
- Provide accessible React ErrorBoundary with retry/reload and non-destructive recovery; show safe technical detail without leaking personal records. Handle bootstrap and asynchronous failures outside its scope.
- For deployment asset failures (e.g. Vite preload error), allow at most one guarded automatic retry per failure/build/session, only if pending data is recoverable; if a guard cannot be stored, or retry fails, show actionable fallback and manual retry. Never start a reload loop.
- Separate static asset cache repair from personal data reset. Normal recovery must preserve working copies, handles and backups. Only clear exact Filmerra-owned static caches or worker scope; no origin-wide clearing. Explicitly confirm any intentionally destructive personal-data reset.
- No PWA, service worker, manifest or app-managed offline cache. Use Vite relative base `./`; verify the identical self-contained production build at both `/` and `/filmerra/` with requests confined to the chosen mount. Preserve strict CSP. No automatic domain, DNS or Pages setting changes.

## 8. Quality / acceptance

- Add, edit, filter, rate, log progress, delete, export, and reopen sample synthetic data without losing edits.
- AI Sync exports eligible IDs and minimal context, accepts raw/fenced JSON, previews the diff, applies only approved blank fills and explicitly approved vocabulary additions. Test bad/mismatched/stale responses, immutable fields, nonblank protection, duplicate/unknown IDs, cancellations, and changes occurring between review and apply.
- Validate schema, duplicate IDs and strict JSON boundary before activating an import; invalid import, preview and cancel leave both raw slots unchanged. Test older revision import/recovery, stale local retry, blocked local guard, concurrent staged disk save, post-write conflict status and changed linked candidate confirmation.
- Test no-data, partial data, unknown episode totals, season boundaries, all statuses, creation-time order, legacy date storage, and multi-tag metrics.
- Verify save failure, quota/permission errors, conflict, rapid edits/reload, and sibling storage isolation.
- Mandatory upgrade regression: serve a previous build, create/edit synthetic records and preferences in a persistent browser profile, serve the next build at the same origin/base path, refresh/reopen without clearing browser state. Verify app opens, data survives, and sibling app storage is unchanged. Simulate missing entry script/chunk, stale assets, blocked/corrupted storage, denied permission, pending edits, failed retry and no reload loop.
- Verify desktop 1440px, tablet, mobile ~390px, both themes and keyboard; no horizontal page overflow or hidden content beneath bottom nav.
- No network calls or personal records in build artifacts; compile, tests, production build and anti-slop checks pass.

## 9. Suggested implementation phases

1. Scaffold: dependency lockfile, CI, shared shell, theme, static startup fallback/error boundary and recovery test seams, four view stubs, root docs and skills, synthetic fixture, no deceptive working features.
2. Library: domain schema, repository adapter, working copy, Add/Edit, filters and Watchlist.
3. Overview and progress: metrics, log episode/status updates, recent activity.
4. Insights, import/export, resilient storage conflict/recovery, startup update regression, portable-path handling and accessibility.
5. BYO-LLM enrichment contract, prompt, diff/approval, protected merge and adversarial tests.
6. Full parity QA and deployment review. Do not publish until data-safety and build gates pass.

English is default; use typed locale strings where useful. Bahasa Indonesia localization is a proposed parity improvement, not a launch blocker unless explicitly approved. No external API or metadata dependency is needed for Filmerra itself; the optional enrichment uses the user’s chosen external LLM manually.



## UX comfort and read-only preview
- Try demo operates on a separate validated synthetic document and real read-only views. Use only an app-scoped session marker to keep the preview through refresh. No live document hydration, linked-file operations, AI ticket operations, export or domain mutations from a fresh demo. Same-tab preview retains the original live hook/unload guard and exits to the original gate; entry is blocked by unfinished file/save/AI activity, unresolved recovery/disk issue or unverified working copy. No demo preference is persisted to the live view or theme.
- Present title, media type, status and rating first; series show season records, movie does not. Year, notes and optional AI-enrichment fields are disclosed in compact sections with summaries. Validation reveals all erroneous sections and focuses the affected field; pending values, exact archival history and existing destructive confirmations remain intact.
- Library/Watchlist preserve all established filters and sort behavior, with More filters disclosure and active labels/counts. No hidden filter, new recommendation, runtime, completion/viewing date, franchise, poster or streaming feature is introduced.
- Keep all existing Overview and Insights calculations, describe Watchlist as Not Started and season totals as known-count coverage. Clarify S–D personal rating and P1–P5 viewing priority, blank-only manual/approved AI enrichment and truthful browser/disk status.

### Three-action welcome and verified-file receipts
- Ordinary welcome and Close / Switch expose exactly Open existing file, Create new file and Try demo. No Continue, Resume, recent-file or ordinary recovery controls. Native file handles remain session-only; never prompt or reopen on reload.
- A matching receipt hides a journal only after that exact journal content was verified in a disk file. The receipt binds SHA-256 of exact journal bytes and exact verified disk bytes after full parsed-document equality, preserving whitespace/legacy raw and pending AI tickets. Every journal mutation invalidates the receipt in the same transaction. Delayed receipt writes compare exact active bytes atomically; failed/missing/corrupt receipts conservatively expose nonediting rescue. Hashes here provide content identity, not an authorization or encryption boundary.
- The exceptional legacy gate says the copy may already be saved, offers raw download and Back to file choices, and never edits a browser draft. Download or Back neither proves a saved file nor clears any journal. A later explicit valid file open still checks current bytes and confirms replacement. Preserve genuine unverified active/previous originals before overwriting rolling slots; deduplicate by exact-content hash. Clean verified file switches do not accumulate archived private versions. Preserved originals remain exportable from Settings after a new valid file is active.
