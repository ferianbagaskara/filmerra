import { installFilePicker, selectFile } from './native-file.mjs'
import { switchTheme } from './theme.mjs'
import assert from 'node:assert/strict'
import { env } from 'node:process'
import { build, preview } from 'vite'
import { chromium } from 'playwright-core'

// CI exercises two production asset graphs; an actual prior deployed build can
// also be supplied to verify the old hash-based navigation upgrade.
const hashBaseline = env.FILMERRA_PRE_STANDARD_DIST
const fileOnlyBaseline = env.FILMERRA_PRE_FILE_ONLY_DIST
// General current file-only build option; retain the older inline-specific alias.
const inlineBaseline = env.FILMERRA_PREVIOUS_DIST ?? env.FILMERRA_PRE_INLINE_DIST
const previous = inlineBaseline ?? fileOnlyBaseline ?? env.FILMERRA_PRE_SAFETY_DIST ?? hashBaseline
const outDir = previous ?? '.local/upgrade-baseline'
if (!previous) await build({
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
  await installFilePicker(profile)
  await page.goto(url)
  const click = name => page.getByRole('button',{name,exact:true}).click()
  const savedLabel = fileOnlyBaseline ? 'Saved in browser' : previous && !inlineBaseline ? 'Local draft' : 'Saved to file'
  await click(previous && !inlineBaseline ? 'Create library' : 'Create new file')
  // File creation is asynchronous; wait for its verified outcome before
  // opening Settings, otherwise the welcome-to-app remount can close it.
  await page.getByText(savedLabel,{exact:true}).waitFor()
  if (!previous) assert.equal(await page.locator('body').getAttribute('data-baseline'),'yes')
  await switchTheme(page, 'dark')
  await click('Add title')
  await page.getByLabel('Title',{exact:true}).fill('Upgrade sample')
  await click('Save title')
  await click('Edit Upgrade sample')
  await page.getByLabel('Title',{exact:true}).fill('Edited before upgrade')
  await click('Save title')
  await page.getByText(savedLabel,{exact:true}).waitFor()
  const rawCopy = () => page.evaluate(() => new Promise((resolve,reject)=>{
    const request=window.indexedDB.open('filmmi')
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('documents','readonly')
      const active=tx.objectStore('documents').get('active')
      tx.oncomplete=()=>{db.close();resolve(active.result)}
      tx.onabort=()=>{db.close();reject(tx.error)}
    }
    request.onerror=()=>reject(request.error)
  }))
  const raw=await rawCopy()
  // The historical build uses links and fragments; the current one uses buttons.
  await page.getByRole(hashBaseline?'link':'button',{name:'Insights',exact:true}).click()
  await page.getByRole('heading',{name:'Insights',exact:true}).waitFor()
  if(hashBaseline) assert.equal(page.url(),server.resolvedUrls.local[0]+'#insights')
  else assert.equal(page.url(),server.resolvedUrls.local[0])
  await page.evaluate(async () => {
    localStorage.setItem('sibling','intact')
    await window.caches.open('sibling-assets')
  })
  const port = server.httpServer.address().port
  await server.close()
  server = await preview({preview:{host,port,strictPort:true}})
  await page.reload()
  await page.getByRole('heading',{name:/Your movie and series library|Keep your previous copy/}).waitFor()
  assert.equal(await rawCopy(),raw)
  assert.equal(await page.getByRole('button',{name:'Add title'}).count(),0)
  await selectFile(page,raw); await click('Open library')
  await page.getByRole('heading',{name:'Insights',exact:true}).waitFor()
  await page.waitForURL(server.resolvedUrls.local[0])
  assert.equal(await rawCopy(),raw)
  await page.getByRole('button',{name:'Library',exact:true}).click()
  await page.getByRole('button',{name:'Edit Edited before upgrade'}).waitFor()
  assert.equal(page.url(),server.resolvedUrls.local[0])
  assert.equal(await page.locator('body').getAttribute('data-baseline'),null)
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
  assert.equal(await page.evaluate(() => localStorage.getItem('sibling')),'intact')
  assert(await page.evaluate(() => window.caches.has('sibling-assets')))
} finally {
  await profile.close()
  await server?.close()
}
