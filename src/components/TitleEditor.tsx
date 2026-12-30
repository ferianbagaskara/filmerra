import { NativeSelect } from './NativeSelect'
import * as Dialog from '@radix-ui/react-dialog'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, InputHTMLAttributes, ReactNode } from 'react'
import { comparisonKey, hasDuplicateTitle, priorities, priorityLabels, statuses, suggestedVocabularies, tiers, titleSchema } from '../domain/document'
import type { FilmerraDocument, SeasonProgress, Title } from '../domain/document'
import '../styles/editor.css'

type EditorProps = {
  doc: FilmerraDocument
  title?: Title
  onSave: (title: Title) => Promise<boolean>
  onDelete: (id: string) => Promise<boolean>
  onClose: () => void
  saveNotice?: string
  savingDisabled?: boolean
  saving?: boolean
}

type SeasonField = keyof SeasonProgress
type SeasonDraft = Record<SeasonField, string> & { key: number }
type TagField = 'category' | 'watchingExperience'
type Errors = Record<string, string>
type Confirmation = {
  heading: string
  message: string
  action: string
  accept: () => void
  destructive?: boolean
}

const ratingLabels = { S: 'Best', A: 'Great', B: 'Good', C: 'Bad', D: 'Trash' }
const seasonFields: ReadonlyArray<{ name: SeasonField; label: string; min: number; required?: boolean }> = [
  { name: 'seasonNumber', label: 'Season number', min: 1, required: true },
  { name: 'episodesWatched', label: 'Episodes watched', min: 0, required: true },
  { name: 'episodeCount', label: 'Episode count', min: 1 },
]

function textValue(value: number | null | undefined) {
  return value == null ? '' : String(value)
}

function optionalNumber(value: string) {
  return value === '' ? null : Number(value)
}

function fieldError(name: string, code: string, message: string) {
  if (code === 'custom') return message
  if (name === 'title') return 'Enter a title.'
  const seasonField = seasonFields.find((field) => name.endsWith('.' + field.name))
  if (seasonField?.min === 0) return 'Enter zero or a positive whole number.'
  if (seasonField || name === 'releaseYear') {
    return 'Enter a positive whole number.'
  }
  return message
}

function initialDraft(title: Title | undefined) {
  return {
    title: title?.title ?? '',
    type: title?.type ?? 'Movie',
    releaseYear: textValue(title?.releaseYear),
    watchStatus: title?.watchStatus ?? 'Not Started',
    myRating: title?.myRating ?? '',
    watchPriority: title?.watchPriority ?? '',
    category: title?.category ?? [],
    watchingExperience: title?.watchingExperience ?? [],
    notes: title?.notes ?? '',
    seasonProgress: title?.type === 'Series' ? title.seasonProgress.map((season, key) => ({
      key,
      seasonNumber: textValue(season.seasonNumber),
      episodesWatched: textValue(season.episodesWatched),
      episodeCount: textValue(season.episodeCount),
    })) : [] as SeasonDraft[],
  }
}

type Draft = ReturnType<typeof initialDraft>
type FieldBindings = { id: string; name: string; 'aria-invalid'?: true; 'aria-describedby'?: string }

function Field({
  name, label, error, help, children, wide,
}: {
  name: string
  label: string
  error?: string
  help?: string
  children: (bindings: FieldBindings) => ReactNode
  wide?: boolean
}) {
  const id = useId()
  return <div className={wide ? 'editor-field editor-wide' : 'editor-field'}>
    <label htmlFor={id}>{label}</label>
    {children({
      id,
      name,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': [error && id + '-error', help && id + '-help'].filter(Boolean).join(' ') || undefined,
    })}
    {error && <p className="editor-error" id={id + '-error'}>{error}</p>}
    {help && <p className="editor-help" id={id + '-help'}>{help}</p>}
  </div>
}

function TextField({
  name, label, error, wide, ...input
}: InputHTMLAttributes<HTMLInputElement> & { name: string; label: string; error?: string; wide?: boolean }) {
  return <Field name={name} label={label} error={error} wide={wide}>
    {(bindings) => <input {...input} {...bindings} />}
  </Field>
}

function OptionalSection({ label, summary, open, setOpen, children }: {
  label: string; summary: string; open: boolean; setOpen: (open: boolean) => void; children: ReactNode
}) {
  const id = useId()
  return <section className="editor-wide editor-optional">
    <button type="button" className="editor-disclosure" aria-expanded={open} aria-controls={id}
      onClick={() => setOpen(!open)}>
      <span className="min-w-0 text-start">
        <strong>{label}</strong>
        <span>{summary}</span>
      </span>
      {open ? <ChevronUp size={16} aria-hidden/> : <ChevronDown size={16} aria-hidden/>}
    </button>
    <div id={id} hidden={!open} className="editor-optional-body">{children}</div>
  </section>
}

function TagEditor({
  name, label, value, tags, vocabulary, error, onChange, onAdd, onRemove,
}: {
  name: TagField
  label: string
  value: string
  tags: readonly string[]
  vocabulary: readonly string[]
  error?: string
  onChange: (value: string) => void
  onAdd: () => void
  onRemove: (tag: string) => void
}) {
  const listId = useId()
  const addLabel = 'Add ' + label.toLowerCase()
  return <div className="editor-tag-field">
    <div className="editor-tag-entry">
      <Field name={name} label={label} error={error}>
        {(bindings) => <input {...bindings} value={value} list={listId} autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            onAdd()
          }} />}
      </Field>
      <button type="button" className="editor-secondary" aria-label={addLabel}
        disabled={!value.trim()} onClick={onAdd}>Add</button>
    </div>
    <datalist id={listId}>
      {vocabulary.filter((tag) => !tags.some(existing => comparisonKey(existing) === comparisonKey(tag))).map((tag) => <option key={tag} value={tag} />)}
    </datalist>
    {tags.length > 0 && <ul className="editor-tags" aria-label={label}>
      {tags.map((tag) => <li key={tag}>
        <span>{tag}</span>
        <button type="button" className="editor-text-button" aria-label={'Remove ' + tag + ' from ' + label.toLowerCase()}
          onClick={() => onRemove(tag)}>Remove</button>
      </li>)}
    </ul>}
  </div>
}

export function TitleEditor({ doc, title, onSave, onDelete, onClose, saveNotice, savingDisabled, saving }: EditorProps) {
  const vocabularySuggestions = suggestedVocabularies(doc)
  const [initial] = useState(() => initialDraft(title))
  const [draft, setDraft] = useState(initial)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [tagsOpen, setTagsOpen] = useState(false)
  const [pendingTags, setPendingTags] = useState({ category: '', watchingExperience: '' })
  const [errors, setErrors] = useState<Errors>({})
  const [actionError, setActionError] = useState('')
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [opener] = useState(() => document.activeElement)
  const previousFocus = useRef<HTMLElement | null>(null)
  const nextSeasonKey = useRef(initial.seasonProgress.length)
  const errorFocus = useRef<string | null>(null)
  const titleInput = useRef<HTMLInputElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const summary = useRef<HTMLParagraphElement>(null)
  const addSeasonButton = useRef<HTMLButtonElement>(null)
  const confirmCancel = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    if (errorFocus.current == null) return
    const target = form.current?.elements.namedItem(errorFocus.current)
    const element = target instanceof HTMLElement ? target : summary.current
    element?.focus()
    errorFocus.current = null
  }, [errors])

  function change<Key extends keyof Draft>(name: Key, value: Draft[Key]) {
    setDraft((current) => ({ ...current, [name]: value }))
    clearError(name)
  }

  function clearError(name: string) {
    setErrors((current) => {
      if (!Object.hasOwn(current, name)) return current
      const remaining = { ...current }
      delete remaining[name]
      return remaining
    })
  }

  function ask(next: Confirmation) {
    const active = document.activeElement
    previousFocus.current = active instanceof HTMLElement ? active : null
    setConfirmation(next)
  }

  function dismiss() {
    if (saving) return
    const dirty = JSON.stringify(initial) !== JSON.stringify(draft) ||
      Object.values(pendingTags).some((tag) => tag !== '')
    if (!dirty) {
      onClose()
      return
    }
    ask({
      heading: 'Discard changes?',
      message: 'Your edits to this title will be lost.',
      action: 'Discard changes',
      accept: onClose,
      destructive: true,
    })
  }

  function selectMediaType(nextType: Title['type']) {
    const apply = () => {
      setDraft((current) => ({
        ...current, type: nextType, seasonProgress: [],
      }))
      setErrors({})
    }
    const hasProgress = draft.type === 'Series' && draft.seasonProgress.length > 0
    if (!hasProgress) {
      apply()
      return
    }
    ask({
      heading: 'Change media type?',
      message: 'Changing this title to Movie will remove all recorded season progress when you save.',
      action: 'Change media type',
      accept: apply,
    })
  }

  function addSeason() {
    const existing = new Set(draft.seasonProgress.map((season) => Number(season.seasonNumber)))
    let next = 1
    while (existing.has(next)) next += 1
    const key = nextSeasonKey.current++
    change('seasonProgress', [...draft.seasonProgress, {
      key, seasonNumber: String(next), episodesWatched: '0', episodeCount: '',
    }])
  }

  function editSeason(key: number, index: number, field: SeasonField, value: string) {
    change('seasonProgress', draft.seasonProgress.map((season) =>
      season.key === key ? { ...season, [field]: value } : season))
    clearError('seasonProgress.' + index + '.' + field)
    if (field === 'episodeCount') clearError('seasonProgress.' + index + '.episodesWatched')
  }

  function removeSeason(key: number) {
    change('seasonProgress', draft.seasonProgress.filter((season) => season.key !== key))
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([name]) => !name.startsWith('seasonProgress.'))))
    addSeasonButton.current?.focus()
  }

  function tagsWithPending(name: TagField, issues: Errors) {
    const tag = pendingTags[name].trim()
    if (!tag) return draft[name]
    if (draft[name].some((existing) => comparisonKey(existing) === comparisonKey(tag))) {
      issues[name] = 'This tag is already assigned.'
      return draft[name]
    }
    return [...draft[name], tag]
  }

  function addTag(name: TagField) {
    const issues: Errors = {}
    const tags = tagsWithPending(name, issues)
    if (issues[name]) {
      errorFocus.current = name
      setErrors((current) => ({ ...current, ...issues }))
      return
    }
    change(name, tags)
    setPendingTags((current) => ({ ...current, [name]: '' }))
    const target = form.current?.elements.namedItem(name)
    if (target instanceof HTMLElement) target.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setActionError('')
    const issues: Errors = {}
    for (const element of event.currentTarget.elements) {
      if (element instanceof HTMLInputElement && element.validity.badInput) {
        issues[element.name] = 'Enter a valid number.'
      }
    }
    const now = new Date().toISOString()
    const result = titleSchema.safeParse({
      id: title?.id ?? crypto.randomUUID(),
      title: draft.title.trim(),
      type: draft.type,
      releaseYear: optionalNumber(draft.releaseYear),
      watchStatus: draft.watchStatus,
      myRating: draft.myRating || null,
      watchPriority: draft.watchPriority || null,
      category: tagsWithPending('category', issues),
      watchingExperience: tagsWithPending('watchingExperience', issues),
      ...(title?.legacy ? {legacy:title.legacy} : {}),
      notes: title && draft.notes === initial.notes ? title.notes : draft.notes || null,
      createdAt: title?.createdAt ?? now,
      updatedAt: now,
      ...(draft.type === 'Movie'
        ? {}
        : { seasonProgress: draft.seasonProgress.map((season) => ({
            seasonNumber: optionalNumber(season.seasonNumber),
            episodesWatched: optionalNumber(season.episodesWatched),
            episodeCount: optionalNumber(season.episodeCount),
          })) }),
    })
    if (!result.success) {
      for (const issue of result.error.issues) {
        const path = issue.path.join('.')
        const name = path.startsWith('category.') ? 'category' : path.startsWith('watchingExperience.') ? 'watchingExperience' : path
        issues[name] ??= fieldError(name, issue.code, issue.message)
      }
    }
    const invalid = Object.keys(issues)
    if (invalid.length > 0 || !result.success) {
      // Collapsed inputs remain mounted so badInput and draft values survive.
      // Open any section containing an error before the layout focus effect.
      if (invalid.some(name => name === 'releaseYear' || name === 'notes')) setDetailsOpen(true)
      if (invalid.some(name => name === 'watchPriority' || name.startsWith('category') || name.startsWith('watchingExperience'))) setTagsOpen(true)
      errorFocus.current = invalid[0] ?? ''
      setErrors(issues)
      return
    }
    setErrors({})
    const candidate = result.data
    const identityChanged = !title || title.title !== candidate.title || title.type !== candidate.type ||
      title.releaseYear !== candidate.releaseYear
    if (identityChanged && hasDuplicateTitle(doc.titles, candidate)) {
      ask({
        heading: title ? 'Keep duplicate title?' : 'Add duplicate title?',
        message: 'Your library already has a title with this name, media type and year. Keep this entry separately?',
        action: 'Keep separate title',
        accept: () => commit(() => onSave(candidate), 'The title could not be saved.'),
      })
      return
    }
    commit(() => onSave(candidate), 'The title could not be saved.')
  }

  async function commit(action: () => Promise<boolean>, fallback: string) {
    try {
      if (!await action()) setActionError(fallback)
    } catch (error) {
      setActionError(error instanceof Error && error.message ? error.message : fallback)
    }
  }

  function confirmDeletion(record: Title) {
    ask({
      heading: 'Delete title?',
      message: '“' + record.title + '” and its viewing progress will be removed from your library.',
      action: 'Delete title',
      accept: () => commit(() => onDelete(record.id), 'The title could not be deleted.'),
      destructive: true,
    })
  }

  return <Dialog.Root open onOpenChange={(open) => { if (!open) dismiss() }}>
    <Dialog.Portal>
      <div className="editor-overlay" aria-hidden />
      <Dialog.Content className="editor-panel title-editor-panel"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          titleInput.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
        }}>
        <form className="editor-form" ref={form} noValidate onSubmit={submit}>
          <header className="editor-header title-editor-header">
            <div>
              <Dialog.Title>{title ? 'Edit title' : 'Add title'}</Dialog.Title>
              <Dialog.Description>Title and media type are required.</Dialog.Description>
            </div>
            <button type="button" className="editor-close" aria-label="Close editor" disabled={saving} onClick={dismiss}>
              <X size={16} strokeWidth={1.75} aria-hidden/>
            </button>
          </header>
          <div className="editor-body" inert={saving}>
            {Object.keys(errors).length > 0 && <p className="editor-error editor-wide" ref={summary}
              role="alert" tabIndex={-1}>Check the highlighted fields.</p>}
            <Field name="title" label="Title" error={errors.title} wide>
              {(bindings) => <input {...bindings} ref={titleInput} required
                value={draft.title} onChange={(event) => change('title', event.target.value)} />}
            </Field>
            <Field name="type" label="Media type" error={errors.type}>
              {(bindings) => <NativeSelect {...bindings} value={draft.type} required
                onChange={(event) => selectMediaType(event.target.value as Title['type'])}>
                <option>Movie</option>
                <option>Series</option>
              </NativeSelect>}
            </Field>
            <Field name="watchStatus" label="Watch status" error={errors.watchStatus}>
              {(bindings) => <NativeSelect {...bindings} value={draft.watchStatus}
                onChange={(event) => change('watchStatus', event.target.value as Title['watchStatus'])}>
                {statuses.map((status) => <option key={status}>{status}</option>)}
              </NativeSelect>}
            </Field>
            <Field name="myRating" label="Personal rating" error={errors.myRating} help="Your enjoyment rating: S is best, D is lowest.">
              {(bindings) => <NativeSelect {...bindings} value={draft.myRating}
                onChange={(event) => change('myRating', event.target.value as Draft['myRating'])}>
                <option value="">Unrated</option>
                {tiers.map((tier) => <option key={tier} value={tier}>{tier} — {ratingLabels[tier]}</option>)}
              </NativeSelect>}
            </Field>
            {draft.type === 'Series' && <section className="editor-seasons editor-wide" aria-label="Season progress">
              <div className="editor-season-header">
                <h3>Season progress</h3>
                <button type="button" className="editor-secondary" ref={addSeasonButton}
                  onClick={addSeason}>Add season</button>
              </div>
              <p className="editor-help">Record seasons you watch. Leave the episode count blank when the total is unknown.</p>
              {errors.seasonProgress && <p className="editor-error">{errors.seasonProgress}</p>}
              {draft.seasonProgress.map((season, index) => <fieldset key={season.key} className="editor-season">
                <legend>{season.seasonNumber ? 'Season ' + season.seasonNumber : 'Season details'}</legend>
                <div className="editor-season-fields">
                  {seasonFields.map(({ name, label, min, required }) => {
                    const field = 'seasonProgress.' + index + '.' + name
                    return <TextField key={name} name={field} label={label} type="number" min={min}
                      required={required} value={season[name]} error={errors[field]}
                      onChange={(event) => editSeason(season.key, index, name, event.target.value)} />
                  })}
                </div>
                <button type="button" className="editor-text-button" onClick={() => removeSeason(season.key)}>
                  Remove season
                </button>
              </fieldset>)}
            </section>}
            <OptionalSection label="Details & notes"
              summary={[draft.releaseYear && 'Year ' + draft.releaseYear, draft.notes && 'Notes added'].filter(Boolean).join(' · ') || 'Release year and personal notes'}
              open={detailsOpen} setOpen={setDetailsOpen}>
            <TextField name="releaseYear" label="Release year" type="number" min={1}
              error={errors.releaseYear} value={draft.releaseYear}
              onChange={(event) => change('releaseYear', event.target.value)} />
            <Field name="notes" label="Notes" error={errors.notes} wide>
              {(bindings) => <textarea {...bindings} value={draft.notes} rows={3}
                onChange={(event) => change('notes', event.target.value)} />}
            </Field>
            </OptionalSection>
            <OptionalSection label="Optional AI tags"
              summary={[draft.watchPriority, draft.category.length > 0 && draft.category.length + (draft.category.length === 1 ? ' category' : ' categories'),
                draft.watchingExperience.length > 0 && draft.watchingExperience.length + (draft.watchingExperience.length === 1 ? ' experience' : ' experiences'),
                Object.values(pendingTags).some(tag => tag.trim()) && 'Tag added on save'].filter(Boolean).join(' · ') || 'Priority, category and watching experience'}
              open={tagsOpen} setOpen={setTagsOpen}>
              <p className="editor-help editor-wide">Fill these yourself or use AI Sync later. AI suggests only blank fields; review and approve before saving.</p>
            <Field name="watchPriority" label="Watch priority" error={errors.watchPriority} help="P1 is highest, P5 is optional. Priority is what you want to watch, not your personal rating.">
              {(bindings) => <NativeSelect {...bindings} value={draft.watchPriority}
                onChange={(event) => change('watchPriority', event.target.value as Draft['watchPriority'])}>
                <option value="">Unassigned</option>
                {priorities.map((tier) => <option key={tier} value={tier}>{tier} — {priorityLabels[tier]}</option>)}
              </NativeSelect>}
            </Field>
            {([
              { name: 'category', label: 'Category', vocabulary: vocabularySuggestions.categories },
              { name: 'watchingExperience', label: 'Watching experience', vocabulary: vocabularySuggestions.watchingExperiences },
            ] as const).map(({ name, label, vocabulary }) => <TagEditor key={name} name={name} label={label}
              value={pendingTags[name]} tags={draft[name]} vocabulary={vocabulary} error={errors[name]}
              onChange={(value) => {
                setPendingTags((current) => ({ ...current, [name]: value }))
                clearError(name)
              }}
              onAdd={() => addTag(name)}
              onRemove={(tag) => {
                change(name, draft[name].filter((existing) => existing !== tag))
                const target = form.current?.elements.namedItem(name)
                if (target instanceof HTMLElement) target.focus()
              }} />)}

            </OptionalSection>
          </div>
          {saveNotice && <p role="alert" className="editor-error">{saveNotice} Your entered details remain here until you close this form.</p>}
            {actionError && !saveNotice && <p className="editor-error editor-action-error" role="alert">{actionError}</p>}
          <footer className="editor-footer">
            {title && <button type="button" className="editor-text-button editor-destructive"
              onClick={() => confirmDeletion(title)}>Delete title</button>}
            <div className="editor-actions">
              <button type="button" className="editor-secondary" onClick={dismiss}>Cancel</button>
              <button className="primary" type="submit" disabled={savingDisabled}>Save title</button>
            </div>
          </footer>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
    <Dialog.Root open={confirmation !== null} onOpenChange={(open) => { if (!open) setConfirmation(null) }}>
      {confirmation && <Dialog.Portal>
        <div className="editor-overlay editor-confirm-overlay" aria-hidden />
        <Dialog.Content className="editor-panel editor-confirm" role="alertdialog"
          onInteractOutside={(event) => event.preventDefault()}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            confirmCancel.current?.focus()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (previousFocus.current?.isConnected) previousFocus.current.focus()
          }}>
          <header className="editor-header">
            <Dialog.Title>{confirmation.heading}</Dialog.Title>
            <Dialog.Description>{confirmation.message}</Dialog.Description>
          </header>
          <footer className="editor-footer">
            <div className="editor-actions">
              <Dialog.Close ref={confirmCancel} className="editor-secondary">Cancel</Dialog.Close>
              <button type="button"
                className={confirmation.destructive ? 'editor-secondary editor-destructive' : 'primary'}
                onClick={() => {
                  setConfirmation(null)
                  confirmation.accept()
                }}>{confirmation.action}</button>
            </div>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>}
    </Dialog.Root>
  </Dialog.Root>
}
