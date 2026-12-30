import { buttonName } from './accessible-name.mjs'
import { installFilePicker, selectFile, reconnect } from './native-file.mjs'
/* global indexedDB, localStorage */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { browserType, engineName, launchOptions } from './engine.mjs'
import { preview } from 'vite'

const fixture = JSON.parse(await readFile('example-filmerra-data.json', 'utf8'))
const profile = await mkdtemp(join(tmpdir(), 'filmerra-ai-resume-'))
const server = await preview({preview:{host:'127.0.0.1',port:0}})
const base = server.resolvedUrls.local[0]
let context
const errors = []
const launch = async () => {
  context = await browserType.launchPersistentContext(profile, {...launchOptions, viewport:{width:390,height:844}})
  await installFilePicker(context)
  context.setDefaultTimeout(8000)
  context.on('page', target => observe(target))
  for (const page of context.pages()) observe(page)
  return context.pages()[0] ?? await context.newPage()
}
function observe(page) {
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (!request.url().startsWith(base) && !request.url().startsWith('blob:')) errors.push(request.url()) })
}
const button = (page, name) => page.getByRole('button',{name:buttonName(name),exact:true})
const open = async page => {
  if (!await button(page,'AI Sync (Prompt & Merge)').isVisible()) await button(page,'Files').click()
  await button(page,'AI Sync (Prompt & Merge)').click()
  await page.getByRole('dialog',{name:'AI Sync'}).waitFor()
}
const exported = async page => {
  const download = page.waitForEvent('download')
  await button(page,'Download enrichment JSON').click()
  return JSON.parse(await readFile(await (await download).path(),'utf8'))
}
const ticket = page => page.evaluate(() => new Promise((resolve,reject) => {
  const req=indexedDB.open('filmmi',1)
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
    const db=req.result
    const tx=db.transaction('documents','readonly')
    const request=tx.objectStore('documents').get('ai-sync:pending:v1')
    request.onsuccess=()=>resolve(request.result ?? null)
    tx.oncomplete=()=>db.close()
  }
}))
const library = page => page.evaluate(() => new Promise((resolve,reject) => {
  const req=indexedDB.open('filmmi',1)
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
    const db=req.result; const tx=db.transaction('documents','readonly')
    const request=tx.objectStore('documents').get('active')
    request.onsuccess=()=>resolve(request.result)
    tx.oncomplete=()=>db.close()
  }
}))
const review = async (page, response) => {
  await button(page,'Continue to import').click()
  await page.getByLabel('Paste response JSON').fill(JSON.stringify(response))
  await button(page,'Review pasted JSON').click()
}
try {
  let page = await launch()
  await installFilePicker(page)
  await page.goto(base)
  await selectFile(page,JSON.stringify(fixture))
  await button(page,'Open library').click()
  await page.getByText('Saved to file',{exact:true}).waitFor()
  await page.evaluate(()=>localStorage.setItem('gimerra:resume-test-sentinel','untouched'))
  const before=await library(page)
  await open(page)
  const first=await exported(page)
  const metadata=await ticket(page)
  assert(metadata && metadata.length<512)
  assert.doesNotMatch(metadata,/Paper|Cloudline|notes|prompt|titles|selected/)
  await button(page,'Cancel').click()
  await open(page)
  assert.deepEqual(await exported(page),first)
  await page.reload(); await reconnect(page)
  await open(page)
  assert.deepEqual(await exported(page),first)
  await context.close()
  page=await launch()
  await page.goto(base)
  await selectFile(page, JSON.stringify(fixture)); await button(page,'Open library').click()
  await open(page)
  assert.deepEqual(await exported(page),first)
  assert.equal(await library(page),before)
  const {contractVersion,datasetId,exportId,baseRevision}=first
  const response={contractVersion,datasetId,exportId,baseRevision,fills:[{id:fixture.titles[0].id,watchPriority:'P1'}]}
  await review(page,response)
  await page.getByRole('heading',{name:'Proposal review'}).waitFor()
  await page.getByRole('checkbox',{name:'Paper Observatory · Watch priority',exact:true}).check()
  // Another tab explicitly starts a new export after this tab reviewed one.
  const other=await context.newPage()
  await other.goto(base); await reconnect(other)
  await open(other)
  assert.deepEqual(await exported(other),first)
  other.once('dialog',dialog=>dialog.accept())
  await button(other,'Start new export').click()
  await other.getByText('New export started. Responses from the previous export will not be accepted.').waitFor()
  const second=await exported(other)
  assert.notEqual(second.exportId,first.exportId)
  await button(page,'Apply approved fills (1)').click()
  await page.getByRole('alert').getByText(/pending AI Sync export changed/).waitFor()
  assert.equal(await library(page),before)
  await button(page,'Cancel').click()
  await open(page)
  assert.deepEqual(await exported(page),second)
  await review(page,response)
  await page.getByRole('alert').getByText(/different export/).waitFor()
  await page.getByLabel('Paste response JSON').fill(JSON.stringify({...response,exportId:second.exportId}))
  await button(page,'Review pasted JSON').click()
  await page.getByRole('heading',{name:'Proposal review'}).waitFor()
  assert.equal(await page.getByRole('checkbox',{name:'Paper Observatory · Watch priority',exact:true}).isChecked(),false)
  await page.getByRole('checkbox',{name:'Paper Observatory · Watch priority',exact:true}).check()
  await button(page,'Apply approved fills (1)').click()
  await page.getByRole('dialog',{name:'AI Sync'}).waitFor({state:'hidden'})
  const after=JSON.parse(await library(page))
  assert.equal(after.revision,fixture.revision+1)
  assert.equal(after.titles[0].watchPriority,'P1')
  assert.equal(after.titles[0].myRating,fixture.titles[0].myRating)
  assert.equal(await ticket(page),null)
  assert.equal(await page.evaluate(()=>localStorage.getItem('gimerra:resume-test-sentinel')),'untouched')
  assert.deepEqual(errors,[])
  log(engineName+': Resumable AI Sync: dialog reopen, refresh, actual persistent-profile browser restart, metadata privacy, cross-tab regeneration, stale apply rejection, response mismatch, explicit fresh approvals and successful consumption passed.')
} finally {
  await context?.close()
  await server.httpServer.close()
  await rm(profile,{recursive:true,force:true})
}
