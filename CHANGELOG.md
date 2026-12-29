# Changelog

Notable changes are tracked here from the adoption of this release process. The current app version is recorded in `package.json`; a listed Unreleased change is not an announcement of a published version. Entries follow the Keep a Changelog structure and Semantic Versioning. Earlier release entries will be added only if independently verified.

## [Unreleased]

### Added
- Production browser regression for independent profiles using actual shared synthetic JSON file bytes: stale and same-revision file conflicts, explicit recovery/reconnect, portable backup transfer, profile-local AI export identity, and a fresh approved enrichment.
- Large-library correctness smoke and optional local performance benchmark for 1,000 synthetic movie/series records, with startup, derived views, filters, editing, and AI export diagnostics; no timing threshold in CI.
- Release metadata check, portable-file/manual-device verification procedure, and release checklist.

### Changed
- Aligned welcome and close/switch appearance across the Erra family: shared spacing, action hierarchy, borders, typography and a single clear data-safety note; all recovery and file actions remain intact. Added responsive welcome-layout regression.
- Updated CI documentation to describe the current complete verification gate and explain owner-managed merge protection.
- General-purpose previous file-only production-build upgrade option, retaining all existing historical test options.
