import type { SelectHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'

// Keep real native selection, keyboard and form semantics. The explicit local
// chevron avoids WebKit's extra native bevel inside Erra's control boundaries.
export function NativeSelect({children, ...props}: SelectHTMLAttributes<HTMLSelectElement>) {
  return <span className="native-select-wrap">
    <select {...props}>{children}</select>
    <ChevronDown className="native-select-arrow" size={16} strokeWidth={1.75} aria-hidden/>
  </span>
}
