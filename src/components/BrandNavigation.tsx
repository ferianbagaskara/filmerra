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
