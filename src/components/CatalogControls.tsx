import { NativeSelect } from './NativeSelect'
import { useState, useMemo, useRef, type MouseEventHandler, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, Search, SlidersHorizontal, Sparkles } from 'lucide-react'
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
    <NativeSelect aria-label={label} value={value} onChange={event => change(event.target.value)}>{children}</NativeSelect>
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
  const advanced = [
    rating && 'Rating: ' + (rating === 'unset' ? 'Unrated' : rating),
    priority && 'Priority: ' + (priority === 'unset' ? 'Unassigned' : priority),
    category && 'Category: ' + category,
    experience && 'Watching experience: ' + experience,
    !watchlist && filters.needsEnrichment && 'Missing details',
  ].filter((value): value is string => typeof value === 'string' && !!value)
  const selected = [
    filters.search.trim() && 'Search: ' + filters.search.trim(),
    filters.type && 'Type: ' + filters.type,
    !watchlist && filters.status && 'Status: ' + filters.status,
    watchlist && filters.includeHeld && 'Include On Hold',
    ...advanced,
  ].filter((value): value is string => typeof value === 'string' && !!value)
  function update(changes: Partial<Filters>) {
    setFilters({...filters, ...changes})
  }
  const initial = defaults(watchlist)
  const changed = selected.length > 0 || filters.search !== "" || filters.sort !== initial.sort
  return <div className="catalog-controls panel" role="search" aria-label="Find titles">
    <div className="catalog-bar">
      <label className="catalog-search">
        <Search size={17} aria-hidden />
        <input ref={search} type="search" aria-label="Search titles" placeholder="Search titles"
          value={filters.search} onChange={event => update({search:event.target.value})}/>
      </label>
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
      <button className="catalog-more" aria-label={advanced.length ? "More filters (" + advanced.length + ")" : "More filters"} aria-expanded={expanded}
        aria-controls="extra-filters" onClick={() => setExpanded(!expanded)}>
        <SlidersHorizontal size={16} aria-hidden/> More filters{advanced.length > 0 && ' (' + advanced.length + ')'}
        {expanded ? <ChevronUp size={16} aria-hidden/> : <ChevronDown size={16} aria-hidden/>}
      </button>
    </div>
    <div id="extra-filters" hidden={!expanded}>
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
      {!watchlist && (options.missing > 0 || filters.needsEnrichment) && <div className="catalog-sync">
        <label className="catalog-check">
          <input type="checkbox" checked={filters.needsEnrichment}
            onChange={event => update({needsEnrichment:event.target.checked})}/>
          Missing details ({options.missing})
        </label>
        {onSync && <button className="catalog-sync-action" disabled={syncDisabled} onClick={onSync}>
          <Sparkles size={16} aria-hidden/> AI Sync
        </button>}
      </div>}
    </div>
    {selected.length > 0 && <p className="catalog-active" aria-live="polite"><strong>Active filters ({selected.length}):</strong> {selected.join(' · ')}</p>}
    <div className="catalog-count">
      <div>
        <span aria-live="polite" aria-atomic="true">{count} {count === 1 ? 'title' : 'titles'}</span>
        {!watchlist && options.missing > 0 && <p className="catalog-missing">{options.missing} {options.missing === 1 ? 'title has' : 'titles have'} missing priority or tags.</p>}
      </div>
      {changed && <button className="px-2 underline" onClick={() => {
        setFilters(initial)
        search.current?.focus()
      }}>Clear filters</button>}
    </div>
  </div>
}
