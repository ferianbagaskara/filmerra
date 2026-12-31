import { URL } from 'node:url'
/* global window, document, localStorage, Storage */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { installFilePicker, openFixture } from './native-file.mjs'
import { switchTheme } from './theme.mjs'

const browser = await chromium.launch({executablePath:env.CHROMIUM_PATH})
const server = await preview({preview:{host:'127.0.0.1',port:0}})
const base = server.resolvedUrls.local[0]
const colors = {
  light:{canvas:'rgb(246, 247, 249)',surface:'rgb(255, 255, 255)',elevated:'rgb(255, 255, 255)',ink:'rgb(17, 17, 17)',active:'rgb(31, 41, 55)',activeInk:'rgb(255, 255, 255)',focus:'rgb(17, 17, 17)',control:'rgb(125, 133, 145)',success:'rgb(22, 101, 52)'},
  dark:{canvas:'rgb(15, 17, 21)',surface:'rgb(23, 26, 33)',elevated:'rgb(30, 34, 43)',ink:'rgb(243, 244, 246)',active:'rgb(243, 244, 246)',activeInk:'rgb(17, 17, 17)',focus:'rgb(243, 244, 246)',control:'rgb(130, 140, 156)',success:'rgb(134, 239, 172)'},
}
const errors=[]
function observe(page){
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  page.on('request',request=>{if(!request.url().startsWith(base)&&!request.url().startsWith('blob:'))errors.push(request.url())})
}
const button=(page,name)=>page.getByRole('button',{name,exact:true})
const measure=(locator)=>locator.evaluate(element=>{
  const s=window.getComputedStyle(element),b=element.getBoundingClientRect()
  return {color:s.color,background:s.backgroundColor,border:s.borderTopColor,outline:s.outlineColor,outlineWidth:s.outlineWidth,outlineStyle:s.outlineStyle,
    radius:s.borderRadius,padding:s.paddingLeft,font:s.fontSize,family:s.fontFamily,weight:s.fontWeight,width:b.width,height:b.height,scheme:s.colorScheme}
})
try {
  assert(new URL(base).pathname === '/')
  // Hold the application module to observe the real static fallback after
  // theme-init and CSS load, before React can apply a theme on mount.
  for(const [os,explicit,blocked] of [['light',null,false],['dark',null,false],['light','dark',false],['dark','light',false],['dark',null,true]]){
    const theme=explicit??os,c=colors[theme]
    const context=await browser.newContext({colorScheme:os,viewport:{width:390,height:844},serviceWorkers:'block'})
    context.setDefaultTimeout(6000)
    await context.addInitScript(({explicit,blocked})=>{
      if(explicit)localStorage.setItem('filmmi:theme',explicit)
      if(blocked)Storage.prototype.getItem=function(){throw new Error('Synthetic blocked preference storage')}
    },{explicit,blocked})
    const page=await context.newPage();observe(page)
    let release
    const hold=new Promise(resolve=>{release=resolve})
    await page.route('**/assets/*.js',async route=>{await hold;await route.continue()})
    try {
      await page.goto(base,{waitUntil:'commit'})
      await page.waitForFunction(({theme,canvas})=>document.documentElement.dataset.theme===theme&&document.body&&window.getComputedStyle(document.body).backgroundColor===canvas,{theme,canvas:c.canvas})
      assert.equal(await page.locator('html').getAttribute('data-brand'),'filmerra')
      assert(await page.locator('#startup').isVisible(),'Static fallback remains until module mount')
      assert.equal(await page.locator('#root').getByRole('button').count(),0)
      assert.equal((await measure(page.locator('body'))).scheme,theme)
    } finally {release()}
    await page.getByRole('heading',{name:'Your movie and series library'}).waitFor()
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme)
    assert.equal((await measure(page.locator('body'))).background,c.canvas)
    await context.close()
  }
  // Actual bundled style, not just presence of CSS variable names.
  const context=await browser.newContext({colorScheme:'light',viewport:{width:1440,height:900},serviceWorkers:'block'})
  context.setDefaultTimeout(6000)
  const page=await context.newPage();observe(page);await installFilePicker(page);await page.goto(base)
  await page.getByRole('heading',{name:'Your movie and series library'}).waitFor()
  const gate=await measure(page.locator('.gate-card'));assert.equal(gate.width,560);assert.equal(gate.radius,'24px');assert.equal(gate.padding,'20px')
  await openFixture(page)
  for(const theme of ['light','dark']){
    const c=colors[theme];await switchTheme(page,theme)
    for(const width of [1440,1200,1024,960,768,390,320]){
      await page.setViewportSize({width,height:720})
      const body=await measure(page.locator('body'))
      assert.equal(body.color,c.ink);assert.equal(body.background,c.canvas);assert.equal(body.font,'14px');assert.equal(body.scheme,theme)
      assert(body.family.includes('Plus Jakarta Sans Variable'))
      assert(await page.evaluate(async()=>{await document.fonts.ready;return [...document.fonts].some(face=>face.family.replaceAll('"','')==='Plus Jakarta Sans Variable'&&face.status==='loaded')}))
      const add=await measure(button(page,'Add title'));assert.equal(add.background,'rgb(167, 139, 250)');assert.equal(add.color,'rgb(17, 17, 17)');assert(add.height>=(width<960?44:40))
      const active=await measure(page.locator('nav button[aria-current="page"]'))
      assert.equal(active.background,c.active);assert.equal(active.color,c.activeInk);assert.equal(active.font,width<960?'12px':'14px')
      assert.equal((await measure(page.locator('.file-dot'))).background,c.success)
      assert.equal((await measure(button(page,'Settings'))).border,c.control)
      const mark=await measure(page.locator('.brand-lockup img'));assert.equal(mark.width,24);assert.equal(mark.height,24)
      await button(page,'Library').click()
      const field=page.locator('.inline-title-select').first();const input=await measure(field)
      assert.equal(input.border,c.control);assert.equal(input.radius,'12px');assert.equal(input.background,c.surface);assert.equal(input.color,c.ink)
      assert.equal(input.font,width<960?'16px':'14px')
      await page.keyboard.press('Tab');await field.focus()
      const focus=await measure(field);assert.equal(focus.outline,c.focus);assert.equal(focus.outlineWidth,'2px');assert.equal(focus.outlineStyle,'solid')
      await button(page,'Add title').click();const dialog=page.getByRole('dialog');await dialog.waitFor()
      const title=dialog.getByLabel('Title',{exact:true});const editorField=await measure(title)
      assert.equal(editorField.border,c.control);assert.equal(editorField.radius,'12px');assert.equal(editorField.color,c.ink)
      assert.equal((await measure(dialog)).background,c.elevated)
      if(width>=960)assert.equal((await measure(dialog)).width,560)
      if(width<960)assert.equal(editorField.font,'16px')
      await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await dialog.waitFor({state:'hidden'})
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth&&document.body.scrollWidth<=window.innerWidth))
      await button(page,'Overview').click()
    }
  }
  // Explicit theme remains across reload and does not become a demo preference.
  await page.reload();await page.getByRole('heading',{name:/Your movie and series library|Keep your previous copy/}).waitFor()
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
  await context.close()
  assert.deepEqual(errors,[])
  log('PASS: vendored Erra actual pre-React theme (OS/explicit/blocked), local variable font, root brand, both theme palettes, neutral nav, control borders/focus, file semantics, dialog input geometry, mobile legibility and reload preference at 14 viewport/theme combinations.')
}finally{await browser.close();await server.httpServer.close()}
