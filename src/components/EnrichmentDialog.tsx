import * as Dialog from '@radix-ui/react-dialog'
import { ModalHeader, revealModalFocus } from './ModalHeader'
import { useEffect, useRef, useState } from 'react'
import { priorityLabels, type FilmerraDocument } from '../domain/document'
import {
  canApply, fieldLabels, isCurrentExport, reviewProposal,
  type Approvals, type EnrichmentSession, type ProposalReview,
} from '../enrichment/proposal'
import { downloadJSON } from '../lib/downloadJSON'
import { formatBoundedJSON, JsonInputError, readJsonBlob } from '../lib/strictJSON'
import '../styles/editor.css'

type Props = {
  doc: FilmerraDocument
  session: EnrichmentSession
  pendingNotice: string
  preparing: boolean
  fileWritable: boolean
  preparationError: string
  onPendingActivityChange: (delta: 1 | -1) => void
  onValidate: () => Promise<void>
  onRefresh: () => Promise<void>
  onClose: () => void
  restoreFocus: () => void
  onApply: (raw: string, approvals: Approvals, count: number) => Promise<void>
}

function toggle(previous: Set<string>, key: string) {
  const next = new Set(previous)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  return next
}

function diffValue(fill: ProposalReview['fills'][number]) {
  return fill.field === 'watchPriority' ? fill.value + ' — ' + priorityLabels[fill.value] : fill.value.join(', ')
}

export function EnrichmentDialog({doc, session, pendingNotice, preparing, fileWritable, preparationError, onPendingActivityChange, onValidate, onRefresh, onClose, restoreFocus, onApply}: Props) {
  const [step, setStep] = useState<'export' | 'import'>('export')
  const [pasted, setPasted] = useState('')
  const [reviewed, setReviewed] = useState<{raw: string; review: ProposalReview} | null>(null)
  const [selected, setSelected] = useState(new Set<string>())
  const [tags, setTags] = useState(new Set<string>())
  const [error, setError] = useState('')
  const [invalidPaste, setInvalidPaste] = useState(false)
  const [notice, setNotice] = useState('')
  const [reading, setReading] = useState(false)
  const busy = reading || preparing
  const heading = useRef<HTMLHeadingElement>(null)
  const reviewHeading = useRef<HTMLHeadingElement>(null)
  const paste = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const stale = !isCurrentExport(doc, session)
  const eligibleTitles = session.snapshot.titles.filter(title => title.eligibleFields.length > 0)
  const fieldCount = eligibleTitles.reduce((count, title) => count + title.eligibleFields.length, 0)
  const approvals = {selected, tags}
  const count = reviewed?.review.fills.filter(fill => canApply(fill, approvals)).length ?? 0

  useEffect(() => {
    if (reviewed) reviewHeading.current?.focus()
  }, [reviewed])
  useEffect(() => {
    if (step === 'import') paste.current?.focus()
    else heading.current?.focus()
  }, [step])

  function resetReview() {
    setReviewed(null)
    setSelected(new Set())
    setTags(new Set())
    setError('')
    setInvalidPaste(false)
  }

  async function review(raw: string, source: 'paste' | 'file') {
    resetReview()
    setReading(true)
    onPendingActivityChange(1)
    try {
      await onValidate()
      try {
        setReviewed({raw, review: reviewProposal(doc, session, raw)})
      } catch (error) {
        setInvalidPaste(source === 'paste')
        throw error
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not review the response.')
    } finally { onPendingActivityChange(-1); setReading(false) }
  }

  async function read(file: File) {
    resetReview()
    setReading(true)
    onPendingActivityChange(1)
    setPasted('')
    try {
      const raw = await readJsonBlob(file, 'The response')
      await review(raw, 'file')
    } catch (error) {
      setError(error instanceof JsonInputError ? error.message : 'Could not read this file as UTF-8 JSON.')
    } finally {
      onPendingActivityChange(-1)
      setReading(false)
    }
  }

  async function copy(combined: boolean) {
    setReading(true)
    onPendingActivityChange(1)
    setError('')
    setNotice('')
    try {
      await onValidate()
      const text = combined
        ? session.prompt + '\n\nFilmerra enrichment JSON:\n' + formatBoundedJSON(session.snapshot, 'The enrichment export')
        : session.prompt
      await navigator.clipboard.writeText(text)
      setNotice(combined ? 'Prompt and enrichment JSON copied.' : 'Prompt copied.')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Clipboard unavailable. Select the prompt text and download the enrichment JSON.')
    } finally { onPendingActivityChange(-1); setReading(false) }
  }

  async function downloadEnrichment() {
    setReading(true)
    onPendingActivityChange(1)
    setError('')
    setNotice('')
    try {
      await onValidate()
      downloadJSON(formatBoundedJSON(session.snapshot, 'The enrichment export'),
        'filmerra-enrichment-' + session.snapshot.exportId + '.json')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not download the enrichment JSON.')
    } finally { onPendingActivityChange(-1); setReading(false) }
  }

  async function apply() {
    if (!fileWritable || stale || !reviewed || !count) return
    setReading(true)
    onPendingActivityChange(1)
    try {
      await onApply(reviewed.raw, approvals, count)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not apply the approved fills.')
    } finally { onPendingActivityChange(-1); setReading(false) }
  }

  return <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose() }}>
    <Dialog.Portal>
      <div className="editor-overlay" aria-hidden/>
      <Dialog.Content className="editor-panel" onInteractOutside={event => event.preventDefault()}
        onOpenAutoFocus={event => { event.preventDefault(); heading.current?.focus() }}
        onCloseAutoFocus={event => { event.preventDefault(); restoreFocus() }}>
        <ModalHeader title="AI Sync" titleRef={heading} description="Optional: fill blank watch priority, category and watching experience after your review."/>
        <div className="editor-body" onFocusCapture={revealModalFocus}>
          <div className="editor-wide grid min-w-0 gap-4">
          {stale ? <p role="alert">{fileWritable ? 'The library changed. Create a fresh export to continue.' : 'File editing is paused. Close AI Sync and follow the recovery instructions before continuing.'}</p> :
          step === 'export' ? <>
            <h3 className="font-semibold">Step 1 of 2: Export and prompt</h3>
            <p>{eligibleTitles.length} eligible {eligibleTitles.length === 1 ? 'title' : 'titles'} · {fieldCount} blank {fieldCount === 1 ? 'field' : 'fields'}</p>
            {fieldCount > 0 ? <>
              <p>Copy the prompt and JSON into an AI chat you choose. Filmerra does not send it for you.</p>
              <p><strong>What you share:</strong> the AI service receives every title, not only those with blank fields: names, types, release years, ratings, priorities, tags, vocabulary lists and matching IDs. Notes, timestamps, viewing progress and archived history are omitted.</p>
              <div className="actions">
                <button className="primary" disabled={busy} onClick={() => void copy(true)}>Copy prompt + JSON</button>
                <button disabled={busy} onClick={() => void copy(false)}>Copy prompt</button>
                <button disabled={busy} onClick={() => void downloadEnrichment()}>Download enrichment JSON</button>
              </div>
              {notice && <p role="status">{notice}</p>}
              <p role="status">{pendingNotice}</p>
              <p>Keep this library unchanged while the AI works. Return to import its response; review and approve before anything is saved.</p>
              <label className="editor-field">
                <span id="ai-prompt-label" className="font-semibold">Enrichment prompt</span>
                <textarea aria-labelledby="ai-prompt-label" readOnly rows={7} value={session.prompt}/>
              </label>
            </> : <p>There are no blank priorities, categories or watching experiences to fill.</p>}
          </> : <>
            <h3 className="font-semibold">Step 2 of 2: Import and review</h3>
            <p>Use the response from your current export. Reviewing does not change your library; only approved blank fields can be saved.</p>
            <label className="editor-field">
              <span id="ai-paste-label" className="font-semibold">Paste response JSON</span>
              <textarea aria-labelledby="ai-paste-label" ref={paste} rows={4} value={pasted} disabled={busy}
                aria-invalid={invalidPaste || undefined} aria-describedby={invalidPaste && error ? 'ai-response-error' : undefined}
                onChange={event => { setPasted(event.target.value); resetReview() }}/>
            </label>
            <input hidden type="file" ref={fileInput} accept=".json,application/json"
              onChange={event => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void read(file)
              }}/>
            <div className="actions">
              <button disabled={busy || !pasted.trim()} onClick={() => void review(pasted, 'paste')}>Review pasted JSON</button>
              <button disabled={busy} onClick={() => fileInput.current?.click()}>Choose response file</button>
            </div>
            {reading && <p role="status">Reading response…</p>}
            {reviewed && <section className="grid min-w-0 gap-3" aria-labelledby="proposal-heading">
              <h3 id="proposal-heading" tabIndex={-1} ref={reviewHeading} className="font-semibold">Proposal review</h3>
              <p>{reviewed.review.fills.length} eligible · {reviewed.review.blocked.length} blocked · {reviewed.review.newTags.length} new vocabulary tags</p>
              {reviewed.review.fills.length > 0 ? <ul className="grid gap-2">
                {reviewed.review.fills.map(fill => <li key={fill.key} className="border-t border-hairline pt-1">
                  <label className="catalog-check">
                    <input type="checkbox" checked={selected.has(fill.key)}
                      aria-describedby={'ai-diff-' + fill.key + (fill.required.some(tag => !tags.has(tag)) ? ' ai-vocabulary-' + fill.key : '')}
                      onChange={() => setSelected(previous => toggle(previous, fill.key))}/>
                    <span className="min-w-0">{fill.title} · {fieldLabels[fill.field]}</span>
                  </label>
                  <div id={'ai-diff-' + fill.key} className="flex flex-wrap gap-x-3 pl-6">
                    <span>Before: Blank</span><span>After: {diffValue(fill)}</span>
                  </div>
                  {fill.required.some(tag => !tags.has(tag)) && <p id={'ai-vocabulary-' + fill.key} className="pl-6 text-ink-muted">Requires approval for new vocabulary below.</p>}
                </li>)}
              </ul> : <p>No eligible fills in this response.</p>}
              {reviewed.review.blocked.length > 0 && <div>
                <h4 className="font-semibold">Blocked changes</h4>
                <ul className="mt-2 grid gap-2">
                  {reviewed.review.blocked.map(item => <li key={item.id + ':' + item.field}>
                    {item.title} · {item.field} · {item.reason}
                  </li>)}
                </ul>
              </div>}
              {(['category','watchingExperience'] as const).map(field => {
                const items = reviewed.review.newTags.filter(tag => tag.field === field)
                return items.length > 0 && <fieldset key={field} className="min-w-0 border-t border-hairline">
                  <legend className="font-semibold">New {fieldLabels[field].toLowerCase()} tags</legend>
                  {items.map(tag => <label key={tag.key} className="catalog-check">
                    <input type="checkbox" checked={tags.has(tag.key)}
                      onChange={() => setTags(previous => toggle(previous, tag.key))}/>
                    <span className="min-w-0">Approve {fieldLabels[field].toLowerCase()} tag {tag.value}</span>
                  </label>)}
                </fieldset>
              })}
            </section>}
          </>}
          {!stale && <div>
            <button className="editor-text-button" disabled={busy || !fileWritable} onClick={() => {
              if (window.confirm('Start a new export? Responses to the previous export will no longer be accepted.')) void onRefresh()
            }}>Start new export</button>
          </div>}
          {preparing && <p role="status">Preparing new export…</p>}
          {preparationError && <p className="editor-error" role="alert">{preparationError}</p>}
          {error && <p id="ai-response-error" className="editor-error" role="alert">{error}</p>}
          </div>
        </div>
        <div className="editor-footer sync-footer">
          <Dialog.Close disabled={busy} className="editor-text-button">{fieldCount && !stale ? 'Cancel' : 'Close'}</Dialog.Close>
          <div className="editor-actions">
            {stale ? <button disabled={busy || !fileWritable} className="primary sync-secondary" onClick={() => {
              void onRefresh()
              heading.current?.focus()
            }}>Create fresh export</button> :
              step === 'export' ? fieldCount > 0 && <button className="editor-secondary sync-secondary" disabled={busy} onClick={() => {
                setError(''); setInvalidPaste(false); setNotice(''); setStep('import')
              }}>Continue to import</button> : <>
                <button className="editor-text-button sync-secondary" disabled={busy}
                  onClick={() => { setError(''); setInvalidPaste(false); setStep('export') }}>Back to export</button>
                <button className="primary sync-apply" disabled={busy || !fileWritable || !count} onClick={() => void apply()}>Apply approved fills ({count})</button>
              </>}
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
