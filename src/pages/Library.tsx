import type { LibraryViewState } from './libraryView'
import { statuses, tiers, type Title } from '../domain/document'
import { ChevronDown, Pencil, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type MouseEventHandler } from 'react'
import { defaults, inWatchlist, inlineTitleChange, selectTitles, type InlineTitleField } from '../domain/catalog'
import { episodeOptions } from '../domain/overview'
import { ProgressDialog } from '../components/ProgressDialog'
import { CatalogControls } from '../components/CatalogControls'
import { StatusPill, TierBadge, Tags } from '../components/TitleBadges'

function summary(title: Title) {
  const details: (string | number | null)[] = [title.type, title.releaseYear]
  if (title.type === 'Series') {
    const last = title.seasonProgress.at(-1)
    if (last) details.push(`S${last.seasonNumber} · ${last.episodesWatched}${last.episodeCount ? ' of ' + last.episodeCount : ''} episodes`)
  }
  return details.filter(Boolean).join(' · ')
}

export function Library({library:l, watchlist=false, onSync, onOpenLibrary}: {
  library:LibraryViewState; watchlist?: boolean; onSync?:MouseEventHandler<HTMLButtonElement>; onOpenLibrary:()=>void
}) {
  const [filters, setFilters] = useState(() => defaults(watchlist))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const [progress, setProgress] = useState<Title | null>(null)
  const progressTrigger = useRef<HTMLButtonElement>(null)
  const [failed, setFailed] = useState<{id: string; field: InlineTitleField; value: string; source: LibraryViewState['doc']} | null>(null)
  const saving = useRef(false)
  const latest = useRef(l)
  latest.current = l
  const results = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // A successful retry or explicit reconnect restores the verified file as
    // the source of truth. Do not resurrect an older failed selection later.
    if (failed && l.canEdit && (l.doc !== failed.source ||
      l.doc?.titles.some(t => t.id === failed.id && (t[failed.field] ?? '') === failed.value))) {
      setFailed(null)
      setError('')
    }
  }, [failed, l.canEdit, l.doc])
  const records = l.doc?.titles
  const titles = useMemo(() => selectTitles(records ?? [], filters, watchlist), [records, filters, watchlist])
  if (!records) return null
  const disabled = l.canEdit !== true || l.phase !== 'ready' || !!l.candidate || !!l.editor || !!l.busy || !!l.dirty || pending
  if (!records.length) return <section className="panel text-center py-16">
    <h2>{watchlist ? 'Your watchlist is empty' : 'No titles yet'}</h2>
    <p>{watchlist ? 'Add a movie or series you want to watch. New titles start as Not Started.' :
      'Start with any movie or series you want to track. You only need its title and media type.'}</p>
    {l.setEditor && <button className="primary mt-5 gap-2" disabled={disabled} onClick={() => l.setEditor?.('new')}>
      <Plus size={16} aria-hidden/>Add your first title
    </button>}
  </section>
  async function update(id: string, field: InlineTitleField, value: string, trigger: HTMLElement) {
    const current = latest.current
    if (saving.current || !current.change || !current.canEdit || current.phase !== 'ready' ||
      current.candidate || current.editor || current.busy || current.dirty) return
    setError('')
    setNotice('')
    setFailed(null)
    let next: Title | null
    try { next = inlineTitleChange(current.doc?.titles ?? [], id, field, value) }
    catch (error) { setError(error instanceof Error ? error.message : 'Could not prepare this edit.'); return }
    if (!next) return
    saving.current = true
    setPending(true)
    const label = field === 'watchStatus' ? 'Status' : 'Rating'
    try {
      if (await current.change(next)) setNotice(`${label} for ${next.title} saved to file.`)
      else {
        setFailed({id, field, value, source: current.doc})
        setError(`${label} for ${next.title}: requested ${value || 'Unrated'}. File save was not confirmed. Follow the file recovery instructions above before editing again.`)
      }
    } catch {
      setFailed({id, field, value, source: current.doc})
      setError(`${label} for ${next.title}: requested ${value || 'Unrated'}. File save was not confirmed. Follow the file recovery instructions above.`)
    } finally {
      saving.current = false
      setPending(false)
      // Disabling a saving control can blur it. Restore it only if the user has
      // not moved focus elsewhere. Filtering the row out returns to results.
      requestAnimationFrame(() => {
        if (!results.current || (document.activeElement !== document.body && document.activeElement !== trigger)) return
        const control = results.current.querySelector<HTMLSelectElement>(`[data-title-id="${id}"][data-field="${field}"]`)
        if (control && !control.disabled) control.focus({preventScroll: true})
        else results.current.focus({preventScroll: true})
      })
    }
  }
  function value(title: Title, field: InlineTitleField) {
    return disabled && failed?.id === title.id && failed.field === field ? failed.value : title[field] ?? ''
  }
  const labels = ['Title','Status',watchlist ? 'Priority' : 'Rating','Category','Watching experience', ...(l.setEditor ? ['Actions'] : [])]
  const eligible = !watchlist || records.some(t => inWatchlist(t, filters.includeHeld))
  const held = watchlist && !filters.includeHeld && records.some(t => t.watchStatus === 'On Hold')
  return <>
    <CatalogControls titles={records} watchlist={watchlist} filters={filters}
      setFilters={setFilters} count={titles.length} onSync={onSync} syncDisabled={disabled}/>
    {error && <p role="alert">{error}</p>}
    <p className="sr-only" role="status" aria-live="polite">{pending ? 'Saving to file…' : notice}</p>
    <div ref={results} tabIndex={-1} role="region" className="catalog-results"
      aria-label={watchlist ? 'Watchlist results' : 'Library results'}>
    {!titles.length ? <section className="panel text-center py-16">
      <h2>{!eligible ? 'Your watchlist is empty' : 'No matching titles'}</h2>
      {!eligible
        ? <><p>{held ? 'You have on-hold titles. Show them to resume watching.' :
          'Add something you want to watch, or mark an existing title Not Started in Library.'}</p>
          <div className="empty-actions">
            {held ? <button className="primary" onClick={() => {
              setFilters({...filters, includeHeld:true})
              results.current?.focus()
            }}>Show on-hold titles</button> : l.setEditor && <button className="primary" disabled={disabled}
              onClick={() => l.setEditor?.('new')}>Add title to watchlist</button>}
            <button type="button" className="editor-secondary" onClick={onOpenLibrary}>View library</button>
          </div></>
        : <><p>Adjust your search or filters to find a title.</p>
          <button className="editor-secondary mt-4" onClick={() => {
            setFilters(defaults(watchlist))
            results.current?.focus()
          }}>Reset filters</button></>}
    </section> : <div className="records">
    <table>
      <caption className="sr-only">{watchlist ? 'Watchlist' : 'Library'} titles</caption>
      <thead><tr>{labels.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{titles.map(t => <tr key={t.id}>
        <th scope="row"><div className="record-title record-readonly">
          <span className="record-title-name">{t.title}</span>
          <small id={'title-details-' + t.id}>{summary(t)}</small>
        </div></th>
        <td><span className="cell-label cell-label-primary" aria-hidden>Status</span><div className="row-status">
          {!watchlist && l.change ? <div className="inline-title-choice"><select className="inline-title-select" value={value(t, 'watchStatus')}
            aria-label={'Status for ' + t.title} disabled={disabled}
            data-title-id={t.id} data-field="watchStatus"
            onChange={event => void update(t.id, 'watchStatus', event.target.value, event.currentTarget)}>
            {statuses.map(status => <option key={status} value={status}>{status}</option>)}
          </select><ChevronDown aria-hidden className="inline-title-arrow" size={14}/></div> : <StatusPill status={t.watchStatus}/>}
          {watchlist && l.change && <button className="start-title" disabled={disabled}
            onClick={event => void update(t.id, 'watchStatus', 'Watching', event.currentTarget)}
            aria-label={(t.watchStatus === 'On Hold' ? 'Resume ' : 'Start watching ') + t.title}>
            {t.watchStatus === 'On Hold' ? 'Resume' : 'Start watching'}
          </button>}
        </div></td>
        <td><span className="cell-label cell-label-primary" aria-hidden>{watchlist ? 'Priority' : 'Rating'}</span>
          <div>{watchlist ? <TierBadge tier={t.watchPriority} priority/> : l.change ?
            <div className="inline-title-choice"><select className="inline-title-select" value={value(t, 'myRating')}
              aria-label={'Rating for ' + t.title} disabled={disabled}
              data-title-id={t.id} data-field="myRating"
              onChange={event => void update(t.id, 'myRating', event.target.value, event.currentTarget)}>
              <option value="">Unrated</option>
              {tiers.map(rating => <option key={rating} value={rating}>{rating}</option>)}
            </select><ChevronDown aria-hidden className="inline-title-arrow" size={14}/></div> : <TierBadge tier={t.myRating}/>}</div>
        </td>
        <td><span className="cell-label" aria-hidden>Category</span><Tags tags={t.category}/></td>
        <td><span className="cell-label" aria-hidden>Watching experience</span><Tags tags={t.watchingExperience}/></td>
        {l.setEditor && <td className="record-actions"><div className="record-actions-content">
          {!watchlist && l.change && t.watchStatus === 'Watching' &&
            (t.type === 'Movie' || episodeOptions(t).length > 0) && <button className="record-progress start-title"
              disabled={disabled} aria-label={(t.type === 'Movie' ? 'Mark watched · ' : 'Log episode · ') + t.title}
              onClick={event => { progressTrigger.current = event.currentTarget; setProgress(t) }}>
              {t.type === 'Movie' ? 'Mark watched' : 'Log episode'}
            </button>}
          <button className="record-edit" type="button"
            disabled={disabled} aria-label={'Edit ' + t.title} aria-describedby={'title-details-' + t.id}
            onClick={() => l.setEditor?.(t)}><Pencil size={16} aria-hidden/>Edit</button>
        </div></td>}
      </tr>)}</tbody>
    </table>
  </div>}
  </div>
  {progress && l.change && <ProgressDialog title={progress} currentTitle={l.doc?.titles.find(t => t.id === progress.id)}
      disabled={disabled} saveNotice={l.diskMessage || l.message} onSave={l.change}
    onClose={() => setProgress(null)} restoreFocus={() => {
      if (progressTrigger.current?.isConnected && !progressTrigger.current.disabled) progressTrigger.current.focus()
      else results.current?.focus()
    }}/>}
  </>
}
