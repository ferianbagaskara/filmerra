# Filmerra — Visual Design System

Status: v0.6 (Erra Standard behavior and geometry) | Shared family: Erra Design System

## 1. Identity and purpose

Filmerra is a calm, curated personal cinema log: cinematic in identity, data-first in presentation. Match the approved Finerra/Gimerra/Filmerra Soft Modern Consumer family concept. **Same design family, different personality.** Filmerra's signature is the Cinema Frame mark (selected concept 06), lavender accent and text-first season/episode progress. Cover art is intentionally absent in v1.

Shared foundation: Plus Jakarta Sans, neutral surfaces, hairline borders, rounded geometry, familiar header/mobile navigation, predictable controls and accessible states. Filmerra-specific: its logo, lavender CTA and movie/series vocabulary, text-based viewing summaries. Preserve product functionality defined in PRD.md.

### Approved brand mark: Cinema Frame (06)
Use a minimal horizontal cinema frame formed by four separated rounded dark-slate corner strokes, with two short centered lavender subtitle lines (upper line longer). No play symbol, film perforations, filled box, cover art, or gradients. Use slate #1F2937 on light surfaces, light neutral #F3F4F6 on dark surfaces, lavender #A78BFA for the two lines. Wordmark: Filmerra, Plus Jakarta Sans bold, normal title case. The shape should remain legible at 16px/favicon and 24px/header. Create a clean vector SVG with safe padding and consistent rounded strokes; adapt foreground by theme, not the underlying geometry. Keep a single source of truth for the icon and favicon. The chosen mark supersedes the play-triangle mark in earlier mockups.

## 2. Color tokens and contrast

Apply CSS semantic tokens in `src/styles/index.css` using Tailwind v4 CSS-first theme. Use explicit light/dark tokens; avoid raw color literals in components.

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
- File status uses distinct labeled dots: linked disk saved (emerald), browser-only Saved in browser / Browser copy (sky), pending activity (amber), unsaved/recovery (rose). Do not claim a disk save in browser-only mode.
- Chart bars may share status and rating colors, with explicit text counts. Nonsemantic charts use neutral bars. Color alone never conveys meaning.

**90/8/2:** about 90% cool neutrals / 8% meaningful semantic color / 2% lavender CTA and brand. This is a visual budget, not a literal pixel measurement. Never white text on bright lavender or semantic fills; use #111111. Text and essential controls meet WCAG AA contrast. Subtle borders may be visually quiet but focus/selected states are unmistakable.

## 3. Typography, geometry, spacing

- Locally bundled Plus Jakarta Sans weights 400/500/600/700, system sans fallback.
- Main page heading 20px / 600 / 26px line height; metric 30px / 700 desktop and 24px mobile; section heading 16px / 600 / 22px line height; body and controls 14px / 400–500 (primary actions 600); metadata 12px (11px for dense mobile KPI details). Use readable line heights and wrap long real data instead of clipping it.
- Tabular lining numerals for counts, episode numbers, fractions and creation dates. Align numeric columns; don't use monospace except actual technical text.
- Desktop cards 24px radius, mobile cards 16px, inputs/table wrappers 12px, nav/button/badge pills fully rounded; 1px subtle borders, no heavy shadows.
- 4/8/12/16/20/24/32px spacing. Use a 16px section/grid gap, 20px desktop/16px mobile card padding, 12px gap after the compact page heading, and 40px desktop / 44px touch interactive controls. The standard KPI row starts at y=128px on desktop (82px header + 8px top + 26px heading + 12px gap); sample labels share the heading row. KPI cards have a 156px minimum height desktop, 138px on two-column mobile and 112px on the narrow single-column layout; grow to fit long values or meaningful detail.
- Lucide line icons 16–20px with consistent stroke; use only to identify actions or meaningful statuses.

## 4. App shell

Desktop: airy nonsticky canvas header, 82px high with a 1200px centered container **including** 24px side gutters (1152px content). Left: Filmerra Cinema Frame mark (24px) and 17px semibold wordmark. Center: four-tab pill navigation Overview / Library / Watchlist / Insights, 14px labels, 40px inner controls, 4px surrounding padding and 1px border (50px dock for fine pointers). Equal side tracks genuinely center the dock where it fits; intrinsic content minimums avoid collision at tighter desktop widths. Dark neutral active pill on light theme, inverted on dark. Right: labeled file status pill, neutral 16px settings icon, single lavender + Add title CTA. Settings contains a neutral 288px appearance popover with explicit Light / Dark segmented controls, selected state, Escape/outside dismissal and keyboard focus return. No fake language, vocabulary or privacy controls.

Tablet and mobile: 76px airy header; switch desktop navigation to a centered floating bottom dock before header controls collide (below 960px). Tablet/mobile gutters are 16px, all four icon-over-label tabs have 48px high targets (62px dock including 6px padding and border) (at least 44px in both axes) and fit down to 320px; use safe-area padding and preserve clearance for keyboard-focused controls and last content. Retain the brand, readable file status, gear and Add action in the header. Use adaptive popovers within the viewport, not clipped desktop menus. Table becomes structured cards below 768px. Avoid horizontal page overflow. Respect safe-area insets at viewport edges, dock, menus and dialogs.

### Welcome and file switching
Use a centered 560px maximum-width gate with 24px desktop/16px mobile radius, 20px desktop/16px mobile padding, concise 20px semibold heading and real stacked Open, Create and Load example actions. Keep the browser-only import/create and recovery alternatives where supported. Center vertically in the available viewport when content fits; let short screens scroll rather than clip actions. During hydration show opening status, not empty/fake content. Close / Switch retains the current browser copy; Resume returns to the current view with no write.

### Navigation and startup
All four tabs are actual accessible buttons with pointer hover, visible focus, selected `aria-current=page`, and no fragment navigation or history pushes. Remember a valid selected view per browser tab using guarded `filmerra:view` sessionStorage; on refresh auto-resume the validated working copy and tab, or default to Overview when unavailable. Recognized legacy fragments take precedence and normalize in place without reload/query/state loss; ignore unsupported fragments, clear them on explicit app navigation. Do not store the view or link handles in the library. Never request disk permission or write merely on refresh; a disconnected verified copy is Saved in browser (compact Browser copy).

## 5. Page patterns

### Overview
- Four neutral KPI cards (Total titles, Completed, Watching, Watchlist), grouped in one responsive grid with aligned label/number baselines. Show only real counts, completion progress against all titles and the default Not Started watchlist count; no decorative icon tiles.
- Continue watching: compact cards in a responsive two-column group, title, last recorded season/episode, episode count/progress only when known, one meaningful quick action ("Log episode" or "Mark watched") in a separated footer. Title and existing progress/metadata remain an accessible edit target. No player controls or fake real-time remaining time.
- Recently added: title, actual creation date, rating, category and watching experience. No image or empty cover placeholder. Use concise metadata and separate category/experience when necessary.
- Viewing breakdown: compact labeled count bars; no ornamental charts or gradients. Desktop lower sections side by side, stack mobile.

### Library
- Heading and a restrained toolbar card: search, All/Movies/Series segmented filter, status and sort. Collapse secondary filters under More filters at desktop and mobile widths. Keep their active count and selected values visible, include a missing-details count and optional AI Sync in Library. Provide a clear reset and result count.
- Compact typography-first table: 16px desktop side padding, 8px vertical body padding around a 40px edit target (44px touch) to keep ordinary rows near 56px and let wrapped titles/tags expand. Title and metadata share an accessible edit target, with the visible title name and descriptive type/year/series progress. Title (type/year and series progress), Category, Watching experience, Status, Rating. Subtle wrapping neutral tags, neutral status dot pills, compact semantic rating pills and outlined priority pills. Row edit affordance is a real keyboard-accessible button/link. No bogus grid switch; mobile cards present same content, no repeated icon clutter.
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
- Table/mobile card/filters draw on shared primitives; avoid one-off styling. Native controls preferred.
- File status shows accurate state (Saved in browser, Saved to disk, saving, unsaved, Browser conflict or error). The compact popover shows the linked filename or the default backup name (`filmerra-data.json`), then a labeled status dot. Only three actions are visible: Download backup JSON, AI Sync (Prompt & Merge), and Close / Switch file. The switch gate keeps the current browser copy and session link; Resume current library returns without a write. Opening, creating, saving as a new file, recovering and disk retry remain available from the switch gate. Require the validated replacement preview and confirmation; show a plain-text warning with both revisions for an older copy of the same library, and warn on different content at the same revision. If a linked candidate changes before confirmation, retain the preview and current draft and explain how to reopen it. Browser conflict uses an accessible recovery panel with Export JSON and Reopen browser copy; distinguish a verified disk write for this tab from an uncommitted or unverifiable one. Do not offer stale disk retry, silently reload, delete a working copy or substitute decorative success for actual persistence.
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
- Keep real navigation, page components, card geometry and color tokens in the read-only demo. Clear demo label, explicit Exit, absent mutation controls, and isolated temporary navigation/theme/filter state. An editable example is a different action; keep all file/recovery actions for the live app.
- Primary editor fields: title, media type, status, rating; show season records only for series. Optional year/notes and priority/classification sections use clear summaries and disclosure. Keep collapsed inputs mounted, open the relevant section on validation errors, and preserve pending input and existing archive/confirmation behavior.
- Consistent desktop/mobile **More filters**, with an accessible count and active filter names even collapsed. Clear/reset keeps the catalog’s established default sorting and Watchlist membership. Use accessible labeled native choices; no shrinking text to fit.
- File status distinguishes verified browser copy (compact Browser copy), verified linked disk, dirty memory/conflict and ongoing actions. A browser copy is not a downloaded backup.
