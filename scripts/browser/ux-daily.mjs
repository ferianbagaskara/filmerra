import { acknowledgeLegacy } from './welcome-contract.mjs'
/* global document, window, getComputedStyle, structuredClone, DOMException */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { syntheticDisk } from './synthetic-disk.mjs'
import { buttonName } from './accessible-name.mjs'

const fixture=JSON.parse(await readFile('example-filmerra-data.json','utf8'))
const [movie,series]=fixture.titles
const disk=await syntheticDisk(), errors=[], report=[]
const server=await preview({preview:{host:'127.0.0.1',port:0}}),base=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:env.CHROMIUM_PATH})
const b=(p,name)=>p.getByRole('button',{name:buttonName(name),exact:true})
const f=(p,name)=>p.getByLabel(name,{exact:true})
const h=(p,name)=>p.getByRole('heading',{name,exact:true})
const saved=p=>b(p,'Files: Saved to file').waitFor()
const focus=(p,l)=>l.and(p.locator(':focus')).waitFor()
const nav=(p,name)=>b(p.getByRole('navigation',{name:'Main'}),name).click()
const region=(p,name)=>p.getByRole('region',{name,exact:true})
const raw=data=>JSON.stringify(data)
async function open(data,file,width,height,theme,font=16,holdFonts=false) {
  await disk.put(file,raw(data))
  const ctx=await browser.newContext({viewport:{width,height},colorScheme:theme,serviceWorkers:'block'})
  await disk.install(ctx,file)
  const p=await ctx.newPage();p.setDefaultTimeout(7000)
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  p.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())})
  if(font!==16) {
    const cdp=await ctx.newCDPSession(p)
    await cdp.send('Page.setFontSizes',{fontSizes:{standard:font,fixed:16}})
  }
  // Hold actual bundled font requests to exercise the production font-swap
  // path; never change the CSS/fallback face or weaken the layout gate.
  const fonts=/\.woff2(?:\?.*)?$/
  let releaseFontGate=()=>{}, requests=0
  const gate=new Promise(resolve=>{releaseFontGate=resolve})
  const holdFont=async route=>{requests++;await gate;await route.continue()}
  if(holdFonts)await p.route(fonts,holdFont)
  await p.goto(base,{waitUntil:holdFonts?'domcontentloaded':'load'})
  await acknowledgeLegacy(p);await b(p,'Open existing file').click();await b(p,'Open library').click();await saved(p)
  if(!holdFonts)await p.evaluate(()=>document.fonts.ready)
  assert.equal(await p.locator('html').evaluate(e=>getComputedStyle(e).fontSize),font+'px')
  return {p,ctx,fontRequests:()=>requests,releaseFonts:async()=>{
    releaseFontGate()
    await p.evaluate(()=>document.fonts.ready)
    await p.unroute(fonts,holdFont)
  }}
}
const noOverflow=p=>p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth&&document.body.scrollWidth<=window.innerWidth)
async function fits(p,loc,minimum) {
  const sizes=await loc.evaluateAll(es=>{
    const canvas=document.createElement('canvas').getContext('2d')
    return es.map(e=>{
      const c=getComputedStyle(e),r=e.getBoundingClientRect()
      canvas.font=[c.fontWeight,c.fontSize,c.fontFamily].join(' ')
      const usable=r.width-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight)-parseFloat(c.borderLeftWidth)-parseFloat(c.borderRightWidth)
      return {label:e.getAttribute('aria-label'),height:r.height,usable,longest:Math.max(...[...e.options].map(o=>canvas.measureText(o.text).width))}
    })
  })
  assert(sizes.length)
  for(const s of sizes) {
    assert(s.height>=minimum,s.label+' touch size')
    assert(s.usable>=s.longest+1,s.label+' options must fit without clipping: '+JSON.stringify(s))
  }
}
async function compactGeometry(p,label){
  await p.evaluate(()=>window.scrollTo(0,0))
  const layout=await p.evaluate(()=>{
    const rect=selector=>{
      const e=document.querySelector(selector),r=e.getBoundingClientRect()
      return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth}
    }
    return {fontState:document.fonts.status,
      card:rect('.catalog-controls'),count:rect('.catalog-count'),copy:rect('.catalog-count-copy'),
      button:rect('.catalog-more'),row:rect('.records tbody tr'),status:rect('.records tbody tr select[data-field="watchStatus"]'),
      rating:rect('.records tbody tr select[data-field="myRating"]'),dock:rect('nav')}
  })
  // Emit meaningful geometry before any assertion, including on hosted CI.
  log('Compact catalog '+label+': '+JSON.stringify(layout))
  assert(layout.card.h<300,label+': default search/filter card must remain at least 120px shorter than the original 422px')
  assert(layout.status.bottom<=layout.dock.y+1,label+': first status fully visible above dock')
  assert(layout.status.y<layout.rating.y&&layout.rating.y<(await p.locator('.records tbody tr').first().locator('.cell-label').filter({hasText:'Category'}).boundingBox()).y,label+': mobile status and rating ahead of secondary tags')
  assert(layout.button.h>=44&&layout.button.w>=44,label+': filter disclosure retains touch target')
  assert(layout.copy.right<=layout.button.x+1&&layout.copy.y<layout.button.bottom&&layout.button.y<layout.copy.bottom,label+': result summary and disclosure share one non-overlapping row')
  assert(layout.copy.scrollWidth<=layout.copy.clientWidth+1&&layout.button.scrollWidth<=layout.button.clientWidth+1,label+': count/sort and filter button text do not clip')
  assert(layout.button.bottom<=layout.card.bottom&&layout.copy.bottom<=layout.card.bottom,label+': summary and disclosure remain inside card')
  assert(await noOverflow(p),label+': no horizontal overflow')
  await p.getByText('2 titles',{exact:true}).waitFor()
  await p.getByText('Sort: Title A–Z',{exact:true}).waitFor()
  return layout
}
try {
  await mkdir('.local/ux-daily',{recursive:true})
  // Actual font swap can change intrinsic widths by a few CSS pixels. The
  // hosted failure reproduced with pending bundled fonts on 320px: the
  // former max-content flex row wrapped the entire filter button to a new line.
  for(const width of [320,390])for(const theme of ['light','dark']){
    const height=width===320?640:844,file='daily-font-'+width+'-'+theme+'.json'
    const {p,ctx,fontRequests,releaseFonts}=await open(fixture,file,width,height,theme,16,true)
    try{
      await nav(p,'Library');await b(p,'Edit '+series.title).waitFor()
      await p.waitForFunction(()=>document.fonts.status==='loading'&&!document.fonts.check('14px "Plus Jakarta Sans Variable"','Sort: Title A–Z'))
      assert(fontRequests()>0,'real bundled font request is pending')
      await compactGeometry(p,width+'/'+theme+'/font pending')
      await fits(p,p.locator('.catalog-choice select:visible,.inline-title-select'),44)
    }finally{await releaseFonts()}
    assert(await p.evaluate(()=>document.fonts.check('14px "Plus Jakarta Sans Variable"','Sort: Title A–Z')&&[...document.fonts].some(f=>f.family.replaceAll('"','')==='Plus Jakarta Sans Variable'&&f.status==='loaded')),'real local font has loaded')
    await compactGeometry(p,width+'/'+theme+'/font settled')
    await fits(p,p.locator('.catalog-choice select:visible,.inline-title-select'),44)
    assert.equal(await disk.read(file),raw(fixture));assert.equal(disk.writes(file),0)
    await ctx.close()
  }
  for(const [width,height,font] of [[320,640,16],[390,844,16],[1440,900,16],[320,480,20],[960,720,20]])for(const theme of ['light','dark']){
    const file='daily-'+width+'-'+font+'-'+theme+'.json'
    const {p,ctx}=await open(fixture,file,width,height,theme,font)
    await nav(p,'Library');await b(p,'Edit '+series.title).waitFor()
    await p.evaluate(()=>document.fonts.ready)
    await p.evaluate(()=>window.scrollTo(0,0))
    const box=await p.locator('.catalog-controls').boundingBox()
    const row=p.locator('.records tbody tr').first()
    const status=f(p,'Status for '+series.title)
    const rating=f(p,'Rating for '+series.title)
    const first=await row.boundingBox(), firstStatus=await status.boundingBox(), firstRating=await rating.boundingBox()
    const hiddenSort=width<32*font
    assert.equal(await f(p,'Sort by').isVisible(),!hiddenSort)
    assert.deepEqual(await p.locator('.records thead th').allTextContents(),['Title','Status','Rating','Category','Watching experience','Actions'])
    assert(await noOverflow(p))
    if(width<=390&&font===16)await compactGeometry(p,width+'/'+theme+'/default')
    await fits(p,p.locator('.catalog-choice select:visible,.inline-title-select'),width<60*font?44:40)
    await p.screenshot({path:'.local/ux-daily/library-'+width+'-'+font+'-'+theme+'.png'})
    report.push({width,height,font,theme,filterHeight:box.height,firstRowY:first.y,firstStatusY:firstStatus.y,firstRatingY:firstRating.y,rowHeight:first.height})
    const more=p.getByRole('button',{name:hiddenSort?'Filters & sort':'More filters',exact:true})
    await more.focus();await p.keyboard.press('Enter')
    await f(p,'Sort by').waitFor()
    await fits(p,p.locator('.catalog-choice select:visible'),width<60*font?44:40)
    assert(await noOverflow(p),'Expanded filter geometry')
    if(hiddenSort){await p.keyboard.press('Tab');await focus(p,f(p,'Sort by'))}
    await f(p,'Sort by').selectOption('updated')
    await f(p,'Rating').selectOption('A')
    await p.getByRole('button',{name:hiddenSort?'Filters & sort (1)':'More filters (1)',exact:true}).click()
    assert.equal(await f(p,'Sort by').isVisible(),!hiddenSort)
    if(hiddenSort) await p.getByText('Sort: Recently updated',{exact:true}).waitFor()
    await p.getByText('Rating: A',{exact:true}).waitFor()
    await p.getByText('1 title',{exact:true}).waitFor()
    assert(await noOverflow(p),'Active filter chip geometry')
    assert.equal(await p.getByRole('button',{name:/^Edit /}).count(),1)
    await b(p,'Clear filters').click();await focus(p,f(p,'Search titles'))
    await p.getByText('2 titles',{exact:true}).waitFor()
    await f(p,'Search titles').fill('DoesNotExistWithNoBreaks'.repeat(12))
    assert(await noOverflow(p),'Long active search chip should wrap')
    await h(p,'No matching titles').waitFor()
    await b(p,'Reset filters').click();await focus(p,region(p,'Library results'))
    await b(p,'Edit '+series.title).click();await b(p,'Cancel').click();await focus(p,b(p,'Edit '+series.title))
    await b(p,'Log episode · '+series.title).click()
    await p.getByRole('dialog',{name:'Log episode'}).waitFor()
    await b(p,'Cancel').click();await focus(p,b(p,'Log episode · '+series.title))
    await b(p,'Files').click()
    await p.getByText('On another device, open the latest transferred or cloud-synced JSON file. Filmerra does not sync devices.',{exact:true}).waitFor()
    await p.keyboard.press('Escape')
    assert.equal(await disk.read(file),raw(fixture));assert.equal(disk.writes(file),0)
    await ctx.close()
  }

  // Native focus must survive resize when the previously visible sort enters
  // the compact disclosure. Unrelated focus cannot open it implicitly.
  {
    const file='responsive-focus.json',{p,ctx}=await open(fixture,file,900,900,'light')
    await nav(p,'Library');await f(p,'Sort by').focus()
    await p.setViewportSize({width:390,height:844})
    await focus(p,f(p,'Sort by'))
    await p.locator('.catalog-more[aria-expanded=true]').waitFor()
    assert.equal(await p.getByRole('button',{name:'Filters & sort',exact:true}).getAttribute('aria-expanded'),'true')
    await p.keyboard.press('Tab');await focus(p,f(p,'Rating'))
    await f(p,'Sort by').focus()
    await p.setViewportSize({width:900,height:900})
    await focus(p,f(p,'Sort by'))
    assert(await p.getByRole('button',{name:'More filters',exact:true}).isVisible())
    await p.getByRole('button',{name:'More filters',exact:true}).click()
    await f(p,'Search titles').focus()
    await p.setViewportSize({width:390,height:844})
    await focus(p,f(p,'Search titles'))
    assert.equal(await p.getByRole('button',{name:'Filters & sort',exact:true}).getAttribute('aria-expanded'),'false')
    assert.equal(await f(p,'Sort by').isVisible(),false)
    assert.equal(await disk.read(file),raw(fixture));assert.equal(disk.writes(file),0)
    await ctx.close()
  }

  // Library progress shortcut and filtered-out focus: same verified mutation
  // and explicit confirmation as Overview, never a separate save pipeline.
  {
    const data=structuredClone(fixture)
    data.titles[0].watchStatus='Watching'
    const file='progress.json',{p,ctx}=await open(data,file,390,844,'dark')
    await nav(p,'Library')
    await b(p,'Log episode · '+series.title).click()
    await f(p,'Episode watched').selectOption('2');await b(p,'Save episode').click();await saved(p)
    await focus(p,b(p,'Log episode · '+series.title))
    let actual=JSON.parse(await disk.read(file))
    assert.equal(actual.revision,data.revision+1)
    assert.deepEqual(actual.titles[0],data.titles[0])
    const expected=structuredClone(series);expected.seasonProgress[1].episodesWatched++;expected.updatedAt=actual.updatedAt
    assert.deepEqual(actual.titles[1],expected)
    await f(p,'Status').selectOption('Watching')
    await b(p,'Mark watched · '+movie.title).click();await b(p,'Confirm watched').click();await saved(p)
    await focus(p,region(p,'Library results'))
    actual=JSON.parse(await disk.read(file))
    assert.deepEqual(actual.titles[0],{...data.titles[0],watchStatus:'Completed',updatedAt:actual.updatedAt})
    assert.deepEqual(actual.titles[1],expected);assert.equal(actual.revision,data.revision+2);assert.equal(disk.writes(file),2)
    await p.reload();await acknowledgeLegacy(p);await b(p,'Open existing file').click();await b(p,'Open library').click();await saved(p)
    assert.equal(await f(p,'Status for '+movie.title).inputValue(),'Completed')
    await ctx.close()
  }

  // No held titles means suggesting the held toggle is misleading. Add
  // directly in Watchlist; title defaults to Not Started, persisted as usual.
  {
    const file='empty-watchlist.json',{p,ctx}=await open(fixture,file,320,640,'light')
    await nav(p,'Watchlist');await h(p,'Your watchlist is empty').waitFor()
    assert.equal(await b(p,'Show on-hold titles').count(),0)
    await b(p,'Add title to watchlist').click()
    let dialog=p.getByRole('dialog',{name:'Add title'});await dialog.waitFor()
    assert.equal(await f(dialog,'Watch status').inputValue(),'Not Started')
    await f(dialog,'Title').fill('Synthetic viewing plan')
    await b(dialog,'Save title').click();await saved(p);await b(p,'Start watching Synthetic viewing plan').waitFor()
    const added=JSON.parse(await disk.read(file));assert.equal(added.titles.length,fixture.titles.length+1)
    assert.deepEqual(added.titles.slice(0,2),fixture.titles)
    await f(p,'Search titles').fill('nothing matches');await h(p,'No matching titles').waitFor()
    await b(p,'Reset filters').click();await focus(p,region(p,'Watchlist results'))
    await b(p,'Start watching Synthetic viewing plan').click();await saved(p);await h(p,'Your watchlist is empty').waitFor()
    let actual=JSON.parse(await disk.read(file));assert.equal(actual.revision,fixture.revision+2)
    assert.equal(actual.titles.find(t=>t.title==='Synthetic viewing plan').watchStatus,'Watching')
    assert.equal(disk.writes(file),2);await ctx.close()
  }

  // Resume a held title directly through Watchlist: navigate from the
  // Overview empty state, reveal real held titles, then resume once.
  {
    const data=structuredClone(fixture);data.titles[1].watchStatus='On Hold'
    const file='held-only.json',{p,ctx}=await open(data,file,390,844,'dark')
    await h(p,'Continue watching').waitFor();await b(p,'View watchlist').click()
    await focus(p,h(p,'Watchlist'));await h(p,'Your watchlist is empty').waitFor()
    await b(p,'Show on-hold titles').click();await focus(p,region(p,'Watchlist results'))
    assert(await f(p,'Include On Hold').isChecked());await b(p,'Resume '+series.title).click();await saved(p)
    const actual=JSON.parse(await disk.read(file))
    assert.deepEqual(actual.titles[0],data.titles[0]);assert.deepEqual(actual.titles[1],{...data.titles[1],watchStatus:'Watching',updatedAt:actual.updatedAt})
    assert.equal(actual.revision,data.revision+1);assert.equal(disk.writes(file),1)
    await ctx.close()
  }
  // New progress entry point fails closed exactly like Overview if the local
  // recovery journal cannot be staged. Don't claim a successful write.
  {
    const file='progress-quota.json',{p,ctx}=await open(fixture,file,320,640,'dark')
    await nav(p,'Library');await b(p,'Log episode · '+series.title).click();await f(p,'Episode watched').selectOption('2')
    await p.evaluate(()=>{
      const original=window.IDBObjectStore.prototype.put
      window.IDBObjectStore.prototype.put=function(){window.IDBObjectStore.prototype.put=original;throw new DOMException('Synthetic quota failure','QuotaExceededError')}
    })
    await b(p,'Save episode').click()
    await p.getByRole('dialog',{name:'Log episode'}).getByRole('alert').filter({hasText:'File save was not confirmed'}).waitFor()
    assert(await b(p,'Save episode').isDisabled())
    assert.equal(await disk.read(file),raw(fixture));assert.equal(disk.writes(file),0)
    await b(p,'Cancel').click();await focus(p,region(p,'Library results'))
    await ctx.close()
  }
  assert.deepEqual(errors,[])
  await writeFile('.local/ux-daily/layout.json',JSON.stringify(report,null,2))
  log('PASS: '+report.length+' production Library responsive/default-font/theme states plus 8 real pending/settled font layouts, full selected option fit, filter and keyboard focus, direct progress/add/start/resume exact file writes, quota failure, re-open, and file transfer guidance.')
  for(const r of report)log(JSON.stringify(r))
}finally{await browser.close();await server.close();await disk.dispose()}
