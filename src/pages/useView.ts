import { useCallback, useEffect, useState } from 'react'
import { clearViewFragment, currentView, legacyView, rememberView, views, type ViewName } from './views'

export function useView(active = true) {
  const [view, setView] = useState(() => currentView(location.hash))
  const navigate = useCallback((name: ViewName) => {
    const next = views.find(item => item.name === name)
    if (!next) return
    setView(next)
    rememberView(next.name)
    clearViewFragment()
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    if (!active) return
    function acceptLegacyRoute() {
      const next = legacyView(location.hash)
      if (next) navigate(next.name)
    }
    acceptLegacyRoute()
    window.addEventListener('hashchange', acceptLegacyRoute)
    return () => window.removeEventListener('hashchange', acceptLegacyRoute)
  }, [navigate, active])

  return {view, navigate}
}
