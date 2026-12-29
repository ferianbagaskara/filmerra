/* global window, document, innerWidth, Blob */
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
const button = (name, target = page) => target.getByRole('button', {name, exact:true})
const menu = target => target.getByRole('region',{name:'Library file actions'})
const status = target => target.locator('#file-status-text')
const saved = target => target.getByText('Saved in browser',{exact:true}).waitFor()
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
  // Explicitly exercise the browser-only path regardless of picker support in the test engine.
  await page.addInitScript(() => {
    Object.defineProperty(window,'showOpenFilePicker',{value:undefined})
    Object.defineProperty(window,'showSaveFilePicker',{value:undefined})
  })
  await page.goto(base+'#library') // legacy bookmark compatibility
  await page.waitForURL(base)
  await page.locator('input[type=file]').setInputFiles('example-filmerra-data.json')
  await button('Open library').click()
  await saved(page)
  await openMenu(page)
  await menu(page).getByText('filmerra-data.json',{exact:true}).waitFor()
  await menu(page).getByText('Saved in this browser. Download a JSON backup to keep it.',{exact:true}).waitFor()
  assert.equal(await status(page).locator('..').locator('.file-dot').getAttribute('data-tone'),'local')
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
  await button('Create library').click()
  await page.getByRole('heading',{name:'Open New library?'}).and(page.locator(':focus')).waitFor()
  await button('Cancel').click()
  await button('Resume current library').and(page.locator(':focus')).waitFor()
  await button('Resume current library').click()
  await button('Files').and(page.locator(':focus')).waitFor()
  await button('Edit Paper Observatory').waitFor()
  await openMenu(page)
  assert.deepEqual(await backup(page),fixture)
  await switchFiles(page)
  await page.reload()
  await button('Edit Paper Observatory').waitFor()
  await openMenu(page)
  assert.deepEqual(await backup(page),fixture)
  assert.deepEqual(errors,[])

  // Fake filesystem handle only: exercise native-picker UI routing and linked-save statuses,
  // while the existing adapter unit tests cover actual permission and baseline verification rules.
  const directContext = await browser.newContext()
  directContext.setDefaultTimeout(5000)
  const direct = await directContext.newPage()
  await direct.addInitScript(({source}) => {
    const mock = {raw: '', incoming: source, writes: 0, openCalls:0, saveCalls:0}
    function handle(name, key) {
      return {name,
        getFile: async () => new Blob([mock[key]], {type:'application/json'}),
        queryPermission: async () => 'granted',
        createWritable: async () => {
          let staged = ''
          return {write: async data => { staged = data }, close: async () => { mock[key] = staged; mock.writes++ }, abort: async () => {}}
        },
      }
    }
    Object.defineProperty(window,'showSaveFilePicker',{value:async () => {mock.saveCalls++;return handle('synthetic-cinema.json','raw')}})
    Object.defineProperty(window,'showOpenFilePicker',{value:async () => {mock.openCalls++;return [handle('existing-cinema.json','incoming')]}})
    window.fileMenuMock = mock
  },{source:JSON.stringify(fixture)})
  await direct.goto(base+'#library')
  await direct.waitForURL(base)
  await direct.locator('input[type=file]').setInputFiles('example-filmerra-data.json')
  await button('Open library',direct).click()
  await saved(direct)
  await switchFiles(direct)
  await button('Save as new file',direct).click()
  await direct.getByRole('heading',{name:'synthetic-cinema.json'}).waitFor()
  assert.deepEqual(await direct.evaluate(() => JSON.parse(window.fileMenuMock.raw)),fixture)
  await button('Resume current library',direct).click()
  await direct.getByText('Saved to disk',{exact:true}).waitFor()
  await openMenu(direct)
  await menu(direct).getByText('synthetic-cinema.json',{exact:true}).waitFor()
  await menu(direct).getByText('Linked JSON file saved',{exact:true}).waitFor()
  assert.equal(await status(direct).locator('..').locator('.file-dot').getAttribute('data-tone'),'saved')
  await direct.screenshot({path:'.local/file-menu-linked.png'})
  await switchFiles(direct)
  await button('Open existing file',direct).click()
  await direct.getByRole('heading',{name:'Open existing-cinema.json?'}).waitFor()
  await button('Cancel',direct).click()
  await button('Resume current library',direct).click()
  await direct.getByText('Saved to disk',{exact:true}).waitFor()
  await openMenu(direct)
  await menu(direct).getByText('synthetic-cinema.json',{exact:true}).waitFor()
  assert.equal(await direct.evaluate(() => window.fileMenuMock.writes),1)
  await direct.keyboard.press('Escape')
  await direct.evaluate(() => { window.fileMenuMock.raw += ' ' })
  await button('Edit Paper Observatory',direct).click()
  await direct.getByRole('button',{name:/^Details & notes/}).click()
  await direct.getByLabel('Notes',{exact:true}).fill('Synthetic disk conflict')
  await button('Save title',direct).click()
  await direct.getByText('Disk unsaved',{exact:true}).waitFor()
  for (const width of [960,390,320]) {
    await direct.setViewportSize({width,height:900})
    assert(await direct.evaluate(()=>{
      const [brand,dock,utilities]=[...document.querySelector('.shell-grid').children].map(node=>node.getBoundingClientRect())
      return brand.right <= (innerWidth>=960?dock.left:utilities.left)+1 && (innerWidth<960||dock.right<=utilities.left+1) && utilities.right<=innerWidth && document.documentElement.scrollWidth<=innerWidth
    }),`The linked disk-warning header must fit at ${width}px`)
  }
  await direct.setViewportSize({width:1440,height:900})
  await openMenu(direct)
  await menu(direct).getByText('Disk unsaved · browser copy saved',{exact:true}).waitFor()
  assert.equal(await status(direct).locator('..').locator('.file-dot').getAttribute('data-tone'),'warning')
  const pending = await backup(direct)
  assert.equal(pending.revision,fixture.revision+1)
  assert.equal(pending.titles[0].notes,'Synthetic disk conflict')
  await switchFiles(direct)
  await button('Retry disk save',direct).click()
  await button('Resume current library',direct).waitFor()
  await direct.getByText(/Disk unsaved · browser copy saved/).waitFor()
  await button('Resume current library',direct).click()
  await direct.getByText('Disk unsaved',{exact:true}).waitFor()
  assert.equal(await direct.evaluate(() => window.fileMenuMock.writes),1)
  await direct.reload()
  await saved(direct)
  assert.deepEqual(await direct.evaluate(()=>({writes:window.fileMenuMock.writes,open:window.fileMenuMock.openCalls,save:window.fileMenuMock.saveCalls})),{writes:0,open:0,save:0})
  await openMenu(direct)
  await menu(direct).getByText('filmerra-data.json',{exact:true}).waitFor()
  assert.deepEqual(await backup(direct),pending)
  await switchFiles(direct)
  await button('Open existing file',direct).click()
  await direct.getByRole('heading',{name:'Open existing-cinema.json?'}).waitFor()
  await button('Open library',direct).click()
  await direct.getByText('Saved to disk',{exact:true}).waitFor()
  await openMenu(direct)
  await menu(direct).getByText('existing-cinema.json',{exact:true}).waitFor()
  assert.deepEqual(await backup(direct),fixture)
  await switchFiles(direct)
  await button('Recover previous copy',direct).click()
  await direct.getByRole('heading',{name:'Open Previous working copy?'}).waitFor()
  await button('Open library',direct).click()
  await saved(direct)
  await openMenu(direct)
  assert.deepEqual(await backup(direct),pending)
  await directContext.close()
} finally {
  await browser.close()
  await server.close()
}
