import { useState, useMemo, useRef, type MouseEventHandler, type ReactNode } from 'react'
import { Search, SlidersHorizontal, Sparkles } from 'lucide-react'
import { priorities, priorityLabels, statuses, tiers, type Title } from '../domain/document'
import { defaults, needsEnrichment, tagOptions, type Filters } from '../domain/catalog'

type Props = {
  titles: readonly Title[]
  watchlist: boolean
  count: number
  filters: Filters
  setFilters: (filters: Filters) => void
  onSync?: MouseEventHandler<HTMLButtonElement>
  syncDisabled: boolean
}

function Choice({label, value, change, children}: {
  label: string
  value: string
  change: (value: string) => void
  children: ReactNode
}) {
  return <label className="catalog-choice">{label}
    <select value={value} onChange={event => change(event.target.value)}>{children}</select>
  </label>
}

export function CatalogControls({titles, watchlist, filters, setFilters, count, onSync, syncDisabled}: Props) {
  const [expanded, setExpanded] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const options = useMemo(() => ({
    category: tagOptions(titles, 'category'),
    experience: tagOptions(titles, 'watchingExperience'),
    missing: titles.filter(needsEnrichment).length,
  }), [titles])
  const {rating, priority, category, experience} = filters
  const active = [rating, priority, category, experience].filter(Boolean).length
  function update(changes: Partial<Filters>) {
    setFilters({...filters, ...changes})
  }
  const initial = defaults(watchlist)
  const changed = active > 0 || filters.needsEnrichment || filters.search || filters.status || filters.type ||
    filters.includeHeld || filters.sort !== initial.sort

  return <div className="catalog-controls panel" role="search" aria-label="Find titles">
    <div className="catalog-bar">
      <label className="catalog-search">
        <Search size={17} aria-hidden />
        <input ref={search} type="search" aria-label="Search titles" placeholder="Search titles"
          value={filters.search} onChange={event => update({search:event.target.value})}/>
      </label>
      {!watchlist && (options.missing > 0 || filters.needsEnrichment) && <div className="catalog-sync">
        <label className="catalog-check">
          <input type="checkbox" checked={filters.needsEnrichment}
            onChange={event => update({needsEnrichment:event.target.checked})}/>
          Unanalyzed ({options.missing})
        </label>
        {onSync && <button className="catalog-sync-action" disabled={syncDisabled} onClick={onSync}>
          <Sparkles size={16} aria-hidden/> AI Sync
        </button>}
      </div>}
      <div className="catalog-type" role="group" aria-label="Media type">
        {(['','Movie','Series'] as const).map(type =>
          <button key={type} aria-pressed={filters.type === type} onClick={() => update({type})}>
            {type === 'Movie' ? 'Movies' : type || 'All'}
          </button>)}
      </div>
      {watchlist ? <label className="catalog-check">
        <input type="checkbox" checked={filters.includeHeld}
          onChange={event => update({includeHeld:event.target.checked})}/> Include On Hold
      </label> : <Choice label="Status" value={filters.status} change={status => update({status})}>
        <option value="">Any</option>
        {statuses.map(value => <option key={value}>{value}</option>)}
      </Choice>}
      <Choice label="Sort by" value={filters.sort}
        change={sort => update({sort:sort as Filters['sort']})}>
        <option value="title">Title A–Z</option>
        <option value="added">Recently added</option>
        <option value="updated">Recently updated</option>
        <option value="rating">Highest rating</option>
        <option value="priority">Highest priority</option>
      </Choice>
      <button className="catalog-more" aria-label="More filters" aria-expanded={expanded}
        aria-controls="extra-filters" onClick={() => setExpanded(!expanded)}>
        <SlidersHorizontal size={16} aria-hidden/> More filters{active > 0 && ' (' + active + ')'}
      </button>
    </div>
    <div id="extra-filters" className={expanded ? "filters-expanded" : undefined}>
      <div className="catalog-extra">
        {(['rating','priority'] as const).map(field =>
          <Choice key={field} label={field === 'rating' ? 'Rating' : 'Priority'}
            value={filters[field]} change={value => update({[field]:value})}>
            <option value="">Any</option>
            {field === 'rating' ? tiers.map(tier => <option key={tier}>{tier}</option>) :
              priorities.map(priority => <option key={priority} value={priority}>{priority} — {priorityLabels[priority]}</option>)}
            <option value="unset">{field === 'rating' ? 'Unrated' : 'Unassigned'}</option>
          </Choice>)}
        {(['category','experience'] as const).map(field =>
          <Choice key={field} label={field === 'category' ? 'Category' : 'Watching experience'}
            value={filters[field]} change={value => update({[field]:value})}>
            <option value="">Any</option>
            {/* Keep the filter visible if an edit removes its last matching tag. */}
            {filters[field] && !options[field].includes(filters[field]) &&
              <option>{filters[field]}</option>}
            {options[field].map(tag => <option key={tag}>{tag}</option>)}
          </Choice>)}
      </div>
    </div>
    <div className="catalog-count">
      <span aria-live="polite" aria-atomic="true">{count} {count === 1 ? 'title' : 'titles'}</span>
      {changed && <button className="px-2 underline" onClick={() => {
        setFilters(initial)
        search.current?.focus()
      }}>Clear filters</button>}
    </div>
  </div>
}
