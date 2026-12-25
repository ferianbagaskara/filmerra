---
name: filmerra-orchestrator
description: Plans and coordinates Filmerra milestones, multi-module implementation, resumed work and genuinely independent delegated tasks. Use for substantial work, not a simple isolated edit.
---

# Filmerra implementation workflow

## Orient
Check git status and docs/PROGRESS.md; inspect only the affected PRD/DESIGN sections, code and tests. Current code and latest approved requirements are authoritative. Determine the smallest valuable outcome, acceptance behavior, existing work and blockers. Do not repeat a completed slice or rewrite approved specs to justify scope creep.

## Plan vertical slices
For more than one coherent change, record the next slices in the existing progress ledger: objective, dependencies, affected modules, acceptance check, owner if delegated, status. Keep tasks small enough to exercise independently through the real entry point. Prefer finish one usable flow over building layers in isolation. Don't create a second task tracker.

## Route and delegate
Use the AGENTS.md skill map; load only the relevant skill(s) and sections, not the entire library.

If subagents are available and the user permits them, parallelize independent scopes or targeted review only. Assign precise objective, file ownership, relevant paths/invariants, acceptance checks, and a short result format. Protect shared files from concurrent edits; integrate one coherent change at a time. The coordinating agent owns final integration and checks. A single-agent workflow is fully supported.

## Implement and verify
1. Establish a focused failing test for changed behavior when practical; reproduce a bug before guessing a fix.
2. Implement the smallest coherent change with existing abstractions; keep domain, storage, enrichment, and UI boundaries intact.
3. Run targeted checks first; inspect diff for unrelated edits. Do not repeatedly run the full suite after every trivial edit, but do run the full applicable filmerra-verify gate before completion.
4. For UI work, test actual rendered behavior. For persistence, enrichment or bootstrap work, exercise the failure scenarios in the appropriate skill.

## Resume and handoff
In docs/PROGRESS.md, retain the active phase, finished slices with verification evidence, current unit of work, blockers and next step (under 80 lines). A handoff includes changed files, supported evidence, limitations and integration dependencies. Do not paste full conversations or duplicate specs. New sessions inspect the current tree and ledger before repeating work.

Done when the requested slice/milestone is integrated, verified to the required standard, and unfinished work is accurately recorded. Never mark implementation, test or deployment complete merely because it was planned.
