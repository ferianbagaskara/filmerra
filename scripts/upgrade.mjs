import { switchTheme } from './theme.mjs'
import assert from 'node:assert/strict'
import { env } from 'node:process'
import { build, preview } from 'vite'
import { chromium } from 'playwright-core'

// Two production asset graphs with the same schema. Only the first has a marker.
const outDir = '.local/upgrade-baseline'
await build({
  build: { outDir },
  plugins: [{
    name:'baseline-marker',
    transform(code,id) {
      if (id.endsWith('/src/main.tsx')) return code + '\ndocument.body.dataset.baseline = "yes"'
    },
  }],
})
const host = '127.0.0.1'
const profile = await chromium.launchPersistentContext('', { executablePath: env.CHROMIUM_PATH })
profile.setDefaultTimeout(6000)
let server
try {
  server = await preview({build:{outDir},preview:{host,port:0}})
  const url = server.resolvedUrls.local[0] + '#library'
  const page = await profile.newPage()
  await page.goto(url)
  const click = name => page.getByRole('button',{name,exact:true}).click()
  await click('Create library')
  assert.equal(await page.locator('body').getAttribute('data-baseline'),'yes')
  await switchTheme(page, 'dark')
  await click('Add title')
  await page.getByLabel('Title',{exact:true}).fill('Upgrade sample')
  await click('Save title')
  await click('Edit Upgrade sample')
  await page.getByLabel('Title',{exact:true}).fill('Edited before upgrade')
  await click('Save title')
  await page.getByText('Working copy saved').waitFor()
  await page.evaluate(async () => {
    localStorage.setItem('sibling','intact')
    await window.caches.open('sibling-assets')
  })
  const port = server.httpServer.address().port
  await server.close()
  server = await preview({preview:{host,port,strictPort:true}})
  await page.reload()
  await page.getByRole('button',{name:'Edit Edited before upgrade'}).waitFor()
  assert.equal(await page.locator('body').getAttribute('data-baseline'),null)
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
  assert.equal(await page.evaluate(() => localStorage.getItem('sibling')),'intact')
  assert(await page.evaluate(() => window.caches.has('sibling-assets')))
} finally {
  await profile.close()
  await server?.close()
}
