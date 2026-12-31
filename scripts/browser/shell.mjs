import { buttonName } from './accessible-name.mjs'
import { installFilePicker, openFixture, reconnect } from './native-file.mjs'
import { switchTheme } from './theme.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { env } from 'node:process'
import { URL } from 'node:url'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { verifyRecovery } from './recovery.mjs'

const browser = await chromium.launch({ executablePath: env.CHROMIUM_PATH })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const url = server.resolvedUrls.local[0]
try {
  assert(new URL(url).pathname === '/')
  await verifyRecovery(browser, url)
  await mkdir('.local', {recursive: true})
  const page = await browser.newPage({ colorScheme: 'light' })
  await installFilePicker(page)
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => { if (!r.url().startsWith(url)) errors.push(r.url()) })
  await Promise.all([
    page.waitForResponse(response => response.ok() && response.url() === url + 'startup.js'),
    page.waitForResponse(response => response.ok() && response.url().startsWith(url + 'assets/')
      && response.request().resourceType() === 'script'),
    page.waitForResponse(response => response.ok() && response.url().startsWith(url + 'assets/')
      && response.request().resourceType() === 'stylesheet'),
    page.waitForResponse(response => response.ok() && response.url().startsWith(url)
      && response.request().resourceType() === 'font' && response.url().endsWith('.woff2')),
    page.goto(url),
  ])
  await page.getByRole('heading', {name:'Your movie and series library'}).waitFor()
  assert.equal(await page.title(), 'Filmerra')
  assert.equal(await page.locator('nav').count(), 0)
  await page.locator('header').getByText('Filmerra', { exact: true }).waitFor()
  assert(await page.evaluate(async () => {
    await document.fonts.ready
    const family = 'Plus Jakarta Sans Variable'
    return window.getComputedStyle(document.body).fontFamily.includes(family)
      && [...document.fonts].some(font => font.family.replaceAll('"', '') === family && font.status === 'loaded')
  }))
  const logo = page.locator('header img')
  const frameUrl = new URL('frame.svg', url).href
  assert.equal(await logo.evaluate(async image => {
    await image.decode()
    return image.currentSrc
  }), frameUrl)
  const faviconUrl = await page.locator('link[rel="icon"]').evaluate(link => link.href)
  assert.equal(faviconUrl, frameUrl)
  const favicon = await page.request.get(faviconUrl)
  assert(favicon.ok())
  assert.match(favicon.headers()['content-type'], /^image\/svg\+xml(?:;|$)/)
  for (const width of [1440,768,390,320]) {
    await page.setViewportSize({width,height:800})
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    const gate = await page.locator('.gate-card').boundingBox()
    const header = await page.locator('.welcome-header').boundingBox()
    assert.equal(header.height,width>=960?82:76)
    assert.equal(gate.width, Math.min(560,width-(width>=960?48:32)))
    assert(Math.abs(gate.x + gate.width/2-width/2)<=1)
    if(gate.height+64 <= 800-header.height) assert(Math.abs(gate.y+gate.height/2-(800+header.height)/2)<=1)
    await page.screenshot({path: '.local/gate-' + width + '-light.png'})
  }
  await switchTheme(page, 'dark')
  await page.screenshot({path:'.local/gate-320-dark.png'})
  await switchTheme(page, 'light')
  const demoPage = await browser.newPage()
  await installFilePicker(demoPage)
  await demoPage.goto(url)
  await openFixture(demoPage)
  await demoPage.getByRole('heading', {name:'Overview', exact:true}).waitFor()
  await demoPage.getByRole('button', {name:'Library', exact:true}).click()
  await demoPage.getByRole('button', {name:'Edit Paper Observatory'}).waitFor()
  const files = demoPage.getByRole('button', {name:buttonName('Files'),exact:true})
  const settings = demoPage.getByRole('button', {name:'Settings',exact:true})
  await files.focus()
  await demoPage.keyboard.press('Enter')
  await demoPage.getByRole('region', {name:'Library file actions'}).waitFor()
  await settings.focus()
  await demoPage.keyboard.press('Enter')
  await demoPage.getByRole('group', {name:'Appearance'}).waitFor()
  assert.equal(await files.getAttribute('aria-expanded'), 'false')
  const activeAppearance = demoPage.getByRole('button', {name:
    await demoPage.locator('html').getAttribute('data-theme') === 'dark' ? 'Dark' : 'Light', exact:true})
  assert.equal(await activeAppearance.getAttribute('aria-pressed'), 'true')
  await demoPage.keyboard.press('Escape')
  await settings.and(demoPage.locator(':focus')).waitFor()
  assert.equal(await settings.getAttribute('aria-expanded'), 'false')
  await demoPage.keyboard.press('Enter')
  await files.focus()
  await demoPage.keyboard.press('Enter')
  assert.equal(await settings.getAttribute('aria-expanded'), 'false')
  await demoPage.keyboard.press('Escape')
  await files.and(demoPage.locator(':focus')).waitFor()
  assert.equal(await files.getAttribute('aria-expanded'), 'false')
  for (const width of [960, 1119, 1120, 1200]) {
    await demoPage.setViewportSize({width,height:800})
    assert(await demoPage.evaluate(() => {
      const [brand, nav, utilities] = [...document.querySelector('.shell-grid').children].map(node => node.getBoundingClientRect())
      return brand.right <= nav.left && nav.right <= utilities.left && utilities.right <= innerWidth
        && document.documentElement.scrollWidth <= innerWidth
    }), 'Desktop header must fit at ' + width + 'px without overlapping')
  }
  await demoPage.close()
  await page.getByRole('button', {name:'Create new file'}).click()
  await page.getByText('Saved to file', {exact:true}).waitFor()
  await page.getByRole('heading', {name:'Overview', exact:true}).waitFor()
  await page.waitForURL(url)
  // A real keyboard navigation starts from a fresh document; programmatic focus after a pointer click need not be focus-visible.
  await page.reload(); await reconnect(page)
  await page.getByRole('button', {name: 'Overview', exact:true}).waitFor()
  for(let i=0;i<12&&!await page.locator('nav button:focus-visible').count();i++) await page.keyboard.press('Tab')
  assert(await page.locator('nav button:focus-visible').count())
  await page.keyboard.press('Enter')
  await page.getByRole('button', {name: 'Library', exact:true}).click()
  await page.getByRole('heading', {name: 'Library', exact: true}).waitFor()
  assert.equal(await page.title(), 'Library · Filmerra')
  assert.equal(page.url(), url)
  const historyLength = await page.evaluate(() => window.history.length)
  await page.getByRole('button',{name:'Overview',exact:true}).click()
  await page.getByRole('heading',{name:'Overview',exact:true}).waitFor()
  await page.getByRole('button',{name:'Library',exact:true}).click()
  await page.getByRole('heading',{name:'Library',exact:true}).waitFor()
  assert.equal(await page.evaluate(() => window.history.length),historyLength)
  await page.reload(); await reconnect(page)
  await page.getByRole('heading',{name:'Library',exact:true}).waitFor()
  assert.equal(page.url(),url)
  await page.evaluate(() => localStorage.setItem('sibling', 'safe'))
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({width, height: 800})
    for (const theme of ['light', 'dark']) {
      if (await page.locator('html').getAttribute('data-theme') !== theme)
        await switchTheme(page)
      await page.reload(); await reconnect(page)
      await page.locator('html[data-theme=' + theme + '] nav').waitFor()
      for (const name of ['Overview','Library','Watchlist','Insights']) {
        const link = page.getByRole('button', {name:buttonName(name), exact: true})
        await link.click()
        await page.getByRole('heading', {name, exact:true}).waitFor()
        assert.equal(await link.getAttribute('aria-current'), 'page')
        assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
        if (width < 768) {
          assert((await link.boundingBox()).height >= 44)
          assert(await page.evaluate(() => document.querySelector('section:not([hidden])').getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top))
        }
        await page.screenshot({path: '.local/' + [width, theme, name].join('-') + '.png'})
      }
    }
  }
  await page.emulateMedia({colorScheme: 'dark'})
  await page.evaluate(() => localStorage.setItem('filmmi:theme', 'legacy-theme'))
  await page.reload(); await reconnect(page)
  await page.locator('html[data-theme=dark] nav').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('filmmi:theme')), 'legacy-theme')
  assert.deepEqual(errors, [])
  let attempts = 0
  await page.route('**/assets/*.js', route => { attempts++; return route.abort() })
  await page.reload()
  await page.getByText(/could not start/).waitFor()
  assert.equal(attempts, 1)
  const retry = page.getByRole('link', {name: 'Retry startup'})
  await retry.click()
  await page.getByText(/could not start/).waitFor()
  assert.equal(attempts, 2)
  await assert.rejects(page.waitForEvent('request', {
    predicate: request => request.isNavigationRequest(),
    timeout: 8500, // Keep observing through the startup fallback's eight-second timer.
  }), {name: 'TimeoutError'})
  assert.equal(attempts, 2)
  await page.unroute('**/assets/*.js')
  await retry.click(); await reconnect(page)
  await page.locator('html[data-theme=dark] nav').waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('sibling')), 'safe')
  assert.equal(await page.evaluate(() => localStorage.getItem('filmmi:theme')), 'legacy-theme')
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw Error('blocked') }
  }))
  await page.reload(); await reconnect(page)
  await switchTheme(page)
  await page.getByRole('status').filter({hasText:'Theme changed for this page only.'}).waitFor()
  await page.addInitScript(() => { window.matchMedia = () => { throw Error('synthetic failure') } })
  await page.reload()
  await page.getByRole('alert').waitFor()
} finally {
  await browser.close()
  server.httpServer.close()
}
