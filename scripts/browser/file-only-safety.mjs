import { buttonName } from './accessible-name.mjs'
/* global window, indexedDB, navigator, DOMException */
import { log } from "node:console"
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
const legacy=(await readFile('tests/fixtures/legacy-v1.json','utf8'))+' \n'
const modern=await readFile('example-filmerra-data.json','utf8')
const second=JSON.stringify({...JSON.parse(modern),datasetId:'00000000-0000-4000-8000-000000003333'})
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const browser=await chromium.launch({executablePath:env.CHROMIUM_PATH,headless:true})
const b=(p,n)=>p.getByRole('button',{name:buttonName(n),exact:true})
const db=async(p,k,v,write=false)=>p.evaluate(async ([k,v,write])=>{
  const conn=await new Promise((rs,rj)=>{const q=indexedDB.open('filmmi',1);q.onsuccess=()=>rs(q.result);q.onerror=()=>rj(q.error)})
  try{return await new Promise((rs,rj)=>{const tx=conn.transaction('documents',write?'readwrite':'readonly'),s=tx.objectStore('documents'),q=write?s.put(v,k):s.get(k);tx.oncomplete=()=>rs(q.result??null);tx.onerror=()=>rj(tx.error)})}finally{conn.close()}
},[k,v??null,write])
const downloaded=async(p,name)=>{const event=p.waitForEvent('download');await b(p,name).click();return readFile(await(await event).path(),'utf8')}
async function start(){
 const ctx=await browser.newContext({serviceWorkers:'block'});ctx.setDefaultTimeout(4500)
 await ctx.addInitScript(()=>{window.__which='a.json';window.__failAt=0;window.__denied=false;window.__broken=false;window.__reads=0
 window.__get=async(name)=>{const dir=await navigator.storage.getDirectory();return await dir.getFileHandle(name,{create:true})}
 window.__text=async(name)=>(await(await(await window.__get(name)).getFile()).text())
 window.__put=async(name,raw)=>{const w=await(await window.__get(name)).createWritable();await w.write(raw);await w.close()}
 const handle=async()=>{const name=window.__which,h=await window.__get(name);return {
 name,queryPermission:async()=>window.__denied?'denied':h.queryPermission({mode:'readwrite'}),
 requestPermission:async()=>window.__denied?'denied':h.requestPermission({mode:'readwrite'}),
 getFile:async()=>{if(++window.__reads===window.__failAt)throw new DOMException('Single verification read failed','NotReadableError');return h.getFile()},
 createWritable:async(o)=>{if(window.__broken)throw new DOMException('Simulated save failure','NotAllowedError');return h.createWritable(o)}
 }}
 window.showOpenFilePicker=async()=>[await handle()];window.showSaveFilePicker=handle})
 const p=await ctx.newPage();await p.goto(server.resolvedUrls.local[0]);await b(p,'Open existing file').waitFor();return [ctx,p]
}
const open=async p=>{await b(p,'Open existing file').click();await b(p,'Open library').click()}
const menu=async p=>{await b(p,'Files').click()}
try{
 const [ctx,p]=await start();await db(p,'active',legacy,true);await p.reload()
 assert.equal(await downloaded(p,'Download recovery JSON'),legacy)
 await p.evaluate(async()=>window.__put('a.json',' \n'));await b(p,'Save recovery to new file').click()
 await p.getByText(/Choose a new empty file/).waitFor()
 assert.equal(await p.evaluate(()=>window.__text('a.json')),' \n')
 await p.evaluate(async()=>window.__put('a.json',''));await b(p,'Save recovery to new file').click();await b(p,'Add title').waitFor()
 assert.equal(await p.evaluate(()=>window.__text('a.json')),legacy);assert.equal(await db(p,'active'),legacy)
 await menu(p);await b(p,'AI Sync (Prompt & Merge)').click();const exp=await downloaded(p,'Download enrichment JSON')
 const metadata=await db(p,'ai-sync:pending:v1');assert.ok(metadata)
 await p.reload();await open(p);await menu(p);await b(p,'AI Sync (Prompt & Merge)').click();assert.equal(await downloaded(p,'Download enrichment JSON'),exp)
 assert.equal(await db(p,'active'),legacy);assert.equal(await db(p,'ai-sync:pending:v1'),metadata)
 await b(p,'Cancel').click()
 if(!await b(p,'Close / Switch file').isVisible())await menu(p);await b(p,'Close / Switch file').click()
 await p.evaluate(async second=>{await window.__put('b.json',second);window.__which='b.json';window.__reads=0;window.__failAt=3},second)
 await open(p);await p.getByRole('alert').first().waitFor();assert.equal(await db(p,'active'),second);assert.equal(await db(p,'previous'),legacy)
 if(await b(p,'Cancel').isVisible())await b(p,'Cancel').click()
 assert.equal(await b(p,'Add title').count(),0);const resume=b(p,'Resume current library');assert(!await resume.count()||await resume.isDisabled())
 assert.equal(await p.evaluate(()=>window.__text('a.json')),legacy);assert.equal(await p.evaluate(()=>window.__text('b.json')),second)
 await ctx.close()
 for(const fault of ['denied','broken']){
  const [ctx,p]=await start();await p.evaluate(raw=>window.__put('a.json',raw),modern);await open(p);await b(p,'Add title').click()
  const dialog=p.getByRole('dialog');await dialog.getByLabel('Title',{exact:true}).fill('Entered before '+fault)
  await p.evaluate(fault=>{window['__'+fault]=true},fault);await dialog.getByRole('button',{name:'Save title',exact:true}).click()
  await p.getByRole('alert').first().waitFor();const stored=await db(p,'active')
  assert.equal(await p.evaluate(()=>window.__text('a.json')),modern)
  if(fault==='denied'){assert.equal(stored,modern);assert.equal(await dialog.getByLabel('Title',{exact:true}).inputValue(),'Entered before denied')}
  else assert.match(stored,/Entered before broken/)
  assert(!await b(p,'Add title').count()||await b(p,'Add title').isDisabled());await ctx.close()
 }
 // Portable JSON, not browser state, carries edits into an isolated device profile.
 {
  const [a,p]=await start();await p.evaluate(raw=>window.__put('a.json',raw),modern);await open(p)
  await b(p,'Add title').click();await p.getByRole('dialog').getByLabel('Title',{exact:true}).fill('Portable device title')
  await b(p,'Save title').click();await p.getByText('Saved to file',{exact:true}).waitFor()
  const bytes=await p.evaluate(()=>window.__text('a.json'));await a.close()
  const [other,q]=await start();assert.equal(await db(q,'active'),null)
  assert.equal(await b(q,'Add title').count(),0)
  await q.evaluate(raw=>window.__put('a.json',raw),bytes);await open(q);await b(q,'Library').click()
  await b(q,'Edit Portable device title').waitFor();assert.equal(await db(q,'active'),bytes);await other.close()
 }
 // AI cannot report success when only its emergency journal committed.
 {
  const [ctx,p]=await start();await p.evaluate(raw=>window.__put('a.json',raw),modern);await open(p)
  await menu(p);await b(p,'AI Sync (Prompt & Merge)').click()
  const snap=JSON.parse(await downloaded(p,'Download enrichment JSON'))
  const {contractVersion,datasetId,exportId,baseRevision}=snap
  await b(p,'Continue to import').click()
  await p.getByLabel('Paste response JSON').fill(JSON.stringify({contractVersion,datasetId,exportId,baseRevision,fills:[{id:snap.titles[0].id,watchPriority:'P1'}]}))
  await b(p,'Review pasted JSON').click();await p.getByRole('checkbox',{name:'Paper Observatory · Watch priority',exact:true}).check()
  await p.evaluate(()=>{window.__broken=true});await b(p,'Apply approved fills (1)').click()
  await p.getByRole('dialog').getByRole('alert').getByText(/not save approved fills/).waitFor()
  assert.equal(await p.evaluate(()=>window.__text('a.json')),modern)
  assert.equal(JSON.parse(await db(p,'active')).titles[0].watchPriority,'P1')
  assert.equal(await p.getByText(/1 approved fill saved/).count(),0)
  assert(await b(p,'Create fresh export').isDisabled())
  await b(p,'Close').click();assert(await b(p,'Add title').isDisabled())
  await b(p,'Retry file save').click();await p.getByText('Unsaved changes',{exact:true}).waitFor();assert.equal(await p.getByText('Saved to file',{exact:true}).count(),0)
  await p.evaluate(()=>{window.__broken=false});await b(p,'Retry file save').click()
  await p.getByText('Saved to file',{exact:true}).waitFor()
  assert.equal(JSON.parse(await p.evaluate(()=>window.__text('a.json'))).titles[0].watchPriority,'P1')
  await ctx.close()
 }
 log('PASS: original legacy bytes/download/new-file, nonempty refusal, pending ticket on identical reconnect, post-commit verification failure with previous file detached, denied permission, failed write preservation, portable file transfer and AI file-failure/retry honesty.')
} finally{await browser.close();await server.httpServer.close()}
