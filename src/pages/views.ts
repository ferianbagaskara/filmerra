import { LayoutDashboard, Library, Bookmark, ChartColumn } from 'lucide-react'

export const views = [
  { name: 'Overview', icon: LayoutDashboard },
  { name: 'Library', icon: Library },
  { name: 'Watchlist', icon: Bookmark },
  { name: 'Insights', icon: ChartColumn },
] as const

export function currentView(hash: string) {
  return views.find(view => '#' + view.name.toLowerCase() === hash) ?? views[0]
}
