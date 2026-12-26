import { LayoutDashboard, Library, Bookmark, ChartColumn } from 'lucide-react'

export const views = [
  { name: 'Overview', icon: LayoutDashboard },
  { name: 'Library', icon: Library },
  { name: 'Watchlist', icon: Bookmark },
  { name: 'Insights', icon: ChartColumn },
] as const

export type View = typeof views[number]
export type ViewName = View['name']
export const viewStorageKey = 'filmerra:view'

function fromKey(key: string | null) {
  return views.find(view => view.name.toLowerCase() === key)
}

// Accept only the exact fragment routes that earlier versions supported.
export function legacyView(hash: string) {
  return hash.startsWith('#') ? fromKey(hash.slice(1)) : undefined
}

export function currentView(hash: string): View {
  const legacy = legacyView(hash)
  if (legacy) return legacy
  try {
    return fromKey(sessionStorage.getItem(viewStorageKey)) ?? views[0]
  } catch {
    return views[0]
  }
}

// Navigation preferences are per-tab, not part of the library or a disk write.
export function rememberView(name: ViewName) {
  try { sessionStorage.setItem(viewStorageKey, name.toLowerCase()) }
  catch { /* Keep in-memory navigation working with unavailable storage. */ }
}

// Preserve the path, query, and any existing history state. Never trigger a
// navigation/reload to normalize an obsolete URL.
export function clearViewFragment() {
  try {
    if (location.hash) history.replaceState(history.state, '', location.pathname + location.search)
  } catch { /* History may be unavailable; the current app view still works. */ }
}
