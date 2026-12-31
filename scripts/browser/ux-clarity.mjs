import { acknowledgeLegacy } from './welcome-contract.mjs'
/* global document, window, getComputedStyle, structuredClone */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { mkdir, readFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { syntheticDisk } from './synthetic-disk.mjs'
import { buttonName } from './accessible-name.mjs'

const fixture=JSON.parse(await readFile('example-filmerra-data.json','utf8'))
const disk=await syntheticDisk(), errors=[], reports=[]
const browser=await chromium.launch({executablePath:env.CHROMIUM_PATH})
const server=await preview({preview:{host:'127.0.0.1',port:0}}), base=server.resolvedUrls.local[0]
const b=(p,name)=>p.getByRole('button',{name:buttonName(name),exact:true})
async function geometry(p,label){
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),label+' horizontal overflow')
  const footer=p.locator('.editor-footer')
  if(await footer.count()){
    const r=await footer.boundingBox()
    assert(r.y>=0&&r.y+r.height<=p.viewportSize().height+1,label+' footer remains reachable')
  }
}
async function readable(locator,label){
  for(const e of await locator.all()) if(await e.isVisible())
    assert(await e.evaluate(e=>parseFloat(getComputedStyle(e).fontSize))>=14,label+' task guidance must be at least 14px')
}
try{
  await mkdir('.local/ux-clarity',{recursive:true})
  const cases=[
    {name:'partial',seasons:[{seasonNumber:1,episodesWatched:8,episodeCount:8},{seasonNumber:2,episodesWatched:3,episodeCount:null}],summary:'100% of known episodes watched',coverage:'1 of 2 tracked seasons have episode totals.',warning:'Partial coverage, not whole-series completion.'},
    {name:'known',seasons:[{seasonNumber:1,episodesWatched:4,episodeCount:8}],summary:'50% of known episodes watched',coverage:'1 of 1 tracked seasons have episode totals.',warning:'This measures recorded episodes, not whole-series completion.'},
    {name:'unknown',seasons:[{seasonNumber:1,episodesWatched:3,episodeCount:null}],coverage:'0 of 1 tracked seasons have episode totals.'},
    {name:'untracked',seasons:[],coverage:'0 of 0 tracked seasons have episode totals.'},
  ]
  for(const width of [320,390,960,1440])for(const theme of ['light','dark'])for(const sample of cases){
    const data=structuredClone(fixture),series=data.titles.find(t=>t.type==='Series')
    series.seasonProgress=sample.seasons
    data.titles.find(t=>t.type==='Movie').watchPriority='P2' // complete title still appears in the AI export
    const raw=JSON.stringify(data),file=`${sample.name}-${width}-${theme}.json`
    await disk.put(file,raw)
    const ctx=await browser.newContext({viewport:{width,height:width===320?640:900},colorScheme:theme,serviceWorkers:'block'})
    await disk.install(ctx,file)
    const p=await ctx.newPage();p.setDefaultTimeout(6000)
    p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    p.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())})
    await p.goto(base)
    assert.equal(await b(p,'Check for previous copy').count(),0)
    await acknowledgeLegacy(p);await b(p,'Open existing file').click();await b(p,'Open library').click();await b(p,'Files: Saved to file').waitFor()
    await b(p,'Insights').click()
    const progress=p.getByRole('region',{name:'Series progress'})
    await progress.getByText(sample.coverage,{exact:!!sample.summary}).waitFor()
    if(sample.summary){
      await progress.getByText(sample.summary,{exact:true}).waitFor()
      assert((await progress.locator('.series-progress-coverage').innerText()).includes(sample.warning))
      const order=await progress.evaluate(el=>[...el.children].map(e=>e.className))
      assert.equal(order[2],'series-progress-coverage','Coverage immediately follows rate, before chart')
      await readable(progress.locator('.series-progress-coverage'),'Coverage')
    }else{
      await progress.getByText('No tracked seasons with a known episode count. Enter a season total when you know it.',{exact:true}).waitFor()
      assert.equal(await progress.locator('.insight-rate').count(),0,'No invented percent without denominator')
    }
    await geometry(p,`${width}/${theme}/${sample.name}`)
    if(sample.name==='partial'){
      await progress.scrollIntoViewIfNeeded()
      if(width===320||width===1440)await p.screenshot({path:`.local/ux-clarity/insights-${width}-${theme}.png`,fullPage:true})
      await b(p,'Add title').click()
      const editor=p.getByRole('dialog',{name:'Add title'})
      await readable(editor.locator('.editor-field label,.editor-help,.editor-disclosure strong,.editor-disclosure > span > span'),'Editor')
      await editor.getByRole('button',{name:/^Optional AI tags/}).click()
      await readable(editor.locator('.editor-help'),'Optional editor guidance')
      await p.keyboard.press('Escape')
      await b(p,'Files').click();await b(p,'AI Sync (Prompt & Merge)').click()
      const ai=p.getByRole('dialog',{name:'AI Sync'})
      await ai.getByRole('heading',{name:'Step 1 of 2: Export and prompt',exact:true}).waitFor()
      await ai.getByText(/the AI service receives every title, not only those with blank fields/).waitFor()
      await ai.getByText(/Filmerra does not send it for you/).waitFor()
      const actionOrder=await ai.evaluate(el=>[...el.querySelectorAll('button,textarea')].map(e=>e.tagName==='TEXTAREA'?e.getAttribute('aria-labelledby'):e.textContent))
      assert(actionOrder.indexOf('Copy prompt + JSON')<actionOrder.indexOf('ai-prompt-label'),'Primary copy precedes long prompt preview')
      const exportDownload=p.waitForEvent('download')
      await b(ai,'Download enrichment JSON').click()
      const exported=JSON.parse(await readFile(await (await exportDownload).path(),'utf8'))
      assert.equal(exported.titles.length,data.titles.length,'Sharing disclosure covers all titles, not only eligible ones')
      assert(exported.titles.some(t=>t.eligibleFields.length===0),'Complete titles are included too')
      assert(exported.titles.every(t=>'id' in t&&'type' in t&&'releaseYear' in t),'Disclosed matching IDs and title metadata')
      assert(exported.titles.every(t=>!('notes' in t)&&!('seasonProgress' in t)&&!('legacy' in t)&&!('createdAt' in t)),'Omitted private history')
      assert('vocabularies' in exported,'Vocabulary lists included as disclosed')
      await b(ai,'Continue to import').click()
      await ai.getByRole('heading',{name:'Step 2 of 2: Import and review',exact:true}).waitFor()
      await ai.getByLabel('Paste response JSON',{exact:true}).fill('{broken')
      await b(ai,'Review pasted JSON').click();await ai.locator('#ai-response-error').waitFor()
      await readable(ai.locator('#ai-response-error'),'AI error')
      await geometry(p,`${width}/${theme}/AI error`)
      await p.keyboard.press('Escape')
    }
    assert.equal(await disk.read(file),raw,'Exploration and cancelled review do not change exact file bytes')
    assert.equal(disk.writes(file),0)
    reports.push(`${width}/${theme}/${sample.name}`)
    await ctx.close()
  }
  assert.deepEqual(errors,[])
  log(`PASS: ${reports.length} production UX clarity states; known/unknown episode coverage, typography, responsive geometry, optional AI instructions, invalid response and unchanged synthetic file bytes.`)
}finally{await browser.close();await server.close();await disk.dispose()}
