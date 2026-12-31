import { acknowledgeLegacy } from './welcome-contract.mjs'
import { buttonName } from './accessible-name.mjs'
import { installFilePicker, openFixture, reconnect } from './native-file.mjs'
/* global window, document */
import assert from 'node:assert/strict'
import {log} from 'node:console'
import {readFile} from 'node:fs/promises'
import {env} from 'node:process'
import {chromium} from 'playwright-core'
import {preview} from 'vite'

const fixture=JSON.parse(await readFile('example-filmerra-data.json','utf8'))
const browser=await chromium.launch({executablePath:env.CHROMIUM_PATH})
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const base=server.resolvedUrls.local[0]
const key='filmerra:view'
const context=await browser.newContext({viewport:{width:1440,height:900}})
context.setDefaultTimeout(6000)
await installFilePicker(context)
const page=await context.newPage()
const errors=[]
const b=(target,name)=>target.getByRole('button',{name:buttonName(name),exact:true})
const heading=(target,name)=>target.getByRole('heading',{name,exact:true})
const stored=target=>target.evaluate(()=>new Promise((resolve,reject)=>{
  const request=window.indexedDB.open('filmmi')
  request.onsuccess=()=>{
    const db=request.result,tx=db.transaction('documents','readonly'),store=tx.objectStore('documents')
    const active=store.get('active'),previous=store.get('previous')
    tx.oncomplete=()=>{db.close();resolve({active:active.result,previous:previous.result})}
    tx.onabort=()=>{db.close();reject(tx.error)}
  }
  request.onerror=()=>reject(request.error)
}))
function observe(target){target.on('pageerror',error=>errors.push(error.message))}
async function selected(target,name,url){
  await heading(target,name).waitFor()
  await target.waitForURL(url)
  assert.equal(await b(target,name).getAttribute('aria-current'),'page')
  await target.waitForFunction(title=>document.title===title,name+' · Filmerra')
}
try{
  observe(page)
  const url=base+'?nav-test=1'
  await page.goto(url+'#library')
  await heading(page,'Your movie and series library').waitFor()
  await page.waitForURL(url)
  await openFixture(page)
  await selected(page,'Library',url)
  await page.getByText('Saved to file',{exact:true}).waitFor()
  const raw=await stored(page)
  assert.deepEqual(JSON.parse(raw.active),fixture)
  await page.evaluate(()=>{
    window.sessionStorage.setItem('sibling:tab','keep')
    window.localStorage.setItem('sibling:theme','keep')
    window.history.replaceState({sentinel:'keep'},'',window.location.href)
  })
  const initialHistory=await page.evaluate(()=>window.history.length)
  let navigationRequests=0
  page.on('request',request=>{if(request.isNavigationRequest())navigationRequests++})
  for(const name of ['Overview','Watchlist','Insights','Library']){
    const control=b(page,name)
    await control.focus()
    await page.keyboard.press('Enter')
    await selected(page,name,url)
    await control.hover()
    assert.equal(await control.evaluate(element=>window.getComputedStyle(element).cursor),'pointer')
    assert.equal(await page.evaluate(key=>window.sessionStorage.getItem(key),key),name.toLowerCase())
  }
  assert.equal(navigationRequests,0)
  assert.equal(await page.evaluate(()=>window.history.length),initialHistory)
  assert.deepEqual(await page.evaluate(()=>window.history.state),{sentinel:'keep'})
  assert.deepEqual(await stored(page),raw)

  // Explicit switch and cancellation must not navigate, replace or reset the tab.
  await b(page,'Watchlist').click()
  await selected(page,'Watchlist',url)
  await b(page,'Files').click();await b(page,'Close / Switch file').click()
  await acknowledgeLegacy(page);await b(page,'Open existing file').click();
  await b(page,'Cancel').click();await acknowledgeLegacy(page);await b(page,'Open existing file').click();await b(page,'Open library').click()
  await selected(page,'Watchlist',url)
  assert.deepEqual(await stored(page),raw)
  await page.reload();await reconnect(page)
  await selected(page,'Watchlist',url)
  assert.deepEqual(await stored(page),raw)
  assert.equal(await page.evaluate(()=>window.sessionStorage.getItem('sibling:tab')),'keep')
  assert.equal(await page.evaluate(()=>window.localStorage.getItem('sibling:theme')),'keep')
  // Old manual/bookmark fragments are normalized in place without a hard reload.
  const beforeLegacy=await page.evaluate(()=>window.history.length)
  navigationRequests=0
  await page.evaluate(()=>{window.location.hash='#insights'})
  await selected(page,'Insights',url)
  assert.equal(navigationRequests,0)
  assert.equal(await page.evaluate(()=>window.history.length),beforeLegacy+1)
  assert.deepEqual(await stored(page),raw)

  // Exercise each old exact hash when it conflicts with the remembered tab.
  const legacy=await context.newPage()
  observe(legacy)
  await legacy.addInitScript(key=>{
    window.sessionStorage.setItem(key,'overview')
    window.history.replaceState({sentinel:'legacy'},'',window.location.href)
  },key)
  for(const [hash,name] of [['overview','Overview'],['library','Library'],['watchlist','Watchlist'],['insights','Insights']]){
    const clean=base+'?legacy='+hash
    await legacy.goto(clean+'#'+hash);await reconnect(legacy)
    await selected(legacy,name,clean)
    assert.deepEqual(await legacy.evaluate(()=>window.history.state),{sentinel:'legacy'})
    assert.deepEqual(await stored(legacy),raw)
  }
  await legacy.goto(base+'?legacy=unknown#not-a-tab');await reconnect(legacy)
  await heading(legacy,'Overview').waitFor()
  await b(legacy,'Library').click()
  await selected(legacy,'Library',base+'?legacy=unknown')
  await legacy.close()

  // Invalid/blocked navigation storage never changes or invalidates library data.
  await page.evaluate(key=>window.sessionStorage.setItem(key,'not-a-tab'),key)
  await page.reload();await reconnect(page);await selected(page,'Overview',url)
  await page.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{get(){throw Error('blocked')}}))
  await page.reload();await reconnect(page);await selected(page,'Overview',url)
  await b(page,'Library').click();await selected(page,'Library',url)
  assert.deepEqual(await stored(page),raw)
  await page.reload();await reconnect(page);await selected(page,'Overview',url)
  await page.evaluate(()=>{window.location.hash='#watchlist'})
  await selected(page,'Watchlist',url)
  assert.deepEqual(await stored(page),raw)

  // If History API access is denied, preserve app functionality; do not replace
  // the next URL with location.assign/reload or risk a recovery loop.
  const historyBlocked=await context.newPage()
  observe(historyBlocked)
  await historyBlocked.addInitScript(()=>{window.history.replaceState=()=>{throw Error('blocked')}})
  await historyBlocked.goto(base+'#library');await reconnect(historyBlocked)
  await selected(historyBlocked,'Library',base+'#library')
  await b(historyBlocked,'Insights').click()
  await selected(historyBlocked,'Insights',base+'#library')
  assert.deepEqual(await stored(historyBlocked),raw)
  await historyBlocked.close()
  assert.deepEqual(errors,[])
  log('Clean navigation verified: exact legacy routes, preserved query/state, per-tab refresh, switch/cancel, no page reload/push on tabs, blocked storage/history, exact library and sibling state.')
}finally{
  await browser.close()
  await server.close()
}
