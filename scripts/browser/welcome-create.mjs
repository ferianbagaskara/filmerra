import { simulateLegacyJournal } from './welcome-contract.mjs'
import { acknowledgeLegacy } from './welcome-contract.mjs'
import { buttonName } from './accessible-name.mjs'
/* global window, indexedDB, navigator, IDBObjectStore, DOMException, document */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { readFile, mkdir } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { switchTheme } from './theme.mjs'

const modern=await readFile('example-filmerra-data.json','utf8')
const legacy=(await readFile('tests/fixtures/legacy-v1.json','utf8'))+' \n'
const damaged='{"schemaVersion":1,"broken":\n'
const oldPrevious=modern+' \n'
const key='ai-sync:pending:v1'
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const base=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:env.CHROMIUM_PATH,headless:true})
const errors=[]
const b=(p,name)=>p.getByRole('button',{name:buttonName(name),exact:true})
const ready=acknowledgeLegacy
const saved=p=>p.getByText('Saved to file',{exact:true}).waitFor()
const visibleActions=async p=>{
  for(const name of ['Open existing file','Create new file','Try demo'])assert(await b(p,name).isVisible(),`${name} is discoverable`)
}
// Normal file-entry actions must fit at the existing 320×640 target.
// Reserve one text gutter so font metric changes cannot hide Create.
// Export-only legacy rescue is tested separately from this normal screen.
async function entryFits(p,label,margin=0){
 await visibleActions(p)
 await p.evaluate(()=>window.scrollTo(0,0))
 await p.evaluate(()=>new Promise(resolve=>window.requestAnimationFrame(()=>window.requestAnimationFrame(resolve))))
 const {width,height}=p.viewportSize()
 assert.equal(await p.evaluate(()=>window.scrollY),0,label+' measured at top of page')
 const boxes={}
 for(const name of ['Open existing file','Create new file']){
  const box=await b(p,name).boundingBox();boxes[name]=box
  assert(box&&box.y>=0&&box.y+box.height<=height-margin,
    `${label} ${name} visible before scrolling with ${margin}px reserve (box ${JSON.stringify(box)}, viewport ${width}×${height})`)
  if(width<=390)assert(box.height>=44,label+' preserves 44px touch target')
 }
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
 assert.equal(await b(p,'Check for previous copy').count(),0,label+' normal welcome has no recovery action')
 assert.equal(await b(p,'Resume current library').count(),0)
 return boxes
}
async function checkFontLoading(p,theme){
 await p.setViewportSize({width:320,height:640})
 if(await p.locator('html').getAttribute('data-theme')!==theme)await switchTheme(p,theme)
 // Defer the actual bundled local font requests until after measuring the
 // fallback layout. This exercises the real font-display/loading path
 // without mutating product CSS or intentionally creating network failures.
 let release,requests=0
 const fontGate=new Promise(resolve=>{release=resolve})
 const fonts=/\.woff2(?:\?.*)?$/
 const holdFont=async route=>{requests++;await fontGate;await route.continue()}
 await p.route(fonts,holdFont)
 let fallback
 try{
  await p.reload({waitUntil:'domcontentloaded'});await ready(p)
  await p.waitForFunction(()=>document.fonts.status==='loading'&&!document.fonts.check('14px "Plus Jakarta Sans Variable"','Create new file'))
  assert(requests>0,'real bundled font request is pending')
  fallback=await entryFits(p,`320/${theme} font pending`,16)
 }finally{
  release()
  await p.evaluate(async()=>{await document.fonts.ready})
  await p.unroute(fonts,holdFont)
 }
 assert(await p.evaluate(()=>document.fonts.check('14px "Plus Jakarta Sans Variable"','Create new file')&&[...document.fonts].some(f=>f.family.replaceAll('"','')==='Plus Jakarta Sans Variable'&&f.status==='loaded')),'real local font has loaded')
 const settled=await entryFits(p,`320/${theme} font settled`,16)
 log(`PASS: 320/${theme} recovery entry fits while bundled font pending and settled (Create bottom ${fallback['Create new file'].y+fallback['Create new file'].height}px → ${settled['Create new file'].y+settled['Create new file'].height}px, 640px viewport)`)
}
const db=(p,k,value,write=false)=>p.evaluate(async ({k,value,write})=>{
  const d=await new Promise((res,rej)=>{const r=indexedDB.open('filmmi',1);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})
  try{return await new Promise((res,rej)=>{const tx=d.transaction('documents',write?'readwrite':'readonly'),s=tx.objectStore('documents'),r=write?s.put(value,k):s.get(k);tx.oncomplete=()=>res(r.result??null);tx.onerror=()=>rej(tx.error)})}finally{d.close()}
},{k,value:value??null,write})
const download=async(p,name)=>{const e=p.waitForEvent('download');await b(p,name).click();return readFile(await(await e).path(),'utf8')}
const bytes=(p,name)=>p.evaluate(name=>window.__text(name),name)
const put=(p,name,raw)=>p.evaluate(({name,raw})=>window.__put(name,raw),{name,raw})
const choose=(p,name)=>p.evaluate(name=>{window.__which=name;window.__reads=0},name)
const snapshot=async p=>({active:await db(p,'active'),previous:await db(p,'previous'),ticket:await db(p,key)})
const createConfirm=async p=>{await b(p,'Create new file').click();await p.getByRole('heading',{name:'Create a new empty library?'}).waitFor()}
const createEmpty=async p=>{await createConfirm(p);await b(p,'Create empty file').click()}
const open=async p=>{await acknowledgeLegacy(p);await b(p,'Open existing file').click();await b(p,'Open library').click();await saved(p)}
const noEdit=async p=>assert(!(await b(p,'Add title').count())||await b(p,'Add title').isDisabled())
const freshDocument=(raw,prior)=>{const doc=JSON.parse(raw);assert.equal(doc.schemaVersion,2);assert.equal(doc.revision,0);assert.deepEqual(doc.titles,[]);if(prior)assert.notEqual(doc.datasetId,JSON.parse(prior).datasetId);return doc}
function observe(p){p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())})}
async function start(theme='light',width=1440){
 const ctx=await browser.newContext({serviceWorkers:'block',colorScheme:theme,viewport:{width,height:800}});ctx.setDefaultTimeout(6500)
 await ctx.addInitScript(()=>{
   window.__which='fresh.json';window.__cancel=false;window.__denied=false;window.__broken=false;window.__quota=false;window.__reads=0;window.__writes=0;window.__picks=0;window.__failAt=0;window.__holdAt=0
   window.__get=async name=>(await navigator.storage.getDirectory()).getFileHandle(name,{create:true})
   window.__text=async name=>(await(await window.__get(name)).getFile()).text()
   window.__put=async(name,raw)=>{const w=await(await window.__get(name)).createWritable();await w.write(raw);await w.close()}
   const original=IDBObjectStore.prototype.put
   IDBObjectStore.prototype.put=function(...args){if(window.__quota&&this.name==='documents'&&args[1]==='active')throw new DOMException('Synthetic journal quota','QuotaExceededError');return original.apply(this,args)}
   const hold=()=>new Promise(resolve=>{window.__continue=resolve})
   const handle=async()=>{
     const name=window.__which,h=await window.__get(name)
     return {name,queryPermission:async()=>window.__denied?'denied':'granted',requestPermission:async()=>window.__denied?'denied':'granted',
       getFile:async()=>{const read=++window.__reads;if(read===window.__holdAt)await hold();if(read===window.__failAt)throw new DOMException('Synthetic readback fault','NotReadableError');return h.getFile()},
       createWritable:async options=>{
         if(window.__broken)throw new DOMException('Synthetic write failure','NotAllowedError')
         if(window.__holdAt===-1)await hold()
         const w=await h.createWritable(options)
         return {write:async raw=>{window.__writes++;await w.write(raw)},close:()=>w.close(),abort:()=>w.abort()}
       }}
   }
   window.showOpenFilePicker=async()=>[await handle()]
   window.showSaveFilePicker=async()=>{window.__picks++;if(window.__cancel)throw new DOMException('Cancelled picker','AbortError');return handle()}
 })
 const p=await ctx.newPage();observe(p);await p.goto(base);await ready(p);return [ctx,p]
}
async function retained(prior=legacy){
  const [ctx,p]=await start()
  await put(p,'original.json',prior);await db(p,'active',prior,true);await db(p,'previous',oldPrevious,true);await p.reload();await ready(p)
  await visibleActions(p);assert(await b(p,'Create new file').isEnabled())
  return [ctx,p]
}
try{
 await mkdir('.local',{recursive:true})
 // Actual supported Chromium advertises the APIs without any app-side mock.
 // Do not invoke an OS picker; the writable-file cases below use real OPFS.
 {
   const p=await browser.newPage({viewport:{width:390,height:844}});observe(p);await p.goto(base);await ready(p)
   assert(await p.evaluate(()=>typeof window.showOpenFilePicker==='function'&&typeof window.showSaveFilePicker==='function'))
   await visibleActions(p);assert(await b(p,'Create new file').isEnabled());await p.close()
 }
 // Opening a valid file from a damaged recovery must preserve the damaged
 // download state if confirmation fails before replacing the emergency copy.
 // A failure *after* that atomic replacement instead exposes the new valid
 // recovery and retains the exact damaged bytes in the previous slot.
 for(const fault of ['permission','external','quota','post-replace']){
  const [ctx,p]=await retained(damaged);await db(p,key,'synthetic previous export ticket',true);const prior=await snapshot(p)
  await put(p,'fresh.json',modern);await choose(p,'fresh.json');await acknowledgeLegacy(p);await b(p,'Open existing file').click()
  await p.getByRole('heading',{name:'Open fresh.json?'}).waitFor()
  if(fault==='permission')await p.evaluate(()=>{window.__denied=true})
  if(fault==='external')await put(p,'fresh.json',modern+' \n')
  if(fault==='quota')await p.evaluate(()=>{window.__quota=true})
  if(fault==='post-replace')await p.evaluate(()=>{window.__failAt=3})
  await b(p,'Open library').click();await p.getByText(/Cancel and reopen/).waitFor();await noEdit(p)
  assert.equal(await p.getByText('Saved to file',{exact:true}).count(),0)
  await b(p,'Cancel').click()
  if(fault==='post-replace'){
   await p.getByRole('heading',{name:/Your movie and series library|Keep your previous copy/}).waitFor()
   assert.equal(await download(p,'Download recovery JSON'),modern)
   assert.deepEqual(await snapshot(p),{active:modern,previous:damaged,ticket:null})
  }else{
   await p.getByRole('heading',{name:'Keep your previous copy'}).waitFor()
   assert.equal(await download(p,'Download original'),damaged)
   assert.deepEqual(await snapshot(p),prior)
  }
  assert.equal(await bytes(p,'original.json'),damaged);assert.equal(await bytes(p,'fresh.json'),fault==='external'?modern+' \n':modern)
  assert.equal(await p.evaluate(()=>window.__writes),0)
  await p.evaluate(()=>{window.__denied=false;window.__quota=false;window.__failAt=0});await choose(p,'fresh.json');await open(p)
  assert.deepEqual(await snapshot(p),{active:fault==='external'?modern+' \n':modern,previous:damaged,ticket:null})
  assert.equal(await p.evaluate(()=>window.__writes),0);await ctx.close()
 }
 log('PASS: damaged candidate confirmation failure preserves exact Download original before replacement; post-replacement failure exposes valid recovery, then explicit reconnect succeeds.')
 // Fresh first launch: abort/no overwrite, then create a verified empty file.
 {
  const [ctx,p]=await start();await visibleActions(p)
  await p.evaluate(()=>{window.__cancel=true});await b(p,'Create new file').click();await b(p,'Create new file').isEnabled()
  await p.waitForFunction(()=>window.__picks===1);await b(p,'Create new file').and(p.locator(':focus')).waitFor();assert.equal(await db(p,'active'),null);assert.equal(await p.evaluate(()=>window.__writes),0)
  await p.evaluate(()=>{window.__cancel=false});await put(p,'fresh.json',' \n');await b(p,'Create new file').click()
  await p.getByText(/Choose a new empty file/).waitFor();assert.equal(await bytes(p,'fresh.json'),' \n');assert.equal(await db(p,'active'),null)
  await put(p,'fresh.json','');await b(p,'Create new file').evaluate(button=>{button.click();button.click()});await saved(p)
  assert.equal(await p.evaluate(()=>window.__picks),3);assert.equal(await p.evaluate(()=>window.__writes),1)
  const made=await bytes(p,'fresh.json');freshDocument(made,modern);assert.equal(await db(p,'active'),made);assert.equal(await db(p,'previous'),null)
  assert(await b(p,'Add title').isEnabled());await p.reload();await ready(p);await visibleActions(p);await noEdit(p)
  await open(p);assert.equal(await bytes(p,'fresh.json'),made);assert.equal(await db(p,'active'),made);await ctx.close()
 }
 // Existing legacy recovery: visible creation, actual AI ticket, confirm/cancel
 // and native cancellation preserve every slot and original file. Distinguish
 // Export/reopen from create-new empty dataset.
 {
  const [ctx,p]=await retained();await choose(p,'original.json');await open(p)
  await b(p,'Files').click();await b(p,'AI Sync (Prompt & Merge)').click();await p.getByRole('dialog').waitFor()
  await download(p,'Download enrichment JSON');await p.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click()
  const ticket=await db(p,key);assert.ok(ticket);await p.reload();await ready(p)
  const prior=await snapshot(p);assert.deepEqual(prior,{active:legacy,previous:oldPrevious,ticket})
  await visibleActions(p);assert.equal(await b(p,'Save recovery to new file').count(),0)
  for(const theme of ['light','dark'])await checkFontLoading(p,theme)
  assert.deepEqual(await snapshot(p),prior)
  for(const width of [1440,768,390,320])for(const theme of ['light','dark']){
    await p.setViewportSize({width,height:640});if(await p.locator('html').getAttribute('data-theme')!==theme)await switchTheme(p,theme)
    await p.evaluate(async()=>{await document.fonts.ready})
    await entryFits(p,`${width}/${theme}`,width===320?16:0)
    await p.screenshot({path:`.local/welcome-create-${width}-${theme}.png`})
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
    await createConfirm(p);assert(await b(p,'Create empty file').isEnabled());assert(await b(p,'Download recovery JSON').isEnabled());assert.equal(await p.getByText(/Your recovery may contain changes not saved/).count(),0)
    assert(await p.getByRole('heading',{name:'Create a new empty library?'}).evaluate(h=>h===document.activeElement))
    await b(p,'Create empty file').scrollIntoViewIfNeeded();await p.screenshot({path:`.local/welcome-create-confirm-${width}-${theme}.png`})
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
    await b(p,'Cancel').click();await b(p,'Create new file').and(p.locator(':focus')).waitFor()
  }
  await createConfirm(p);assert.equal(await download(p,'Download recovery JSON'),legacy);await b(p,'Cancel').click()
  assert.equal(await p.evaluate(()=>window.__picks),0);assert.deepEqual(await snapshot(p),prior)
  await p.evaluate(()=>{window.__cancel=true});await createEmpty(p);await b(p,'Create new file').and(p.locator(':focus')).waitFor()
  assert.equal(await p.evaluate(()=>window.__picks),1);assert.deepEqual(await snapshot(p),prior);assert.equal(await bytes(p,'original.json'),legacy)
  await p.evaluate(()=>{window.__cancel=false});await choose(p,'original.json');await createEmpty(p);await p.getByText(/Choose a new empty file/).waitFor()
  assert.equal(await bytes(p,'original.json'),legacy);assert.equal(await p.evaluate(()=>window.__writes),0);assert.deepEqual(await snapshot(p),prior)
  await put(p,'fresh.json',' \n');await choose(p,'fresh.json');await createEmpty(p);await p.getByText(/Choose a new empty file/).waitFor()
  assert.equal(await bytes(p,'fresh.json'),' \n');assert.deepEqual(await snapshot(p),prior)
  // Explicit raw export followed by file reopen keeps legacy bytes and pending export.
  await simulateLegacyJournal(p);const exported=await download(p,'Download recovery JSON');assert.equal(exported,legacy)
  await put(p,'recovery-copy.json',exported);await choose(p,'recovery-copy.json');await open(p)
  assert.equal(await bytes(p,'recovery-copy.json'),legacy);assert.deepEqual(await snapshot(p),prior)
  await p.reload();await ready(p);await put(p,'fresh.json','');await choose(p,'fresh.json');await createEmpty(p);await saved(p)
  const made=await bytes(p,'fresh.json');freshDocument(made,legacy);assert.deepEqual(await snapshot(p),{active:made,previous:legacy,ticket:null})
  assert.equal(await bytes(p,'original.json'),legacy);assert.equal(await bytes(p,'recovery-copy.json'),legacy)
  await p.reload();await ready(p);await visibleActions(p);await simulateLegacyJournal(p);await b(p,'Check for previous copy').click();assert.equal(await download(p,'Download previous recovery JSON'),legacy);await b(p,'Cancel').click()
  await choose(p,'fresh.json');await open(p);assert.equal(await db(p,'active'),made);assert.equal(await bytes(p,'fresh.json'),made)
  // The old actual file remains independently reopenable.
  await b(p,'Files').click();await b(p,'Close / Switch file').click();await choose(p,'original.json');await open(p)
  assert.equal(await db(p,'active'),legacy);assert.equal(await bytes(p,'original.json'),legacy);await ctx.close()
 }
 // A linked session can create a separate library through the switch screen.
 {
  const [ctx,p]=await retained(modern);await choose(p,'original.json');await open(p)
  await b(p,'Files').click();await b(p,'Close / Switch file').click();await visibleActions(p)
  await createConfirm(p);await p.getByText(/download recovery JSON and open that file/).waitFor();await b(p,'Cancel').click()
  const beforeCancel=await snapshot(p);await p.evaluate(()=>{window.__cancel=true});await createEmpty(p)
  await b(p,'Create new file').and(p.locator(':focus')).waitFor();assert.equal(await b(p,'Resume current library').count(),0);assert.deepEqual(await snapshot(p),beforeCancel)
  await p.evaluate(()=>{window.__cancel=false});await acknowledgeLegacy(p);await b(p,'Open existing file').click();await b(p,'Open library').click();await saved(p)
  await b(p,'Files').click();await b(p,'Close / Switch file').click();await choose(p,'fresh.json');await createEmpty(p);await saved(p)
  assert.equal(await p.getByRole('heading',{name:'Your movie and series library'}).count(),0);assert(await b(p,'Add title').isEnabled())
  freshDocument(await bytes(p,'fresh.json'),modern);assert.equal(await bytes(p,'original.json'),modern);assert.equal(await db(p,'previous'),modern);await ctx.close()
 }
 // Damaged raw recovery is explicitly downloadable and retained byte-for-byte
 // rather than parsed, normalized or silently discarded by fresh creation.
 {
  const [ctx,p]=await retained(damaged);assert.equal(await db(p,'active'),damaged)
  await createConfirm(p);assert.equal(await download(p,'Download original'),damaged);await b(p,'Cancel').click();assert.equal(await db(p,'active'),damaged)
  await createEmpty(p);await saved(p);assert(await b(p,'Add title').isEnabled());const made=await bytes(p,'fresh.json');freshDocument(made)
  assert.deepEqual(await snapshot(p),{active:made,previous:damaged,ticket:null});assert.equal(await bytes(p,'original.json'),damaged);await ctx.close()
 }
 // Native permission, write failure, readback failure, quota and post-CAS
 // verification failure cannot report a connected/saved file prematurely.
 for(const fault of ['permission','write','readback','quota','post-replace','damaged-post-replace']){
  const priorRaw=fault==='damaged-post-replace'?damaged:modern
  const [ctx,p]=await retained(priorRaw);await db(p,key,'synthetic prior export identity',true);const prior=await snapshot(p)
  await p.evaluate(fault=>{
    if(fault==='permission')window.__denied=true
    if(fault==='write')window.__broken=true
    if(fault==='readback')window.__failAt=5
    if(fault==='quota')window.__quota=true
    if(fault==='post-replace'||fault==='damaged-post-replace')window.__failAt=7
  },fault)
  await createEmpty(p);await p.getByText(/Could not complete a verified file connection/).waitFor();await noEdit(p)
  assert.equal(await p.getByText('Saved to file',{exact:true}).count(),0);assert.equal(await bytes(p,'original.json'),priorRaw)
  const target=await bytes(p,'fresh.json')
  if(fault==='permission'||fault==='write')assert.equal(target,'')
  else freshDocument(target,modern)
  if(fault==='post-replace'||fault==='damaged-post-replace'){assert.deepEqual(await snapshot(p),{active:target,previous:priorRaw,ticket:null});await p.getByRole('heading',{name:/Your movie and series library|Keep your previous copy/}).waitFor()}
  else assert.deepEqual(await snapshot(p),prior)
  await ctx.close()
 }
 // Actual shared IndexedDB race during new-file staging and after disk write:
 // exact CAS must never replace the newer active copy in the other tab.
 for(const holdAt of [-1,6]){
  const [ctx,p]=await retained(modern);await db(p,key,'prior export',true);const newer=JSON.stringify({...JSON.parse(modern),revision:JSON.parse(modern).revision+1})
  await p.evaluate(holdAt=>{window.__holdAt=holdAt},holdAt);await createEmpty(p);await p.waitForFunction(()=>typeof window.__continue==='function')
  const other=await ctx.newPage();observe(other);await other.goto(base);await ready(other);await db(other,'active',newer,true)
  await p.evaluate(()=>window.__continue());await p.getByText(/recovery copy changed or could not be verified/i).waitFor();await noEdit(p)
  assert.equal(await db(other,'active'),newer);assert.equal(await db(p,'previous'),oldPrevious);assert.equal(await db(p,key),'prior export')
  assert.equal(await bytes(p,'original.json'),modern);assert.equal(await p.getByText('Saved to file',{exact:true}).count(),0)
  if(holdAt===-1){assert.equal(await bytes(p,'fresh.json'),'');assert.equal(await p.evaluate(()=>window.__writes),0)}
  else freshDocument(await bytes(p,'fresh.json'),modern)
  await ctx.close()
 }
 // Unsupported or partial File System Access support: honest disabled controls,
 // no hidden editable browser copy; demo remains available.
 for(const missing of ['both','open','save']){
   const p=await browser.newPage({viewport:{width:320,height:568},colorScheme:'dark'});observe(p)
   await p.addInitScript(missing=>{if(missing!=='save')window.showOpenFilePicker=undefined;if(missing!=='open')window.showSaveFilePicker=undefined},missing)
   await p.goto(base);await ready(p);await visibleActions(p)
   for(const name of ['Open existing file','Create new file']){assert(await b(p,name).isDisabled());assert.equal(await b(p,name).getAttribute('aria-describedby'),'file-access-help')}
   await p.getByText(/This browser cannot save directly/).waitFor();assert.equal(await p.locator('input[type=file]').count(),0)
   if(missing==='both'){
     await db(p,'active',legacy,true);await p.reload();await ready(p);await visibleActions(p)
     assert(await b(p,'Create new file').isDisabled());await simulateLegacyJournal(p);assert.equal(await download(p,'Download recovery JSON'),legacy);await acknowledgeLegacy(p)
   }
   await b(p,'Try demo').click();await p.getByRole('heading',{name:'Read-only demo'}).waitFor();await noEdit(p)
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));await p.close()
 }
 assert.deepEqual(errors,[])
 log('PASS: native capability, disabled unsupported/partial picker, 8 responsive themes, true empty creation, explicit confirmation/cancel, legacy exact export/reopen, damaged raw, linked switch, nonempty protection, permission/write/readback/quota/post-CAS failures, cross-tab stale write/activation and reload/reconnect.')
}finally{await browser.close();await server.httpServer.close()}
