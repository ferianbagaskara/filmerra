import { buttonName } from './accessible-name.mjs'
/* global window, document, navigator */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { readFile, mkdir } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

// Role-level computed styling in the actual app, not CSS-source string checks.
// The only substituted boundary is the OS picker; OPFS stores synthetic bytes.
const fixture=JSON.parse(await readFile('example-filmerra-data.json','utf8'))
fixture.titles.push({...fixture.titles[0],id:'00000000-0000-4000-8000-000000001234',title:'Border check sample',watchStatus:'Not Started',myRating:'A',watchPriority:'P1'})
const raw=JSON.stringify(fixture)
const browser=await chromium.launch({executablePath:env.CHROMIUM_PATH})
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const base=server.resolvedUrls.local[0]
const palettes={
  light:{structural:'rgb(230, 232, 236)',control:'rgb(125, 133, 145)',focus:'rgb(17, 17, 17)',active:'rgb(31, 41, 55)',activeInk:'rgb(255, 255, 255)',subtle:'rgb(238, 240, 243)',danger:'rgb(185, 28, 28)'},
  dark:{structural:'rgb(42, 48, 60)',control:'rgb(130, 140, 156)',focus:'rgb(243, 244, 246)',active:'rgb(243, 244, 246)',activeInk:'rgb(17, 17, 17)',subtle:'rgb(34, 39, 49)',danger:'rgb(252, 165, 165)'},
}
const failures=[],errors=[]
let checks=0
function expect(condition,message,actual=''){
  checks++
  if(!condition)failures.push(`${message}${actual?`: ${actual}`:''}`)
}
const measure=loc=>loc.evaluateAll(nodes=>nodes.map(e=>{
  const c=window.getComputedStyle(e),r=e.getBoundingClientRect()
  const read=side=>({width:c[`border${side}Width`],style:c[`border${side}Style`],color:c[`border${side}Color`]})
  return {name:e.getAttribute('aria-label')||e.innerText||e.value||e.className,edges:['Top','Right','Bottom','Left'].map(read),
    radius:c.borderRadius,background:c.backgroundColor,color:c.color,opacity:c.opacity,disabled:!!e.disabled,
    focusVisible:e.matches(':focus-visible'),outline:{width:c.outlineWidth,style:c.outlineStyle,color:c.outlineColor,offset:c.outlineOffset},
    box:{width:r.width,height:r.height}}
}))
const framed=(state,color)=>state.edges.every(edge=>edge.width==='1px'&&edge.style==='solid'&&edge.color===color)
const borderless=state=>state.edges.every(edge=>edge.width==='0px'||edge.style==='none'||edge.color==='rgba(0, 0, 0, 0)')
const focusRing=(state,color)=>state.outline.width==='2px'&&state.outline.style==='solid'&&state.outline.color===color&&state.outline.offset==='2px'
async function run(width,theme){
  const context=await browser.newContext({viewport:{width,height:800},colorScheme:theme,serviceWorkers:'block'})
  context.setDefaultTimeout(6000)
  await context.addInitScript(()=>{
    window.__hold=false
    const handle=async()=>{
      const h=await(await navigator.storage.getDirectory()).getFileHandle('border-roles.json',{create:true})
      return {name:'border-roles.json',getFile:()=>h.getFile(),queryPermission:async()=> 'granted',requestPermission:async()=> 'granted',createWritable:async opt=>{
        if(window.__hold)await new Promise(resolve=>{window.__release=resolve})
        return h.createWritable(opt)
      }}
    }
    window.__seed=async bytes=>{const h=await handle(),w=await h.createWritable();await w.write(bytes);await w.close()}
    window.__bytes=async()=> (await(await(await handle()).getFile()).text())
    window.showOpenFilePicker=async()=>[await handle()];window.showSaveFilePicker=handle
  })
  const p=await context.newPage(),c=palettes[theme],tag=`${width}/${theme}`
  p.on('pageerror',error=>errors.push(error.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  p.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())})
  const b=name=>p.getByRole('button',{name:buttonName(name),exact:true})
  const nav=name=>p.getByRole('navigation',{name:'Main'}).getByRole('button',{name:buttonName(name),exact:true})
  async function role(locator,label,kind,radius){
    const states=await measure(locator)
    expect(states.length>0,`${tag} ${label} exists`)
    for(const s of states){
      expect(kind==='borderless'?borderless(s):framed(s,c[kind]),`${tag} ${label}: ${s.name} ${kind}`,JSON.stringify(s.edges))
      if(radius)expect(s.radius===radius,`${tag} ${label} input radius`,s.radius)
    }
    return states
  }
  async function hover(locator,label,kind){
    const l=locator.first();await l.scrollIntoViewIfNeeded();await l.hover()
    const [state]=await role(l,label+' hover',kind)
    if(state){
      expect(state.background===c.subtle,`${tag} ${label} hover fill`,state.background)
      expect(state.focusVisible||state.outline.style==='none',`${tag} ${label} hover doesn't add an outline`,JSON.stringify(state.outline))
    }
    await p.mouse.move(0,0)
  }
  async function keyboard(locator,label){
    await p.keyboard.press('Tab');await locator.first().focus()
    const [state]=await measure(locator.first())
    expect(state.focusVisible&&focusRing(state,c.focus),`${tag} ${label} keyboard focus`,JSON.stringify(state.outline))
  }
  async function nativeSelects(locator,label){
    const values=await locator.evaluateAll(nodes=>nodes.map(e=>{
      const c=window.getComputedStyle(e),a=e.nextElementSibling,r=a?.getBoundingClientRect()
      return {name:e.getAttribute('aria-label')||e.name||e.id,appearance:c.appearance,arrow:!!a?.classList.contains('native-select-arrow')&&r.width===16&&r.height===16&&window.getComputedStyle(a).pointerEvents==='none'}
    }))
    expect(values.length>0,`${tag} ${label} native selects exist`)
    for(const v of values)expect(v.appearance==='none'&&v.arrow,`${tag} ${label}: ${v.name} native bevel absent and chevron noninteractive`,JSON.stringify(v))
  }
  const noOverflow=()=>p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth&&document.body.scrollWidth<=window.innerWidth)
  try{
    await p.goto(base);await p.getByRole('heading',{name:'Your movie and series library'}).waitFor()
    await role(p.locator('.gate-card'),'welcome card','structural')
    await role(b('Open existing file'),'welcome primary','borderless')
    await role(b('Create new file'),'welcome create','control')
    await role(b('Try demo'),'welcome secondary','control')
    await role(b('Check for previous copy'),'welcome text link','borderless')
    await hover(b('Try demo'),'welcome secondary','control')
    await role(b('Settings'),'welcome settings','control')
    await hover(b('Settings'),'settings utility','control')
    await b('Settings').click()
    await role(p.locator('.settings-menu'),'welcome settings popover','structural')
    await role(p.locator('.appearance-segments'),'appearance group','structural')
    const appearance=await role(p.locator('.appearance-segments button'),'appearance options','borderless')
    expect(appearance.some(s=>s.background===c.active&&s.color===c.activeInk),`${tag} neutral active appearance`)
    await p.keyboard.press('Escape')
    await p.evaluate(bytes=>window.__seed(bytes),raw);await b('Open existing file').click();await b('Open library').click()
    await p.getByText('Saved to file',{exact:true}).waitFor()
    await role(p.getByRole('navigation',{name:'Main'}),'main dock (desktop or mobile)','structural')
    await role(p.locator('nav button'),'individual navigation items','borderless')
    const [active]=await measure(p.locator('nav [aria-current="page"]'))
    expect(active.background===c.active&&active.color===c.activeInk,`${tag} active navigation fill`)
    await role(b('Files'),'file utility','control');await hover(b('Files'),'file utility','control')
    await role(b('Add title'),'header primary','borderless')
    await role(p.locator('.metric-card'),'KPI cards','structural')
    await role(p.locator('.panel'),'overview sections','structural')
    await role(p.locator('.continue-card'),'continue card','structural')
    await role(p.locator('.continue-title'),'continue text title','borderless')
    const progress=p.locator('.continue-footer .editor-secondary')
    await role(progress,'progress secondary','control');await hover(progress,'progress secondary','control')
    await progress.click();const progressDialog=p.getByRole('dialog');await progressDialog.waitFor()
    await role(progressDialog,'progress dialog','structural');await role(progressDialog.locator('.editor-field :is(input,select,textarea)'),'progress fields','control','12px');await nativeSelects(progressDialog.locator('.editor-field select'),'progress')
    await role(progressDialog.getByRole('button',{name:'Cancel',exact:true}),'progress cancel','control');await hover(progressDialog.getByRole('button',{name:'Cancel',exact:true}),'progress cancel','control')
    await role(progressDialog.locator('.primary'),'progress primary','borderless')
    await progressDialog.getByRole('button',{name:'Cancel',exact:true}).click();await progressDialog.waitFor({state:'hidden'})
    // Inspect real file menu and AI dialog before editing any records.
    await b('Files').click();const fileMenu=p.locator('.file-menu');await fileMenu.waitFor()
    await role(fileMenu,'file popover','structural');await role(fileMenu.locator('.actions button'),'file menu rows','borderless')
    await hover(b('Download backup JSON'),'file row','borderless')
    const [separator]=await measure(fileMenu.locator('.file-menu-divider'))
    expect(separator.edges[0].width==='1px'&&separator.edges[0].color===c.structural&&separator.edges.slice(1).every(e=>e.width==='0px'),`${tag} file separator subtle`)
    await b('AI Sync (Prompt & Merge)').click();const sync=p.getByRole('dialog');await sync.waitFor()
    await role(sync,'AI Sync dialog','structural');await role(sync.locator('textarea'),'AI prompt field','control','12px')
    await role(sync.locator('.actions button:not(.primary)'),'AI secondary buttons','control');await hover(sync.getByRole('button',{name:'Copy prompt',exact:true}),'AI secondary','control')
    await role(sync.locator('.primary'),'AI primary','borderless');await role(sync.locator('.editor-text-button'),'AI text actions','borderless')
    await sync.getByRole('button',{name:'Cancel',exact:true}).click();await sync.waitFor({state:'hidden'})
    await nav('Library').click()
    await role(p.locator('.catalog-controls'),'filter card','structural')
    await role(p.locator('.catalog-search,.catalog-choice,.catalog-more'),'search/sort/filter boundaries','control');await role(p.locator('.catalog-search input,.catalog-choice select'),'nested input has no second frame','borderless');await nativeSelects(p.locator('.catalog-choice select:visible'),'filters')
    await hover(b('More filters'),'filter button','control')
    await role(p.locator('.catalog-type'),'type segment group','structural')
    await role(p.locator('.catalog-type button'),'type segment options','borderless')
    await role(p.locator(width>=960?'.records':'.records tbody tr'),'table frame or mobile cards','structural')
    if(width>=960)await role(p.locator('.records td'),'ordinary desktop table cells unboxed','borderless')
    await role(p.locator('.title-tags span'),'filled tag labels','borderless')
    await role(p.locator('.inline-title-select'),'inline selects','control','12px')
    const edit=p.getByRole('button',{name:'Edit Cloudline Station',exact:true})
    await role(p.locator('.record-edit'),'Library Edit','control','12px');await hover(edit,'Library Edit','control')
    await keyboard(edit,'Library Edit')
    const status=p.getByRole('combobox',{name:'Status for Cloudline Station',exact:true})
    await keyboard(status,'inline status');await p.screenshot({path:`.local/border-roles-keyboard-${width}-${theme}.png`})
    const filter=p.getByRole('combobox',{name:'Status',exact:true});await p.keyboard.press('Tab');await filter.focus()
    const filterWrapper=p.locator('.catalog-choice').filter({has:filter});expect(await filterWrapper.count()===1,`${tag} unique framing label`);const [wrapperFocus]=await measure(filterWrapper)
    expect(focusRing(wrapperFocus,c.focus),`${tag} filter wrapper keyboard outline`,JSON.stringify(wrapperFocus.outline))
    // Native select may open a popup on pointer activation; actual focus-visible
    // decides the wrapper ring, not a blanket focus-within rule.
    await b('More filters').focus();await filter.click()
    const [native]=await measure(filter),[wrapper]=await measure(filterWrapper)
    expect(native.focusVisible?focusRing(wrapper,c.focus):wrapper.outline.style==='none',`${tag} pointer/filter focus role`,JSON.stringify(wrapper.outline))
    await p.keyboard.press('Escape')
    await edit.click();const editor=p.getByRole('dialog');await editor.waitFor()
    await role(editor,'title editor','structural');await role(editor.locator('.editor-field :is(input,select,textarea):visible'),'title fields','control','12px');await nativeSelects(editor.locator('.editor-field select:visible'),'editor')
    await role(editor.locator('.editor-optional'),'editor disclosure sections','structural');await role(editor.locator('.editor-disclosure'),'disclosure row actions','borderless')
    await role(editor.locator('.editor-close,.editor-text-button'),'editor quiet actions','borderless')
    await role(editor.locator('.editor-secondary'),'editor secondary','control');await hover(editor.getByRole('button',{name:'Cancel',exact:true}),'editor cancel','control');await role(editor.locator('.primary'),'editor primary','borderless')
    await editor.getByRole('button',{name:'Cancel',exact:true}).click();await editor.waitFor({state:'hidden'})
    // Test extra pointer line on a filled action in its pressed state.
    await b('Add title').scrollIntoViewIfNeeded();await b('Add title').hover();await p.mouse.down()
    const [pressed]=await measure(b('Add title'))
    expect(borderless(pressed)&&(!pressed.focusVisible?pressed.outline.style==='none':focusRing(pressed,c.focus)),`${tag} pointer-pressed primary no additional outer line`,JSON.stringify(pressed.outline))
    await p.mouse.up();await editor.waitFor();await editor.getByRole('button',{name:'Save title',exact:true}).click()
    const titleField=editor.getByLabel('Title',{exact:true});await titleField.waitFor()
    const [invalid]=await measure(titleField);expect(framed(invalid,c.danger),`${tag} invalid field semantic border`,JSON.stringify(invalid.edges))
    await editor.getByRole('button',{name:'Cancel',exact:true}).click();await editor.waitFor({state:'hidden'})
    // Held real OPFS save exposes genuinely disabled inline fields and Edit.
    const rating=p.getByRole('combobox',{name:'Rating for Cloudline Station',exact:true})
    await p.evaluate(()=>{window.__hold=true});await rating.selectOption('S');await p.waitForFunction(()=>typeof window.__release==='function')
    const disabled=await role(p.locator('.inline-title-select,.record-edit'),'disabled inline controls','control','12px')
    expect(disabled.every(s=>s.disabled&&s.opacity==='0.65'&&s.outline.style==='none'),`${tag} real disabled state consistent lower emphasis`)
    await role(b('Files'),'disabled file utility','control');await role(b('Add title'),'disabled primary','borderless')
    const [beforeHover]=await measure(edit);await edit.hover();const [afterHover]=await measure(edit)
    expect(beforeHover.background===afterHover.background,`${tag} disabled Edit hover has no false affordance`)
    await p.evaluate(()=>{window.__hold=false;window.__release()});await p.getByText('Saved to file',{exact:true}).waitFor()
    const current=JSON.parse(await p.evaluate(()=>window.__bytes()))
    expect(current.titles.find(t=>t.title==='Cloudline Station').myRating==='S'&&current.revision===fixture.revision+1,`${tag} verified synthetic file save preserved`)
    expect(await noOverflow(),`${tag} no horizontal overflow`)
    await p.mouse.move(0,0);await p.evaluate(()=>document.activeElement?.blur())
    await p.screenshot({path:`.local/border-roles-library-${width}-${theme}.png`})
    await nav('Watchlist').click();await role(p.locator('.status-pill,.priority-badge'),'read-only status/priority semantic pills','structural')
    await role(p.locator('.start-title'),'Watchlist text action','borderless');await role(p.locator('.record-edit'),'Watchlist Edit','control','12px')
    await nav('Insights').click();await role(p.locator('.panel'),'insight sections','structural')
    expect(await noOverflow(),`${tag} insights no horizontal overflow`)
    // A freshly isolated read-only demo uses the same shell/structure, but
    // the domain badges must not look like editable inputs.
    const demo=await browser.newPage({viewport:{width,height:800},colorScheme:theme,serviceWorkers:'block'})
    try{
      demo.on('pageerror',error=>errors.push(error.message));demo.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
      demo.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:'))errors.push(r.url())})
      await demo.goto(base);await demo.getByRole('button',{name:'Try demo',exact:true}).click();await demo.getByRole('button',{name:'Library',exact:true}).click()
      await role(demo.locator('.demo-notice'),'demo notice','structural')
      await role(demo.getByRole('button',{name:'Exit demo',exact:true}),'demo secondary','control')
      await role(demo.getByRole('navigation',{name:'Main'}),'demo main dock','structural')
      await role(demo.locator('.status-pill'),'demo status pill','structural')
      await role(demo.locator('.rating-badge'),'domain rating fills','borderless')
      expect(await demo.locator('.inline-title-select,.record-edit').count()===0,`${tag} demo never exposes inline edits`)
    }finally{await demo.close()}
  }finally{await context.close()}
}
try{
  await mkdir('.local',{recursive:true})
  for(const width of [1440,320])for(const theme of ['light','dark'])await run(width,theme)
  assert.deepEqual(errors,[])
  if(failures.length)log(failures.join('\n'))
  assert.equal(failures.length,0,`${failures.length} border role assertions failed`)
  log(`PASS: ${checks} actual border role/state assertions across 4 desktop/mobile theme combinations; no console/page/network errors.`)
}finally{await browser.close();await server.httpServer.close()}
