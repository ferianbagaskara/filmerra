import { test, expect, vi, afterEach } from 'vitest'
import { readTheme, saveTheme } from '../src/lib/startup/theme'
import { clearViewFragment, currentView, legacyView, rememberView, viewStorageKey } from '../src/pages/views'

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

test('legacy hashes take precedence over valid per-tab preferences and only known values are accepted', () => {
  const getItem=vi.fn(()=> 'insights')
  const setItem=vi.fn()
  vi.stubGlobal('sessionStorage',{getItem,setItem})
  expect(currentView('#watchlist').name).toBe('Watchlist')
  expect(getItem).not.toHaveBeenCalled()
  expect(currentView('').name).toBe('Insights')
  expect(getItem).toHaveBeenCalledWith(viewStorageKey)
  expect(currentView('#other').name).toBe('Insights')
  expect(legacyView('#Library')).toBeUndefined()
  expect(legacyView('#library?bad')).toBeUndefined()
  expect(setItem).not.toHaveBeenCalled()
  rememberView('Library')
  expect(setItem).toHaveBeenCalledWith(viewStorageKey,'library')
})
test('blocked or invalid tab preference never interrupts navigation', () => {
  vi.stubGlobal('sessionStorage',{getItem:()=> 'invalid',setItem:()=>{throw Error('blocked')}})
  expect(currentView('').name).toBe('Overview')
  expect(currentView('#library').name).toBe('Library')
  expect(()=>rememberView('Watchlist')).not.toThrow()
  vi.stubGlobal('sessionStorage',undefined)
  expect(currentView('').name).toBe('Overview')
  expect(()=>rememberView('Insights')).not.toThrow()
})
test('clean URL replaces only the fragment without pushing, reloading, or discarding query/history state',()=>{
  const state={unrelated:'keep'}
  const replaceState=vi.fn()
  vi.stubGlobal('location',{hash:'#library',pathname:'/filmerra/',search:'?example=1'})
  vi.stubGlobal('history',{state,replaceState})
  clearViewFragment()
  expect(replaceState).toHaveBeenCalledWith(state,'','/filmerra/?example=1')
  vi.stubGlobal('location',{hash:'',pathname:'/filmerra/',search:'?example=1'})
  clearViewFragment()
  expect(replaceState).toHaveBeenCalledTimes(1)
  vi.stubGlobal('location',{hash:'#overview',pathname:'/filmerra/',search:''})
  vi.stubGlobal('history',{state,replaceState:()=>{throw Error('blocked')}})
  expect(()=>clearViewFragment()).not.toThrow()
})
