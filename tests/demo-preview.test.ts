import { describe, expect, it } from 'vitest'
import { createDemoDocument, demoIsActive, demoPreviewKey, setDemoActive } from '../src/lib/demoPreview'
import { documentSchema } from '../src/domain/document'
import { inWatchlist } from '../src/domain/catalog'
import fixture from '../example-filmerra-data.json'

function session(): Storage {
  const data = new Map<string, string>()
  return {
    get length() { return data.size },
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value) },
    removeItem: key => { data.delete(key) },
    clear: () => { data.clear() },
    key: index => [...data.keys()][index] ?? null,
  }
}

describe('read-only demo state', () => {
  it('writes only its app-scoped marker and retains other preference keys', () => {
    const storage = session()
    storage.setItem('filmerra:view', 'library')
    storage.setItem('gimerra:probe', 'keep')
    expect(demoIsActive(storage)).toBe(false)
    expect(setDemoActive(true, storage)).toBe(true)
    expect(storage.getItem(demoPreviewKey)).toBe('1')
    expect(demoIsActive(storage)).toBe(true)
    expect(setDemoActive(false, storage)).toBe(true)
    expect(storage.getItem(demoPreviewKey)).toBeNull()
    expect(storage.getItem('filmerra:view')).toBe('library')
    expect(storage.getItem('gimerra:probe')).toBe('keep')
  })
  it('does not report entry when the marker cannot be written or verified', () => {
    expect(setDemoActive(true, null)).toBe(false)
    const storage = session()
    storage.setItem = () => {}
    expect(setDemoActive(true, storage)).toBe(false)
    expect(demoIsActive(storage)).toBe(false)
    expect(setDemoActive(false, null)).toBe(false)
  })
  it('uses valid synthetic records with a distinct ID, including a watchlist', () => {
    const demo = createDemoDocument()
    expect(documentSchema.safeParse(demo).success).toBe(true)
    expect(demo.datasetId).not.toBe(fixture.datasetId)
    expect(demo.titles.filter(title => inWatchlist(title, false))).toHaveLength(2)
    expect(demo.titles.filter(title => inWatchlist(title, true))).toHaveLength(3)
    demo.titles[0]!.title = 'mutated local preview'
    expect(createDemoDocument().titles[0]!.title).toBe(fixture.titles[0]!.title)
    expect(fixture.titles).toHaveLength(2)
  })
})
