import { buttonName } from './accessible-name.mjs'
import { installFilePicker, selectFile, reconnect } from './native-file.mjs'
import { switchTheme } from './theme.mjs'
import assert from 'node:assert/strict'
import console from 'node:console'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { argv, env } from 'node:process'
import { URL } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const [, , baseline, newBuild, newBase] = argv
assert(baseline, 'Pass the directory of a pre-rebrand Filmmi production build.')
const oldHtml = await readFile(join(baseline, 'index.html'), 'utf8')
assert.match(oldHtml, /<title>Filmmi<\/title>/)
const oldEntry = /<script\b[^>]*type="module"[^>]*src="([^"]+)"/.exec(oldHtml)?.[1]
assert(oldEntry?.startsWith('/filmmi-web/assets/'))

const host = '127.0.0.1'
const newPreview = { base: newBase, build: { outDir: newBuild } }
const profile = await chromium.launchPersistentContext('', { executablePath: env.CHROMIUM_PATH })
profile.setDefaultTimeout(8000)
await installFilePicker(profile)
const page = await profile.newPage()
const button = name => page.getByRole('button', { name:buttonName(name), exact: true })
const wordmark = name => page.locator('header').getByText(name, { exact: true })

async function exportLibrary(legacy = false) {
  await button('Files').click()
  const pending = page.waitForEvent('download')
  await button(legacy ? 'Export JSON' : 'Download backup JSON').click()
  const file = await pending
  return { name: file.suggestedFilename(), buffer: await readFile(await file.path()) }
}

async function checkSiblingData() {
  assert.deepEqual(await page.evaluate(async () => ({
    preference: window.localStorage.getItem('rebrand-sibling'),
    cached: await (await window.caches.match('/rebrand-sibling-probe'))?.text(),
  })), { preference: 'keep', cached: 'keep' })
}

let server
let otherOrigin
try {
  server = await preview({ base: '/filmmi-web/', build: { outDir: baseline }, preview: { host, port: 0 } })
  const oldUrl = server.resolvedUrls.local[0]
  await page.goto(oldUrl + '#library')
  await wordmark('Filmmi').waitFor()
  await button('Create library').click()
  await switchTheme(page, 'dark')
  await button('Add title').click()
  await page.getByLabel('Title', { exact: true }).fill('Pre-rebrand library')
  await page.getByLabel('Notes', { exact: true }).fill('Retain this synthetic note')
  await button('Save title').click()
  await page.getByText('Working copy saved', { exact: true }).waitFor()
  const backup = await exportLibrary(true)
  assert.equal(backup.name, 'filmmi-data.json')
  const original = JSON.parse(backup.buffer.toString('utf8'))
  assert.equal(original.revision, 1)
  assert.equal(original.titles[0].notes, 'Retain this synthetic note')
  await page.evaluate(async () => {
    window.localStorage.setItem('rebrand-sibling', 'keep')
    const cache = await window.caches.open('rebrand-sibling-assets')
    await cache.put('/rebrand-sibling-probe', new window.Response('keep'))
  })

  const port = server.httpServer.address().port
  await server.close()
  server = await preview({ ...newPreview, preview: { host, port, strictPort: true } })
  const newUrl = server.resolvedUrls.local[0]
  if (newUrl === oldUrl) {
    // A cached HTML response still references the removed Filmmi entry bundle.
    let staleRequests = 0
    await page.route(oldUrl, route => route.fulfill({ contentType: 'text/html', body: oldHtml }), { times: 1 })
    await page.route(new URL(oldEntry, oldUrl).href, route => {
      staleRequests++
      return route.fulfill({ status: 404 })
    })
    await page.reload()
    const retry = page.getByRole('link', { name: 'Retry startup' })
    await retry.waitFor()
    await page.getByText(/could not start/i).waitFor()
    assert.equal(staleRequests, 1)
    await checkSiblingData()
    await retry.click()
  } else {
    await page.goto(newUrl + '#library')
  }
  await wordmark('Filmerra').waitFor()
  await page.getByRole('heading',{name:/Your movie and series library|Keep your previous copy/}).waitFor()
  await selectFile(page,backup.buffer.toString('utf8'),backup.name);await button('Open library').click()
  await page.waitForURL(newUrl)
  await page.getByRole('button',{name:'Library',exact:true}).click()
  assert.equal(page.url(), newUrl)
  for (const asset of ['script[type=module]', 'script[src$="/startup.js"]', 'link[rel=stylesheet]', 'link[rel=icon]']) {
    const path = await page.locator(asset).getAttribute(asset.startsWith('script') ? 'src' : 'href')
    assert(path && new URL(path, newUrl).href.startsWith(newUrl), 'Asset must use the app base: ' + asset)
  }
  await page.locator('header img').evaluate(img => img.decode())
  await button('Edit Pre-rebrand library').waitFor()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  assert.deepEqual(JSON.parse((await exportLibrary()).buffer.toString('utf8')), original)
  await checkSiblingData()
  console.log('Filmmi → Filmerra in one browser profile preserved library identity, archived historical fields, theme, and sibling data.')

  otherOrigin = await preview({ ...newPreview, preview: { host, port: 0 } })
  const otherUrl = otherOrigin.resolvedUrls.local[0]
  assert.notEqual(new URL(newUrl).origin, new URL(otherUrl).origin)
  await page.goto(otherUrl + '#library')
  await wordmark('Filmerra').waitFor()
  await button('Create new file').waitFor()
  await selectFile(page,backup.buffer.toString('utf8'),backup.name)
  await page.getByRole('heading', { name: 'Open filmmi-data.json?' }).waitFor()
  await button('Open library').click()
  await button('Edit Pre-rebrand library').waitFor()
  await page.reload();await reconnect(page)
  await button('Edit Pre-rebrand library').waitFor()
  assert.deepEqual(JSON.parse((await exportLibrary()).buffer.toString('utf8')), original)
  console.log('The original Filmmi export imported across origins and retained its original raw data after explicit reconnect.')
} finally {
  await profile.close()
  await otherOrigin?.close()
  await server?.close()
}
