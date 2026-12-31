import { simulateLegacyJournal } from './welcome-contract.mjs'
import { acknowledgeLegacy } from './welcome-contract.mjs'
import { buttonName } from './accessible-name.mjs'
/* global document, window, getComputedStyle, indexedDB, DOMException */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { mkdir, readFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { syntheticDisk } from './synthetic-disk.mjs'

// Measure the built Erra welcome, not a parallel test fixture. Existing
// welcome-create/file-only/security suites cover all storage fault injection.
const raw=await readFile('example-filmerra-data.json','utf8')
const disk=await syntheticDisk(),file='synthetic-long-welcome-file-'+ 'a'.repeat(100)+'.json'
await disk.put(file,raw);await disk.put('empty.json','')
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const base=server.resolvedUrls.local[0],browser=await chromium.launch({executablePath:env.CHROMIUM_PATH})
const colors={light:{surface:'rgb(255, 255, 255)',elevated:'rgb(255, 255, 255)',border:'rgb(230, 232, 236)',control:'rgb(125, 133, 145)',ink:'rgb(17, 17, 17)',muted:'rgb(98, 107, 121)'},dark:{surface:'rgb(23, 26, 33)',elevated:'rgb(30, 34, 43)',border:'rgb(42, 48, 60)',control:'rgb(130, 140, 156)',ink:'rgb(243, 244, 246)',muted:'rgb(156, 163, 175)'}}
const b=(p,name)=>p.getByRole('button',{name:buttonName(name),exact:true}),report=[],errors=[]
const closeTo=(actual,expected,label)=>assert(Math.abs(actual-expected)<=1,`${label}: ${actual}, expected ${expected}`)
const ready=p=>p.getByRole('heading',{name:'Your movie and series library'}).waitFor()
const saved=p=>p.getByText('Saved to file',{exact:true}).waitFor()
const reset=p=>p.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0)})
const snap=async(p,name)=>p.screenshot({path:`.local/welcome-alignment/${name}.png`,fullPage:true})
function observe(p){p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())})}
async function measure(p,theme,state){
 await p.mouse.move(0,0);await reset(p)
 const m=await p.evaluate(()=>{
   const q=s=>document.querySelector(s),btn=name=>[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===name)
   const get=e=>{if(!e)return null;const r=e.getBoundingClientRect(),s=getComputedStyle(e),svg=e.querySelector('svg');return {x:r.x,y:r.y,w:r.width,h:r.height,pad:s.padding,pt:parseFloat(s.paddingTop),pb:parseFloat(s.paddingBottom),pl:parseFloat(s.paddingLeft),pr:parseFloat(s.paddingRight),radius:s.borderRadius,background:s.backgroundColor,color:s.color,border:s.borderTopColor,borderWidth:parseFloat(s.borderTopWidth),font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,tracking:s.letterSpacing,shadow:s.boxShadow,mt:parseFloat(s.marginTop),icon:svg?[svg.getBoundingClientRect().width,svg.getBoundingClientRect().height]:null,iconColor:svg?getComputedStyle(svg).color:null,overflow:e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1}}
   return {vw:window.innerWidth,vh:window.innerHeight,pageH:document.documentElement.scrollHeight,overflow:document.documentElement.scrollWidth>window.innerWidth||document.body.scrollWidth>window.innerWidth,desktop:window.matchMedia('(min-width:60rem)').matches,coarse:window.matchMedia('(pointer:coarse)').matches,rootFont:getComputedStyle(document.documentElement).fontSize,header:get(q('.welcome-header')),brand:get(q('.brand-lockup')),settings:get(q('.welcome-header button')),main:get(q('.gate-wrap')),card:get(q('.gate-card')),h1:get(q('.gate-card h1')),subtitle:get(q('.gate-card > p')),body:get(q('.gate-body')),open:get(btn('Open existing file')),create:get(btn('Create new file')),demoSection:get(q('.gate-demo')),demo:get(btn('Try demo')),demoCopy:get(q('#demo-entry-help')),privacy:get(q('.gate-privacy')),privacyIcon:get(q('.gate-privacy svg')),privacyParagraphs:[...q('.gate-privacy').querySelectorAll('p')].map(get),cardImages:q('.gate-card').querySelectorAll('img').length,headerButtons:q('.welcome-header').querySelectorAll('button').length,panels:[...q('.gate-card').querySelectorAll('.panel')].map(e=>({box:get(e),heading:get(e.querySelector('h2'))})),buttons:[...q('.gate-card').querySelectorAll('button')].map(e=>({name:e.textContent.trim(),...get(e)}))}
 })
 const c=colors[theme],tag=`${m.vw}x${m.vh}/${theme}/${state}`,pad=m.desktop?20:16,outer=m.desktop?32:24,gutter=m.desktop?24:16,min=m.desktop&&!m.coarse?40:44
 assert(!m.overflow,`${tag}: horizontal page overflow`);assert.equal(m.cardImages,0);assert.equal(m.headerButtons,1);assert.equal(await p.locator('nav').count(),0)
 closeTo(m.header.w,Math.min(1200,m.vw),tag+' header width');closeTo(m.header.h,m.desktop?82:76,tag+' header height')
 closeTo(m.header.pl,gutter,tag+' gutter');closeTo(m.brand.x,m.header.x+gutter,tag+' brand gutter');assert(m.brand.x+m.brand.w<=m.settings.x)
 closeTo(m.settings.h,min,tag+' settings minimum');closeTo(m.main.pt,outer,tag+' main top padding');closeTo(m.main.pb,outer,tag+' main bottom padding')
 closeTo(m.card.w,Math.min(560,m.vw-2*gutter),tag+' card width');closeTo(m.card.x+m.card.w/2,m.vw/2,tag+' horizontal center')
 assert.equal(m.card.radius,m.desktop?'24px':'16px');closeTo(m.card.pt,pad,tag+' card padding');assert.equal(m.card.background,c.surface);assert.equal(m.card.border,c.border);assert.equal(m.card.borderWidth,1);assert.equal(m.card.shadow,'none')
 if(m.card.h+2*outer<=m.vh-m.header.h)closeTo(m.card.y+m.card.h/2,(m.vh+m.header.h)/2,tag+' safe vertical center')
 else {closeTo(m.card.y,m.header.h+outer,tag+' tall gate starts inside scrolling page');assert(m.pageH>=m.card.y+m.card.h+outer-1)}
 assert.equal(m.h1.font,'20px');assert.equal(m.h1.weight,'600');assert.equal(m.h1.line,'26px');closeTo(parseFloat(m.h1.tracking),-.5,tag+' heading letter spacing')
 assert.equal(m.subtitle.font,'14px');assert.equal(m.subtitle.line,'21px');assert.equal(m.subtitle.color,c.muted);closeTo(m.subtitle.y-m.h1.y-m.h1.h,8,tag+' heading/subtitle gap')
 assert.equal(m.privacy.font,'14px');assert.equal(m.privacy.line,'21px');assert.equal(m.privacy.color,c.muted);assert.equal(m.privacy.border,c.border);assert.equal(m.privacy.borderWidth,1);assert.equal(m.privacy.pt,16);assert.equal(m.privacy.mt,20);assert.deepEqual([m.privacyIcon.w,m.privacyIcon.h],[16,16]);assert.equal(m.privacyIcon.color,c.muted);assert.equal(m.privacyParagraphs.length,2);closeTo(m.privacyParagraphs[1].y-m.privacyParagraphs[0].y-m.privacyParagraphs[0].h,4,tag+' privacy paragraph gap')
 for(const panel of m.panels){const x=panel.box;assert.equal(x.background,c.elevated);assert.equal(x.border,c.border);assert.equal(x.borderWidth,1);assert.equal(x.radius,'16px');assert.equal(x.pt,16);assert(x.x>=m.card.x&&x.x+x.w<=m.card.x+m.card.w+1&&!x.overflow);assert.equal(panel.heading.font,'16px');assert.equal(panel.heading.line,'22px')}
 for(const x of m.buttons){assert(x.h>=min,`${tag} ${x.name}: hit area`);assert(x.x>=m.card.x&&x.x+x.w<=m.card.x+m.card.w+1&&!x.overflow,`${tag} ${x.name}: contained and unclipped`)}
 if(m.open&&m.create&&m.demo){
   assert.equal(m.open.background,'rgb(167, 139, 250)');assert.equal(m.open.color,'rgb(17, 17, 17)');assert.equal(m.open.borderWidth,0);assert.equal(m.open.weight,'600')
   for(const x of [m.open,m.create,m.demo]){closeTo(x.w,m.card.w-2*(pad+1),tag+' full action');assert.equal(x.radius,'999px');assert.equal(x.font,'14px');assert.deepEqual(x.icon,[16,16]);assert.equal(x.iconColor,x.color)}
   for(const x of [m.create,m.demo]){assert.equal(x.background,c.elevated);assert.equal(x.color,c.ink);assert.equal(x.border,c.control);assert.equal(x.borderWidth,1);assert.equal(x.weight,'500')}
   if(!['switch','damaged','recovery'].includes(state))closeTo(m.open.y-m.subtitle.y-m.subtitle.h,20,tag+' subtitle/actions gap');
closeTo(m.create.y-m.open.y-m.open.h,8,tag+' primary/create gap')
   closeTo(m.demo.y-m.create.y-m.create.h,8,tag+' create/demo gap');assert.equal(m.demoCopy.font,'14px');assert.equal(m.demoCopy.line,'21px');if(state==='unsupported')assert(m.demoCopy.y>=m.demo.y+m.demo.h+8);else closeTo(m.demoCopy.y-m.demo.y-m.demo.h,8,tag+' demo explanation after actions')
   assert(m.create.y+m.create.h<=m.vh||['enlarged','switch','damaged','recovery'].includes(state),`${tag}: create accessible before scrolling`)
 }
 report.push({width:m.vw,height:m.vh,theme,state,cardWidth:m.card.w,cardHeight:m.card.h,cardY:m.card.y,rootFont:m.rootFont,coarse:m.coarse,desktop:m.desktop,pageHeight:m.pageH})
 return m
}
async function focusCheck(p,name,theme){
 const focused=await p.evaluate(()=>document.activeElement?.textContent?.trim()||document.activeElement?.getAttribute('aria-label'))
 assert.equal(focused,name)
 const outline=await p.locator(':focus').evaluate(e=>{const s=getComputedStyle(e);return [e.matches(':focus-visible'),s.outlineStyle,s.outlineWidth,s.outlineOffset,s.outlineColor]})
 assert.deepEqual(outline,[true,'solid','2px','2px',colors[theme].ink])
}
try {
 await mkdir('.local/welcome-alignment',{recursive:true})
 for(const theme of ['light','dark']){
   const ctx=await browser.newContext({viewport:{width:1440,height:900},colorScheme:theme,serviceWorkers:'block'});ctx.setDefaultTimeout(8000);await disk.install(ctx,file)
   const p=await ctx.newPage();observe(p);await p.goto(base);await ready(p)
   for(const [width,height] of [[1440,900],[1024,768],[768,768],[390,844],[320,640],[320,480]]){
      await p.setViewportSize({width,height});await measure(p,theme,'fresh');if(width===1440||width===390||height===480)await snap(p,`fresh-${width}-${height}-${theme}`)
   }
   // Real Chromium default font preference, not an altered product stylesheet.
   const cdp=await ctx.newCDPSession(p);await cdp.send('Page.setFontSizes',{fontSizes:{standard:20,fixed:16}});await p.setViewportSize({width:1024,height:768});const enlarged=await measure(p,theme,'enlarged');assert.equal(enlarged.rootFont,'20px');assert(!enlarged.desktop)
   await p.setViewportSize({width:320,height:480});await measure(p,theme,'enlarged');await cdp.send('Page.setFontSizes',{fontSizes:{standard:16,fixed:13}});await cdp.detach()
   await p.setViewportSize({width:390,height:844});await p.reload();await ready(p)
   for(const name of ['Skip to main content','Settings','Open existing file','Create new file','Try demo']){await p.keyboard.press('Tab');await focusCheck(p,name,theme)}
   await p.keyboard.press('Enter');await p.getByRole('heading',{name:'Read-only demo'}).waitFor();await b(p,'Exit demo').click();await ready(p);await b(p,'Try demo').and(p.locator(':focus')).waitFor()
   await acknowledgeLegacy(p);await b(p,'Open existing file').click();await p.getByRole('heading',{name:'Open '+file+'?'}).and(p.locator(':focus')).waitFor();await measure(p,theme,'candidate')
   await b(p,'Open library').click();await saved(p);assert.equal(await disk.read(file),raw);assert.equal(disk.writes(file),0)
   await p.reload();await ready(p)
   assert.equal(await b(p,'Check for previous copy').count(),0)
   for(const [width,height] of [[1440,900],[390,844],[320,480]]){
      await p.setViewportSize({width,height});await measure(p,theme,'saved-file welcome');await snap(p,`saved-welcome-${width}-${height}-${theme}`)
   }
   await simulateLegacyJournal(p);await measure(p,theme,'legacy rescue');await snap(p,`legacy-rescue-320-480-${theme}`)
   const recoveryDownload=p.waitForEvent('download');await b(p,'Download recovery JSON').click();assert.equal(await readFile(await(await recoveryDownload).path(),'utf8'),raw)
   await acknowledgeLegacy(p)
   await b(p,'Create new file').click();await p.getByRole('heading',{name:'Create a new empty library?'}).and(p.locator(':focus')).waitFor();await measure(p,theme,'confirm');await snap(p,`confirm-320-480-${theme}`)
   await b(p,'Cancel').click();await b(p,'Create new file').and(p.locator(':focus')).waitFor();assert.equal(await disk.read(file),raw)
   await acknowledgeLegacy(p);await b(p,'Open existing file').click();await b(p,'Open library').click();await saved(p)
   await b(p,'Files').click();await b(p,'Close / Switch file').click();await p.getByRole('heading',{name:'Your movie and series library'}).and(p.locator(':focus')).waitFor();await measure(p,theme,'switch');await acknowledgeLegacy(p);await b(p,'Open existing file').click();await b(p,'Open library').click();await saved(p);assert.equal(disk.writes(file),0)
   await ctx.close()
 }
 const touch=await browser.newContext({viewport:{width:1440,height:900},hasTouch:true,colorScheme:'light'});await disk.install(touch,'empty.json');const t=await touch.newPage();observe(t);await t.goto(base);await ready(t);const tm=await measure(t,'light','coarse');assert(tm.coarse)
 await b(t,'Create new file').click();await saved(t);const created=JSON.parse(await disk.read('empty.json'));assert.equal(created.revision,0);assert.deepEqual(created.titles,[]);assert.equal(disk.writes('empty.json'),1);await touch.close()
 const uctx=await browser.newContext({viewport:{width:320,height:480},colorScheme:'dark',serviceWorkers:'block'});await uctx.addInitScript(()=>{window.showOpenFilePicker=undefined;window.showSaveFilePicker=undefined});const u=await uctx.newPage();observe(u);await u.goto(base);await ready(u)
 for(const name of ['Open existing file','Create new file']){assert(await b(u,name).isDisabled());assert.equal(await b(u,name).getAttribute('aria-describedby'),'file-access-help')}
 await u.getByText(/This browser cannot save directly/).waitFor();await measure(u,'dark','unsupported');assert.equal(await u.locator('input[type=file]').count(),0);await b(u,'Try demo').scrollIntoViewIfNeeded();await b(u,'Try demo').click();await u.getByRole('heading',{name:'Read-only demo'}).waitFor();await uctx.close()
 const dctx=await browser.newContext({viewport:{width:320,height:480},colorScheme:'dark',serviceWorkers:'block'});await disk.install(dctx,file);const d=await dctx.newPage();observe(d);await d.goto(base);await ready(d)
 const invalid='{"schemaVersion":1,"damaged":';await d.evaluate(({raw,invalid})=>new Promise((resolve,reject)=>{const r=indexedDB.open('filmmi',1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('documents','readwrite'),s=tx.objectStore('documents');s.put(invalid,'active');s.put(raw,'previous');tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)}}}),{raw,invalid})
 await d.reload();await d.getByRole('heading',{name:'Keep your previous copy'}).waitFor();await measure(d,'dark','damaged');await snap(d,'damaged-320-480-dark')
 const originalDownload=d.waitForEvent('download');await b(d,'Download original').click();assert.equal(await readFile(await(await originalDownload).path(),'utf8'),invalid)
 await b(d,'Check for previous copy').click();await d.getByRole('heading',{name:'Previous recovery copy'}).and(d.locator(':focus')).waitFor();await measure(d,'dark','previous');const previousDownload=d.waitForEvent('download');await b(d,'Download previous recovery JSON').click();assert.equal(await readFile(await(await previousDownload).path(),'utf8'),raw)
 await b(d,'Cancel').click();await b(d,'Check for previous copy').and(d.locator(':focus')).waitFor();await d.getByRole('heading',{name:'Keep your previous copy'}).waitFor();await dctx.close()
 const xctx=await browser.newContext({viewport:{width:320,height:480},colorScheme:'light',serviceWorkers:'block'});await xctx.addInitScript(()=>{window.indexedDB.open=()=>{throw new DOMException('Synthetic blocked recovery','SecurityError')}});const x=await xctx.newPage();observe(x);await x.goto(base);await x.getByRole('heading',{name:'Recovery storage unavailable'}).waitFor();await measure(x,'light','blocked');assert(await b(x,'Retry opening').isEnabled());assert.equal(await b(x,'Try demo').count(),0);assert.equal(await b(x,'Open existing file').count(),0);await xctx.close()
 assert.deepEqual(errors,[]);log(JSON.stringify(report,null,2));log(`PASS: ${report.length} actual welcome layout states, safe centering/scroll, fonts/roles/control geometry, keyboard focus, real file open/create/recovery/switch, damaged/previous/blocked and unsupported read-only; zero app errors.`)
}finally{await browser.close();await server.close();await disk.dispose()}
