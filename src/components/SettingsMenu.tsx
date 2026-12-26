import { useEffect, useRef, useState } from 'react'
import { Moon, Settings, Sun } from 'lucide-react'
import type { Theme } from '../lib/startup/theme'

export function SettingsMenu({theme, toggle}: {theme:Theme; toggle:()=>void}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const next = theme === 'light' ? 'dark' : 'light'
  const Icon = next === 'dark' ? Moon : Sun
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
  }, [open])
  return <div className="relative" ref={root}>
    <button ref={trigger} aria-label="Settings" aria-expanded={open} className="header-icon" onClick={() => setOpen(!open)}>
      <Settings size={18} aria-hidden/>
    </button>
    {open && <div className="header-menu settings-menu" aria-label="Settings options">
      <button className="menu-row" onClick={() => { toggle(); setOpen(false); trigger.current?.focus() }} aria-label={'Switch to ' + next + ' mode'}>
        <Icon size={17} aria-hidden/>Switch to {next} mode
      </button>
    </div>}
  </div>
}
