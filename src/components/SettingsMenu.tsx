import { useEffect, useRef } from 'react'
import { Moon, Settings, Sun } from 'lucide-react'
import type { Theme } from '../lib/startup/theme'

export function SettingsMenu({theme, choose, open, setOpen}: {theme:Theme; choose:(theme:Theme)=>void; open:boolean; setOpen:(open:boolean)=>void}) {
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { setOpen(false); trigger.current?.focus() }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [open, setOpen])
  return <div className="relative" ref={root}>
    <button ref={trigger} aria-label="Settings" aria-expanded={open} className="header-icon" onClick={() => setOpen(!open)}>
      <Settings size={16} strokeWidth={1.75} aria-hidden/>
    </button>
    {open && <div className="header-menu settings-menu" aria-label="Settings options">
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
    </div>}
  </div>
}
