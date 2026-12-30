import { buttonName } from './accessible-name.mjs'
import { installFilePicker, openFixture, reconnect } from './native-file.mjs'
/* global window, document, innerWidth */
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { switchTheme } from './theme.mjs'

const browser = await chromium.launch({ executablePath: env.CHROMIUM_PATH })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const base = server.resolvedUrls.local[0]
const fixture = JSON.parse(await readFile('example-filmerra-data.json', 'utf8'))
const menuLabel = ['Download backup JSON', 'AI Sync (Prompt & Merge)', 'Close / Switch file']
const context = await browser.newContext({ colorScheme:'light', viewport:{width:1440,height:900} })
context.setDefaultTimeout(5000)
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
const button = (name, target = page) => target.getByRole('button', {name:buttonName(name), exact:true})
const menu = target => target.getByRole('region',{name:'Library file actions'})
const status = target => target.locator('#file-status-text')
const saved = target => target.getByText('Saved to file',{exact:true}).waitFor()
const openMenu = async target => {
  if (await button('Files',target).getAttribute('aria-expanded') !== 'true') await button('Files',target).click()
  await menu(target).waitFor()
  assert.deepEqual(await menu(target).getByRole('button').allTextContents(), menuLabel)
}
const backup = async (target, name = 'Download backup JSON') => {
  const pending = target.waitForEvent('download')
  await button(name,target).click()
  const download = await pending
  assert.equal(download.suggestedFilename(),'filmerra-data.json')
  return JSON.parse(await readFile(await download.path(),'utf8'))
}
const switchFiles = async target => {
  await openMenu(target)
  await button('Close / Switch file',target).click()
  await target.getByRole('heading',{name:'Close or switch library'}).waitFor()
  assert.equal(await target.getByRole('navigation',{name:'Main'}).count(),0)
  assert.equal(await button('Add title',target).count(),0)
  assert(await target.locator('header .brand-lockup').isVisible())
}
try {
  await mkdir('.local',{recursive:true})
  await installFilePicker(page)
  await page.goto(base+'#library')
  await page.waitForURL(base)
  await openFixture(page)
  await saved(page)
  await openMenu(page)
  await menu(page).getByText('synthetic-1.json',{exact:true}).waitFor()
  await menu(page).getByText('Linked JSON file saved',{exact:true}).waitFor()
  assert.equal(await status(page).locator('..').locator('.file-dot').getAttribute('data-tone'),'saved')
  assert.deepEqual(await backup(page),fixture)
  await page.keyboard.press('Escape')
  await button('Files').and(page.locator(':focus')).waitFor()
  for (const width of [1440,768,390,320]) {
    await page.setViewportSize({width,height:800})
    for (const theme of ['light','dark']) {
      if (await page.locator('html').getAttribute('data-theme') !== theme) await switchTheme(page,theme)
      await openMenu(page)
      const box = await menu(page).boundingBox()
      assert(box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 800)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await page.screenshot({path:`.local/file-menu-${width}-${theme}.png`})
      await page.keyboard.press('Escape')
      await button('Files').and(page.locator(':focus')).waitFor()
    }
  }
  await switchFiles(page)
  await page.getByRole('heading',{name:'Close or switch library'}).and(page.locator(':focus')).waitFor()
  assert.deepEqual(await backup(page),fixture)
  await page.screenshot({path:'.local/switch-library-mobile-dark.png'})
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.setViewportSize({width:1440,height:900})
  await page.screenshot({path:'.local/switch-library-desktop-dark.png'})
  await button('Open existing file').click()
  await page.getByRole('heading',{name:'Open synthetic-1.json?'}).and(page.locator(':focus')).waitFor()
  await button('Cancel').click()
  await button('Resume current library').click()
  await button('Files').and(page.locator(':focus')).waitFor()
  await button('Edit Paper Observatory').waitFor()
  await openMenu(page)
  assert.deepEqual(await backup(page),fixture)
  await switchFiles(page)
  await page.reload()
  await page.getByRole('heading',{name:'Recovery copy available'}).waitFor()
  assert.equal(await button('Add title').count(),0)
  await reconnect(page)
  await button('Edit Paper Observatory').waitFor()
  await openMenu(page)
  assert.deepEqual(await backup(page),fixture)
  assert.deepEqual(errors,[])

  // Unsupported browsers are deliberately read-only: no hidden import/edit path.
  const unsupported=await browser.newPage({viewport:{width:320,height:568}})
  await unsupported.addInitScript(()=>{
    Object.defineProperty(window,'showOpenFilePicker',{value:undefined})
    Object.defineProperty(window,'showSaveFilePicker',{value:undefined})
  })
  await unsupported.goto(base)
  await unsupported.getByText(/This browser cannot save directly/).waitFor()
  for(const name of ['Create new file','Open existing file']) { assert(await button(name,unsupported).isVisible()); assert(await button(name,unsupported).isDisabled()) }
  for(const name of ['Load example library','Add title']) assert.equal(await button(name,unsupported).count(),0)
  assert.equal(await unsupported.locator('input[type=file]').count(),0)
  await button('Try demo',unsupported).click()
  await unsupported.getByRole('heading',{name:'Read-only demo'}).waitFor()
  assert.equal(await button('Add title',unsupported).count(),0)
  assert(await unsupported.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await unsupported.close()
} finally {
  await browser.close()
  await server.close()
}
