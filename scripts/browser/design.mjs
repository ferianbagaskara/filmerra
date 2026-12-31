import { buttonName } from './accessible-name.mjs'
import { installFilePicker, selectFile, openFixture, reconnect } from './native-file.mjs'
/* global window, document, getComputedStyle, innerWidth, DOMException */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { switchTheme } from './theme.mjs'

// Synthetic records reproduce the approved concept's real metrics without importing
// concepts or mocked UI into production. This exercises the actual validated library.
const fixture = JSON.parse(await readFile('example-filmerra-data.json', 'utf8'))
const doc = { ...fixture, datasetId: randomUUID(), titles: [] }
const record = (type, name, status, extra = {}) => ({
  id: randomUUID(), title: name, type, releaseYear: 2024, watchStatus: status,
  myRating: null, watchPriority: null, category: [], watchingExperience: [],
  notes: null,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  ...(type === 'Movie' ? {} : { seasonProgress: [] }), ...extra,
})
doc.vocabularies = { categories: ['Mystery', 'Drama', 'Adventure'], watchingExperiences: ['Immersive', 'Emotional', 'Relaxing'] }
for (let i = 0; i < 13; i++) {
  const extra = i === 0 ? {myRating:'A',category:['Mystery','Drama'],watchingExperience:['Immersive'],createdAt:'2026-12-22T00:00:00Z',updatedAt:'2026-12-22T00:00:00Z'} :
    i === 1 ? {myRating:'S',category:['Drama'],watchingExperience:['Emotional'],createdAt:'2026-12-19T00:00:00Z',updatedAt:'2026-12-19T00:00:00Z'} :
      i === 2 ? {myRating:'B',category:['Adventure'],watchingExperience:['Relaxing'],createdAt:'2026-12-16T00:00:00Z',updatedAt:'2026-12-16T00:00:00Z'} : {}
  doc.titles.push(record('Movie', ['Paper Observatory','The Quiet Coast','The Last Lantern'][i] ?? `Synthetic movie ${i}`, 'Completed',
    extra))
}
doc.titles.push(record('Movie','North Window','Watching'))
for (let i = 0; i < 3; i++) doc.titles.push(record('Movie',i === 0 ? 'LongUnbrokenSyntheticTitleForNarrowViewportTestingWithoutPrivateData' : `Unstarted movie ${i}`, 'Not Started',{watchPriority:i===0?'P1':null}))
const season = (seasonNumber, episodesWatched, episodeCount) => ({seasonNumber, episodesWatched, episodeCount})
doc.titles.unshift(record('Series','Cloudline Station','Watching',{seasonProgress:[season(2,3,8)]}))
doc.titles.push(record('Series','Completed series A','Completed',{seasonProgress:[season(1,12,12),season(2,6,6)]}))
doc.titles.push(record('Series','Completed series B','Completed',{seasonProgress:[season(1,13,13)]}))
for (let i = 0; i < 8; i++) doc.titles.push(record('Series',`Unstarted series ${i}`, 'Not Started',{watchPriority:i===0?'P2':null}))

const server = await preview({preview:{host:'127.0.0.1',port:0}})
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({executablePath: env.CHROMIUM_PATH})
const context = await browser.newContext({viewport:{width:1440,height:900},colorScheme:'light',locale:'en-US'})
context.setDefaultTimeout(5000)
const page = await context.newPage()
const errors = [], report = []
page.on('pageerror',error=>errors.push(error.message))
page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())})
const b = (name,target=page) => target.getByRole('button',{name:buttonName(name),exact:true})
const nav = name=>page.getByRole('button',{name:buttonName(name),exact:true})
const screenshot = (name,width,theme)=>page.screenshot({path:`.local/erra-${name}-${width}-${theme}.png`})
const compare = async () => page.evaluate(() => {
  const rect = selector => {const e=document.querySelector(selector),r=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:r.x,y:r.y,w:r.width,h:r.height,font:c.fontSize,radius:c.borderRadius,padding:c.paddingLeft}}
  const shell = rect('.shell-grid'), brand = rect('.brand-lockup'), utilities = rect('.header-utilities'), dock = rect('nav'), heading = rect('.page-heading h1'), metrics = rect('.overview-metrics'), card = rect('.metric-card')
  const navItems = [...document.querySelectorAll('nav button')].map(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,font:getComputedStyle(e).fontSize}})
  const utilityItems = [...document.querySelectorAll('.header-utilities button')].map(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,font:getComputedStyle(e).fontSize}})
  const next = rect('[aria-labelledby=continue-heading]'), value = rect('.metric-card > dd:not(.metric-detail)')
  return {shell,brand,utilities,dock,heading,metrics,card,value,navItems,utilityItems,next,overflow:document.documentElement.scrollWidth>innerWidth||document.body.scrollWidth>innerWidth,innerWidth}
})
try {
  await mkdir('.local',{recursive:true})
  await installFilePicker(page)
  await page.goto(base+'#overview')
  await selectFile(page,JSON.stringify(doc))
  await b('Open library').click()
  await page.getByText('Saved to file',{exact:true}).waitFor()
  await nav('Overview').click()
  await page.getByRole('heading',{name:'Recently added'}).waitFor()
  assert.equal(await page.getByRole('region',{name:'Recently added'}).locator('time').first().getAttribute('datetime'),'2026-12-22T00:00:00Z')
  const metrics = page.getByRole('region',{name:'Viewing summary'})
  assert.deepEqual(await metrics.locator('.metric-card > dd:not(.metric-detail)').allTextContents(),['28','15','2','11'])
  await nav('Insights').click()
  const priorities = page.getByRole('region',{name:'Watchlist priorities'})
  await priorities.waitFor()
  assert.deepEqual(await priorities.locator('dt').allTextContents(),['P1','P2','P3','P4','P5','Unassigned'])
  assert.deepEqual(await priorities.locator('dd').allTextContents(),['1','1','0','0','0','9'])
  const seasonProgress=page.getByRole('region',{name:'Series progress'})
  await seasonProgress.getByText(/87.2% of known episodes watched/).waitFor()
  await seasonProgress.getByText(/4 of 4 tracked seasons have episode totals/).waitFor()
  await seasonProgress.getByText('34 of 39 known episodes watched',{exact:true}).waitFor()
  await nav('Overview').click()
  await metrics.waitFor()
  for (const width of [1440,1200,1120,1024,960,768,390,320]) {
    await page.setViewportSize({width,height:900})
    for (const theme of ['light','dark']) {
      if (await page.locator('html').getAttribute('data-theme') !== theme) await switchTheme(page,theme)
      await nav('Overview').click()
      await metrics.waitFor()
      await page.evaluate(()=>window.scrollTo(0,0))
      const m = await compare()
      assert(!m.overflow, `${width}/${theme}: horizontal overflow`)
      assert(m.brand.x+m.brand.w <= (width>=960?m.dock.x:m.utilities.x)+1,`${width}/${theme}: brand overlap`)
      assert(m.utilities.x+m.utilities.w <= width+1)
      assert.equal(m.shell.h,width>=960?82:76)
      assert.equal(m.heading.font,'20px')
      if (width>=960) {
        assert(m.dock.x+m.dock.w<=m.utilities.x+1,`${width}/${theme}: dock overlap`)
        assert.equal(m.dock.h,50)
        assert(m.navItems.every(x=>x.h===40&&x.font==='14px'))
        assert(m.utilityItems.every(x=>x.h===40))
        assert.equal(m.utilityItems[0].font,'14px')
        assert.equal(m.metrics.y,128)
        assert.equal(m.card.radius,'24px')
        assert.equal(m.card.padding,'20px')
        assert.equal(m.value.font,'30px')
        assert(m.card.h>=156)
        assert.equal(m.next.y,m.metrics.y+m.metrics.h+16)
        if (width>=1120) assert(Math.abs(m.dock.x+m.dock.w/2-width/2)<=1,'Desktop dock should be centered when it fits')
      } else {
        assert(m.navItems.every(x=>x.w>=44&&x.h>=44))
        assert(m.utilityItems.every(x=>x.w>=44&&x.h>=44))
        assert.equal(m.card.radius,'16px')
        assert.equal(m.card.padding,'16px')
        assert.equal(m.value.font,'24px')
        assert.equal(m.dock.h,62)
        await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight))
        const last=await page.getByRole('region',{name:'Viewing breakdown'}).boundingBox(), dock=await page.getByRole('navigation',{name:'Main'}).boundingBox()
        assert(last.y+last.height<=dock.y+1,'Last content must clear floating navigation')
        await page.evaluate(()=>window.scrollTo(0,0))
      }
      if (width===1440) {assert.equal(m.shell.w,1200);assert.equal(m.metrics.x,144);assert.equal(m.metrics.w,1152);assert.equal(m.card.h,156)}
      report.push({width,theme,...m})
      if ([1440,390,320].includes(width)) {
        await screenshot('overview',width,theme)
        for (const name of ['Library','Watchlist','Insights']) {
          await nav(name).click();await page.getByRole('heading',{name,exact:true}).waitFor();await page.evaluate(()=>window.scrollTo(0,0))
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
          if(name==='Library'||name==='Watchlist') assert(await page.locator('.status-pill, .priority-badge').evaluateAll(es=>
            es.every(e=>['flex','inline-flex'].includes(getComputedStyle(e).display)&&parseFloat(getComputedStyle(e).borderRadius)>12)))
          await screenshot(name.toLowerCase(),width,theme)
        }
        await b('Add title').click()
        const dialog=page.getByRole('dialog',{name:'Add title',exact:true});await dialog.waitFor()
        const box=await dialog.boundingBox();assert(box.x>=0&&box.x+box.width<=width&&box.y>=0&&box.y+box.height<=900)
        if(width===1440)assert.equal(box.width,560)
        const titleInput=page.getByLabel('Title',{exact:true})
        const input=await titleInput.boundingBox();assert(input.height>=(width>=960?40:44))
        if(width<544)assert.equal(await titleInput.evaluate(e=>getComputedStyle(e).fontSize),'16px')
        await dialog.screenshot({path:`.local/erra-editor-${width}-${theme}.png`})
        await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await b('Add title').and(page.locator(':focus')).waitFor()
        await nav('Overview').click();await metrics.waitFor()
      }
    }
  }
  await page.setViewportSize({width:1440,height:900})
  await b('Files').click()
  const download=page.waitForEvent('download');await b('Download backup JSON').click()
  assert.deepEqual(JSON.parse(await readFile(await (await download).path(),'utf8')),doc)
  await page.keyboard.press('Escape')
  await nav('Library').click()
  await b('Edit Paper Observatory').click()
  await page.getByRole('button',{name:/^Details & notes/}).click()
  await page.getByLabel('Notes',{exact:true}).fill('Synthetic QA failure')
  await page.evaluate(() => {
    const proto = window.IDBObjectStore.prototype
    const original = proto.put
    proto.put = function () { proto.put = original; throw new DOMException('Synthetic quota failure','QuotaExceededError') }
  })
  await b('Save title').click()
  await page.getByText('Unsaved changes',{exact:true}).waitFor()
  for (const width of [960,390,320]) {
    await page.setViewportSize({width,height:900})
    assert(await page.evaluate(()=>{
      const [brand,dock,utilities] = [...document.querySelector('.shell-grid').children].map(e=>e.getBoundingClientRect())
      return brand.right <= (innerWidth>=960?dock.left:utilities.left)+1 &&
        (innerWidth<960||dock.right<=utilities.left+1) && utilities.right<=innerWidth &&
        document.documentElement.scrollWidth<=innerWidth
    }), `The real unsaved-status header must fit at ${width}px`)
  }
  assert.equal(await page.getByLabel('Notes',{exact:true}).inputValue(),'Synthetic QA failure')
  await b('Close editor').click();await b('Discard changes').click()
  await reconnect(page)
  await page.getByText('Saved to file',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  const sample=await browser.newPage({viewport:{width:1440,height:900}})
  await installFilePicker(sample); await sample.goto(base);await openFixture(sample);await sample.getByText('Example library · synthetic records',{exact:true}).waitFor()
  assert.equal((await sample.locator('.overview-metrics').boundingBox()).y,128,'Sample label should not shift desktop cards')
  await sample.close()
  const touch=await browser.newPage({viewport:{width:1024,height:900},hasTouch:true})
  await installFilePicker(touch); await touch.goto(base);await openFixture(touch);await touch.getByRole('heading',{name:'Overview',exact:true}).waitFor()
  assert(await touch.locator('nav button, .header-utilities button').evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44)))
  assert(await touch.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await touch.close()
  // Short mobile and a 200%-zoom-equivalent CSS viewport: retain real menu,
  // title editor and AI Sync actions inside the screen, including their footer.
  const short = []
  for (const [width,height] of [[320,480],[390,568],[720,450]]) {
    await page.setViewportSize({width,height})
    const inside=box=>box && box.x>=0 && box.y>=0 && box.x+box.width<=width+1 && box.y+box.height<=height+1
    const openMenu=async()=>{
      if(await b('Files').getAttribute('aria-expanded')!=='true')await b('Files').click()
      await page.getByRole('region',{name:'Library file actions'}).waitFor()
    }
    await openMenu()
    const menu=await page.locator('.file-menu').boundingBox()
    assert(inside(menu));await page.keyboard.press('Escape')
    await b('Add title').click()
    const editor=page.getByRole('dialog',{name:'Add title',exact:true})
    await editor.waitFor()
    const editorBox=await editor.boundingBox(),save=await b('Save title').boundingBox()
    assert(inside(editorBox)&&inside(save))
    await editor.screenshot({path:`.local/erra-short-editor-${width}x${height}.png`})
    await page.keyboard.press('Escape');await editor.waitFor({state:'hidden'})
    await openMenu();await b('AI Sync (Prompt & Merge)').click()
    const sync=page.getByRole('dialog',{name:'AI Sync',exact:true})
    await sync.waitFor()
    const syncBox=await sync.boundingBox(),cancel=await sync.getByRole('button',{name:'Cancel',exact:true}).boundingBox()
    assert(inside(syncBox)&&inside(cancel))
    await sync.screenshot({path:`.local/erra-short-ai-${width}x${height}.png`})
    await sync.getByRole('button',{name:'Cancel',exact:true}).click()
    await sync.waitFor({state:'hidden'})
    if(await b('Files').getAttribute('aria-expanded')==='true')await page.keyboard.press('Escape')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    short.push({width,height,menu,editor:editorBox,save,sync:syncBox,cancel})
  }
  assert.deepEqual(errors,[])
  await writeFile('.local/erra-short-layout-report.json',JSON.stringify(short,null,2))
  await writeFile('.local/erra-layout-report.json', JSON.stringify(report,null,2))
  log('Erra layout verified: 16 viewport/theme combinations, equal desktop rhythm, sample labeling, keyboard/dialog, populated views and exact backup.')
} finally {await browser.close();await server.close()}
