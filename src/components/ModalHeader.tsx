import * as Dialog from '@radix-ui/react-dialog'
import type { FocusEvent, ReactNode, Ref } from 'react'

/** A dialog title/description is not a second page banner. */
export function ModalHeader({ title, description, titleRef, action }: {
  title: ReactNode; description: ReactNode; titleRef?: Ref<HTMLHeadingElement>; action?: ReactNode
}) {
  const copy = <>
    <Dialog.Title ref={titleRef} tabIndex={titleRef ? -1 : undefined}>{title}</Dialog.Title>
    <Dialog.Description>{description}</Dialog.Description>
  </>
  return <div className={action ? 'editor-header title-editor-header' : 'editor-header'}>
    {action ? <><div>{copy}</div>{action}</> : copy}
  </div>
}

/** Native Tab may reveal only a sliver of a large textarea inside a short
 * pinned-header/footer dialog. Move the scrollable body (never the page) when
 * a newly focused control would otherwise be clipped. */
export function revealModalFocus(event: FocusEvent<HTMLDivElement>) {
  const target = event.target
  const body = event.currentTarget
  if (!(target instanceof HTMLElement)) return
  requestAnimationFrame(() => {
    if (document.activeElement !== target || !body.isConnected || !target.matches(':focus-visible')) return
    const outer = body.getBoundingClientRect()
    const inner = target.getBoundingClientRect()
    const padding = 4
    if (inner.top < outer.top + padding || inner.bottom > outer.bottom - padding) {
      body.scrollTop += (inner.top + inner.bottom - outer.top - outer.bottom) / 2
    }
  })
}
