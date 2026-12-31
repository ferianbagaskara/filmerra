import { acknowledgeLegacy } from './welcome-contract.mjs'
/* global window, Blob */
// Test-only native File System Access adapter. App UI still calls the production
// picker, validates bytes/permission, stages writes and verifies exact readback.
import { readFile } from 'node:fs/promises'
const contexts = new WeakSet()
export async function installFilePicker(target) {
  const context = typeof target.context === 'function' ? target.context() : target
  if (contexts.has(context)) return
  contexts.add(context)
  const files = new Map()
  let selected = 'test-file.json', seq = 0
  await context.exposeBinding('__nativeDisk', (_source, action, arg) => {
    if (action === 'select') {
      selected = arg.name ?? `synthetic-${++seq}.json`
      files.set(selected, arg.raw)
      return selected
    }
    if (action === 'open') return selected
    if (action === 'new') { selected = `new-${++seq}.json`; files.set(selected,''); return selected }
    if (action === 'read') return files.get(arg) ?? ''
    if (action === 'write') { files.set(arg.name,arg.raw); return }
    throw new Error('Unknown synthetic disk action')
  })
  await context.addInitScript(() => {
    const handle = name => ({ name,
      queryPermission: async () => 'granted',
      requestPermission: async () => 'granted',
      getFile: async () => {
        const raw = await window.__nativeDisk('read', name)
        return new Blob([Array.isArray(raw) ? new Uint8Array(raw) : raw], {type:'application/json'})
      },
      createWritable: async () => {
        let staged = ''
        return {write:async raw=>{staged=raw},close:async()=>window.__nativeDisk('write',{name,raw:staged}),abort:async()=>{}}
      },
    })
    window.showOpenFilePicker = async () => [handle(await window.__nativeDisk('open'))]
    window.showSaveFilePicker = async () => handle(await window.__nativeDisk('new'))
  })
}
export async function selectFile(page, raw, name) {
  await page.evaluate(({raw,name})=>window.__nativeDisk('select',{raw,name}),{raw:typeof raw==='string'?raw:[...raw],name})
  await acknowledgeLegacy(page)
  await page.getByRole('button',{name:'Open existing file',exact:true}).click()
}
export async function selectFixture(page,path='example-filmerra-data.json') { await selectFile(page,await readFile(path,'utf8')) }
export async function openFixture(page,path='example-filmerra-data.json') {
  await selectFixture(page,path)
  await page.getByRole('button',{name:'Open library',exact:true}).click()
  await page.getByText('Saved to file',{exact:true}).waitFor()
}
export async function reconnect(page) {
  await acknowledgeLegacy(page)
  await page.getByRole('button',{name:'Open existing file',exact:true}).click()
  await page.getByRole('button',{name:'Open library',exact:true}).click()
  await page.getByText('Saved to file',{exact:true}).waitFor()
}
