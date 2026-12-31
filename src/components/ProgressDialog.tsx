import { NativeSelect } from './NativeSelect'
import { ModalHeader, revealModalFocus } from './ModalHeader'
import { useState, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { episodeOptions, logEpisode, markWatched } from '../domain/overview'
import type { Title } from '../domain/document'

export function ProgressDialog({ title, currentTitle, disabled, saveNotice, onSave, onClose, restoreFocus }: {
  title: Title
  currentTitle: Title | undefined
  disabled: boolean
  saveNotice?: string
  onSave: (title: Title) => Promise<boolean>
  onClose: () => void
  restoreFocus: () => void
}) {
  const options = title.type === 'Series' ? episodeOptions(title) : []
  const [season, setSeason] = useState(options.length === 1 ? String(options[0]?.season) : '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const series = title.type === 'Series'
  // A form represents the reviewed version, not a replacement for edits that
  // might finish after its trigger was pressed. Never submit a stale snapshot.
  const changed = currentTitle !== title && JSON.stringify(currentTitle) !== JSON.stringify(title)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (disabled || saving || changed) return
    setSaving(true)
    try {
      if (await onSave(series ? logEpisode(title, Number(season)) : markWatched(title))) onClose()
      else setError('File save was not confirmed. Your selection is still here.')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save progress.')
    } finally { setSaving(false) }
  }

  return <Dialog.Root open onOpenChange={open => { if (!open && !saving) onClose() }}>
    <Dialog.Portal>
      <div className="editor-overlay" aria-hidden />
      <Dialog.Content className="editor-panel" onInteractOutside={event => event.preventDefault()}
        onCloseAutoFocus={event => { event.preventDefault(); restoreFocus() }}>
        <ModalHeader title={series ? 'Log episode' : 'Mark watched'} description={title.title}/>
        <form className="editor-form" onSubmit={submit}>
          <div className="editor-body" onFocusCapture={revealModalFocus}>
            {series && <div className="editor-field editor-wide">
              <label htmlFor="progress-episode">Episode watched</label>
              <NativeSelect id="progress-episode" disabled={saving} required value={season} onChange={event => setSeason(event.target.value)}>
                {options.length > 1 && <option value="">Choose an episode</option>}
                {options.map(option => <option key={option.season} value={option.season}>
                  Season {option.season}, episode {option.episode}
                </option>)}
              </NativeSelect>
            </div>}
            {!series && <p className="text-ink-muted editor-wide">This will mark the movie as Completed.</p>}
          </div>
          {error && <p role="alert" className="editor-error editor-action-error">{error}{' '}
            {saveNotice || 'Close this dialog and follow any file recovery instructions before trying again.'}</p>}
          {changed && !saving && !error && <p role="alert" className="editor-error editor-action-error">
            This title has changed. Close and reopen the progress dialog before saving.
          </p>}
          <div className="editor-footer">
            <div className="editor-actions">
              <Dialog.Close className="editor-secondary" disabled={saving} type="button">Cancel</Dialog.Close>
              <button className="primary" type="submit" disabled={disabled || saving || changed || (series && !season)}>
                {series ? 'Save episode' : 'Confirm watched'}
              </button>
            </div>
          </div>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
