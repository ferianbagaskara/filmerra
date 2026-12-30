import type { ReactNode } from 'react'
import { views, type ViewName } from '../pages/views'

export function BrandLockup() {
  return <div className="brand-lockup">
    <img width="24" height="24" src={import.meta.env.BASE_URL + 'frame.svg'} alt="" />Filmerra
  </div>
}

export function MainNavigation({ view, navigate }: {
  view: ViewName; navigate: (view: ViewName) => void
}) {
  return <nav aria-label="Main">
    {views.map(({name, icon: Tab}) =>
      <button type="button" key={name} onClick={() => navigate(name)}
        aria-current={view === name ? 'page' : undefined}>
        <Tab className="nav-icon" size={18} strokeWidth={1.75} aria-hidden />{name}
      </button>)}
  </nav>
}

/** One header for linked, welcome and demo modes. Skip does not change the
 * remembered route or add a fragment to the public URL. */
export function ShellHeader({ navigation, children }: {
  navigation?: { view: ViewName; navigate: (view: ViewName) => void }; children: ReactNode
}) {
  return <>
    <a className="skip-link" href="#main-content" onClick={event => {
      event.preventDefault()
      document.getElementById('main-content')?.focus()
    }}>Skip to main content</a>
    <header className="app-header">
      <div className={navigation ? 'wrap shell-grid' : 'wrap welcome-header'}>
        <BrandLockup/>
        {navigation && <MainNavigation {...navigation}/>}
        <div className="header-utilities">{children}</div>
      </div>
    </header>
  </>
}
