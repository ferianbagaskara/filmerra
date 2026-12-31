import { useEffect, useId, useRef } from 'react'
import { Moon, Settings, Sun } from 'lucide-react'
import type { Theme } from '../lib/startup/theme'

export function SettingsMenu({theme, choose, open, setOpen, exportPreserved, preservedNotice}: {theme:Theme; choose:(theme:Theme)=>void; open:boolean; setOpen:(open:boolean)=>void; exportPreserved?:()=>void; preservedNotice?:string}) {
  const panelId = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && event.target instanceof Node && root.current?.contains(event.target)) { setOpen(false); trigger.current?.focus() }
    }
    function focusOutside(event: FocusEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', focusOutside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', focusOutside); document.removeEventListener('keydown', escape) }
  }, [open, setOpen])
  return <div className="relative" ref={root}>
    <button ref={trigger} aria-label="Settings" aria-expanded={open} aria-controls={panelId} className="header-icon" onClick={() => setOpen(!open)}>
      <Settings size={16} strokeWidth={1.75} aria-hidden/>
    </button>
    <section id={panelId} hidden={!open} className="header-menu settings-menu" aria-label="Settings options">{open && <>
      <p className="menu-label" id="appearance-label">Appearance</p>
      <div className="appearance-segments" role="group" aria-labelledby="appearance-label">
        {(['light', 'dark'] as const).map(value => {
          const Icon = value === 'light' ? Sun : Moon
          return <button key={value} type="button" aria-pressed={theme === value}
            onClick={() => { choose(value); setOpen(false); trigger.current?.focus() }}>
            <Icon size={16} strokeWidth={1.75} aria-hidden/>{value === 'light' ? 'Light' : 'Dark'}
          </button>
        })}
      </div>
      {exportPreserved && <div className="mt-3">
        <button className="w-full" onClick={exportPreserved}>Download preserved originals</button>
        <p className="mt-2 text-sm text-ink-muted">Emergency archive of original JSON strings, not a library file. Exporting does not remove them.</p>
        {preservedNotice && <p role="status" className="mt-2 text-sm">{preservedNotice}</p>}
      </div>}
    </>}</section>
  </div>
}
