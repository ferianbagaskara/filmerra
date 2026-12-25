import { test, expect, vi, afterEach } from 'vitest'
import { readTheme, saveTheme } from '../src/lib/startup/theme'
import { currentView } from '../src/pages/views'

afterEach(() => { vi.unstubAllGlobals() })
test('unknown routes return to overview', () => {
  expect(currentView('#other').name).toBe('Overview')
})
test('invalid preferences are ignored without rewriting storage', () => {
  const setItem = vi.fn()
  vi.stubGlobal('localStorage', {getItem: () => 'invalid', setItem})
  expect(readTheme('dark')).toBe('dark')
  expect(setItem).not.toHaveBeenCalled()
})
test('blocked storage leaves a usable session', () => {
  vi.stubGlobal('localStorage', undefined)
  expect(readTheme('light')).toBe('light')
  expect(saveTheme('dark')).toBe(false)
})
