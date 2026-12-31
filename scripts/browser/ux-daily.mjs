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
async function open(data,file,width,height,theme,font=16) {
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
  await p.goto(base)
  await b(p,'Open existing file').click();await b(p,'Open library').click();await saved(p)
  await p.evaluate(()=>document.fonts.ready)
  assert.equal(await p.locator('html').evaluate(e=>getComputedStyle(e).fontSize),font+'px')
  return {p,ctx}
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
try {
  await mkdir('.local/ux-daily',{recursive:true})
  for(const [width,height,font] of [[320,640,16],[390,844,16],[1440,900,16],[320,480,20],[960,720,20]])for(const theme of ['light','dark']){
    const file='daily-'+width+'-'+font+'-'+theme+'.json'
    const {p,ctx}=await open(fixture,file,width,height,theme,font)
    await nav(p,'Library');await b(p,'Edit '+series.title).waitFor()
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
    if(width<=390&&font===16){
      assert(box.height<300,'default search/filter card must remain at least 120px shorter than the original 422px')
      assert(firstStatus.y+firstStatus.height<=(await p.locator('nav').boundingBox()).y+1,'first status fully visible above dock')
      assert(firstStatus.y<firstRating.y&&firstRating.y<(await row.locator('.cell-label').filter({hasText:'Category'}).boundingBox()).y,'mobile status and rating ahead of secondary tags')
    }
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
    await p.reload();await b(p,'Open existing file').click();await b(p,'Open library').click();await saved(p)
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
  log('PASS: '+report.length+' production Library responsive/default-font/theme states, full selected option fit, filter and keyboard focus, direct progress/add/start/resume exact file writes, quota failure, re-open, and file transfer guidance.')
  for(const r of report)log(JSON.stringify(r))
}finally{await browser.close();await server.close();await disk.dispose()}
