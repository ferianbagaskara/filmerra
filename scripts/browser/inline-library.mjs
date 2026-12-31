import { acknowledgeLegacy } from './welcome-contract.mjs'
/* global window, indexedDB, navigator, DOMException, Event, IDBObjectStore, document, innerWidth */
// Exercise the actual Library entry point and production save pipeline against
// Chromium-backed OPFS bytes. Only the OS picker boundary is substituted.
import { log } from 'node:console'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { switchTheme } from './theme.mjs'
const fixture = JSON.parse(await readFile('example-filmerra-data.json','utf8'))
fixture.titles[1].notes = 'Keep my private notes'
fixture.titles[1].legacy = {completedOn:'2025-01-01', seasonRuntimes:[{seasonNumber:1,typicalEpisodeMinutes:42}]}
fixture.titles.push({...fixture.titles[0], id:'00000000-0000-4000-8000-000000001234',
  title:'LongUnbrokenTitle'.repeat(6), category:['LongUnbrokenCategory'.repeat(5)],
  watchingExperience:['LongUnbrokenExperience'.repeat(5)], watchStatus:'Not Started', myRating:null})
const original = JSON.stringify(fixture)
const [movie, series] = fixture.titles
const b = (p,n) => p.getByRole('button',{name:n,exact:true})
const select = (p,field,title=series.title) => p.getByRole('combobox',{name:`${field} for ${title}`,exact:true})
const server = await preview({preview:{host:'127.0.0.1',port:0}})
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({executablePath:env.CHROMIUM_PATH,headless:true})
const errors = []
async function start() {
  const context = await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:900}})
  context.setDefaultTimeout(6000)
  await context.addInitScript(() => {
    window.__denied=false; window.__broken=false; window.__delay=false; window.__quota=false; window.__writes=0
    window.__handle=async() => (await navigator.storage.getDirectory()).getFileHandle('inline.json',{create:true})
    window.__text=async() => (await(await window.__handle()).getFile()).text()
    window.__put=async raw => {const w=await(await window.__handle()).createWritable();await w.write(raw);await w.close()}
    const originalPut=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(...args) {
      if(window.__quota&&this.name==='documents'&&args[1]==='active') throw new DOMException('Synthetic quota failure','QuotaExceededError')
      return originalPut.apply(this,args)
    }
    window.showOpenFilePicker=async()=>{
      const h=await window.__handle()
      return [{name:'inline.json',getFile:()=>h.getFile(),
        queryPermission:async()=>window.__denied?'denied':'granted',requestPermission:async()=>window.__denied?'denied':'granted',
        createWritable:async options=>{
          if(window.__broken)throw new DOMException('Synthetic write failure','NotAllowedError')
          if(window.__delay)await new Promise(resolve=>{window.__continue=resolve})
          window.__writes++
          return h.createWritable(options)
        }}]
    }
    window.showSaveFilePicker=async()=>{throw new Error('Unexpected save-as picker')}
  })
  const p=await context.newPage()
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  p.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())})
  await p.goto(base);await b(p,'Open existing file').waitFor()
  await p.evaluate(raw=>window.__put(raw),original)
  await acknowledgeLegacy(p);await b(p,'Open existing file').click();await b(p,'Open library').click();await b(p,'Library').click()
  await select(p,'Status').waitFor()
  return [context,p]
}
const db = (p,write) => p.evaluate(async raw => {
  const d=await new Promise((rs,rj)=>{const r=indexedDB.open('filmmi',1);r.onsuccess=()=>rs(r.result);r.onerror=()=>rj(r.error)})
  try{return await new Promise((rs,rj)=>{const t=d.transaction('documents',raw?'readwrite':'readonly');const s=t.objectStore('documents');const q=raw?s.put(raw,'active'):s.get('active');t.oncomplete=()=>rs(q.result);t.onerror=()=>rj(t.error)})}finally{d.close()}
},write??null)
const file = async p => JSON.parse(await p.evaluate(()=>window.__text()))
const saved = (p,field,title=series.title) => p.getByRole('status').filter({hasText:`${field} for ${title} saved to file.`}).waitFor()
const noOverflow = p => p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.body.scrollWidth<=innerWidth)
try {
  await mkdir('.local',{recursive:true})
  {
    const [ctx,p]=await start()
    // Native keyboard control, no accidental editor, same target keeps focus.
    await select(p,'Status').focus();await p.keyboard.press('Escape');await p.keyboard.press('Tab')
    // An unchanged native selection must not produce a revision.
    assert.equal((await file(p)).revision,fixture.revision)
    await select(p,'Status').focus();await p.keyboard.press('ArrowDown');await saved(p,'Status')
    await p.waitForFunction(label=>document.activeElement?.getAttribute('aria-label')===label,'Status for '+series.title)
    assert.equal(await p.getByRole('dialog').count(),0)
    let actual=await file(p)
    assert.equal(actual.revision,fixture.revision+1)
    assert.deepEqual(actual.titles[1],{...series,watchStatus:'On Hold',updatedAt:actual.updatedAt})
    assert.deepEqual(actual.titles[0],movie)
    assert.deepEqual(JSON.parse(await db(p)),actual)
    // Unchanged field dispatch is a no-op, including no write acquisition.
    const before=await p.evaluate(()=>window.__text());const writes=await p.evaluate(()=>window.__writes)
    await select(p,'Status').evaluate(s=>s.dispatchEvent(new Event('change',{bubbles:true})))
    assert.equal(await p.evaluate(()=>window.__text()),before);assert.equal(await p.evaluate(()=>window.__writes),writes)
    // Rating is independent of priority, and can return to null.
    for(const rating of ['S','A','B','C','D','']) {
      await select(p,'Rating').selectOption(rating);await saved(p,'Rating')
      actual=await file(p);assert.equal(actual.titles[1].myRating,rating||null)
      assert.equal(actual.titles[1].watchPriority,series.watchPriority)
      assert.deepEqual(actual.titles[1].seasonProgress,series.seasonProgress)
      assert.deepEqual(actual.titles[1].legacy,series.legacy);assert.equal(actual.titles[1].notes,series.notes)
    }
    await select(p,'Status',movie.title).selectOption('On Hold');await saved(p,'Status',movie.title)
    assert.equal((await file(p)).titles[0].watchStatus,'On Hold')
    // A full editor stays available, and its unsaved input never changes via background controls.
    await b(p,'Edit '+series.title).click();const dialog=p.getByRole('dialog')
    await dialog.getByLabel('Title',{exact:true}).fill('Unsaved full editor')
    assert(await p.locator(`[data-title-id="${series.id}"][data-field="watchStatus"]`).isDisabled())
    const preserved=await p.evaluate(()=>window.__text())
    await p.locator(`[data-title-id="${series.id}"][data-field="watchStatus"]`).evaluate(s=>{s.value='Dropped';s.dispatchEvent(new Event('change',{bubbles:true}))})
    assert.equal(await dialog.getByLabel('Title',{exact:true}).inputValue(),'Unsaved full editor')
    assert.equal(await p.evaluate(()=>window.__text()),preserved)
    await b(p,'Cancel').click();await b(p,'Discard changes').click();await dialog.waitFor({state:'hidden'})
    // Both themes and desktop/tablet/mobile keep controls and actions reachable.
    for(const width of [1440,1200,1024,960,959,900,768,720,390,320]) for(const theme of ['light','dark']) {
      await p.setViewportSize({width,height:720});await switchTheme(p,theme)
      assert(await noOverflow(p))
      const sizes=await p.locator('.inline-title-select,.record-edit').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height))
      assert(sizes.every(h=>h>=(width<960?44:32)))
      const editFits=await p.locator('.record-edit').evaluateAll(buttons=>buttons.every(button=>{
        const box=button.getBoundingClientRect(),cell=button.closest('td').getBoundingClientRect()
        return box.left>=cell.left && box.right<=cell.right && button.scrollWidth<=button.clientWidth
      }))
      assert(editFits,`${width}/${theme}: outlined Edit action remains inside its cell with no clipping`)
      // Use the actual loaded font, every option (including the longest), the
      // measured content box and the real arrow. No ellipsis or hidden text.
      const controls=await p.locator('.inline-title-select').evaluateAll(async selects=>{
        await document.fonts.ready
        const canvas=document.createElement('canvas').getContext('2d')
        return selects.map(s=>{
          const css=window.getComputedStyle(s), box=s.getBoundingClientRect()
          canvas.font=[css.fontWeight,css.fontSize,css.fontFamily].join(' ')
          const usable=box.width-parseFloat(css.borderLeftWidth)-parseFloat(css.borderRightWidth)-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)
          const options=[...s.options].map(o=>[o.text,canvas.measureText(o.text).width])
          const arrow=s.nextElementSibling, arrowBox=arrow.getBoundingClientRect(), arrowCSS=window.getComputedStyle(arrow)
          return {label:s.getAttribute('aria-label'),usable,options,fontSize:css.fontSize,
            arrowFits:arrowBox.width>=14&&arrowBox.left>=box.right-parseFloat(css.paddingRight)&&arrowBox.right<=box.right&&arrowCSS.pointerEvents==='none',
            appearance:css.appearance}
        })
      })
      for(const c of controls) {
        assert(c.arrowFits&&c.appearance==='none',`${width}/${theme}: dropdown arrow ${c.label} fits independently`)
        assert(parseFloat(c.fontSize)>=(width<960?16:14),`${width}/${theme}: input text legibility`)
        for(const [label,textWidth] of c.options) assert(c.usable>=textWidth+1,`${width}/${theme}: ${c.label} truncates '${label}' (${c.usable} < ${textWidth})`)
      }
      await b(p,'Edit '+series.title).scrollIntoViewIfNeeded()
      await p.screenshot({path:`.local/inline-${width}-${theme}.png`})
    }
    // A filtered-out row leaves focus on the announced results, not body.
    await p.setViewportSize({width:1440,height:900})
    await select(p,'Status').selectOption('Completed');await saved(p,'Status')
    await p.getByRole('combobox',{name:'Status',exact:true}).selectOption('Completed')
    await select(p,'Status').focus();await select(p,'Status').selectOption('Dropped');await saved(p,'Status')
    assert.equal(await select(p,'Status').count(),0)
    await p.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Library results')
    await ctx.close()
  }
  // Same-tick repeated events and delayed actual file writes accept one mutation only.
  {
    const [ctx,p]=await start();await p.evaluate(()=>{window.__delay=true})
    await select(p,'Rating').evaluate(s=>{s.value='S';s.dispatchEvent(new Event('change',{bubbles:true}));s.value='D';s.dispatchEvent(new Event('change',{bubbles:true}))})
    await p.waitForFunction(()=>typeof window.__continue==='function')
    assert(await select(p,'Status').isDisabled());assert(await b(p,'Edit '+series.title).isDisabled())
    assert.equal(await p.evaluate(()=>window.__text()),original)
    assert.equal(await p.getByText(`Rating for ${series.title} saved to file.`,{exact:true}).count(),0)
    await p.evaluate(()=>{window.__delay=false;window.__continue()});await saved(p,'Rating')
    assert.equal((await file(p)).titles[1].myRating,'S');assert.equal((await file(p)).revision,fixture.revision+1)
    assert.equal(await p.evaluate(()=>window.__writes),1);await ctx.close()
  }
  for(const fault of ['denied','broken','quota','external','stale']) {
    const [ctx,p]=await start()
    const newer=JSON.stringify({...fixture,revision:fixture.revision+1,updatedAt:'2026-12-29T00:00:00Z'})
    if(fault==='external')await p.evaluate(raw=>window.__put(raw),newer)
    else if(fault==='stale')await db(p,newer)
    else await p.evaluate(f=>{window['__'+f]=true},fault)
    await select(p,'Rating').selectOption('S')
    await p.getByRole('alert').filter({hasText:/requested S.*File save was not confirmed/}).waitFor()
    assert.equal(await p.getByText(`Rating for ${series.title} saved to file.`,{exact:true}).count(),0)
    assert(await select(p,'Rating').isDisabled());assert.equal(await select(p,'Rating').inputValue(),'S')
    assert.equal(await p.evaluate(()=>window.__text()),fault==='external'?newer:original)
    if(fault==='broken'){
      assert.equal(JSON.parse(await db(p)).titles[1].myRating,'S')
      await p.evaluate(()=>{window.__broken=false});await b(p,'Retry file save').click()
      await p.getByText('Saved to file',{exact:true}).waitFor();assert.equal((await file(p)).titles[1].myRating,'S')
      assert(await select(p,'Rating').isEnabled())
    } else {
      assert.equal(await db(p),fault==='stale'?newer:original)
      // Reconnect the original file after a pre-commit fault; the unsaved
      // selection must never masquerade as an editable saved value.
      await p.evaluate(()=>{window.__denied=false;window.__quota=false})
      p.once('dialog',d=>d.accept());await p.reload();await acknowledgeLegacy(p);await b(p,'Open existing file').click();await b(p,'Open library').click()
      await select(p,'Rating').waitFor()
      assert.equal(await select(p,'Rating').inputValue(),series.myRating??'')
      assert(await select(p,'Rating').isEnabled())
    }
    await ctx.close()
  }
  // Demo has readable badges, never file or inline editing routes.
  {
    const ctx=await browser.newContext();const p=await ctx.newPage();await p.goto(base)
    await b(p,'Try demo').click();await b(p,'Library').click()
    assert.equal(await p.locator('.inline-title-select,.record-edit').count(),0)
    assert.equal(await p.getByRole('button',{name:/^Edit /}).count(),0)
    await ctx.close()
  }
  assert.deepEqual(errors,[])
  log('PASS: inline status/rating real file bytes, preserved progress/legacy/other fields, no-op, rapid/delayed saves, retained failed selection, denied/quota/external/stale guards, retry, focus, full editor, 20 responsive/theme layouts with exact dropdown text and arrow fit and read-only demo.')
} finally {await browser.close();await server.httpServer.close()}
