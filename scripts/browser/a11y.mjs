import { URL } from 'node:url'
import { simulateLegacyJournal } from './welcome-contract.mjs'
import { acknowledgeLegacy } from './welcome-contract.mjs'
/* global document, window, getComputedStyle */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { log } from 'node:console'
import { readFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { syntheticDisk } from './synthetic-disk.mjs'
import { buttonName } from './accessible-name.mjs'

// Default required offline gate: real production keyboard/focus/landmark and
// data-safety checks. An explicit external, integrity-pinned axe binary adds an
// independent WCAG scan; no runtime import, dependency or CSP exception.
const axePath=env.AXE_CORE_PATH
const axeSource=axePath ? await readFile(axePath,'utf8') : null
if(axeSource) assert.equal(createHash('sha256').update(axeSource).digest('hex'),
  '29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c','Use the pinned axe-core 4.14.1 audit artifact')
const raw=await readFile('example-filmerra-data.json','utf8'), fixture=JSON.parse(raw)
const disk=await syntheticDisk()
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const base=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:env.CHROMIUM_PATH})
const reports=[],errors=[]
const b=(p,name)=>p.getByRole('button',{name:buttonName(name),exact:true})
const h=(p,name)=>p.getByRole('heading',{name,exact:true})
const focus=(p,l)=>l.and(p.locator(':focus')).waitFor()
const saved=p=>p.getByRole('button',{name:'Files: Saved to file',exact:true}).waitFor()
const currentMain=p=>p.getByRole('main')
function observe(p){
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  p.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())})
}
async function inspect(p,state){
  await p.evaluate(async()=>await document.fonts.ready)
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,state+' page reflow')
  if(!axeSource)return
  if(!await p.evaluate(()=>!!window.axe))await p.evaluate(axeSource)
  const result=await p.evaluate(async()=>{
    const r=await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}})
    return {version:window.axe.version,violations:r.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)})),
      incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.length})),passes:r.passes.length}
  })
  assert.equal(result.version,'4.14.1')
  assert.deepEqual(result.violations,[],state+' axe violations')
  reports.push({state,width:p.viewportSize().width,theme:await p.locator('html').getAttribute('data-theme'),...result})
}
async function landmarks(p){
  assert.equal(await p.getByRole('banner').count(),1)
  assert.equal(await currentMain(p).count(),1)
  assert.equal(await p.locator('#main-content').count(),1)
}
async function disclosure(p,trigger,panel,first,last,next){
  await trigger.focus();await p.keyboard.press('Enter')
  await panel.waitFor();await focus(p,trigger)
  assert.equal(await trigger.getAttribute('aria-expanded'),'true')
  const id=await trigger.getAttribute('aria-controls')
  assert(id);assert.equal(await p.locator('[id='+JSON.stringify(id)+']').isVisible(),true)
  await p.keyboard.press('Tab');await focus(p,first)
  await p.keyboard.press('Shift+Tab');await focus(p,trigger)
  await p.keyboard.press('Tab');await focus(p,first)
  await p.keyboard.press('Escape');await focus(p,trigger)
  assert.equal(await trigger.getAttribute('aria-expanded'),'false')
  await panel.waitFor({state:'hidden'})
  assert.equal(await p.locator('[id='+JSON.stringify(id)+']').isVisible(),false)
  // Ordinary keyboard departure closes the panel without stealing focus, and
  // an unrelated Escape must not bring back the old trigger.
  await p.keyboard.press('Enter');await panel.waitFor()
  await last.focus();await p.keyboard.press('Tab');await focus(p,next)
  await panel.waitFor({state:'hidden'});assert.equal(await trigger.getAttribute('aria-expanded'),'false')
  await p.keyboard.press('Escape');await focus(p,next)
}
async function nav(p,name){
  const control=p.getByRole('navigation',{name:'Main'}).getByRole('button',{name,exact:true})
  await control.focus();await p.keyboard.press('Enter')
  await h(p,name).waitFor();await focus(p,control)
  assert.equal(await control.getAttribute('aria-current'),'page')
  assert.equal(p.url(),base)
}
async function modalContrast(dialog){
  // Check real colors in the topmost dialog, independent of axe's
  // overlapping-surface contrast incompletes. Disabled controls do not
  // represent enabled text contrast; the token gate checks the palette too.
  const results=await dialog.evaluate(root=>{
    function channels(value){return (value.match(/[\d.]+/g)||[]).map(Number)}
    function lum(rgb){
      const [r,g,b]=rgb.slice(0,3).map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4})
      return .2126*r+.7152*g+.0722*b
    }
    return [...root.querySelectorAll('.editor-header h2,.editor-header p,.editor-field label,.editor-field textarea,.editor-footer button:not(:disabled),.editor-error')].filter(e=>e.getBoundingClientRect().width>0).map(e=>{
      const fg=channels(getComputedStyle(e).color)
      let bg=[]
      for(let a=e;a;a=a.parentElement){
        const color=channels(getComputedStyle(a).backgroundColor)
        if(color.length===3||color[3]===1){bg=color;break}
      }
      const a=lum(fg),b=lum(bg)
      return {text:e.getAttribute('aria-label')??e.textContent?.slice(0,80),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}
    })
  })
  assert(results.length>=2)
  for(const result of results)assert(result.ratio>=4.5,'Visible enabled modal text contrast: '+JSON.stringify(result))
}
async function trap(p,dialog){
  await dialog.waitFor();await dialog.locator(':focus').waitFor()
  // Portaled titles/footer are no longer accidental page landmarks.
  assert.equal(await dialog.getByRole('banner').count(),0)
  assert.equal(await dialog.getByRole('contentinfo').count(),0)
  assert(await dialog.getAttribute('aria-labelledby'))
  assert(await dialog.getAttribute('aria-describedby'))
  await modalContrast(dialog)
  // Actual keyboard traversal in both directions, beyond the number of
  // focusable fields. Radix guards may be axe "incomplete"; verify focus never
  // reaches obscured background controls rather than suppressing those rules.
  for(const direction of ['Tab','Shift+Tab']){
    for(let i=0;i<15;i++){
      await p.keyboard.press(direction)
      await p.evaluate(()=>new Promise(resolve=>window.requestAnimationFrame(()=>window.requestAnimationFrame(resolve))))
      assert.equal(await dialog.locator(':focus').count(),1,'focus escaped '+await dialog.getAttribute('role'))
      const visible=await dialog.locator(':focus').evaluate(e=>{
        const r=e.getBoundingClientRect(),x=Math.max(0,Math.min(window.innerWidth-1,r.x+r.width/2)),y=Math.max(0,Math.min(window.innerHeight-1,r.y+r.height/2))
        const hit=document.elementFromPoint(x,y)
        return {ok:r.width>0&&r.height>0&&r.y+r.height>0&&r.y<window.innerHeight&&(hit===e||e.contains(hit)||hit?.contains(e)),tag:e.tagName,label:e.getAttribute('aria-label')||e.textContent?.slice(0,80),r:r.toJSON(),hit:hit?.outerHTML?.slice(0,180),viewport:[window.innerWidth,window.innerHeight]}
      })
      assert(visible.ok,'modal keyboard focus obscured: '+JSON.stringify(visible))
    }
  }
}
async function tabContent(p,initial){
  await initial.focus()
  const seen=new Set()
  for(let i=0;i<32;i++){
    await p.keyboard.press('Tab')
    const state=await p.evaluate(()=>{
      const e=document.activeElement, main=document.getElementById('main-content')
      if(!e||!main?.contains(e))return null
      const r=e.getBoundingClientRect(),dock=document.querySelector('nav')
      const fixed=dock&&getComputedStyle(dock).position==='fixed'?dock.getBoundingClientRect():null
      const x=r.x+r.width/2,y=r.y+r.height/2
      const hit=document.elementFromPoint(x,y)
      return {label:e.getAttribute('aria-label')??e.textContent?.trim()??e.tagName,
        visible:r.y+r.height>0&&r.y<window.innerHeight&&(!fixed||r.y+r.height<=fixed.y+1),
        hit:hit===e||e.contains(hit)||hit?.contains(e)}
    })
    if(!state)break
    seen.add(state.label)
    assert(state.visible&&state.hit,'keyboard focus obscured by dock: '+state.label)
  }
  assert(seen.size>=3,'Expected multiple content controls in actual keyboard sequence')
}
try{
  assert(new URL(base).pathname === '/')
  for(const [width,height,theme] of [[1440,900,'light'],[320,480,'dark'],[1440,900,'dark'],[320,480,'light']]){
    const file='a11y-'+width+'-'+theme+'.json';await disk.put(file,raw)
    const c=await browser.newContext({viewport:{width,height},colorScheme:theme,serviceWorkers:'block'})
    c.setDefaultTimeout(12000);await disk.install(c,file)
    const p=await c.newPage();observe(p);await p.goto(base);await h(p,'Your movie and series library').waitFor()
    await landmarks(p)
    for(const name of ['Open existing file','Create new file']){
      assert.equal(await b(p,name).getAttribute('aria-describedby'),'file-start-help')
    }
    await p.keyboard.press('Tab')
    const skip=p.getByRole('link',{name:'Skip to main content',exact:true})
    await focus(p,skip)
    const outline=await skip.evaluate(e=>[getComputedStyle(e).outlineStyle,getComputedStyle(e).outlineWidth])
    assert.deepEqual(outline,['solid','2px'])
    await p.keyboard.press('Enter');await focus(p,currentMain(p));assert.equal(p.url(),base)
    await inspect(p,'welcome')
    const settings=b(p,'Settings'),options=p.getByRole('region',{name:'Settings options'})
    await disclosure(p,settings,options,b(p,'Light'),b(p,'Dark'),b(p,'Open existing file'))
    await settings.click();await inspect(p,'settings');await p.keyboard.press('Escape')
    await settings.click();await b(p,'Try demo').click()
    await focus(p,h(p,'Read-only demo'));await landmarks(p)
    assert.equal(await b(p,'Files').count(),0)
    await inspect(p,'demo Overview')
    for(const name of ['Library','Watchlist','Insights']){
      await nav(p,name);await inspect(p,'demo '+name)
      assert.equal(await b(p,'Add title').count(),0)
    }
    await b(p,'Exit demo').click();await focus(p,b(p,'Try demo'))
    await acknowledgeLegacy(p);await b(p,'Open existing file').click()
    const candidate=h(p,'Open '+file+'?');await focus(p,candidate);await inspect(p,'file candidate')
    await b(p,'Cancel').click();await focus(p,b(p,'Open existing file'))
    assert.equal(await disk.read(file),raw)
    await acknowledgeLegacy(p);await b(p,'Open existing file').click();await b(p,'Open library').click();await saved(p);await focus(p,h(p,'Overview'))
    await landmarks(p);assert.equal(await p.locator('#file-status-text').textContent(),'Saved to file')
    assert.equal(await p.getByRole('status').filter({hasText:'File status: Saved to file'}).count(),1)
    const edit=p.getByRole('button',{name:'Edit Cloudline Station Season 2 · 3 episodes watched',exact:true})
    await edit.waitFor();await inspect(p,'linked Overview')
    await b(p,'Log episode · Cloudline Station').click()
    let dialog=p.getByRole('dialog',{name:'Log episode',exact:true})
    await inspect(p,'progress dialog');await trap(p,dialog);await p.keyboard.press('Escape')
    await focus(p,b(p,'Log episode · Cloudline Station'))
    await nav(p,'Library')
    assert.equal(await p.getByRole('status').filter({hasText:'Library page'}).count(),1)
    await inspect(p,'Library')
    await tabContent(p,p.getByRole('searchbox',{name:'Search titles',exact:true}))
    await b(p,'More filters').click();await inspect(p,'advanced filters');await b(p,'More filters').click()
    await b(p,'Edit Cloudline Station').click()
    dialog=p.getByRole('dialog',{name:'Edit title',exact:true})
    await focus(p,dialog.getByLabel('Title',{exact:true}))
    await inspect(p,'edit series');await trap(p,dialog)
    await dialog.getByRole('button',{name:/^Details & notes/}).click()
    await dialog.getByRole('button',{name:/^Optional AI tags/}).click()
    await inspect(p,'expanded editor')
    await dialog.getByRole('button',{name:'Delete title',exact:true}).click()
    const confirmation=p.getByRole('alertdialog',{name:'Delete title?',exact:true})
    await focus(p,confirmation.getByRole('button',{name:'Cancel',exact:true}))
    await inspect(p,'delete confirm');await trap(p,confirmation);await p.keyboard.press('Escape')
    await focus(p,dialog.getByRole('button',{name:'Delete title',exact:true}))
    await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
    await focus(p,b(p,'Edit Cloudline Station'))
    await b(p,'Add title').click()
    dialog=p.getByRole('dialog',{name:'Add title',exact:true})
    await b(p,'Save title').click();await inspect(p,'invalid editor')
    const title=dialog.getByLabel('Title',{exact:true});await focus(p,title);assert.equal(await title.getAttribute('aria-invalid'),'true')
    assert(await title.getAttribute('aria-describedby'))
    await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await focus(p,b(p,'Add title'))
    await nav(p,'Watchlist');await inspect(p,'Watchlist')
    await nav(p,'Insights');await inspect(p,'Insights')
    const files=b(p,'Files'),filePanel=p.getByRole('region',{name:'Library file actions'})
    await disclosure(p,files,filePanel,b(p,'Download backup JSON'),b(p,'Close / Switch file'),settings)
    await files.click();await inspect(p,'file disclosure')
    await settings.click();await focus(p,settings);await filePanel.waitFor({state:'hidden'})
    await p.keyboard.press('Escape');await files.click()
    await b(p,'AI Sync (Prompt & Merge)').click()
    dialog=p.getByRole('dialog',{name:'AI Sync',exact:true})
    await dialog.waitFor();await inspect(p,'AI export');await trap(p,dialog)
    const download=p.waitForEvent('download')
    await b(p,'Download enrichment JSON').click()
    const exp=JSON.parse(await readFile(await(await download).path(),'utf8'))
    await b(p,'Continue to import').click()
    const paste=p.getByLabel('Paste response JSON',{exact:true});await focus(p,paste);await inspect(p,'AI import')
    await paste.fill('{');await b(p,'Review pasted JSON').click()
    await dialog.getByRole('alert').waitFor();await inspect(p,'AI malformed')
    assert.equal(await paste.getAttribute('aria-invalid'),'true')
    assert.equal(await paste.getAttribute('aria-describedby'),'ai-response-error')
    const {contractVersion,datasetId,exportId,baseRevision}=exp
    await paste.fill(JSON.stringify({contractVersion,datasetId,exportId,baseRevision,fills:[
      {id:fixture.titles[0].id,watchPriority:'P1'},
      {id:fixture.titles[1].id,category:['Novel synthetic genre'],notes:'blocked'}]}))
    assert.equal(await paste.getAttribute('aria-invalid'),null)
    await b(p,'Review pasted JSON').click()
    await focus(p,h(p,'Proposal review'));await inspect(p,'AI review')
    const priority=dialog.getByRole('checkbox',{name:'Paper Observatory · Watch priority',exact:true})
    const category=dialog.getByRole('checkbox',{name:'Cloudline Station · Category',exact:true})
    for(const [control,value] of [[priority,'After: P1'],[category,'After: Novel synthetic genre']]){
      const ids=(await control.getAttribute('aria-describedby')).split(' ')
      const description=(await Promise.all(ids.map(id=>p.locator('[id='+JSON.stringify(id)+']').textContent()))).join(' ')
      assert(description.includes('Before: Blank')&&description.includes(value))
      if(control===category)assert(description.includes('Requires approval'))
    }
    await trap(p,dialog)
    await b(p,'Cancel').click()
    await focus(p,b(p,'AI Sync (Prompt & Merge)'));await p.keyboard.press('Escape');await focus(p,files);assert.equal(await disk.read(file),raw);assert.equal(disk.writes(file),0)
    await p.reload();await h(p,'Your movie and series library').waitFor();await inspect(p,'recovery')
    assert.equal(await b(p,'Check for previous copy').count(),0)
    await simulateLegacyJournal(p);await inspect(p,'legacy export gate');await acknowledgeLegacy(p)
    await b(p,'Create new file').scrollIntoViewIfNeeded();assert(await b(p,'Create new file').isVisible())
    await b(p,'Create new file').click();await focus(p,h(p,'Create a new empty library?'));await inspect(p,'create confirmation')
    await b(p,'Cancel').click();await focus(p,b(p,'Create new file'))
    // Actual Chromium browser default font setting at narrow/reflow widths.
    const cdp=await c.newCDPSession(p)
    await cdp.send('Page.setFontSizes',{fontSizes:{standard:20,fixed:16}})
    await p.setViewportSize({width:320,height:480})
    assert.equal(await p.locator('html').evaluate(e=>getComputedStyle(e).fontSize),'20px')
    await inspect(p,'enlarged-font recovery')
    await acknowledgeLegacy(p);await b(p,'Open existing file').click();await b(p,'Open library').click();await saved(p)
    await nav(p,'Library');await inspect(p,'enlarged-font Library')
    await c.close()
  }
  const c=await browser.newContext({viewport:{width:320,height:480},colorScheme:'dark',serviceWorkers:'block'})
  await c.addInitScript(()=>{window.showOpenFilePicker=undefined;window.showSaveFilePicker=undefined})
  const p=await c.newPage();observe(p);await p.goto(base);await h(p,'Your movie and series library').waitFor()
  for(const name of ['Open existing file','Create new file']){
    assert(await b(p,name).isDisabled());assert.equal(await b(p,name).getAttribute('aria-describedby'),'file-access-help')
  }
  assert.match(await p.locator('#file-access-help').textContent(),/try the read-only demo and download any recovery copy/);await inspect(p,'unsupported');await b(p,'Try demo').click();await h(p,'Read-only demo').waitFor();await c.close()
  // First creation must actually save a new empty JSON and move focus to the
  // destination. No browser-only editable mode or data mutation by a11y QA.
  await disk.put('a11y-empty.json','')
  const fresh=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})
  await disk.install(fresh,'a11y-empty.json');const f=await fresh.newPage();observe(f)
  await f.goto(base);await b(f,'Create new file').click();await saved(f);await focus(f,h(f,'Overview'))
  assert.deepEqual(JSON.parse(await disk.read('a11y-empty.json')).titles,[]);assert.equal(disk.writes('a11y-empty.json'),1)
  await b(f,'Add your first title').waitFor();await inspect(f,'first created overview');await fresh.close()
  assert.deepEqual(errors,[])
  log('Accessibility: actual production keyboard/disclosures/focus, dialogs, file guidance, AI descriptions, reflow, enlarged default fonts, recovery and exact file checks passed.')
  if(axeSource){
    for(const r of reports)log(JSON.stringify(r))
    log('axe-core 4.14.1: '+reports.length+' scans; no violations. Incomplete results retained for manual/keyboard review.')
  }else log('Optional external axe audit not supplied; native Playwright assertions passed.')
}finally{await browser.close();await server.close();await disk.dispose()}
