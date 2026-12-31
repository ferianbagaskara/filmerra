# Filmerra — Visual Design System

Status: Erra token adoption v1.0.0 | Shared family: Erra Design System

Local `src/styles/erra/tokens.css` is copied byte-for-byte from [Erra 1.0.0 commit 66a6813e332760d8a72698308b22adf4298e4ad7](https://github.com/ferianbagaskara/erra-design-system/tree/66a6813e332760d8a72698308b22adf4298e4ad7). SHA256: `25536628083ddd5af55b8bc5dd280cb1beb88bf76ef49507bdc58582ca7252f7`. Never edit the generated file directly. Tailwind aliases and app-specific properties resolve local tokens; `npm run check:erra` is an offline byte/provenance gate used by `verify:ci`. Root `data-brand="filmerra"` and prepaint `data-theme` use the existing file-only app and theme preference. No external runtime token/font dependency and no blanket conformance claim.

## 1. Identity and purpose

Filmerra is a calm, curated personal cinema log: cinematic in identity, data-first in presentation. Match the approved Finerra/Gimerra/Filmerra Soft Modern Consumer family concept. **Same design family, different personality.** Filmerra's signature is the Cinema Frame mark (selected concept 06), lavender accent and text-first season/episode progress. Cover art is intentionally absent in v1.

Shared foundation: Plus Jakarta Sans, neutral surfaces, hairline borders, rounded geometry, familiar header/mobile navigation, predictable controls and accessible states. Filmerra-specific: its logo, lavender CTA and movie/series vocabulary, text-based viewing summaries. Preserve product functionality defined in PRD.md.

### Approved brand mark: Cinema Frame (06)
Use a minimal horizontal cinema frame formed by four separated rounded dark-slate corner strokes, with two short centered lavender subtitle lines (upper line longer). No play symbol, film perforations, filled box, cover art, or gradients. Use slate #1F2937 on light surfaces, light neutral #F3F4F6 on dark surfaces, lavender #A78BFA for the two lines. Wordmark: Filmerra, Plus Jakarta Sans bold, normal title case. The shape should remain legible at 16px/favicon and 24px/header. Create a clean vector SVG with safe padding and consistent rounded strokes; adapt foreground by theme, not the underlying geometry. Keep a single source of truth for the icon and favicon. The chosen mark supersedes the play-triangle mark in earlier mockups.

## 2. Color tokens and contrast

Apply local Erra aliases in `src/styles/index.css` using Tailwind v4 CSS-first theme. Shared control borders, focus, danger and file feedback use the canonical v1.0.0 semantic colors. Filmerra retains distinct labeled watch statuses and personal rating colors. Avoid raw theme literals in components.

| Role / token | Light | Dark |
|---|---|---|
| Canvas / bg-canvas | #F6F7F9 | #0F1115 |
| Surface / bg-surface | #FFFFFF | #171A21 |
| Elevated / bg-elevated | #FFFFFF | #1E222B |
| Subtle / bg-subtle | #EEF0F3 | #222731 |
| Hairline / border-hairline | #E6E8EC | #2A303C |
| Primary ink / ink-primary | #111111 | #F3F4F6 |
| Muted ink / ink-muted | #626B79 | #9CA3AF |
| Muted ink on subtle | #626B79 | #9CA3AF |
| Active nav / pill-active | #1F2937 | #F3F4F6 |
| Active nav ink | #FFFFFF | #111111 |
| Filmerra CTA / cta-primary | #A78BFA | #A78BFA |
| CTA hover | #9677EF | #B7A2FF |
| Ink on bright | #111111 | #111111 |

Semantic pairings:
- Status pills use a neutral outlined surface with explicit status text and a small semantic dot: Completed emerald (#16805B light / #34D399 dark), Watching amber (#AC7F13 / #E4B443), Not Started sky (#3988BA / #4BA3D7), On Hold taupe (#997D65 / #B79A83), Dropped rose (#D96178 / #F09AAD).
- Personal rating S/A/B/C/D uses compact semantic tier fills (yellow/emerald/sky/taupe/rose respectively), dark ink on bright colors, and the exact tier letter. Watch priority P1–P5 uses a neutral outlined pill with a semantic dot. Rating and priority remain independent, with their distinct meanings available to assistive technology.
- File status uses labeled dots: verified Saved to file (Erra success), pending activity (Erra warning), recovery/unsaved/disconnected (Erra danger). No browser-only saved success state.
- Chart bars may share status and rating colors, with explicit text counts. Nonsemantic charts use neutral bars. Color alone never conveys meaning.

**90/8/2:** about 90% cool neutrals / 8% meaningful semantic color / 2% lavender CTA and brand. This is a visual budget, not a literal pixel measurement. Never white text on bright lavender or semantic fills; use #111111. Text and essential controls meet WCAG AA contrast. Subtle borders may be visually quiet but focus/selected states are unmistakable.

## 3. Typography, geometry, spacing

- Locally bundled Plus Jakarta Sans weights 400/500/600/700, system sans fallback.
- Main page heading 20px / 600 / 26px line height; metric 30px / 700 desktop and 24px mobile; section heading 16px / 600 / 22px line height; body and controls 14px / 400–500 (primary actions 600); task-critical helpers, errors and KPI explanations at least 14px; 12px only for ancillary metadata. Use readable line heights and wrap long real data instead of clipping it.
- Tabular lining numerals for counts, episode numbers, fractions and creation dates. Align numeric columns; don't use monospace except actual technical text.
- Desktop cards 24px radius, mobile cards 16px, inputs/table wrappers 12px, nav/button/badge pills fully rounded; 1px subtle borders, no heavy shadows.
- 4/8/12/16/20/24/32px spacing. Use a 16px section/grid gap, 20px desktop/16px mobile card padding, 12px gap after the compact page heading, and 40px desktop / 44px touch interactive controls. The standard KPI row starts at y=128px on desktop (82px header + 8px top + 26px heading + 12px gap); sample labels share the heading row. KPI cards have a 156px minimum height desktop, 138px on two-column mobile and 112px on the narrow single-column layout; grow to fit long values or meaningful detail.
- Lucide line icons 16–20px with consistent stroke; use only to identify actions or meaningful statuses.

## 4. App shell

Desktop: airy nonsticky canvas header, 82px high with a 1200px centered container **including** 24px side gutters (1152px content). Left: Filmerra Cinema Frame mark (24px) and 16px semibold wordmark. Center: four-tab pill navigation Overview / Library / Watchlist / Insights, 14px labels, 40px inner controls, 4px surrounding padding and 1px border (50px dock for fine pointers). Equal side tracks genuinely center the dock where it fits; intrinsic content minimums avoid collision at tighter desktop widths. Dark neutral active pill on light theme, inverted on dark. Right: labeled file status pill, neutral 16px settings icon, single lavender + Add title CTA. Settings contains a neutral 288px appearance popover with explicit Light / Dark segmented controls, selected state, Escape/outside dismissal and keyboard focus return. No fake language, vocabulary or privacy controls.

Tablet and mobile: 76px airy header; switch desktop navigation to a centered floating bottom dock before header controls collide (below 960px). Tablet/mobile gutters are 16px, all four icon-over-label tabs have 48px high targets (62px dock including 6px padding and border) (at least 44px in both axes) and fit down to 320px; use safe-area padding and preserve clearance for keyboard-focused controls and last content. Retain the brand, readable file status, gear and Add action in the header. Use adaptive popovers within the viewport, not clipped desktop menus. Table becomes structured cards below 960px to keep native dropdown values readable; tablet cards use two columns when space permits. Avoid horizontal page overflow. Respect safe-area insets at viewport edges, dock, menus and dialogs.

### Welcome and file switching
Use the shared Erra welcome contract:

- **Shell:** existing 24px brand mark/wordmark and Settings only in the 1200px frame (82/76px header, 24/16px gutters), no duplicate logo. In the remaining viewport, safely center a 560px maximum-width border-box gate with natural page scroll, 32/24px outer vertical padding, 1px structural border, no shadow, 24/16px radius and 20/16px padding at the 60rem breakpoint.
- **Typography and actions:** left-aligned heading 20/26px semibold, tracking −.025em, muted subtitle 14/21px with 8px gap, then 20px to actions. Open existing file uses borderless brand fill with dark ink and semibold text; Create new file and Try demo use elevated neutral 1px control-border pills with medium text. Controls have 16px icons inheriting the label color, full-width stacked actions with 8px gaps and ≥40px desktop/≥44px small or coarse-pointer minimum height. Long labels wrap.
- **Demo and data note:** demo is the third stacked action, with a 14/21px explanation below the group. The only divider belongs to the final muted 14/21px privacy/data note (20px margin, 16px top padding), 16px HardDrive icon and two short paragraphs with 4px gap, consolidating duplicate copy while retaining no account or automatic sync, latest transferred/synced JSON, emergency-only browser recovery, and explicit reopen after refresh.
- **Recovery states:** panels use 16px padding/radius, elevated neutral surface/structural border and fully reachable actions; previous-copy export belongs only to the exceptional rescue screen or active save-error handling, not ordinary welcome.

Normal welcome and Close / Switch have exactly three stacked actions in one group: **Open existing file** (brand primary), **Create new file** and **Try demo** (neutral secondary), with an 8px gap. Keep the existing 560px card, theme, typography and responsive controls. Demo explanation follows the action group; privacy has one divider: “Your data stays in your JSON file. No account or automatic sync.” and “To continue on another device, transfer the latest file or wait for cloud sync to finish.” No normal Continue, Resume, recent-file or recovery action. Existing valid saves require explicit reopen after refresh, never auto-edit. Genuine unverified legacy data uses a separate export-only safety screen with honest “may already be saved” wording and Back preserving bytes. Older retained originals are downloadable from Settings only when present. Creating a new file remains distinct from copying recovery and still requires confirmation before replacing a prior library. Unsupported browsers show disabled file actions and the read-only demo. Let short screens scroll; no data loss to achieve visual simplicity.

### Navigation and startup
All four tabs are actual accessible buttons with pointer hover, visible focus, selected `aria-current=page`, and no fragment navigation or history pushes. Remember a valid selected view per tab in guarded filmerra:view sessionStorage. Refresh opens the normal three-action welcome for a verified journal, or the separate export-only gate for unverified legacy bytes. Explicit file reopen restores the selected view. Recognized legacy fragments normalize in place without reload/query/state loss. Never request disk permission or write on refresh; a journal is a Recovery copy, not a saved file.

## 5. Page patterns

### Overview
- Four neutral KPI cards (Total titles, Completed, Watching, Watchlist), grouped in one responsive grid with aligned label/number baselines. Show only real counts, completion progress against all titles and the default Not Started watchlist count; no decorative icon tiles.
- Continue watching: compact cards in a responsive two-column group, title, last recorded season/episode, episode count/progress only when known, one meaningful quick action ("Log episode" or "Mark watched") in a separated footer. Title and existing progress/metadata remain an accessible edit target. No player controls or fake real-time remaining time.
- Recently added: title, actual creation date, rating, category and watching experience. No image or empty cover placeholder. Use concise metadata and separate category/experience when necessary.
- Viewing breakdown: compact labeled count bars; no ornamental charts or gradients. Desktop lower sections side by side, stack mobile.

### Library
- Heading and a restrained toolbar card: search, All/Movies/Series segmented filter, status and sort. Keep search, media type and status immediately available. Collapse secondary filters under More filters at desktop widths; below 32rem call it Filters & sort and also place the sort selector inside it, keeping its chosen order visible. Keep active filter values, result count and reset above the expanded filter fields. The expanded Library filters retain the missing-details count and optional AI Sync shortcut.
- Compact typography-first table: 16px desktop side padding and 8px vertical body padding; let wrapped titles/tags expand. Columns: Title (type/year and series progress), Category, Watching experience, Status, Rating, Actions. Use native inline Status/Rating selects in the connected library and static badges in read-only demo. Keep title/metadata readable and a separate explicit pencil + Edit button at the right edge, with metadata as its accessible description. Subtle wrapping neutral tags and outlined priority pills remain. No bogus grid switch; mobile cards present the same content and a right-aligned Edit action below a divider.
- Empty state: "No titles yet" + Add title; filtered empty state: "No matching titles" + Clear filters.

### Watchlist
- Same library visual grammar with title, type, user-controlled priority, categories, experience, status and relevant edit/start action. No automatic ranking or recommendation feed. Only one source of library rows.

### Insights
- Few useful, labeled visuals: completion and status breakdown, rating distribution, P1–P5 plus Unassigned watchlist distribution, aggregate known-count season progress with coverage, top S/A categories and experiences. Prefer simple accessible progress/bar components and explicit values; only add a chart library if needed. Avoid dashboards filled with small ornamental tiles. If Recharts used, explicit parent height, flat strokes, no gradients and accessible text alternatives.

### AI Sync (enrichment dialog)
- Entry point: secondary AI Sync action in the file status menu, plus a quiet Library Missing details (needs enrichment) count and filter/shortcut under More filters. Keep + Add title as the only prominent top-bar CTA; do not add a fifth navigation tab or decorative AI KPI.
- Step 1 Export & prompt: compact eligible-title and missing-field count, privacy explanation, readable prompt preview, Copy prompt and Download enrichment JSON secondary buttons, primary Copy prompt + JSON.
- Pending state: show whether an export is saved/resumed in this browser or limited to the current page. Closing or refreshing does not deliberately regenerate it. Offer a secondary **Start new export** with confirmation that older responses become invalid. Distinguish malformed JSON, a changed library and a replaced export; keep errors visible in the dialog and reset approvals after new exports.
- Step 2 Import & review: paste JSON or choose file, clear validation errors, stale response guidance and counts for eligible, blocked and new vocabulary. Display title/field/before/after diff, individual selection and separate category/experience new-tag checkboxes. Blocked changes are read-only and labeled with the reason. Offer existing and starter vocabulary without rewriting stored tags; only novel labels require separate approval. Final lavender Apply approved fills action shows the number selected; disable when none or response stale.
- Mobile: stacked before/after rows in a scrollable accessible dialog, clear focus and persistent footer; preserve text legibility and no horizontal overflow. No chat UI, AI mascots, gradients, recommendation cards or unnecessary animations.
- On apply, show approved count and truthful file/working-copy status. Failed writes preserve recoverability and show an actionable error.

## 6. Components and interactions

- One primary action per region; lavender pill with dark ink. Secondary action neutral outline or text; destructive action clearly labeled and confirmed.
- Inputs 12px radius, visible labels and field errors; standard editor, progress and AI Sync dialogs are at most 560px wide on desktop with a 24px radius; keep a centered, padded, scrollable mobile dialog with 16px radius and safe-area clearance. Compact destructive confirmations may be narrower. Retain sufficient input-boundary contrast, 40px / 44px control targets, 16px text-entry/select font on mobile/touch devices, and Radix focus trap, Escape and focus restoration. Never hide the footer or clip the usable form.
- Table/mobile card/filters draw on shared primitives. Keep actual labeled native selects with `appearance: none` and a local, non-intercepting 16px chevron for filter, editor, progress and inline controls. The filter wrapper is the sole frame, not a second native bevel in WebKit. Editor fields retain the 12px strong control border and local surface. Reflow fixed status/sort/rating/priority choices before their selected text clips: stack filter controls on narrow phones, use two advanced-filter columns on tablets and stacked labels at intermediate desktop widths. Keep full active-filter descriptions for potentially long custom tag values, normal font sizes, keyboard focus and native picker semantics.
- File status and recovery use the PRD file-only contract. A healthy linked-file menu has three actions: Download backup JSON, AI Sync (Prompt & Merge), Close / Switch file. The switch gate permits explicit open and safe save-as. A changed, denied, stale or unverifiable file pauses mutation controls, including AI apply. Recovery panels retain exact original downloads; previous recovery is download-only. Show older/same-revision warnings before replacement. Keep editor/progress values visible when preflight or journal writes fail. File success receipts require verified disk persistence.
- Startup fallback: plain neutral surface, Filmerra branding when available, concise loading/failure copy and real retry/recovery action; no blank root, spinner forever or decorative animation. ErrorBoundary is accessible and must not offer an unsafe one-click data wipe.
- Toasts and inline feedback short and actionable; loading stable, no layout jumps. Disable submit during pending operation when necessary; preserve draft on error. Provide explicit hover/focus-visible/pressed/disabled states.
- Support keyboard navigation, screen-reader semantics, 200% zoom, reduced motion, long title/translated text, safe mobile target sizes. Avoid labels accessible only by hover.

## 7. Anti-slop review (hard rules)

- Typography before decoration; compact, meaningful KPI cards with no decorative colored icons.
- One accent color; no pastel-flooded cards, repeating colored category chips, gradients, glass, neon rings, heavy drop shadows, stock illustrations, emojis as UI icons, greetings, motivational copy, or arbitrary oversized headlines.
- No cover art, thumbnails, image placeholders, decorative film stills, streaming playback UI, AI recommendation banners, or franchise sections.
- Only render features that work. Remove dead controls, fake metrics, empty widgets and redundant copy. Sample screenshots are not an instruction to invent data.
- Keep alignment, contrast and density consistent across views and themes; favor familiar interactions over novelty.

## 8. Verification checklist

Review each changed screen in light/dark, at desktop 1440px, breakpoint 960px, tablet 768px, mobile 390px and 320px, and 200% zoom. Check scroll, focus, active states, real data/empty/error, long titles and no overflow; confirm header and bottom nav; verify AI Sync export/import, rejected changes, vocabulary approval and cancellation with synthetic data; inspect one keyboard flow and click target size. Run anti-slop scanner plus manual design review; scanner pass alone does not prove good UX.

References: FINANS `docs/DESIGN.md`, Gimme `DESIGN.md`, approved Fer Design System draft, Filmerra anti-slop Overview and Library mockups. These are visual references, not mandates to copy finance/game functionality.



## UX comfort contract
- Keep real navigation, page components, card geometry and color tokens in the read-only demo. Clear demo label, explicit Exit, absent mutation controls, and isolated temporary navigation/theme/filter state. Sample editing requires downloading and opening a real file; keep file/recovery actions outside the demo.
- Primary editor fields: title, media type, status, rating; show season records only for series. Optional year/notes and priority/classification sections use clear summaries and disclosure. Keep collapsed inputs mounted, open the relevant section on validation errors, and preserve pending input and existing archive/confirmation behavior.
- Responsive **More filters** / **Filters & sort**, with an accessible count, active filter names and chosen compact sort order even collapsed. Native sort focus survives a narrower viewport by opening the compact disclosure only if that selector is focused; unrelated focus is not stolen. Clear/reset keeps the catalog’s established default sorting and Watchlist membership. Use accessible labeled native choices; no shrinking text to fit.
- File status distinguishes verified file, saving, unsaved/disconnected and recovery-only states. A recovery journal is not a portable or synced file.

## Inline Library controls

Read title, status and rating (or Watchlist priority) before optional category and watching-experience tags, in the same semantic table/card order. Keep the existing Edit action; the action cell also offers a quiet Log episode or Mark watched action for an already-watching title when a valid progress operation exists. The same confirmation dialog and verified linked-file save path as Overview applies. Watchlist distinguishes actual emptiness (with a direct Add title or View library action) from hidden on-hold titles (Show on-hold titles) and no matching results. Overview's empty Continue watching points to Watchlist when there are not-started or held titles.
Use compact native Status and Rating selects, each named with the title; rating includes Unrated. Reserve explicit space for a non-intercepting chevron; all option labels must fit the content box at normal font size. The layout reflows before columns become too narrow. Keep 40px select height on desktop, 44px touch/mobile and 16px mobile input text. Explicit pencil (16px) + visible Edit at the row’s right edge, 32px desktop /44px mobile height, matches Gimerra. On mobile cards align Edit right below a divider. Do not make the row or title a second hidden edit target. Keep metadata as the Edit description. Native dropdown keyboard behavior and focus-visible remain; after a filtered-out edit, focus the results region. Saving disables overlapping mutations; announce only verified file success and retain requested failed values with recovery guidance. Demo keeps static badges and no Edit action.


## v1.0.0 adoption scope and deliberate local adaptations

Reference: Erra 1.0.0, pinned commit above. Adopted shared neutral/semantic colors and accent, root brand/theme, local typography, shell/gutters/header/nav/control and focus geometry, cards/KPI/heading rhythm, welcome/dialog sizing and input borders/radius in the actual bundled styles. File-only startup and recovery, inline edit/AI semantics, and the four existing destinations remain unchanged. `tokens.css` is tracked with LF line endings for the same checksum on Windows and Unix; the app does not fetch or regenerate it at runtime or in CI.

| Token or pattern | Scoped adaptation and reason | Evidence and revisit |
|---|---|---|
| Typography family | Fontsource supplies `Plus Jakarta Sans Variable`; alias uses that actual local face before the canonical fallback stack. | Loaded face and computed family checked in production; retain while package uses this name. |
| Brand and navigation | Four existing destinations fit at every tested width; no artificial More/sidebar. Brand mark remains 24px and wordmark 16px even at 320px. Desktop navigation below 960px becomes the bottom dock; a coarse pointer can grow the dock to fit 44px targets. | 16 original viewport/theme configurations plus real token checks and long unsaved-status/short-window tests; review if destinations or labels grow. |
| Library records | Compact 8px vertical cell padding and 32px desktop Edit remain aligned with Gimerra. Touch Edit and native selects ≥44px. Reserve actual arrow space; reflow to labeled cards below 960px (two columns at 768–959px) before text clips. | Actual font measurement against every status/rating option with arrow and padding, long synthetic title/tags and real file save at 20 viewport/theme combinations; 720px CSS viewport covers 1440px at effective 200% layout zoom. Revisit when field labels/options change. |
| Cards and dialogs | Compact Continue watching cards retain 16px interior spacing, mobile KPI heights 138/112px and readable 14px metric explanations. Smaller confirmation dialog (448px) retains deliberate discard/delete flow. Standard action forms remain 560px and use 16px mobile input text. | Existing KPI, short-window modal, keyboard, file/AI and responsive gates. Revisit when these specific tasks grow. |
| Semantic styling | Watch-status dots/ratings use local labeled movie/series categories and tier colors; CTA hover stays Filmerra-specific. File-state feedback and validation share canonical success/warning/danger/info; neutral selection and actual contrast are preserved. | Actual computed palette, local font, focus, header/menu and browser regression checks. Revisit if categories or hover palette change. |

Implementation review reference: 29 December 2026, owner Fer's approved Erra adoption and inline dropdown readability requests; independent exact-commit review and owner merge approval remain separate. This records measured adoption, not certification of untested native device or assistive-technology behavior.


## Shared border and focus roles

Match the Erra family by role, not by putting an outline around every object. Structural wrappers (desktop/mobile navigation dock, segmented groups, cards, menu popovers, dialogs and desktop table frames / mobile record cards) use a 1px subtle `--erra-color-border`. Separators use the same hairline. Inputs and dropdowns, neutral secondary actions, header file/settings utilities, and explicit Library/Watchlist Edit use a 1px `--erra-color-control-border`. Inline Edit and selects use the common 12px input radius, continuing the 32px desktop Edit / ≥44px touch target; disabled inline controls retain the same boundary at reduced emphasis. The nested native filter controls use their single outer wrapper frame, not a redundant frame inside it.

Individual inactive and filled active nav/segment options, primary filled actions, menu rows, disclosure/text-only actions and unboxed content have no extra outline. Hover provides fill or text feedback without changing border weight; pointer press does not add a focus-like outline. Keep the canonical high-contrast 2px focus-visible ring with 2px offset, including on the outer filter wrapper when its actual field has focus-visible. Validation errors may use the semantic danger border; native checkbox rendering and non-editable, labeled status/priority/rating badges remain intentional domain representations, not neutral form controls. The use of a minimal structural line, stronger control line and no extra line on filled actions is deliberate and shared across apps.

## Accessibility and first-use patterns

Welcome, linked and read-only demo share the local ShellHeader presentation.
The first keyboard action, Skip to main content, moves focus to the current
main landmark without changing the URL. The file and appearance disclosures
are ordinary buttons controlling a named region, not composite ARIA menus:
opening keeps focus on the trigger, Tab enters the panel, and Escape from the panel or its trigger restores
the trigger. A pointer or keyboard focus outside closes without stealing focus. The file
button's accessible name includes its visible status; a separate stable
polite announcement reports status changes. Navigation keeps focus on the
selected tab with a separate route announcement. Successful initial file
connection focuses the destination heading; cancelling candidate/recovery
or fresh-create confirmation restores the relevant action.

Dialogs use the shared local ModalHeader for an associated title and
description, with neutral containers rather than duplicate page landmarks.
A newly focused control clipped by the short modal header/footer is revealed by scrolling only its modal body, not the page. Keyboard/validation focus, close and confirmation behavior use existing
accessible native controls and Radix Dialog. An AI proposal checkbox's
description includes its exact before/after diff and any pending vocabulary
approval; a malformed pasted response is marked invalid and associated with
its specific error. These are presentation changes, not different file or
approval rules. Keep first-use guidance brief: open a saved JSON or create a
new empty file and choose its location. When an existing recovery is present, show its warning/actions before new-file choices; Open/Create remain first-class and reachable by scrolling. Existing recovery, direct-file
capability warning and demo labels remain specific and honest.

## Clarity and trustworthy progress

- A series percentage describes **known episodes**, never whole-series completion. Keep the exact existing calculation. Place tracked-season coverage immediately after the percentage, before the chart; partial coverage must say so prominently. With no known denominator, show the unknown-count guidance, not 0% or 100%. Even full coverage of recorded seasons does not assert that the entire series is complete.
- First-use guidance distinguishes Create, Open, Try demo and emergency recovery. Reopen a file after refresh; using another device requires the latest transferred or cloud-synced JSON after synchronization finishes. Unsupported-browser guidance stays beside the disabled actions, with demo and download recovery still available.
- AI Sync stays optional and uses two numbered stages: **Export and prompt**, then **Import and review**. Explain what the chosen external AI receives before copy/export and that Filmerra does not send it automatically. The primary Copy prompt + JSON action follows that disclosure, before the long prompt preview; retain separate copy and download alternatives. Review is not approval; only explicitly approved blank fields are saved. Preserve pending-export, stale-data, tag-approval and verified-file safeguards.
- All task guidance, error messages, primary field labels, chart labels and meaningful KPI details use at least 14px. Retain 12px only for supplementary metadata. Grow cards and scroll short dialogs naturally rather than shrinking text or clipping actions.
