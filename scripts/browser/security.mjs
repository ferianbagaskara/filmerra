import { simulateLegacyJournal } from './welcome-contract.mjs'
import { acknowledgeLegacy } from './welcome-contract.mjs'
import { buttonName } from './accessible-name.mjs'
/* global window, document, Blob, DOMException, innerWidth */
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { log } from 'node:console'
import { mkdir, readFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { switchTheme } from './theme.mjs'

const fixture = JSON.parse(await readFile('example-filmerra-data.json','utf8'))
const legacy = await readFile('tests/fixtures/legacy-v1.json','utf8')
const original = JSON.stringify(fixture)+'\n'
const browser = await chromium.launch({executablePath:env.CHROMIUM_PATH})
const server = await preview({preview:{host:'127.0.0.1',port:0}})
const base = server.resolvedUrls.local[0]
const errors = []
const button = (page,name) => page.getByRole('button',{name:buttonName(name),exact:true})
const status = (page,name) => page.locator('#file-status-text').getByText(name,{exact:true})
const stored = page => page.evaluate(() => new Promise((resolve,reject) => {
  const open = window.indexedDB.open('filmmi')
  open.onerror = () => reject(open.error)
  open.onsuccess = () => {
    const db = open.result,tx = db.transaction('documents','readonly'),store = tx.objectStore('documents')
    const active = store.get('active'),previous = store.get('previous')
    tx.oncomplete = () => { db.close(); resolve({active:active.result,previous:previous.result}) }
    tx.onabort = () => { db.close(); reject(tx.error) }
  }
}))
const seed = (page,key,raw) => page.evaluate(({key,raw})=>new Promise((resolve,reject)=>{
  const open=window.indexedDB.open('filmmi')
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
    const db=open.result,tx=db.transaction('documents','readwrite')
    tx.objectStore('documents').put(raw,key)
    tx.oncomplete=()=>{db.close();resolve()}
    tx.onabort=()=>{db.close();reject(tx.error)}
  }
}),{key,raw})
const upload = async (page,raw) => {
  await page.evaluate(raw=>{window.securityDisk.incoming=raw;window.securityDisk.selected='incoming'},typeof raw==='string'?raw:{base64:raw.toString('base64')})
  await acknowledgeLegacy(page);await button(page,'Open existing file').click()
}
const diskState = page => page.evaluate(()=>({
  raw:window.securityDisk.raw,writes:window.securityDisk.writes,opens:window.securityDisk.opens,aborts:window.securityDisk.aborts,
}))
async function switchFile(page) {
  await button(page,'Files').click()
  await button(page,'Close / Switch file').click()
  await page.getByRole('heading',{name:'Your movie and series library'}).waitFor()
}
async function edit(page,notes) {
  await button(page,'Library').click()
  await button(page,'Edit Paper Observatory').click()
  await page.getByRole('button',{name:/^Details & notes/}).click()
  await page.getByLabel('Notes',{exact:true}).fill(notes)
  await button(page,'Save title').click()
}
async function backup(page,name) {
  const pending = page.waitForEvent('download')
  await button(page,name).click()
  return await readFile(await (await pending).path(),'utf8')
}
async function conflict(page) {
  await page.getByRole('heading',{name:'Recovery needs attention'}).waitFor()
  await status(page,'File disconnected').waitFor()
  assert.equal(await button(page,'Retry file save').count(),0)
  assert(await button(page,'Download recovery JSON').isEnabled())
}
async function fresh(page) {
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error') errors.push(message.text())})
  page.on('request',request=>{if(!request.url().startsWith(base)&&!request.url().startsWith('blob:')) errors.push(request.url())})
  await page.addInitScript(source => {
    // Native pickers are mocked; the UI, shared Chromium IndexedDB, exact byte
    // reads, staging, permission, failure UI, and exports are real browser flows.
    const disk = {raw:source,writes:0,opens:0,aborts:0,permission:'granted',hold:null,staged:false,closed:false,release:null,fail:false,selected:'raw',incoming:''}
    function pause(stage) {
      return disk.hold===stage ? new Promise(resolve=>{disk[stage]=true;disk.release=resolve}) : Promise.resolve()
    }
    const handle = key => ({name:'security-synthetic.json',
      getFile:async()=>new Blob([typeof disk[key]==='string'?disk[key]:Uint8Array.from(window.atob(disk[key].base64),c=>c.charCodeAt(0))]),
      queryPermission:async()=>disk.permission,
      createWritable:async()=>{
        if(disk.fail) throw new DOMException('Synthetic file unavailable','NotAllowedError')
        disk.opens++
        let staged=''
        return {
          write:async raw=>{staged=raw;await pause('staged')},
          close:async()=>{disk[key]=staged;disk.writes++;await pause('closed')},
          abort:async()=>{disk.aborts++},
        }
      },
    })
    Object.defineProperty(window,'showOpenFilePicker',{value:async()=>[handle(disk.selected)]})
    Object.defineProperty(window,'showSaveFilePicker',{value:async()=>handle(disk.selected)})
    window.securityDisk=disk
  },original)
  await page.goto(base+'#library')
  await acknowledgeLegacy(page)
}
async function scenario(run) {
  const context=await browser.newContext({viewport:{width:1440,height:900}})
  context.setDefaultTimeout(7000)
  try { await run(context) } finally { await context.close() }
}
async function linked(context) {
  const page=await context.newPage()
  await fresh(page)
  await acknowledgeLegacy(page);await button(page,'Open existing file').click()
  await button(page,'Open library').click()
  await status(page,'Saved to file').waitFor()
  return page
}
async function pending(page) {
  await page.evaluate(()=>{window.securityDisk.fail=true})
  await edit(page,'Synthetic pending linked save')
  await status(page,'Unsaved changes').waitFor()
  const copy=await stored(page)
  assert.equal(JSON.parse(copy.active).revision,fixture.revision+1)
  return copy
}
async function newerTab(context,notes) {
  const page=await context.newPage()
  await fresh(page)
  const existing=(await stored(page)).active
  await page.evaluate(raw=>{window.securityDisk.raw=raw},existing)
  await acknowledgeLegacy(page);await button(page,'Open existing file').click();await button(page,'Open library').click()
  await status(page,'Saved to file').waitFor()
  await edit(page,notes)
  await status(page,'Saved to file').waitFor()
  return page
}

try {
  await mkdir('.local',{recursive:true})
  await scenario(async context=>{
    const a=await linked(context),old=await pending(a)
    const b=await newerTab(context,'Synthetic newer browser edit')
    const newer=await stored(b)
    assert.equal(JSON.parse(newer.active).revision,fixture.revision+2)
    await a.evaluate(()=>{window.securityDisk.fail=false})
    await button(a,'Retry file save').click()
    await conflict(a)
    assert.deepEqual(await diskState(a),{raw:original,writes:0,opens:0,aborts:0})
    assert.deepEqual(await stored(b),newer)
    assert.equal(await backup(a,'Download recovery JSON'),old.active)
    for(const theme of ['light','dark']) {
      if(await a.locator('html').getAttribute('data-theme')!==theme) await switchTheme(a,theme)
      await a.setViewportSize({width:320,height:760})
      assert(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await a.screenshot({path:'.local/security-conflict-320-'+theme+'.png'})
    }
    // An explicitly chosen old backup is only previewed until confirmation.
    // Invalid imports and cancellations do not mutate either raw slot.
    await switchFile(b)
    for(const [raw,message] of [
      [original.replace('"revision":','"revision":0,"revision":'),/duplicate object member/],
      [legacy.replace('"title":','"title":"Shadowed","title":'),/duplicate object member/],
      [original.replace('"notes":','"extra":{"\\u0063onstructor":{}},"notes":'),/dangerous object member/],
      ['['.repeat(200)+'0'+']'.repeat(200),/nesting/],
      [Buffer.from([0xc0,0xaf]),/UTF-8/],
      [Buffer.alloc(10*1024*1024+1,32),/size limit/],
    ]) {
      await upload(b,raw)
      await b.getByRole('alert').getByText(message).waitFor()
      assert.deepEqual(await stored(b),newer)
      assert.equal(await button(b,'Open library').count(),0)
    }
    await upload(b,original)
    await b.getByText(/Older revision/).waitFor()
    assert.deepEqual(await stored(b),newer)
    await button(b,'Cancel').click()
    assert.deepEqual(await stored(b),newer)
    await upload(b,original)
    await b.getByText(/Older revision/).waitFor()
    await button(b,'Open library').click()
    await status(b,'Saved to file').waitFor()
    const replaced=await stored(b)
    assert.equal(replaced.previous,newer.active)
    assert.deepEqual(JSON.parse(replaced.active),fixture)
    await switchFile(b)
    await simulateLegacyJournal(b);await button(b,'Check for previous copy').click()
    assert.equal(await backup(b,'Download previous recovery JSON'),newer.active)
    assert.deepEqual(await stored(b),replaced)
    await button(b,'Cancel').click()
    assert.deepEqual(await stored(b),replaced)
    log('Stale retry blocked, old-revision import/recovery warns, malicious input and cancel preserve both slots.')
  })

  await scenario(async context=>{
    const a=await linked(context),old=await pending(a)
    await a.evaluate(()=>{
      window.securityDisk.fail=false
      window.savedIDBOpen=window.indexedDB.open
      window.indexedDB.open=()=>{throw new DOMException('Synthetic blocked read','SecurityError')}
    })
    await button(a,'Retry file save').click()
    await conflict(a)
    await a.getByText(/current recovery copy could not be verified/).waitFor()
    assert.deepEqual(await diskState(a),{raw:original,writes:0,opens:0,aborts:0})
    assert.equal(await backup(a,'Download recovery JSON'),old.active)
    await a.evaluate(()=>{window.indexedDB.open=window.savedIDBOpen})
    assert.deepEqual(await stored(a),old)
    log('Unavailable IndexedDB retry fails closed and keeps JSON export.')
  })

  for(const stage of ['staged','closed']) await scenario(async context=>{
    const a=await linked(context)
    await a.evaluate(stage=>{window.securityDisk.hold=stage},stage)
    await edit(a,'Synthetic first linked write')
    await a.waitForFunction(stage=>window.securityDisk[stage],stage)
    const first=await stored(a)
    const b=await newerTab(context,'Synthetic intervening browser edit')
    const latest=await stored(b)
    assert.equal(JSON.parse(latest.active).revision,fixture.revision+2)
    await a.evaluate(()=>window.securityDisk.release())
    await conflict(a)
    assert.deepEqual(await stored(b),latest)
    assert.equal(await backup(a,'Download recovery JSON'),first.active)
    const disk=await diskState(a)
    if(stage==='staged') assert.deepEqual(disk,{raw:original,writes:0,opens:1,aborts:1})
    else {
      assert.deepEqual(JSON.parse(disk.raw),JSON.parse(first.active))
      assert.equal(disk.writes,1)
      await a.getByText(/file write was verified/i).waitFor()
    }
    log('Newer browser revision during '+stage+' linked write detected; accurate disk outcome and export retained.')
  })

  await scenario(async context=>{
    const a=await linked(context),old=await pending(a)
    await a.evaluate(()=>{window.securityDisk.fail=false})
    await button(a,'Retry file save').click()
    await status(a,'Saved to file').waitFor()
    assert.deepEqual(JSON.parse((await diskState(a)).raw),JSON.parse(old.active))
    assert.deepEqual(await stored(a),old)
    await switchFile(a)
    await acknowledgeLegacy(a);await button(a,'Open existing file').click()
    await a.getByRole('heading',{name:'Open security-synthetic.json?'}).waitFor()
    await a.evaluate(()=>{window.securityDisk.raw+=' '})
    await button(a,'Open library').click()
    await a.getByText(/Cancel and reopen/).waitFor()
    assert.deepEqual(await stored(a),old)
    assert.equal((await diskState(a)).writes,1)
    await button(a,'Cancel').click()
    await a.evaluate(()=>{window.securityDisk.raw=window.securityDisk.raw.trim()})
    await acknowledgeLegacy(a);await button(a,'Open existing file').click();await button(a,'Open library').click()
    // A separate explicit replacement preview cannot overwrite new browser data.
    await switchFile(a)
    await upload(a,original)
    await a.getByText(/Older revision/).waitFor()
    const b=await newerTab(context,'Synthetic concurrent candidate edit')
    const latest=await stored(b)
    await button(a,'Open library').click()
    await a.getByRole('alert').filter({hasText:/changed in another tab/}).waitFor()
    assert.deepEqual(await stored(b),latest)
    assert.deepEqual(JSON.parse(await backup(a,'Download recovery JSON')),JSON.parse(old.active))
    log('Current retry succeeds, changed linked candidate fails closed, stale replacement CAS preserves latest draft.')
  })

  await scenario(async context=>{
    const page=await context.newPage()
    await fresh(page)
    await button(page,'Create new file').waitFor()
    const ambiguous=legacy.replace('"revision":','"revision":0,"revision":')
    await seed(page,'active',ambiguous)
    await seed(page,'previous',original)
    await page.reload()
    await page.getByRole('heading',{name:'Keep your previous copy'}).waitFor()
    assert.equal(await backup(page,'Download original'),ambiguous)
    assert.deepEqual(await stored(page),{active:ambiguous,previous:original})
    await upload(page,original)
    await button(page,'Open library').click()
    await status(page,'Saved to file').waitFor()
    assert.equal((await stored(page)).previous,ambiguous)
    await switchFile(page)
    await simulateLegacyJournal(page);await button(page,'Check for previous copy').click()
    await page.getByRole('alert').getByText(/original bytes are available/).waitFor()
    assert.equal(await backup(page,'Download unreadable previous copy'),ambiguous)
    assert.equal((await stored(page)).previous,ambiguous)
    log('Ambiguous legacy browser data remains downloadable byte-for-byte before and after explicit replacement.')
  })
  assert.deepEqual(errors,[])
  log('Security regressions passed with no page errors, console errors or external requests.')
} finally {
  await browser.close()
  await server.close()
}
