import { URL } from 'node:url'
import { acknowledgeLegacy } from './welcome-contract.mjs'
import { buttonName } from './accessible-name.mjs'
/* global window, indexedDB */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { readFile } from 'node:fs/promises'
import { browserType, engineName, launchOptions } from './engine.mjs'
import { preview } from 'vite'
import { syntheticDisk } from './synthetic-disk.mjs'

const fixture=JSON.parse(await readFile('example-filmerra-data.json','utf8'))
const [movie,series]=fixture.titles
// Realistic rich records: archived legacy fields, custom tags, Unicode notes,
// known/unknown season totals, independent rating/priority and optional settings.
movie.legacy={runtimeMinutes:102,completedOn:'2025-12-30'}
series.legacy={seasonRuntimes:[{seasonNumber:1,typicalEpisodeMinutes:42}]}
series.notes='Synthetic viewing notes · 日本語, café, newline\nKeep exactly.'
movie.category.push('Experimental Cinema');fixture.vocabularies.categories.push('Experimental Cinema')
const original=JSON.stringify(fixture,null,2)+' \n'
const disk=await syntheticDisk();await disk.put('shared.json',original)
const browser=await browserType.launch(launchOptions)
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const base=server.resolvedUrls.local[0],errors=[]
const b=(p,n)=>p.getByRole('button',{name:buttonName(n),exact:true})
const db=(p,key)=>p.evaluate(key=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('filmmi',1);req.onerror=()=>reject(req.error);req.onsuccess=()=>{
    const conn=req.result,tx=conn.transaction('documents','readonly'),get=tx.objectStore('documents').get(key)
    tx.oncomplete=()=>{conn.close();resolve(get.result??null)};tx.onabort=()=>{conn.close();reject(tx.error)}
  }
}),key)
const snapshot=async p=>({active:await db(p,'active'),previous:await db(p,'previous'),ticket:await db(p,'ai-sync:pending:v1')})
const download=async(p,name)=>{const wait=p.waitForEvent('download');await b(p,name).click();return readFile(await(await wait).path(),'utf8')}
const saved=p=>p.getByText('Saved to file',{exact:true}).waitFor()
const open=async p=>{await acknowledgeLegacy(p);await b(p,'Open existing file').click();await b(p,'Open library').click();await saved(p)}
const nav=(p,name)=>p.getByRole('navigation',{name:'Main'}).getByRole('button',{name:buttonName(name),exact:true}).click()
const menu=async p=>{if(await b(p,'Files').getAttribute('aria-expanded')!=='true')await b(p,'Files').click()}
const ai=async p=>{await menu(p);await b(p,'AI Sync (Prompt & Merge)').click();await p.getByRole('dialog',{name:'AI Sync'}).waitFor()}
const exportAI=async p=>JSON.parse(await download(p,'Download enrichment JSON'))
const response=(payload,priority='P1')=>{
 const {contractVersion,datasetId,exportId,baseRevision}=payload
 return JSON.stringify({contractVersion,datasetId,exportId,baseRevision,fills:[{id:movie.id,watchPriority:priority}]})
}
const review=async(p,raw)=>{await b(p,'Continue to import').click();await p.getByLabel('Paste response JSON').fill(raw);await b(p,'Review pasted JSON').click()}
const reopenRecovery=async p=>{
 p.once('dialog',d=>d.accept());await b(p,'Reopen recovery').click()
 await p.getByRole('heading',{name:/Your movie and series library|Keep your previous copy/}).waitFor()
 assert.equal(await b(p,'Add title').count(),0)
}
function observe(p){p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())})}
async function start(file,width,colorScheme){
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width,height:844},colorScheme})
 context.setDefaultTimeout(8000);await disk.install(context,file)
 const p=await context.newPage();observe(p);await p.goto(base);await b(p,'Open existing file').waitFor()
 assert.deepEqual(await snapshot(p),{active:null,previous:null,ticket:null},'A new profile must not inherit another browser recovery or AI ticket')
 await open(p);return [context,p]
}
try{
 assert(new URL(base).pathname === '/')
 const [a,p]=await start('shared.json',1440,'light')
 const [bctx,q]=await start('shared.json',390,'dark')
 assert.equal(await db(p,'active'),original);assert.equal(await db(q,'active'),original);assert.equal(disk.writes('shared.json'),0)
 // Share a file, not a pending AI session: the two local tickets must differ.
 await ai(p);const exportA=await exportAI(p);const ticketA=await db(p,'ai-sync:pending:v1');assert.ok(ticketA);await b(p,'Cancel').click()
 assert.equal(await db(q,'ai-sync:pending:v1'),null)
 await ai(q);const exportB=await exportAI(q);const ticketB=await db(q,'ai-sync:pending:v1');assert.ok(ticketB)
 assert.equal(exportB.datasetId,exportA.datasetId);assert.equal(exportB.baseRevision,exportA.baseRevision);assert.notEqual(exportB.exportId,exportA.exportId)
 await review(q,response(exportA));await q.getByRole('dialog').getByRole('alert').getByText(/different export/).waitFor()
 assert(await b(q,'Apply approved fills (0)').isDisabled());await b(q,'Cancel').click();assert.equal(await disk.read('shared.json'),original)
 // A saves; B's independent journal is still old. After the actual file bytes
 // are visible, no stale device can silently overwrite the newer revision.
 await nav(p,'Library');await p.getByRole('combobox',{name:`Status for ${series.title}`,exact:true}).selectOption('On Hold');await p.getByRole('status').filter({hasText:`Status for ${series.title} saved to file.`}).waitFor();await saved(p)
 const aRaw=await disk.read('shared.json'),aDoc=JSON.parse(aRaw)
 assert.deepEqual(aDoc,{...fixture,revision:fixture.revision+1,updatedAt:aDoc.updatedAt,titles:[movie,{...series,watchStatus:'On Hold',updatedAt:aDoc.updatedAt}]})
 assert.deepEqual(JSON.parse(await db(p,'active')),aDoc);assert.equal(await db(p,'ai-sync:pending:v1'),null);assert.equal(disk.writes('shared.json'),1)
 await nav(q,'Library');await q.getByRole('combobox',{name:`Rating for ${movie.title}`,exact:true}).selectOption('D')
 await q.getByRole('alert').filter({hasText:/requested D.*File save was not confirmed/}).waitFor()
 assert.equal(await disk.read('shared.json'),aRaw);assert.equal(disk.writes('shared.json'),1)
 assert.deepEqual(await snapshot(q),{active:original,previous:null,ticket:ticketB})
 assert(await b(q,'Add title').isDisabled());assert.equal(await download(q,'Download recovery JSON'),original)
 // Explicit reconnect, not retrying stale disk bytes. B reviews the current
 // file, retains prior original bytes, and starts a valid fresh enrichment.
 await reopenRecovery(q);await open(q)
 assert.deepEqual(await snapshot(q),{active:aRaw,previous:original,ticket:null});assert.equal(disk.writes('shared.json'),1)
 await ai(q);const latestExport=await exportAI(q);assert.equal(latestExport.baseRevision,aDoc.revision)
 await review(q,response(latestExport));await q.getByRole('checkbox',{name:`${movie.title} · Watch priority`,exact:true}).check()
 await b(q,'Apply approved fills (1)').click();await q.getByText('1 approved fill saved to the linked JSON file.',{exact:true}).waitFor();await saved(q)
 const bRaw=await disk.read('shared.json'),bDoc=JSON.parse(bRaw)
 assert.deepEqual(bDoc,{...aDoc,revision:aDoc.revision+1,updatedAt:bDoc.updatedAt,titles:[{...movie,watchPriority:'P1',updatedAt:bDoc.updatedAt},aDoc.titles[1]]})
 assert.deepEqual(JSON.parse(await db(q,'active')),bDoc);assert.equal(await db(q,'ai-sync:pending:v1'),null);assert.equal(disk.writes('shared.json'),2)
 // Reconnect A to B's latest file. Simulate bytes from an external editor or
 // synchronized folder, same revision but different hidden note and raw shape.
 await menu(p);await b(p,'Close / Switch file').click();await open(p)
 assert.equal(await db(p,'active'),bRaw)
 const external={...bDoc,titles:[bDoc.titles[0],{...bDoc.titles[1],notes:'External synthetic same-revision change\nPreserve exactly.'}]}
 const externalRaw=JSON.stringify(external,null,2)+' \n';await disk.put('shared.json',externalRaw)
 await nav(p,'Library');await p.getByRole('combobox',{name:`Rating for ${movie.title}`,exact:true}).selectOption('C')
 await p.getByRole('alert').filter({hasText:/requested C.*File save was not confirmed/}).waitFor()
 assert.equal(await disk.read('shared.json'),externalRaw);assert.equal(disk.writes('shared.json'),2)
 assert.equal(await db(p,'active'),bRaw);assert.equal(await download(p,'Download recovery JSON'),bRaw)
 await reopenRecovery(p);await acknowledgeLegacy(p);await b(p,'Open existing file').click();await p.getByText('Different content at the same revision.').waitFor()
 const beforeCancel=await snapshot(p);await b(p,'Cancel').click();assert.deepEqual(await snapshot(p),beforeCancel)
 await open(p);assert.equal(await db(p,'active'),externalRaw);assert.equal(await db(p,'previous'),bRaw)
 await menu(p);const transfer=await download(p,'Download backup JSON');assert.equal(transfer,externalRaw)
 // Transfer a real downloaded backup to a distinct filename and clean profile.
 // Further editing affects only that file, not the original shared path.
 await disk.put('transferred.json',transfer)
 const [c,r]=await start('transferred.json',1024,'light');assert.equal(await db(r,'active'),externalRaw)
 await nav(r,'Library');await r.getByRole('combobox',{name:`Rating for ${series.title}`,exact:true}).selectOption('B');await r.getByRole('status').filter({hasText:`Rating for ${series.title} saved to file.`}).waitFor();await saved(r)
 const copied=await disk.read('transferred.json'),copiedDoc=JSON.parse(copied)
 assert.deepEqual(copiedDoc,{...external,revision:external.revision+1,updatedAt:copiedDoc.updatedAt,titles:[external.titles[0],{...external.titles[1],myRating:'B',updatedAt:copiedDoc.updatedAt}]})
 assert.equal(await disk.read('shared.json'),externalRaw);assert.equal(disk.writes('transferred.json'),1)
 // Mutated documents are compact in the emergency journal and pretty-printed on disk.
 // The backup is the corresponding full canonical document, not necessarily equal whitespace.
 const copiedJournal=await db(r,'active');assert.deepEqual(JSON.parse(copiedJournal),copiedDoc)
 await menu(r);const copiedBackup=await download(r,'Download backup JSON');assert.equal(copiedBackup,copiedJournal);assert.deepEqual(JSON.parse(copiedBackup),copiedDoc)
 await r.reload();await r.getByRole('heading',{name:/Your movie and series library|Keep your previous copy/}).waitFor();assert.equal(await b(r,'Add title').count(),0)
 await open(r);assert.equal(await db(r,'active'),copiedJournal);assert.equal(await disk.read('transferred.json'),copied);assert.equal(disk.writes('transferred.json'),1)
 // A browser lacking direct writable-file APIs cannot pretend to edit this
 // portable file. It can still explore isolated read-only demo screens.
 const unsupported=await browser.newContext({viewport:{width:320,height:640}});await unsupported.addInitScript(()=>{window.showOpenFilePicker=undefined;window.showSaveFilePicker=undefined})
 const u=await unsupported.newPage();observe(u);await u.goto(base);await u.getByText(/This browser cannot save directly/).waitFor()
 assert(await b(u,'Open existing file').isDisabled());assert(await b(u,'Create new file').isDisabled())
 assert.equal(await u.locator('input[type=file]').count(),0);assert.deepEqual(await snapshot(u),{active:null,previous:null,ticket:null})
 await b(u,'Try demo').click();await u.getByRole('heading',{name:'Read-only demo'}).waitFor();await nav(u,'Library')
 assert.equal(await u.locator('.inline-title-select,.record-edit').count(),0);assert.equal(await b(u,'Add title').count(),0)
 assert.equal(await disk.read('transferred.json'),copied);assert.deepEqual(errors,[])
 await unsupported.close();await c.close();await bctx.close();await a.close()
 log(engineName+': '+browser.version()+' — PASS: independent profiles with actual shared synthetic file bytes; stale and same-revision raw edits refused without overwrite, exact rescue/reconnect, profile-local AI export identity and fresh approved fill, actual downloaded backup transfer/edit/reload, unsupported browser read-only.')
}finally{await browser.close();await server.httpServer.close();await disk.dispose()}
