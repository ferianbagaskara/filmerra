import type { LibraryState } from '../store/useLibrary'

// Read-only preview receives a validated synthetic document instead of a
// fake live store. Mutation callbacks are strictly optional and never no-ops.
export type LibraryViewState = Pick<LibraryState, 'doc' | 'phase' | 'candidate'> &
  Partial<Pick<LibraryState, 'setEditor' | 'change' | 'canEdit' | 'editor' | 'busy' | 'dirty' | 'message' | 'diskMessage'>>
