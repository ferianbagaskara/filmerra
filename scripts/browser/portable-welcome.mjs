/* global window, document, indexedDB */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
import { URL } from 'node:url'
import { env } from 'node:process'
import { log } from 'node:console'
import { chromium } from 'playwright-core'
import { syntheticDisk } from './synthetic-disk.mjs'
import { buttonName } from './accessible-name.mjs'
const raw=await readFile('example-filmerra-data.json','utf8')+' \n'
const oldRaw=await readFile('tests/fixtures/legacy-v1.json','utf8')+' \n'
const browser=await chromium.launch({executablePath:env.CHROMIUM_PATH})
const disk=await syntheticDisk(), errors=[]
await disk.put('library.json',raw);await disk.put('empty.json','')
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2'}
const b=(p,n)=>p.getByRole('button',{name:buttonName(n),exact:true})
const normal=async p=>{
 await p.getByRole('heading',{name:'Your movie and series library',exact:true}).waitFor()
 assert.deepEqual(await p.locator('.file-entry-actions button').allTextContents(),['Open existing file','Create new file','Try demo'])
 for(const name of ['Resume current library','Check for previous copy','Download recovery JSON','Save recovery to new file'])assert.equal(await b(p,name).count(),0)
 assert.equal(await p.locator('link[rel="manifest"]').count(),0)
 await p.getByText('Your data stays in your JSON file. No account or automatic sync.',{exact:true}).waitFor()
}
const saved=p=>p.getByText('Saved to file',{exact:true}).waitFor()
const open=async p=>{await b(p,'Open existing file').click();await b(p,'Open library').click();await saved(p)}
const db=(p,key,value)=>p.evaluate(({key,value})=>new Promise((resolve,reject)=>{
 const r=indexedDB.open('filmmi',1)
 r.onerror=()=>reject(r.error);r.onsuccess=()=>{const d=r.result,tx=d.transaction('documents',value===undefined?'readonly':'readwrite'),s=tx.objectStore('documents'),q=value===undefined?s.get(key):s.put(value,key)
 tx.oncomplete=()=>{d.close();resolve(q.result??null)};tx.onabort=()=>{d.close();reject(tx.error)}}
}),{key,value})
const download=async(p,name)=>{const pending=p.waitForEvent('download');await b(p,name).click();return readFile(await(await pending).path(),'utf8')}
try{
 await mkdir('.local/portable-welcome',{recursive:true})
 // A separate server per mount: absolute root assets cannot accidentally work.
 for(const prefix of ['/','/filmerra/']){
  let dir=resolve('dist')
  const server=createServer(async(req,res)=>{
   try{
    const path=new URL(req.url,'http://local').pathname
    if(!path.startsWith(prefix))throw new Error('Outside mount')
    const relative=path.slice(prefix.length)||'index.html'
    if(relative.includes('..'))throw new Error('Traversal')
    const data=await readFile(resolve(dir,relative));res.writeHead(200,{'Content-Type':mime[extname(relative)]??'application/octet-stream','Cache-Control':'no-store'});res.end(data)
   }catch{res.writeHead(404);res.end('Not found')}
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base=`http://127.0.0.1:${server.address().port}${prefix}`
  try{
   for(const theme of ['light','dark'])for(const width of [320,390,1440]){
    const ctx=await browser.newContext({viewport:{width,height:width===320?640:900},colorScheme:theme})
    await disk.install(ctx,'library.json')
    const p=await ctx.newPage();p.setDefaultTimeout(6000)
    p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    p.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push('Outside mount '+r.url())})
    p.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`)})
    await p.goto(base);await normal(p);await p.evaluate(()=>document.fonts.ready)
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
    for(const label of ['Open existing file','Create new file','Try demo']){const box=await b(p,label).boundingBox();assert(box.height>=(width===1440?40:44));assert(box.x>=0&&box.x+box.width<=width)}
    await p.screenshot({path:`.local/portable-welcome/${prefix==='/'?'root':'prefix'}-${width}-${theme}.png`,fullPage:true})
    await b(p,'Try demo').focus();await p.keyboard.press('Enter');await p.getByRole('heading',{name:'Read-only demo'}).waitFor();assert.equal(await db(p,'active'),null)
    await b(p,'Exit demo').click();await normal(p)
    await open(p);assert.equal(await db(p,'active'),raw);assert.equal(await disk.read('library.json'),raw)
    assert.ok(await db(p,'verified-file:v1'))
    await p.reload();await normal(p);assert.equal(await b(p,'Add title').count(),0)
    await open(p);await b(p,'Files').click();await b(p,'Close / Switch file').click();await normal(p)
    await open(p);await b(p,'Library').click();await b(p,'Edit Paper Observatory').waitFor()
    await ctx.close()
   }
   // Create has real verified disk readback, then a clean explicit-file welcome.
   await disk.put('empty.json','')
   const created=await browser.newContext();await disk.install(created,'empty.json');const c=await created.newPage();await c.goto(base);await normal(c)
   await b(c,'Create new file').click();await saved(c);assert.deepEqual(JSON.parse(await disk.read('empty.json')).titles,[])
   await c.reload();await normal(c);await created.close()
   // Real legacy bytes do not get hidden by a stale receipt. Raw download,
   // Back, demo, refresh and repeated replacement must never erase originals.
   const ctx=await browser.newContext({viewport:{width:320,height:640}});await disk.install(ctx,'library.json');const p=await ctx.newPage();await p.goto(base);await normal(p)
   await db(p,'active',oldRaw);await db(p,'previous','{damaged original\n');await db(p,'verified-file:v1','{"version":1,"journal":"wrong","disk":"wrong"}')
   await p.reload();await p.getByRole('heading',{name:'Keep your previous copy'}).waitFor()
   assert.equal(await b(p,'Open existing file').count(),0);assert.equal(await b(p,'Add title').count(),0)
   assert.equal(await download(p,'Download recovery JSON'),oldRaw)
   assert.equal(await db(p,'active'),oldRaw)
   await b(p,'Back to file choices').click();await normal(p)
   await b(p,'Try demo').click();await b(p,'Exit demo').click();await normal(p);assert.equal(await db(p,'active'),oldRaw)
   await p.reload();await p.getByRole('heading',{name:'Keep your previous copy'}).waitFor();await b(p,'Back to file choices').click()
   await open(p);assert.equal(await db(p,'previous'),oldRaw)
   await b(p,'Settings').click();const archive=JSON.parse(await download(p,'Download preserved originals'))
   assert(archive.originals.includes(oldRaw));assert(archive.originals.includes('{damaged original\n'))
   await p.keyboard.press('Escape');await p.reload();await normal(p)
   await b(p,'Settings').click();assert.deepEqual(JSON.parse(await download(p,'Download preserved originals')),archive)
   await ctx.close()
   // Optional actual public-main build upgrade at same origin, not a source mock.
   if(env.FILMERRA_OLD_DIST && prefix==='/filmerra/'){
    dir=resolve(env.FILMERRA_OLD_DIST)
    const old=await browser.newContext();await disk.install(old,'library.json');const p=await old.newPage();p.on('dialog',dialog=>dialog.accept());await p.goto(base);await open(p)
    assert.equal(await db(p,'verified-file:v1'),null)
    await p.evaluate(()=>{const original=window.__filmerraSyntheticDisk;window.__filmerraSyntheticDisk=(action,args)=>action==='write'?Promise.reject(new Error('Synthetic interrupted disk commit')):original(action,args)})
    await b(p,'Add title').click();await p.getByRole('dialog').getByLabel('Title',{exact:true}).fill('Unsaved before production upgrade')
    await b(p,'Save title').click();await p.getByRole('alert').first().waitFor()
    const unsaved=await db(p,'active');assert.match(unsaved,/Unsaved before production upgrade/)
    assert.equal(await disk.read('library.json'),raw)
    dir=resolve('dist');await p.reload();await p.getByRole('heading',{name:'Keep your previous copy'}).waitFor()
    assert.equal(await download(p,'Download recovery JSON'),unsaved);assert.equal(await disk.read('library.json'),raw)
    await b(p,'Back to file choices').click();await open(p);await p.reload();await normal(p);await old.close()
    log('PASS actual prior public-main interrupted-file-write upgrade: unsaved exact bytes exported, disk untouched, explicit reconnect clean')
   }
   log(`PASS portable ${prefix}: normal 3 actions, root-scoped asset requests, mobile/desktop light+dark, demo/open/create/refresh/close, legacy rescue/archive/reopen`)
  }finally{await new Promise(resolve=>server.close(resolve))}
 }
 assert.deepEqual(errors,[])
}finally{await browser.close();await disk.dispose()}
