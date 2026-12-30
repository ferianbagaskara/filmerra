import { NativeSelect } from './NativeSelect'
import { useState, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { episodeOptions, logEpisode, markWatched } from '../domain/overview'
import type { Title } from '../domain/document'

export function ProgressDialog({ title, disabled, onSave, onClose, restoreFocus }: {
  title: Title
  disabled: boolean
  onSave: (title: Title) => Promise<boolean>
  onClose: () => void
  restoreFocus: () => void
}) {
  const options = title.type === 'Series' ? episodeOptions(title) : []
  const [season, setSeason] = useState(options.length === 1 ? String(options[0]?.season) : '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const series = title.type === 'Series'

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (disabled || saving) return
    setSaving(true)
    try {
      if (await onSave(series ? logEpisode(title, Number(season)) : markWatched(title))) onClose()
      else setError('Progress was not saved to the file. Your selection is still here. Close this dialog to reconnect or recover the file before trying again.')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save progress.')
    } finally { setSaving(false) }
  }

  return <Dialog.Root open onOpenChange={open => { if (!open && !saving) onClose() }}>
    <Dialog.Portal>
      <div className="editor-overlay" aria-hidden />
      <Dialog.Content className="editor-panel" onInteractOutside={event => event.preventDefault()}
        onCloseAutoFocus={event => { event.preventDefault(); restoreFocus() }}>
        <header className="editor-header">
          <Dialog.Title>{series ? 'Log episode' : 'Mark watched'}</Dialog.Title>
          <Dialog.Description>{title.title}</Dialog.Description>
        </header>
        <form className="editor-form" onSubmit={submit}>
          <div className="editor-body">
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
          {error && <p role="alert" className="editor-error editor-action-error">{error}</p>}
          <footer className="editor-footer">
            <div className="editor-actions">
              <Dialog.Close className="editor-secondary" disabled={saving} type="button">Cancel</Dialog.Close>
              <button className="primary" type="submit" disabled={disabled || saving || (series && !season)}>
                {series ? 'Save episode' : 'Confirm watched'}
              </button>
            </div>
          </footer>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
