export type Theme = 'light' | 'dark'
// Retain the original key so pre-rebrand theme preferences still apply.
const key = 'filmmi:theme'

export function readTheme(fallback: Theme): Theme {
  try {
    const value = localStorage.getItem(key)
    if (value === 'light' || value === 'dark') return value
  } catch { /* Storage can be disabled. */ }
  return fallback
}

export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(key, theme)
    return true
  } catch {
    return false
  }
}
