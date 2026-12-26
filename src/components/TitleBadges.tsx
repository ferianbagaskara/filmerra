import { priorityLabels, type Title } from '../domain/document'

const ratingLabels = { S: 'Best', A: 'Great', B: 'Good', C: 'Bad', D: 'Trash' }

export function StatusPill({ status }: { status: Title['watchStatus'] }) {
  return <span className="status-pill">
    <span className="semantic-dot" data-status={status} aria-hidden/>{status}
  </span>
}

type BadgeProps = {tier: Title['myRating']; priority?: false} | {tier: Title['watchPriority']; priority: true}
export function TierBadge(props: BadgeProps) {
  if (!props.tier) return <span className="tier-empty"><span aria-hidden>—</span>
    <span className="sr-only">{props.priority ? 'Unassigned priority' : 'Unrated'}</span>
  </span>
  const label = props.priority ? priorityLabels[props.tier] : ratingLabels[props.tier]
  return <span className={props.priority ? 'priority-badge' : 'rating-badge'}
    data-tier={props.priority ? undefined : props.tier} data-priority={props.priority ? props.tier : undefined}>
    {props.priority && <span className="tier-dot" aria-hidden/>}
    {props.tier}<span className="sr-only"> · {label}</span>
  </span>
}

export function Tags({ tags }: { tags: readonly string[] }) {
  return tags.length ? <div className="title-tags">
    {tags.map(tag => <span key={tag}>{tag}</span>)}
  </div> : <span className="text-ink-muted">—</span>
}
