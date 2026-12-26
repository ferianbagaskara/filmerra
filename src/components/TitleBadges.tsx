import type { Title } from '../domain/document'

const ratingLabels = { S: 'Best', A: 'Great', B: 'Good', C: 'Bad', D: 'Trash' }
const priorityLabels = { S: 'Must watch', A: 'Highly interested', B: 'Worth watching', C: 'Low priority', D: 'Optional' }

export function StatusPill({ status }: { status: Title['watchStatus'] }) {
  return <span className="status-pill">
    <span className="semantic-dot" data-status={status} aria-hidden/>{status}
  </span>
}

export function TierBadge({ tier, priority = false }: { tier: Title['myRating']; priority?: boolean }) {
  if (!tier) return <span className="tier-empty"><span aria-hidden>—</span>
    <span className="sr-only">{priority ? 'Unassigned priority' : 'Unrated'}</span>
  </span>
  const label = (priority ? priorityLabels : ratingLabels)[tier]
  return <span className={priority ? 'priority-badge' : 'rating-badge'} data-tier={tier}>
    {priority && <span className="tier-dot" aria-hidden/>}
    {tier}<span className="sr-only"> · {label}</span>
  </span>
}

export function Tags({ tags }: { tags: readonly string[] }) {
  return tags.length ? <div className="title-tags">
    {tags.map(tag => <span key={tag}>{tag}</span>)}
  </div> : <span className="text-ink-muted">—</span>
}
