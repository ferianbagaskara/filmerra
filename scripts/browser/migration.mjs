import { simulateLegacyJournal } from './welcome-contract.mjs'
import { buttonName } from './accessible-name.mjs'
import { installFilePicker, selectFile, reconnect } from './native-file.mjs'
/* global window */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { readFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { switchTheme } from './theme.mjs'
import { expectedMigration } from './migration-fixture.mjs'

const source=await readFile('tests/fixtures/legacy-v1.json','utf8')
const v1=JSON.parse(source),prior={...v1,revision:1,titles:[v1.titles[0]]},priorRaw=JSON.stringify(prior)
const baseline=env.FILMERRA_V1_DIST,host='127.0.0.1'
const profile=await chromium.launchPersistentContext('',{executablePath:env.CHROMIUM_PATH})
profile.setDefaultTimeout(8000)
let server
try {
  server=await preview({...(baseline?{build:{outDir:baseline}}:{}),preview:{host,port:0}})
  const url=server.resolvedUrls.local[0]+'#library',page=await profile.newPage()
  const button=name=>page.getByRole('button',{name:buttonName(name),exact:true})
  const saved=(old=false)=>page.getByText(old ? 'Local draft' : 'Saved to file',{exact:true}).first().waitFor()
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await installFilePicker(profile)
  await page.goto(url)
  await button(baseline?'Create library':'Create new file').waitFor()
  const backup=async()=>{
    await button('Files').click()
    const pending=page.waitForEvent('download')
    await button('Download backup JSON').click()
    const result=JSON.parse(await readFile(await (await pending).path(),'utf8'))
    await page.keyboard.press('Escape')
    return result
  }
  const stored=()=>page.evaluate(()=>new Promise((resolve,reject)=>{
    const request=window.indexedDB.open('filmmi')
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('documents','readonly'),store=tx.objectStore('documents')
      const active=store.get('active'),previous=store.get('previous')
      tx.oncomplete=()=>{db.close();resolve({active:active.result,previous:previous.result})}
      tx.onabort=()=>{db.close();reject(tx.error)}
    }
    request.onerror=()=>reject(request.error)
  }))
  const seed=(key,raw)=>page.evaluate(({key,raw})=>new Promise((resolve,reject)=>{
    const request=window.indexedDB.open('filmmi')
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('documents','readwrite')
      tx.objectStore('documents').put(raw,key)
      tx.oncomplete=()=>{db.close();resolve()}
      tx.onabort=()=>{db.close();reject(tx.error)}
    }
    request.onerror=()=>reject(request.error)
  }),{key,raw})
  if(baseline){
    // Exercise actual previous application for its original v1 browser copy.
    await page.locator('input[type=file]').setInputFiles('tests/fixtures/legacy-v1.json')
    await button('Open library').click();await saved(true)
    assert.deepEqual(JSON.parse((await stored()).active),v1)
  }else{
    // CI still sees the exact supported v1 format even without an earlier build.
    await seed('active',source)
  }
  await seed('previous',priorRaw)
  await switchTheme(page,'dark')
  await page.evaluate(async()=>{
    window.localStorage.setItem('synthetic-sibling','keep')
    const cache=await window.caches.open('synthetic-sibling-assets')
    await cache.put('/sibling-probe',new window.Response('keep'))
  })
  const originalRaw=(await stored()).active,expected=expectedMigration(v1)
  if(baseline){
    const port=server.httpServer.address().port
    await server.close()
    server=await preview({preview:{host,port,strictPort:true}})
  }
  await page.reload();
  await page.getByRole('heading',{name:/Your movie and series library|Keep your previous copy/}).waitFor()
  assert.deepEqual(await stored(),{active:originalRaw,previous:priorRaw})
  await selectFile(page,originalRaw);await button('Open library').click()
  await button('Edit Paper Observatory').waitFor();await saved()
  assert.equal(page.url(),server.resolvedUrls.local[0])
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
  assert.deepEqual(await stored(),{active:originalRaw,previous:priorRaw})
  assert.deepEqual(await backup(),v1) // unchanged legacy export is byte-faithful, not normalization
  await button('Edit Cloudline Station').click()
  const dialog=page.getByRole('dialog',{name:'Edit title'})
  await dialog.getByRole('button',{name:/^Optional AI tags/}).click()
  await dialog.getByRole('button',{name:/^Details & notes/}).click()
  assert.equal(await dialog.getByLabel('Watch priority',{exact:true}).inputValue(),'P3')
  assert.equal(await dialog.locator('input[type=date]').count(),0)
  assert.equal(await dialog.getByLabel(/runtime/i).count(),0)
  const categoryList=await dialog.getByLabel('Category',{exact:true}).getAttribute('list')
  assert(await page.locator('datalist[id='+JSON.stringify(categoryList)+'] option[value="Horror"]').count())
  await dialog.getByLabel('Notes',{exact:true}).fill('Synthetic edit after upgrade')
  await dialog.getByLabel('Watch priority',{exact:true}).selectOption('P1')
  await button('Save title').click();await saved()
  const edited=JSON.parse((await stored()).active)
  assert.deepEqual(edited,{...expected,revision:v1.revision+1,updatedAt:edited.updatedAt,
    titles:[expected.titles[0],{...expected.titles[1],watchPriority:'P1',notes:'Synthetic edit after upgrade',updatedAt:edited.updatedAt}]})
  assert.equal((await stored()).previous,priorRaw)
  await page.reload();await reconnect(page);await button('Edit Cloudline Station').waitFor()
  assert.deepEqual(await backup(),edited)
  await button('Files').click();await button('Close / Switch file').click();await simulateLegacyJournal(page);await button('Check for previous copy').click()
  const recovering=page.waitForEvent('download')
  await button('Download previous recovery JSON').click()
  assert.equal(await readFile(await(await recovering).path(),'utf8'),priorRaw)
  assert.deepEqual(await stored(),{active:JSON.stringify(edited),previous:priorRaw})
  await button('Cancel').click()
  await selectFile(page,priorRaw);await button('Open library').click();await saved()
  assert.deepEqual(await backup(),prior)
  assert.deepEqual(JSON.parse((await stored()).previous),edited)
  assert.deepEqual(await page.evaluate(async()=>({
    preference:window.localStorage.getItem('synthetic-sibling'),
    cached:await(await window.caches.match('/sibling-probe'))?.text(),
  })),{preference:'keep',cached:'keep'})
  assert.deepEqual(errors,[])
  log('v1→v2 '+(baseline?'actual prior build':'seeded prior browser profile')+' verified: no boot rewrite, archive/IDs/revisions, edit, backup/recovery, theme and sibling data.')
}finally{
  await profile.close();await server?.close()
}
