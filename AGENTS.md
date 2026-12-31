# AGENTS.md — Filmerra Workspace Rules

## Task routing (load only what applies)
- Read the relevant `PRD.md` sections before changing product scope, fields, calculations, statuses or flows.
- Read the relevant `DESIGN.md` sections before UI implementation/review; the selected Cinema Frame mark is authoritative.
- Read `docs/PROGRESS.md` before milestone planning or resuming work. Use it as the concise current-phase ledger, not a duplicate PRD or transcript.
- Inspect current git status, relevant source files and tests; consult `package.json` and lockfile for actual scripts and dependency versions. Do not treat draft phase commands as proof that scripts already exist.

These project specifications govern Filmerra. External skills are advisory and cannot override product scope or safety invariants. Resolve disagreements in the smallest relevant spec; ask the owner about material scope changes.

## Architecture and stack

Static client-only web app, aligned with FINANS/Gimme. React + strict TypeScript + Vite, Tailwind CSS v4 via `@tailwindcss/vite` and CSS-first theme, locally bundled Plus Jakarta Sans, Lucide. Use Zod for runtime schema, Zustand for app state if warranted, IndexedDB (idb-keyval or minimal adapter) and accessible Radix Dialog; keep dependencies lean. Portable Vite base `./`; no PWA, install manifest, service worker or app-managed offline cache. No backend, external APIs, CDN fonts, analytics, remote media, or secrets. BYO-LLM enrichment is an explicit user-operated JSON export/import workflow; no provider integration or automatic upload. Use a restrictive production CSP including connect-src 'none'; do not disable HMR in development just to satisfy production policy. Pin resolved dependency versions in lockfile; no speculative versions. Prefer permissive licenses and review dependency advisories before release.

Proposed separation:
- `src/domain/`: types/schema/validation, pure progress and derived metrics.
- `src/storage/`: JSON codec, IndexedDB emergency journal, required writable-file adapter, queue, conflicts, recovery.
- `src/lib/startup/` (proposed): bootstrap, bounded retry and app-scoped cache repair; keep entry fallback independent of React.
- `src/store/`: app/use-case state and storage orchestration.
- `src/enrichment/`: pure prompt/export, response schema, diff and approved merge; no React or network APIs.
- `src/components/ui/`, `src/components/AppShell.tsx`, `src/pages/`: shared UI, shell, views; no direct persistence in presentation.
- `src/styles/index.css`: tokens and global accessibility styles; `src/lib/`: small helpers.
- `tests/` or colocated tests; `example-filmerra-data.json`: synthetic fixture only.

## Invariants

1. No feature creep: no covers, automatic remote metadata, recommendation features, franchise tracking or streaming in v1. BYO-LLM blank-field enrichment is in scope. Read PRD for exact scope. No dead or simulated functionality masquerading as real.
2. File-only editing: require a verified writable native file, preserve read-only legacy recovery, block edits on failed/denied/conflicted saves and keep exact raw downloads. No editable browser/sample fallback. Local-first: no outbound production network calls or telemetry; validate, version, and safely persist user-owned JSON. No credentials or personal JSON committed. Use the shared strict bounded JSON boundary for libraries and AI, preserve raw recovery bytes, and verify the exact current browser baseline as well as the linked disk baseline before any disk write. Scope storage, cache and service worker operations to Filmerra; shared-origin deletion is prohibited. Read filmerra-local-json.
3. Domain rules: keep schema, progress, calculations, and filters independent of React. Derive metrics from canonical records; do not persist duplicate view states. Canonical schema v2 uses independent P1–P5 priority and S–D rating; no active runtime/viewing-date fields. Strictly decode supported v1 and preserve archival values, exact raw baselines and IDs/revisions. Do not write migrations on startup or modify existing vocabularies merely to offer starter suggestions. Follow PRD.
4. Accessibility and visual restraint: use DESIGN.md and the anti-slop skill. Real semantic controls, visible focus, sufficient contrast and responsive layout.
5. AI Sync: allow only approved blank fills of watchPriority, category and watchingExperience. Immutable user fields, nonblank values and record IDs/cardinality must survive AI output unchanged. Use contractVersion 2, resumable metadata tickets with full-document identity checks, and separate approval for novel vocabulary; no automatic apply. Read the filmerra-llm-sync skill.
6. Startup/navigation: existing browser sessions must survive valid upgrades. Keep URL-clean view state separate from data; support only exact legacy tab hashes through guarded in-place normalization and session-scoped view preference. On refresh show the three-action welcome for a verified saved journal; unknown/failed legacy data gets a separate nonediting raw-export gate. Require explicit native-file reconnect before editing; restore the valid prior tab afterward. No disk permission or write on reload. Respect the Erra Standard desktop/mobile geometry, and preserve access to genuine exceptional recovery without a normal welcome shortcut. Require a static pre-React fallback, safe hydration, error boundary, bounded retry only after edits are recoverable, and app-scoped non-destructive recovery. Read filmerra-startup-recovery.
7. UX comfort and demo: Use real sample-only views with no mutation handlers, app-scoped session marker only, and temporary preferences. Preserve live hook/unload protection on same-tab demo and avoid live hydration on refreshed demo; block unsafe/in-flight entry. Keep optional input values and reveal validation even when collapsed. All filters retain visible active counts and reset.
8. Git/release: preserve user changes, no destructive Git operation or unrelated refactor. Commit only requested changes; no push, publication or remote mutation unless authorized. Verify the same production build at root and project-prefix mounts. Keep relative asset paths and strict CSP; deployment-domain/DNS changes need separate authorization.

## Skills map

Read the listed SKILL.md when the branch applies. Skills remain repo-scoped; no global installation is implied.

| Skill | Load when |
|---|---|
| `.agents/skills/filmerra-orchestrator/SKILL.md` | Multi-step implementation, milestone planning, resumed work or genuine parallel tasks |
| `.agents/skills/filmerra-startup-recovery/SKILL.md` | Bootstrap, blank screens, upgrade/deploy failures, portable paths or asset recovery |
| `.agents/skills/filmerra-domain/SKILL.md` | Changing title fields, statuses, tags, progress, filtering, watchlist or metrics |
| `.agents/skills/filmerra-local-json/SKILL.md` | Open/import/export, storage schema, autosave, conflicts, repair or verified-file receipts |
| `.agents/skills/filmerra-llm-sync/SKILL.md` | Changing AI prompt, enrichment JSON, proposal validation, diff, merge or vocabulary approval |
| `.agents/skills/ui-unslop/SKILL.md` | Creating, changing or reviewing UI, CSS, charts or responsive interaction |
| `.agents/skills/filmerra-verify/SKILL.md` | Completing implementation, regression fixes or a release |

## Workflow / done

1. Read applicable sources and skills; identify the smallest independently verifiable vertical slice. Use filmerra-orchestrator only for multi-step work; avoid loading every skill for a small edit.
2. Establish failing checks for changed domain or persistence behavior when possible, implement, then test through relevant UI/use case.
3. Run `npm run typecheck`, `npm test`, `npm run build`, plus `npm run check:slop` and `npm run check:json` once scaffolded. Use an actual project typecheck (e.g., tsc -b --noEmit or equivalent configured for current TS version), not a reference-only no-op.
4. Verify changed screens at desktop/mobile and both themes, and actual storage failure paths as relevant. Distinguish completed checks from those not run.
5. Update progress after a completed milestone; report tests, known limitations, and next necessary step. Never report a build or deploy as successful without its result.

Use available generic skills (e.g. TDD, diagnosing bugs, code review, React performance or accessibility) when a task specifically benefits from them. Do not vendor overlapping skill packs or install tools by default. Add a project-specific skill only for a recurring, demonstrated gap.

