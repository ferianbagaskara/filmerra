import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BrandLockup, MainNavigation } from './BrandNavigation'
import { SettingsMenu } from './SettingsMenu'
import { createDemoDocument } from '../lib/demoPreview'
import type { Theme } from '../lib/startup/theme'
import type { ViewName } from '../pages/views'
import type { LibraryViewState } from '../pages/libraryView'
import { Library } from '../pages/Library'
import { Overview } from '../pages/Overview'
import { Insights } from '../pages/Insights'

export function DemoPreview({ initialTheme, onExit }: {
  initialTheme: Theme; onExit: () => boolean
}) {
  const [doc] = useState(createDemoDocument)
  const [view, setView] = useState<ViewName>('Overview')
  const [theme, setTheme] = useState(initialTheme)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [error, setError] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const demoHeading = useRef<HTMLHeadingElement>(null)
  const library: LibraryViewState = { doc, phase: 'ready', candidate: null }
  useLayoutEffect(() => {
    const oldTheme = document.documentElement.dataset.theme
    const oldTitle = document.title
    demoHeading.current?.focus()
    return () => {
      if (oldTheme === undefined) delete document.documentElement.dataset.theme
      else document.documentElement.dataset.theme = oldTheme
      document.title = oldTitle
    }
  }, [])
  useLayoutEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => {
    document.title = view + ' · Filmerra demo'
  }, [view])
  useEffect(() => {
    const guard = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') event.preventDefault()
    }
    window.addEventListener('keydown', guard)
    return () => window.removeEventListener('keydown', guard)
  }, [])
  function navigate(name: ViewName) {
    setView(name)
    window.scrollTo(0, 0)
  }
  function openLibrary() {
    navigate('Library')
    requestAnimationFrame(() => heading.current?.focus({preventScroll:true}))
  }

  return <div data-demo-preview>
    <header className="app-header">
      <div className="wrap shell-grid">
        <BrandLockup/>
        <MainNavigation view={view} navigate={navigate}/>
        <div className="header-utilities">
          <SettingsMenu theme={theme} choose={setTheme} open={settingsOpen} setOpen={setSettingsOpen}/>
        </div>
      </div>
    </header>
    <main className="wrap app-content">
      <section className="panel demo-notice">
        <div className="min-w-0">
          <h2 ref={demoHeading} tabIndex={-1}>Read-only demo</h2>
          <p>Explore sample titles. Your own library and files stay unchanged.</p>
          {error && <p role="alert">The demo could not exit safely. Close this tab to leave the preview.</p>}
        </div>
        <button className="editor-secondary shrink-0" onClick={() => { if (!onExit()) setError(true) }}>Exit demo</button>
      </section>
      <div className="page-heading"><h1 ref={heading} tabIndex={-1}>{view}</h1></div>
      {view === 'Library' || view === 'Watchlist' ? <Library key={view} library={library}
        watchlist={view === 'Watchlist'} onOpenLibrary={openLibrary}/> :
        view === 'Overview' ? <Overview library={library} onOpenLibrary={openLibrary}/> :
        <Insights titles={doc.titles} onOpenLibrary={openLibrary}/>}
    </main>
  </div>
}
