import { documentSchema } from '../domain/document'
import sample from '../../example-filmerra-data.json'

export const demoPreviewKey = 'filmerra:demo-preview'

export function demoIsActive(storage?: Storage | null) {
  try {
    const target = storage === undefined ? sessionStorage : storage
    return target?.getItem(demoPreviewKey) === '1'
  } catch { return false }
}

export function setDemoActive(active: boolean, storage?: Storage | null) {
  try {
    const target = storage === undefined ? sessionStorage : storage
    if (!target) return false
    if (active) target.setItem(demoPreviewKey, '1')
    else target.removeItem(demoPreviewKey)
    return target.getItem(demoPreviewKey) === (active ? '1' : null)
  } catch { return false }
}

// The original editable sample stays unchanged. Preview has a different
// identity and additional synthetic titles to illustrate the Watchlist.
export function createDemoDocument() {
  const fixture = documentSchema.parse(sample)
  const sampleMovie = fixture.titles[0]
  if (!sampleMovie || sampleMovie.type !== 'Movie') throw new Error('Demo movie missing.')
  return documentSchema.parse({
    ...fixture,
    datasetId: '00000000-0000-4000-8000-000000000002',
    titles: [
      ...fixture.titles,
      { ...sampleMovie, id: '00000000-0000-4000-8000-00000000000c',
        title: 'Amber Lighthouse', watchStatus: 'Not Started', myRating: null,
        watchPriority: 'P1', category: ['Adventure'], watchingExperience: ['Epic'], notes: null },
      { ...sampleMovie, id: '00000000-0000-4000-8000-00000000000d',
        title: 'Midnight Postcards', watchStatus: 'On Hold', myRating: 'B',
        watchPriority: 'P2', category: ['Drama'], watchingExperience: ['Slow-burn'], notes: null },
      { ...sampleMovie, id: '00000000-0000-4000-8000-00000000000e',
        title: 'Garden of Tomorrow', watchStatus: 'Not Started', myRating: null,
        watchPriority: null, category: [], watchingExperience: [], notes: null },
    ],
  })
}
