import { URL } from 'node:url'
import { acknowledgeLegacy } from './welcome-contract.mjs'
import { buttonName } from './accessible-name.mjs'
/* global window, document, indexedDB, getComputedStyle */
// Actual native capability and visual smoke for each lockfile engine. A separate
// synthetic picker context tests the UI with file-backed records even where the
// engine does not actually offer writable desktop file pickers.
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { mkdir, readFile } from 'node:fs/promises'
import { preview } from 'vite'
import { browserType, engineName, launchOptions } from './engine.mjs'
import { syntheticDisk } from './synthetic-disk.mjs'
import { switchTheme } from './theme.mjs'

const sample = JSON.parse(await readFile('example-filmerra-data.json','utf8'))
const [movie,series] = sample.titles
series.notes='Synthetic notes — café 日本語\nKeep exactly.'
series.legacy={seasonRuntimes:[{seasonNumber:1,typicalEpisodeMinutes:42}]}
sample.titles.push({...movie,id:'00000000-0000-4000-8000-000000001234',title:'LongUnbrokenTitle'.repeat(6),category:['LongUnbrokenCategory'.repeat(5)],watchingExperience:['LongUnbrokenExperience'.repeat(5)],watchStatus:'Not Started',myRating:null})
const raw=JSON.stringify(sample,null,2)+' \n',file='cross-engine-'+ 'long-file-name-'.repeat(7)+'synthetic.json'
const disk=await syntheticDisk();await disk.put(file,raw)
const server=await preview({preview:{host:'127.0.0.1',port:0}}),base=server.resolvedUrls.local[0]
const browser=await browserType.launch(launchOptions),errors=[],report=[]
const b=(p,name)=>p.getByRole('button',{name:buttonName(name),exact:true})
const viewportSizes=[[1440,900],[1280,900],[1200,900],[1024,768],[960,768],[959,768],[768,768],[390,844],[320,480]]
const nav=(p,name)=>p.getByRole('navigation',{name:'Main'}).getByRole('button',{name:buttonName(name),exact:true}).click()
const ready=p=>p.getByRole('heading',{name:'Your movie and series library'}).waitFor()
const saved=p=>p.getByText('Saved to file',{exact:true}).waitFor()
const near=(actual,want,label)=>assert(Math.abs(actual-want)<=1,`${label}: ${actual} versus ${want}`)
const title=`${engineName} ${browser.version()}`
async function observe(p){p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())});await p.addInitScript(()=>document.addEventListener('securitypolicyviolation',e=>window.console.error('CSP '+e.effectiveDirective+' '+e.blockedURI)))}
const reset=async p=>{await p.mouse.move(0,0);assert(await p.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);return [...document.fonts].some(font=>font.family.replaceAll('"','')==='Plus Jakarta Sans Variable'&&font.status==='loaded')}),'Local variable typography must be loaded')}
const noOverflow=p=>p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1&&document.body.scrollWidth<=window.innerWidth+1)
// Playwright screenshot capture itself injects an inline stylesheet on WebKit
// (confirmed even with caret:'initial'), which the production CSP rightly blocks.
// Keep the strict app error assertions and geometry checks; omit tool-injected
// screenshots on this engine rather than filtering errors or weakening CSP.
const shot=(p,name,fullPage=false)=>engineName==='webkit'?Promise.resolve():p.screenshot({path:`.local/engine-qa/${engineName}-${name}.png`,fullPage})
const download=async(p,name)=>{const next=p.waitForEvent('download');await b(p,name).click();return readFile(await(await next).path(),'utf8')}
const stored=p=>p.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('filmmi',1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction('documents','readonly'),s=t.objectStore('documents'),a=s.get('active'),z=s.get('previous');t.oncomplete=()=>{db.close();resolve([a.result??null,z.result??null])};t.onabort=()=>{db.close();reject(t.error)}}}))
async function settings(p){const trigger=b(p,'Settings');await trigger.focus();await p.keyboard.press('Enter');await p.getByRole('group',{name:'Appearance'}).waitFor();await p.keyboard.press('Escape');await trigger.and(p.locator(':focus')).waitFor()}
async function bounds(p,locator,label){const r=await locator.boundingBox(),v=p.viewportSize();assert(r&&r.x>=-1&&r.x+r.width<=v.width+1&&r.y>=-1&&r.y+r.height<=v.height+1,`${label}: ${JSON.stringify(r)} outside ${JSON.stringify(v)}`);return r}
async function ordinaryFits(locator,kind){
 const fields=await locator.evaluateAll(async es=>{await document.fonts.ready;const canvas=document.createElement('canvas').getContext('2d');return es.map(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect(),arrow=e.nextElementSibling,a=arrow?.getBoundingClientRect();canvas.font=[s.fontWeight,s.fontSize,s.fontFamily].join(' ');return {label:e.getAttribute('aria-label')||e.name||e.id,appearance:s.appearance,border:parseFloat(s.borderLeftWidth),width:r.width,usable:r.width-parseFloat(s.borderLeftWidth)-parseFloat(s.borderRightWidth)-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight),longest:Math.max(...[...e.options].map(o=>canvas.measureText(o.text).width)),arrowFits:a?.width>=14&&a.left>=r.right-parseFloat(s.paddingRight)-1&&a.right<=r.right+1&&getComputedStyle(arrow).pointerEvents==='none'}})})
 assert(fields.length>0,kind+' selects present')
 for(const f of fields){assert.equal(f.appearance,'none',`${title} ${kind} ${f.label}: native bevel must not add a second frame`);assert.equal(f.border,kind==='filter'?0:1);assert(f.arrowFits,`${title} ${kind} ${f.label}: visible independent chevron`);if(!['Category','Watching experience'].includes(f.label))assert(f.usable>=f.longest+1,`${title} ${kind}: ${JSON.stringify(f)} text clipped`)}
}
try{
 await mkdir('.local/engine-qa',{recursive:true})
 assert(new URL(base).pathname === '/')
 // Unmodified real browser APIs. Do not invoke native picker dialogs.
 const native=await browser.newContext({colorScheme:'light',viewport:{width:1440,height:900},serviceWorkers:'block'}),p=await native.newPage();native.setDefaultTimeout(10000);await observe(p);await p.goto(base);await ready(p)
 const capability=await p.evaluate(()=>({open:typeof window.showOpenFilePicker==='function',save:typeof window.showSaveFilePicker==='function'})),supported=capability.open&&capability.save
 for(const name of ['Open existing file','Create new file']){assert.equal(await b(p,name).isEnabled(),supported);if(!supported)assert.equal(await b(p,name).getAttribute('aria-describedby'),'file-access-help')}
 if(!supported)await p.getByText(/This browser cannot save directly/).waitFor()
 for(const theme of ['light','dark']){
  if(await p.locator('html').getAttribute('data-theme')!==theme)await switchTheme(p,theme)
  for(const [width,height] of viewportSizes){
   await p.setViewportSize({width,height});await reset(p);assert(await noOverflow(p),`${title} welcome ${width}/${theme}: overflow`)
   const m=await p.evaluate(()=>{const h=document.querySelector('.welcome-header').getBoundingClientRect(),c=document.querySelector('.gate-card').getBoundingClientRect(),s=getComputedStyle(document.querySelector('.gate-card'));return {header:h.height,x:c.x,y:c.y,w:c.width,h:c.height,pad:parseFloat(s.paddingTop),radius:s.borderRadius,scroll:document.documentElement.scrollHeight,brand:document.querySelector('.brand-lockup img').getBoundingClientRect().width}})
   const desktop=width>=960,gutter=desktop?24:16,outer=desktop?32:24;near(m.header,desktop?82:76,'welcome header');near(m.w,Math.min(560,width-2*gutter),'welcome width');near(m.x+m.w/2,width/2,'welcome centered');near(m.pad,desktop?20:16,'welcome padding');near(m.brand,24,'brand mark');assert.equal(m.radius,desktop?'24px':'16px')
   if(m.h+2*outer<=height-m.header)near(m.y+m.h/2,(height+m.header)/2,'welcome vertical center');else{near(m.y,m.header+outer,'welcome scroll start');assert(m.scroll>=m.y+m.h+outer-1)}
   for(const name of ['Open existing file','Create new file','Try demo']){const r=await b(p,name).boundingBox();assert(r.height>=(desktop?40:44)&&r.x>=0&&r.x+r.width<=width+1)}
   await settings(p);if(width===1440||width===390||height===480)await shot(p,`native-welcome-${width}-${height}-${theme}`);report.push(['native welcome',width,height,theme,supported])
  }
 }
 // Recover on the actual unsupported engine without claiming it can write.
 if(!supported){
  await p.evaluate(raw=>new Promise((resolve,reject)=>{const r=indexedDB.open('filmmi',1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction('documents','readwrite'),s=t.objectStore('documents');s.put(raw,'active');s.put(raw+' ','previous');t.oncomplete=()=>{db.close();resolve()};t.onabort=()=>{db.close();reject(t.error)}}}),raw)
  await p.reload();await p.getByRole('heading',{name:/Your movie and series library|Keep your previous copy/}).waitFor();assert(await b(p,'Open existing file').isDisabled());assert(await b(p,'Create new file').isDisabled());assert.equal(await b(p,'Save recovery to new file').count(),0)
  assert.equal(await download(p,'Download recovery JSON'),raw);await b(p,'Check for previous copy').click();assert.equal(await download(p,'Download previous recovery JSON'),raw+' ');await b(p,'Cancel').click();assert.deepEqual(await stored(p),[raw,raw+' ']);await shot(p,'native-recovery-320-dark',true)
 }
 await b(p,'Try demo').click();await p.getByRole('heading',{name:'Read-only demo'}).waitFor();await nav(p,'Library');assert.equal(await p.locator('.inline-title-select,.record-edit').count(),0);assert.equal(await b(p,'Add title').count(),0);await b(p,'Exit demo').click();await ready(p);if(!supported)assert.deepEqual(await stored(p),[raw,raw+' ']);await native.close()

 // Explicit test-only picker and actual temporary JSON file bytes. This is
 // not evidence of native file-picker support on Firefox/WebKit.
 const ctx=await browser.newContext({colorScheme:'light',viewport:{width:1440,height:900},serviceWorkers:'block'});ctx.setDefaultTimeout(10000);await disk.install(ctx,file);const q=await ctx.newPage();await observe(q);await q.goto(base);await ready(q);await acknowledgeLegacy(q);await b(q,'Open existing file').click();await b(q,'Open library').click();await saved(q);await nav(q,'Library')
 assert.equal(await disk.read(file),raw);assert.equal(disk.writes(file),0)
 for(const theme of ['light','dark']){
  if(await q.locator('html').getAttribute('data-theme')!==theme)await switchTheme(q,theme)
  for(const [width,height] of viewportSizes){
   await q.setViewportSize({width,height});await reset(q);assert(await noOverflow(q),`${title} Library ${width}/${theme}: overflow`)
   const geometry=await q.evaluate(()=>{const box=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,end:r.right,h:r.height}};const c=document.querySelector('.catalog-results').getBoundingClientRect();return {shell:box('.shell-grid'),brand:box('.brand-lockup'),utilities:box('.header-utilities'),dock:box('nav'),resultsEnd:c.right}})
   near(geometry.shell.h,width>=960?82:76,'application header');assert(geometry.brand.end<=(width>=960?geometry.dock.x:geometry.utilities.x)+1&&geometry.utilities.end<=width+1);if(width>=960)assert(geometry.dock.end<=geometry.utilities.x+1)
   const controls=await q.locator('.inline-title-select').evaluateAll(async es=>{await document.fonts.ready;const canvas=document.createElement('canvas').getContext('2d');return es.map(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect(),arrow=e.nextElementSibling,a=arrow.getBoundingClientRect();canvas.font=[s.fontWeight,s.fontSize,s.fontFamily].join(' ');return {name:e.getAttribute('aria-label'),height:r.height,appearance:s.appearance,usable:r.width-parseFloat(s.borderLeftWidth)-parseFloat(s.borderRightWidth)-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight),longest:Math.max(...[...e.options].map(o=>canvas.measureText(o.text).width)),arrowFits:a.width>=14&&a.left>=r.right-parseFloat(s.paddingRight)-1&&a.right<=r.right+1&&getComputedStyle(arrow).pointerEvents==='none'}})})
   assert.equal(controls.length,sample.titles.length*2);for(const c of controls){assert(c.height>=(width<960?44:32));assert(c.appearance==='none'&&c.arrowFits&&c.usable>=c.longest+1,`${title} ${width}/${theme}: clipped ${JSON.stringify(c)}`)}
   await ordinaryFits(q.locator('.catalog-bar .catalog-choice select:visible'),'filter');await b(q,'More filters').click();await ordinaryFits(q.locator('.catalog-extra .catalog-choice select:visible'),'filter');await b(q,'More filters').click();await reset(q)
   const edits=await q.locator('.record-edit').evaluateAll(es=>es.every(e=>{const r=e.getBoundingClientRect(),cell=e.closest('td').getBoundingClientRect();return r.left>=cell.left-1&&r.right<=cell.right+1&&e.scrollWidth<=e.clientWidth+1}));assert(edits,'Edit within cell')
   // Actual header popovers and keyboard focus recovery.
   await settings(q);const files=b(q,'Files');await files.focus();await q.keyboard.press('Enter');await q.locator('.file-menu').waitFor();await bounds(q,q.locator('.file-menu'),'file menu');assert(await noOverflow(q));await b(q,'Close / Switch file').scrollIntoViewIfNeeded();await bounds(q,b(q,'Close / Switch file'),'file menu item');if(width===390&&theme==='dark')await shot(q,'file-menu-390-dark');await q.keyboard.press('Escape');await files.and(q.locator(':focus')).waitFor()
   const edit=b(q,'Edit '+series.title);await edit.scrollIntoViewIfNeeded();await edit.click();const dialog=q.getByRole('dialog',{name:'Edit title'});await dialog.waitFor();await dialog.getByLabel('Title',{exact:true}).and(q.locator(':focus')).waitFor();assert.equal(await dialog.getByLabel('Title',{exact:true}).inputValue(),series.title);await ordinaryFits(dialog.locator('.editor-field select:visible'),'editor');await dialog.getByRole('button',{name:/^Optional AI tags/}).click();await ordinaryFits(dialog.locator('.editor-field select:visible'),'editor');await bounds(q,dialog,'editor');await bounds(q,b(q,'Save title'),'editor footer');assert(await noOverflow(q));if(width===320||width===390||width===1440)await shot(q,`editor-${width}-${theme}`);await q.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await edit.and(q.locator(':focus')).waitFor()
   if(width<960){await q.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));const last=await q.locator('.records tbody tr').last().boundingBox(),dock=await q.locator('nav').boundingBox();assert(last.y+last.height<=dock.y+1,`${title} ${width}/${theme}: final row obstructed by dock`)}
   await reset(q);if(width===320||width===390||width===1440)await shot(q,`library-${width}-${theme}`);report.push(['synthetic linked Library/menu/editor',width,height,theme])
  }
 }
 await q.setViewportSize({width:390,height:844});await nav(q,'Overview');await b(q,'Log episode · '+series.title).click();const progress=q.getByRole('dialog',{name:'Log episode'});await progress.waitFor();await ordinaryFits(progress.locator('.editor-field select:visible'),'editor');await b(q,'Cancel').click();await progress.waitFor({state:'hidden'})
 // Reload must hide editing until explicit reconnect even in mocked-picker mode.
 await q.reload();await q.getByRole('heading',{name:/Your movie and series library|Keep your previous copy/}).waitFor();assert.equal(await b(q,'Add title').count(),0);assert.equal(await download(q,'Download recovery JSON'),raw);await acknowledgeLegacy(q);await b(q,'Open existing file').click();await b(q,'Open library').click();await saved(q);assert.equal(await disk.read(file),raw);assert.equal(disk.writes(file),0);await ctx.close()
 assert.deepEqual(errors,[]);log(JSON.stringify({engine:engineName,version:browser.version(),nativePickers:capability,layouts:report},null,2));log(`PASS ${title}: actual native capability/fallback, ${report.length} welcome/linked layouts, menu/editor/focus/select fit, read-only/demo/recovery and exact unchanged synthetic file; no app console/page/outbound errors.`)
}finally{await browser.close();await server.close();await disk.dispose()}
