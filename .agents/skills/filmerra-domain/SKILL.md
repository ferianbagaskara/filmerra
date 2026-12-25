---
name: filmerra-domain
description: Implements and tests Filmerra title schema, watch status, personal rating and user-controlled priority, independent tags, series progress, watchlist, filters and viewing metrics. Use for domain or derived data changes, not purely visual edits.
---

# Filmerra domain

Read PRD.md section 3–5 first and inspect the schema and existing tests. Product requirements, not mock data, define behavior.

1. Identify the record type and field invariants; select a single canonical source for it. A watchlist and Insights are derived views, never duplicate data stores.
2. Encode validation and editing transitions as pure functions in src/domain/ and add focused tests for the changed behavior. Keep UI independent of the calculation.
3. Check unknown optional fields, empty collections, duplicate IDs/tags, illegal values, local dates, and determinism of sorting where relevant. Distinguish personal rating from watch priority and category from watching experience.
4. For episode progress, use last recorded progress, preserve prior tracked seasons, validate against known season totals, require explicit season transition when unknown. A season ending does not complete an entire series.
5. For metrics, exclude unknown runtime from known viewing time and show coverage; label estimated series watch time. No inferred rating or recommendation. AI Sync may propose blank priority and classification fields, but approved merge is owned by filmerra-llm-sync. Verify denominator and multi-tag treatment against PRD.
6. If schema changes, load filmerra-local-json and require migration tests before persisting the new structure.

Done when tests include normal and edge cases for each changed domain rule, calculations are side-effect free, and all consumers remain consistent.

