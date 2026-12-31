import { acknowledgeLegacy } from './welcome-contract.mjs'
import { buttonName } from './accessible-name.mjs'
import { installFilePicker, openFixture, reconnect } from './native-file.mjs'
/* global window, document, indexedDB, sessionStorage, localStorage, IDBFactory, IDBObjectStore, KeyboardEvent, innerWidth, innerHeight, Blob, DOMException, Event, SubtleCrypto, Storage */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { readFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const fixture = JSON.parse(await readFile('example-filmerra-data.json','utf8'))
const server = await preview({preview:{host:'127.0.0.1',port:0}})
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({executablePath:env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']})
const errors = []
let groups = 0
const done = name => { groups++; log('PASS', name) }
const button = (page,name) => page.getByRole('button',{name:buttonName(name),exact:true})
const heading = (page,name) => page.getByRole('heading',{name,exact:true})
const dialog = page => page.getByRole('dialog')
const nav = (page,name) => button(page.getByRole('navigation',{name:'Main'}),name)
const field = (page,name) => page.getByLabel(name,{exact:true})
const saved = page => page.getByText('Saved to file',{exact:true}).waitFor()

async function makePage({width=1440,height=900,theme='light',setup}={}) {
  const ctx = await browser.newContext({viewport:{width,height},colorScheme:theme,acceptDownloads:true})
  ctx.setDefaultTimeout(7000)
  await ctx.addInitScript(({theme}) => {
    if (!sessionStorage.getItem('test:ux-pref-seeded')) {
      localStorage.setItem('filmmi:theme',theme)
      sessionStorage.setItem('test:ux-pref-seeded','1')
    }
    window.uxOpens = 0
    window.uxWrites = 0
    window.uxCsp = []
    const originalOpen = IDBFactory.prototype.open
    IDBFactory.prototype.open = function(...args) { window.uxOpens++; return originalOpen.apply(this,args) }
    const originalPut = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function(...args) { window.uxWrites++; return originalPut.apply(this,args) }
    const originalDelete = IDBObjectStore.prototype.delete
    IDBObjectStore.prototype.delete = function(...args) { window.uxWrites++; return originalDelete.apply(this,args) }
    document.addEventListener('securitypolicyviolation',error => window.uxCsp.push(error.violatedDirective))
  },{theme})
  if (!setup?.fn.toString().includes('showOpenFilePicker')) await installFilePicker(ctx)
  if (setup) await ctx.addInitScript(setup.fn,setup.arg)
  const p = await ctx.newPage()
  p.on('pageerror',error=>errors.push(error.message))
  p.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  p.on('request',request=>{if(!request.url().startsWith(base)&&!request.url().startsWith('blob:'))errors.push(request.url())})
  await p.goto(base)
  return {p,ctx}
}

const records=p=>p.evaluate(()=>new Promise((resolve,reject)=>{
  const request=indexedDB.open('filmmi',1)
  request.onerror=()=>reject(request.error)
  request.onsuccess=()=>{
    const db=request.result,tx=db.transaction('documents','readonly'),store=tx.objectStore('documents')
    const keys=store.getAllKeys(),values=store.getAll()
    tx.oncomplete=()=>{db.close();resolve(Object.fromEntries(keys.result.map((key,index)=>[key,values.result[index]])))}
    tx.onabort=()=>{db.close();reject(tx.error)}
  }
}))
const io=p=>p.evaluate(()=>({opens:window.uxOpens,writes:window.uxWrites}))
const prefs=p=>p.evaluate(()=>({
  local:Object.fromEntries(Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)])),
  view:sessionStorage.getItem('filmerra:view'),
}))
const active=async p=>JSON.parse((await records(p)).active)
async function menu(p) {
  if (await button(p,'Files').getAttribute('aria-expanded')!=='true') await button(p,'Files').click()
}
async function gate(p) {
  await menu(p)
  await button(p,'Close / Switch file').click()
  await heading(p,'Your movie and series library').waitFor()
}
async function load(p) {
  await openFixture(p)
  await saved(p)
}
async function add(p,title) {
  await button(p,'Add title').click()
  await field(dialog(p),'Title').fill(title)
  await button(dialog(p),'Save title').click()
  await saved(p)
}
async function openAI(p) {
  await menu(p)
  await button(p,'AI Sync (Prompt & Merge)').click()
  await p.getByRole('dialog',{name:'AI Sync'}).waitFor()
}
const exported = async p => {
  const pending=p.waitForEvent('download')
  await button(p,'Download enrichment JSON').click()
  return readFile(await (await pending).path(),'utf8')
}
async function checkDemo(p) {
  await heading(p,'Read-only demo').waitFor()
  assert.equal(await p.locator('[data-demo-preview]').count(),1)
  for(const name of ['Files','Add title','AI Sync','Mark watched','Log episode','Start watching','Resume','Edit ']) {
    assert.equal(await p.getByRole('button',{name,exact:false}).count(),0,'No live control: '+name)
  }
  assert.equal(await p.evaluate(()=>{
    const event=new KeyboardEvent('keydown',{key:'s',ctrlKey:true,bubbles:true,cancelable:true})
    window.dispatchEvent(event)
    return event.defaultPrevented
  }),true)
}
async function geometry(p,tag) {
  const g = await p.evaluate(()=>{
    const doc=document.documentElement,nav=document.querySelector('nav')?.getBoundingClientRect()
    const footer=document.querySelector('.editor-footer')?.getBoundingClientRect()
    return {overflow:doc.scrollWidth>innerWidth+1||document.body.scrollWidth>innerWidth+1,
      navFits:!nav||(nav.left>=-1&&nav.right<=innerWidth+1&&nav.bottom<=innerHeight+1),
      footerFits:!footer||(footer.left>=0&&footer.right<=innerWidth+1&&footer.bottom<=innerHeight+1&&footer.top>=0),
      csp:window.uxCsp}
  })
  assert.equal(g.overflow,false,tag+' page overflow')
  assert.equal(g.navFits,true,tag+' navigation')
  assert.equal(g.footerFits,true,tag+' footer')
  assert.deepEqual(g.csp,[],tag+' CSP')
}

try {
  {
    const {p,ctx}=await makePage()
    await button(p,'Try demo').waitFor()
    await p.waitForFunction(()=>!document.getElementById('try-demo').disabled)
    const before=await records(p), counters=await io(p), oldPrefs=await prefs(p)
    await button(p,'Try demo').click()
    await checkDemo(p)
    for(const view of ['Library','Watchlist','Insights']) {
      await nav(p,view).click()
      await heading(p,view).waitFor()
      await checkDemo(p)
    }
    assert.equal(await p.locator('table tbody th button').count(),0)
    assert.deepEqual(await io(p),counters)
    assert.deepEqual(await prefs(p),oldPrefs)
    assert.deepEqual(await records(p),before)
    await p.reload()
    await checkDemo(p)
    assert.deepEqual(await io(p),{opens:0,writes:0})
    await button(p,'Exit demo').click()
    await button(p,'Try demo').waitFor()
    assert.deepEqual(await records(p),before)
    await ctx.close()
    done('fresh preview, all real read-only pages, reload without hydration')
  }

  {
    const {p,ctx}=await makePage()
    await load(p)
    await nav(p,'Library').click()
    await add(p,'Private synthetic title')
    await openAI(p)
    const first=await exported(p)
    const prompt=await p.getByLabel('Enrichment prompt').inputValue()
    await button(p,'Cancel').click()
    await gate(p)
    const before=await records(p), counters=await io(p), oldPrefs=await prefs(p)
    assert(before['ai-sync:pending:v1'])
    await button(p,'Try demo').click()
    await checkDemo(p)
    await nav(p,'Library').click()
    assert.equal(await p.getByText('Private synthetic title',{exact:true}).count(),0)
    await button(p,'Settings').click()
    await button(p,'Dark').click()
    await nav(p,'Watchlist').click()
    await field(p,'Include On Hold').check()
    await geometry(p,'retained demo')
    assert.deepEqual(await io(p),counters)
    assert.deepEqual(await prefs(p),oldPrefs)
    await button(p,'Exit demo').click()
    await button(p,'Try demo').and(p.locator(':focus')).waitFor()
    assert.equal(await p.locator('html').getAttribute('data-theme'),'light')
    assert.deepEqual(await records(p),before)
    await button(p,'Try demo').click()
    await p.reload()
    await checkDemo(p)
    assert.deepEqual(await io(p),{opens:0,writes:0})
    await button(p,'Exit demo').click()
    await reconnect(p)
    await heading(p,'Library').waitFor()
    await button(p,'Edit Private synthetic title').waitFor()
    assert.deepEqual(await records(p),before)
    await openAI(p)
    assert.equal(await p.getByLabel('Enrichment prompt').inputValue(),prompt)
    assert.equal(await exported(p),first)
    await ctx.close()
    done('retained active/previous copy and exact pending AI export unchanged across preview, exit and reload')
  }

  {
    const {p,ctx}=await makePage({setup:{arg:JSON.stringify(fixture),fn:raw=>{
      window.uxDisk={raw,reads:0,writes:0,opens:0}
      const handle={name:'synthetic-movies.json',
        getFile:async()=>{window.uxDisk.reads++;return new Blob([window.uxDisk.raw],{type:'application/json'})},
        queryPermission:async()=>'granted',requestPermission:async()=>'granted',
        createWritable:async()=>{let staged='';return {write:async text=>{staged=text},close:async()=>{window.uxDisk.raw=staged;window.uxDisk.writes++},abort:async()=>{}}}
      }
      Object.defineProperty(window,'showOpenFilePicker',{value:async()=>{window.uxDisk.opens++;return [handle]}})
      Object.defineProperty(window,'showSaveFilePicker',{value:async()=>handle})
    }}})
    await acknowledgeLegacy(p);await button(p,'Open existing file').click()
    await heading(p,'Open synthetic-movies.json?').waitFor()
    assert.equal(await button(p,'Try demo').count(),0)
    await button(p,'Open library').click()
    await p.getByText('Saved to file',{exact:true}).waitFor()
    await gate(p)
    const savedRecords=await records(p), disk=await p.evaluate(()=>({...window.uxDisk})), before=await io(p)
    await button(p,'Try demo').click();await checkDemo(p)
    await nav(p,'Watchlist').click();await nav(p,'Insights').click()
    assert.deepEqual(await io(p),before)
    assert.deepEqual(await p.evaluate(()=>window.uxDisk),disk)
    await button(p,'Exit demo').click()
    await acknowledgeLegacy(p);await button(p,'Open existing file').click();await button(p,'Open library').click()
    await p.getByText('Saved to file',{exact:true}).waitFor()
    assert.deepEqual(await records(p),savedRecords)
    const reopened=await p.evaluate(()=>window.uxDisk)
    assert.equal(reopened.raw,disk.raw);assert.equal(reopened.writes,disk.writes);assert.equal(reopened.opens,disk.opens+1);assert(reopened.reads>disk.reads)
    await p.evaluate(()=>{window.uxDisk.raw += ' '})
    await nav(p,'Library').click()
    await button(p,'Edit Paper Observatory').click()
    await field(dialog(p),'Title').fill('Linked synthetic edit')
    await button(dialog(p),'Save title').click()
    await dialog(p).getByRole('alert').waitFor()
    assert.equal(await field(dialog(p),'Title').inputValue(),'Linked synthetic edit')
    assert.equal(await button(p,'Try demo').count(),0)
    assert.equal(await p.locator('button.file-status').isDisabled(),true)
    assert.equal(await button(p,'Files').count(),0,'Modal keeps background Files out of the accessible tree')
    assert.equal((await active(p)).titles[0].title,'Paper Observatory')
    await ctx.close()
    done('native-handle mock preserved in retained tab; disk-unsaved state blocks demo and keeps backup')
  }

  {
    const {p,ctx}=await makePage()
    await load(p)
    await p.evaluate(()=>{
      const put=IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put=function() {
        IDBObjectStore.prototype.put=put
        throw new DOMException('Synthetic quota failure','QuotaExceededError')
      }
    })
    await button(p,'Add title').click()
    await field(dialog(p),'Title').fill('Unsaved synthetic title')
    await button(dialog(p),'Save title').click()
    await p.getByText('Unsaved changes',{exact:true}).waitFor()
    assert.equal(await button(p,'Try demo').count(),0)
    assert.equal(await p.locator('button.file-status').isDisabled(),true)
    assert.equal(await button(p,'Files').count(),0,'Modal keeps background Files out of the accessible tree')
    assert.equal(await p.evaluate(()=>{
      const e=new Event('beforeunload',{cancelable:true})
      window.dispatchEvent(e);return e.defaultPrevented
    }),true)
    assert.equal(await field(dialog(p),'Title').inputValue(),'Unsaved synthetic title')
    assert(!JSON.stringify(await active(p)).includes('Unsaved synthetic title'))
    await button(p,'Close editor').click();await button(p,'Discard changes').click()
    await reconnect(p)
    await add(p,'Unsaved synthetic title')
    assert.equal((await active(p)).titles.at(-1).title,'Unsaved synthetic title')
    await gate(p)
    assert.equal(await button(p,'Try demo').isEnabled(),true)
    await ctx.close()
    done('failed journal write retains form, blocks preview and requires explicit reconnect')
  }

  {
    const {p,ctx}=await makePage({setup:{fn:()=>{
      Object.defineProperty(window,'showOpenFilePicker',{value:()=>new Promise(resolve=>{window.finishPicker=()=>resolve([])})})
      Object.defineProperty(window,'showSaveFilePicker',{value:async()=>{throw new DOMException('cancelled','AbortError')}})
    }}})
    await acknowledgeLegacy(p);await button(p,'Open existing file').click()
    assert.equal(await button(p,'Try demo').isDisabled(),true)
    await p.evaluate(()=>window.finishPicker())
    await p.waitForFunction(()=>!document.getElementById('try-demo').disabled)
    await ctx.close()
    done('pending native picker blocks demo until settled')
  }

  {
    const {p,ctx}=await makePage()
    await load(p)
    await p.evaluate(()=>{
      const original=SubtleCrypto.prototype.digest
      SubtleCrypto.prototype.digest=function(...args){
        SubtleCrypto.prototype.digest=original
        return new Promise((resolve,reject)=>{window.finishDigest=()=>original.apply(this,args).then(resolve,reject)})
      }
    })
    await menu(p);await button(p,'AI Sync (Prompt & Merge)').click()
    await p.waitForFunction(()=>typeof window.finishDigest==='function')
    assert.equal(await button(p,'Close / Switch file').isDisabled(),true)
    await p.evaluate(()=>window.finishDigest())
    await p.getByRole('dialog',{name:'AI Sync'}).waitFor()
    await p.getByLabel('Enrichment prompt').waitFor()
    await button(p,'Cancel').click()
    await gate(p)
    const savedRecords=await records(p),before=await io(p)
    await button(p,'Try demo').click();await checkDemo(p)
    assert.deepEqual(await io(p),before)
    assert.deepEqual(await records(p),savedRecords)
    await ctx.close()
    done('in-flight AI export prevents switching/preview until ticket operation settles')
  }

  {
    const {p,ctx}=await makePage({setup:{fn:()=>{
      const set=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value){
        if(key==='filmerra:demo-preview')throw new Error('Synthetic preview storage denied')
        return set.call(this,key,value)
      }
    }}})
    await button(p,'Try demo').waitFor()
    const before=await records(p)
    await button(p,'Try demo').click()
    await p.getByRole('alert').filter({hasText:'The demo could not be started safely'}).waitFor()
    assert.deepEqual(await records(p),before)
    assert.equal(await p.locator('[data-demo-preview]').count(),0)
    await load(p)
    await ctx.close()
    done('blocked session marker leaves actual file and recovery untouched')
  }

  {
    const {p,ctx}=await makePage()
    await button(p,'Try demo').waitFor()
    await p.waitForFunction(()=>!document.getElementById('try-demo').disabled)
    const raw=await readFile('tests/fixtures/legacy-v1.json','utf8')
    await p.evaluate(raw=>new Promise((resolve,reject)=>{
      const req=indexedDB.open('filmmi',1)
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('documents','readwrite'),store=tx.objectStore('documents')
        store.put(raw,'active');store.put(raw,'previous')
        tx.oncomplete=()=>{db.close();resolve()}
        tx.onabort=()=>{db.close();reject(tx.error)}
      }
      req.onerror=()=>reject(req.error)
    }),raw)
    await p.reload();await p.getByRole('heading',{name:/Your movie and series library|Keep your previous copy/}).waitFor()
    const before=await records(p)
    assert.equal(before.active,raw);assert.equal(before.previous,raw)
    await acknowledgeLegacy(p);await button(p,'Try demo').click();await checkDemo(p)
    assert.deepEqual(await records(p),before)
    await p.reload();await checkDemo(p)
    assert.deepEqual(await io(p),{opens:0,writes:0})
    await button(p,'Exit demo').click();await p.getByRole('heading',{name:/Your movie and series library|Keep your previous copy/}).waitFor()
    assert.deepEqual(await records(p),before)
    await ctx.close()
    done('legacy v1 raw active and recovery bytes remain unchanged through preview and hydration')
  }

  {
    const {p,ctx}=await makePage()
    await load(p);await nav(p,'Library').click()
    await heading(p,'Library').waitFor()
    assert.equal(await field(p,'Rating').isVisible(),false)
    await button(p,'More filters').click()
    await field(p,'Rating').selectOption('A')
    await field(p,'Priority').selectOption('unset')
    await field(p,'Category').selectOption('Mystery')
    await field(p,'Watching experience').selectOption('Immersive')
    await button(p,'More filters (4)').click()
    assert.equal(await field(p,'Category').isVisible(),false)
    assert.equal(await p.getByText(/Active filters \(4\)/).isVisible(),true)
    assert((await p.locator('.catalog-active').textContent()).includes('Priority: Unassigned'))
    await button(p,'Edit Paper Observatory').waitFor()
    assert.equal(await p.getByRole('button',{name:/^Edit /}).count(),1)
    await field(p,'Search titles').fill('no matching synthetic titles')
    await heading(p,'No matching titles').waitFor()
    await button(p,'Clear filters').click()
    assert.equal(await field(p,'Search titles').evaluate(e=>e===document.activeElement),true)
    await button(p,'Edit Cloudline Station').waitFor()
    await button(p,'More filters').click();await p.getByRole('checkbox',{name:/Missing details/}).check()
    await button(p,'More filters (1)').click()
    assert((await p.locator('.catalog-active').textContent()).includes('Missing details'))
    await button(p,'Clear filters').click()
    await nav(p,'Watchlist').click()
    await heading(p,'Your watchlist is empty').waitFor()
    await button(p,'More filters').click()
    await field(p,'Priority').selectOption('P1')
    await button(p,'More filters (1)').click()
    assert((await p.locator('.catalog-active').textContent()).includes('Priority: P1'))
    assert.equal(await field(p,'Priority').isVisible(),false)
    await button(p,'Clear filters').click()
    assert.equal(await field(p,'Sort by').inputValue(),'priority')
    await ctx.close()
    done('all advanced filters compose and stay visible in summary, reset and Watchlist sorting unchanged')
  }

  {
    const {p,ctx}=await makePage()
    await load(p)
    await button(p,'Add title').click()
    const edit=dialog(p)
    assert.equal(await field(edit,'Release year').isVisible(),false)
    assert.equal(await field(edit,'Watch priority').isVisible(),false)
    assert.equal(await field(edit,'Notes').isVisible(),false)
    await button(edit,'Save title').click()
    await edit.getByText('Enter a title.',{exact:true}).waitFor()
    assert.equal(await field(edit,'Title').evaluate(e=>document.activeElement===e),true)
    await field(edit,'Title').fill('Synthetic series UX')
    await field(edit,'Media type').selectOption('Series')
    await field(edit,'Watch status').selectOption('Watching')
    await field(edit,'Personal rating').selectOption('A')
    await button(edit,'Add season').click()
    await field(edit,'Episodes watched').fill('2')
    await field(edit,'Episode count').fill('8')
    await edit.getByRole('button',{name:/^Details & notes/}).click()
    await field(edit,'Release year').fill('0')
    await field(edit,'Notes').fill('Preserved synthetic notes')
    await edit.getByRole('button',{name:/^Details & notes/}).click()
    await button(edit,'Save title').click()
    await edit.getByText('Enter a positive whole number.',{exact:true}).waitFor()
    assert.equal(await field(edit,'Release year').evaluate(e=>document.activeElement===e),true)
    await field(edit,'Release year').fill('2024')
    await edit.getByRole('button',{name:/^Details & notes/}).click()
    await edit.getByRole('button',{name:/^Optional AI tags/}).click()
    await field(edit,'Watch priority').selectOption('P1')
    await edit.getByRole('combobox',{name:'Category',exact:true}).fill('Mystery')
    await button(edit,'Add category').click()
    await edit.getByRole('combobox',{name:'Category',exact:true}).fill('Mystery')
    await field(edit,'Watching experience').fill('Immersive')
    await edit.getByRole('button',{name:/^Optional AI tags/}).click()
    await button(edit,'Save title').click()
    await edit.getByText('This tag is already assigned.',{exact:true}).waitFor()
    assert.equal(await edit.getByRole('combobox',{name:'Category',exact:true}).evaluate(e=>document.activeElement===e),true)
    await edit.getByRole('combobox',{name:'Category',exact:true}).fill('')
    await edit.getByRole('button',{name:/^Optional AI tags/}).click()
    await button(edit,'Save title').click();await saved(p)
    const item=(await active(p)).titles.find(x=>x.title==='Synthetic series UX')
    assert.equal(item.releaseYear,2024)
    assert.equal(item.notes,'Preserved synthetic notes')
    assert.equal(item.myRating,'A');assert.equal(item.watchPriority,'P1')
    assert.deepEqual(item.category,['Mystery']);assert.deepEqual(item.watchingExperience,['Immersive'])
    assert.deepEqual(item.seasonProgress,[{seasonNumber:1,episodesWatched:2,episodeCount:8}])
    await nav(p,'Library').click();await button(p,'Edit Synthetic series UX').click()
    await field(dialog(p),'Media type').selectOption('Movie')
    await p.getByRole('alertdialog',{name:'Change media type?'}).waitFor()
    await button(p.getByRole('alertdialog'),'Cancel').click()
    assert.equal(await field(dialog(p),'Episodes watched').inputValue(),'2')
    await field(dialog(p),'Media type').selectOption('Movie')
    await button(p.getByRole('alertdialog'),'Change media type').click()
    assert.equal(await field(dialog(p),'Episodes watched').count(),0)
    await button(dialog(p),'Save title').click();await saved(p)
    const movie=(await active(p)).titles.find(x=>x.title==='Synthetic series UX')
    assert.equal(movie.type,'Movie');assert(!('seasonProgress' in movie))
    assert.equal(movie.watchPriority,item.watchPriority);assert.equal(movie.notes,item.notes)
    await ctx.close()
    done('editor disclosures preserve optional values, reopen validation and maintain series-to-Movie confirmation')
  }

  for(const theme of ['light','dark']) for(const [width,height] of [[320,568],[390,844],[1440,900]]) {
    const {p,ctx}=await makePage({width,height,theme})
    const tag=theme+'/'+width
    await button(p,'Try demo').waitFor();await geometry(p,tag+' welcome')
    await button(p,'Try demo').click();await checkDemo(p)
    for(const view of ['Overview','Library','Watchlist','Insights']) {
      await nav(p,view).click()
      await heading(p,view).waitFor()
      await geometry(p,tag+' demo '+view)
    }
    await button(p,'Exit demo').click()
    await load(p)
    for(const view of ['Overview','Library','Watchlist','Insights']) {
      await nav(p,view).click();await heading(p,view).waitFor()
      await geometry(p,tag+' live '+view)
      if(view==='Library'||view==='Watchlist') {
        await button(p,'More filters').click()
        await geometry(p,tag+' expanded '+view)
        await button(p,'More filters').click()
      }
    }
    await button(p,'Add title').click()
    await field(dialog(p),'Media type').selectOption('Series')
    await button(dialog(p),'Add season').click()
    await dialog(p).getByRole('button',{name:/^Details & notes/}).click()
    await dialog(p).getByRole('button',{name:/^Optional AI tags/}).click()
    await geometry(p,tag+' editor')
    await p.keyboard.press('Escape')
    await p.getByRole('alertdialog',{name:'Discard changes?'}).waitFor()
    await button(p.getByRole('alertdialog'),'Discard changes').click()
    await button(p,'Add title').and(p.locator(':focus')).waitFor()
    await ctx.close()
    done('responsive '+tag)
  }
  assert.deepEqual(errors,[])
  log('[UX-COMFORT] Passed '+groups+' scenario groups; zero page/console/network/CSP errors.')
} finally {
  await browser.close()
  await server.close()
}
