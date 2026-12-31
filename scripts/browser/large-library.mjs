import { acknowledgeLegacy } from './welcome-contract.mjs'
import { buttonName } from './accessible-name.mjs'
/* global document, window */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { gzipSync } from 'node:zlib'
import { Buffer } from 'node:buffer'
import { argv, env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { syntheticDisk } from './synthetic-disk.mjs'

// Production-app correctness check and diagnostic benchmark, not a machine-speed
// budget. CI checks data/interaction outcomes; local --benchmark reports median
// of three fresh contexts by default (or FILMERRA_PERF_RUNS, 1..10).
const runs=Number(env.FILMERRA_PERF_RUNS??(argv.includes('--benchmark')?3:1))
assert(Number.isInteger(runs)&&runs>=1&&runs<=10,'FILMERRA_PERF_RUNS must be 1..10')
const sample=JSON.parse(await readFile('example-filmerra-data.json','utf8'))
const [movie,series]=sample.titles
const total=1000,seriesCount=400
const statuses=['Not Started','Watching','On Hold','Completed','Dropped']
const ratings=['C','B','A','S','D',null]
const priorities=['P1','P2','P3','P4','P5',null]
const categories=['Action','Animation','Drama','Mystery','Sci-Fi','Documentary','Fantasy','Comedy','Thriller','Adventure']
const experiences=['Immersive','Emotional','Slow-burn','Lighthearted','Tense','Thought-provoking']
const titles=Array.from({length:total},(_,i)=>{
  const isSeries=i%5<2,instant=new Date(Date.UTC(2024,0,1)+i*3600000).toISOString()
  const title={...(isSeries?series:movie),id:'00000000-0000-4000-8000-'+(i+0x1000).toString(16).padStart(12,'0'),
    title:`Synthetic viewing title ${String(i).padStart(4,'0')}${i%13===0?' — seasonal anthology':''}`,
    releaseYear:1995+i%31,watchStatus:statuses[i%5],myRating:ratings[i%6],watchPriority:priorities[i%6],
    category:[categories[i%10],categories[(i+3)%10]],watchingExperience:i%7===0?[]:[experiences[i%6]],
    notes:i%3===0?'Synthetic personal note about this title and its character development.':null,createdAt:instant,updatedAt:instant}
  if(isSeries)title.seasonProgress=Array.from({length:3},(_,s)=>({seasonNumber:s+1,episodesWatched:s===0?10:s===1?5:2,episodeCount:s===2&&i%2===0?null:10}))
  return title
})
const fixture={...sample,revision:0,titles,vocabularies:{categories,watchingExperiences:experiences}}
const raw=JSON.stringify(fixture,null,2),target=titles.at(-1)
assert.equal(titles.filter(t=>t.type==='Series').length,seriesCount)
const disk=await syntheticDisk()
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const base=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:env.CHROMIUM_PATH})
const measurements=[],errors=[]
const b=(p,n)=>p.getByRole('button',{name:buttonName(n),exact:true})
const nav=(p,n)=>p.getByRole('navigation',{name:'Main'}).getByRole('button',{name:buttonName(n),exact:true}).click()
async function one(index){
  const name=`large-${index}.json`;await disk.put(name,raw)
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',colorScheme:index%2?'light':'dark',locale:'en-US'})
  context.setDefaultTimeout(20000);await disk.install(context,name)
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())})
  const result={}
  const measure=async(key,action)=>{const start=performance.now();await action();result[key]=Math.round(performance.now()-start)}
  const rows=count=>page.waitForFunction(count=>document.querySelectorAll('.records tbody tr').length===count,count)
  try{
    await measure('welcomeMs',async()=>{await page.goto(base);await page.getByRole('heading',{name:'Your movie and series library'}).waitFor()})
    await measure('openAndOverviewMs',async()=>{
      await acknowledgeLegacy(page);await b(page,'Open existing file').click();await page.getByText(/1000 titles · Revision 0/).waitFor()
      await b(page,'Open library').click();await page.getByText('Saved to file',{exact:true}).waitFor();await page.getByRole('region',{name:'Viewing summary'}).waitFor()
    })
    assert.equal(await page.locator('.metric-card').first().locator('dd').first().textContent(),'1000')
    assert.equal(await page.locator('.continue-card').count(),200)
    assert.equal(await disk.read(name),raw,'Opening a large existing file does not rewrite it')
    await measure('libraryMs',async()=>{await nav(page,'Library');await rows(total)})
    result.domElements=await page.evaluate(()=>document.getElementsByTagName('*').length)
    assert.equal(await page.locator('.inline-title-select').count(),total*2)
    await measure('sortMs',async()=>{
      await page.getByRole('combobox',{name:'Sort by',exact:true}).selectOption('rating')
      await page.waitForFunction(()=>document.querySelector('.records tbody tr [data-field="myRating"]')?.value==='S')
    })
    const search=page.getByRole('searchbox',{name:'Search titles',exact:true})
    await measure('filterMs',async()=>{await search.fill('Synthetic viewing title 0999');await rows(1)})
    assert.equal(await b(page,'Edit '+target.title).count(),1)
    // Keep the same selected data through narrow-card layout and full editor.
    await page.setViewportSize({width:320,height:640});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
    const rating=page.getByRole('combobox',{name:'Rating for '+target.title,exact:true})
    assert.equal(await rating.inputValue(),target.myRating)
    await b(page,'Edit '+target.title).click();const modal=page.getByRole('dialog',{name:'Edit title'});await modal.waitFor()
    assert.equal(await modal.getByLabel('Title',{exact:true}).inputValue(),target.title)
    await modal.getByRole('button',{name:'Cancel',exact:true}).click();await modal.waitFor({state:'hidden'})
    await page.setViewportSize({width:1440,height:900})
    await measure('verifiedInlineSaveMs',async()=>{
      await rating.selectOption('A');await page.getByRole('status').filter({hasText:`Rating for ${target.title} saved to file.`}).waitFor()
    })
    const updated=JSON.parse(await disk.read(name))
    assert.deepEqual(updated,{...fixture,revision:1,updatedAt:updated.updatedAt,titles:[...titles.slice(0,-1),{...target,myRating:'A',updatedAt:updated.updatedAt}]})
    assert.equal(disk.writes(name),1)
    await measure('clearFilterMs',async()=>{await search.fill('');await rows(total)})
    await measure('watchlistMs',async()=>{await nav(page,'Watchlist');await rows(200)})
    await measure('insightsMs',async()=>{await nav(page,'Insights');await page.getByRole('heading',{name:'Completion and status',exact:true}).waitFor()})
    await page.getByText(/200 of 1000 library titles/).waitFor();await page.getByText(/400 of 400 series have season records/).waitFor()
    // Large BYO-LLM export still obeys blank-field eligibility, omits notes and
    // progress, and closes without mutating any library or file bytes.
    await measure('prepareAIExportMs',async()=>{await b(page,'Files').click();await b(page,'AI Sync (Prompt & Merge)').click();await page.getByRole('dialog',{name:'AI Sync'}).waitFor()})
    const pending=page.waitForEvent('download');await b(page,'Download enrichment JSON').click();const exportedRaw=await readFile(await(await pending).path(),'utf8'),exported=JSON.parse(exportedRaw)
    assert.equal(exported.datasetId,fixture.datasetId);assert.equal(exported.baseRevision,1)
    assert.equal(exported.titles.length,total)
    assert.equal(exported.titles.filter(t=>t.eligibleFields.length>0).length,titles.filter(t=>t.watchPriority===null||t.category.length===0||t.watchingExperience.length===0).length)
    assert(exported.titles.every(t=>!('notes'in t)&&!('seasonProgress'in t)&&!('legacy'in t)))
    result.aiExportBytes=Buffer.byteLength(exportedRaw)
    await b(page,'Cancel').click();assert.equal(await disk.writes(name),1)
    assert.equal(await page.getByRole('heading',{name:'Insights',exact:true}).count(),1)
    return result
  }finally{await context.close()}
}
try{
  for(let i=0;i<runs;i++)measurements.push(await one(i))
  assert.deepEqual(errors,[])
  const median=key=>{const values=measurements.map(x=>x[key]).sort((a,b)=>a-b);return Math.round((values[Math.floor((runs-1)/2)]+values[Math.ceil((runs-1)/2)])/2)}
  const medians=Object.fromEntries(Object.keys(measurements[0]).map(key=>[key,median(key)]))
  const assets=[];for(const name of await readdir('dist/assets')){
    const data=await readFile(join('dist/assets',name));assets.push({name,bytes:data.length,gzipBytes:name.endsWith('.js')||name.endsWith('.css')?gzipSync(data).length:undefined})
  }
  log(JSON.stringify({runs,titles:total,series:seriesCount,seriesSeasonRecords:seriesCount*3,libraryBytes:Buffer.byteLength(raw),chromium:browser.version(),measurements,medians,assets},null,2))
  log('PASS: 1,000-title production library, exact file save, filters/sort, single rendered row tree, narrow editor, watchlist/insights, large AI export; timings are informational only.')
}finally{await browser.close();await server.httpServer.close();await disk.dispose()}
