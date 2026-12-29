---
name: ui-unslop
description: Implements or reviews Filmerra UI and UX using the shared Fer Design System, cover-free anti-slop visual hierarchy, accessible controls, responsive navigation and meaningful data feedback. Use for pages, components, CSS, visualizations and UI copy.
---

# Filmerra UI unslop

Read DESIGN.md and product flow in PRD.md. Review the current UI first; reuse tokens and controls.

1. Determine the primary task for the screen and the actual data needed. Render only implemented controls; no decorative placeholder or invented metrics.
2. Use compact typography-first layouts, 90/8/2 color discipline, 1px borders, restrained lavender primary action, shared nav and text-based content. Category and experience are readable metadata; do not make chip clouds.
3. Implement native accessible actions; dialog focus, dark-mode contrast, meaningful empty/error/loading state, 44px mobile controls and safe-area nav. Remove false player behavior and any cover imagery; use real progress.
4. Review the diff for heavy shadows, glass/blur, gradients, oversized headings, unnecessary repeated icons, motivational copy, raw emoji icons, white-on-bright pills and unapproved remote assets. Check spacing and alignment manually; do not replace a banned class with visually identical CSS.
5. Run npm run check:slop when present and inspect the affected screen in both themes at desktop/mobile; report any unverified visual or interaction states.

Done when the primary task is clear at a glance, no decorative controls exist, and keyboard/touch interactions work. A passing scanner is necessary once scaffolded, not sufficient.


For current tracking UI: preserve Erra geometry, no runtime/date entry, distinct S–D rating and P1–P5 priority controls, factual Recently added and Watchlist metrics, and explicit unknown-season-count coverage in Insights. No decorative or fabricated time charts.

Erra Standard: container 1200px including 24/16px gutters, 82/76px header, 50px desktop / 62px mobile dock, 40/44px controls, 20px/600 heading, 30/24px KPI, 24/16 radius and 20/16 padding, 16px gaps, centered 560px welcome and standard modal. Use actual button cursor/focus, clean tab URLs and responsive safe-area bounds. Verify 320px through 1440px, short/zoomed windows, actual long error/file status, and no clipped dialog or menu actions.

Comfort: share actual view/navigation geometry in the read-only demo, omit unavailable mutation controls, keep sample editing in actual files, show active advanced filter labels/counts even collapsed, keep title-editor values and reveal invalid fields, and show truthful verified file, saving and recovery/disconnected states.
