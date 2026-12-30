import { buttonName } from './accessible-name.mjs'
import { installFilePicker, selectFile, reconnect } from './native-file.mjs'
import { switchTheme } from './theme.mjs'
/* global document, window, DOMException, innerWidth, innerHeight, navigator */
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { log } from 'node:console'
import { mkdir, readFile } from 'node:fs/promises'
import { argv, env } from 'node:process'
import { URL } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const fixture = JSON.parse(await readFile('example-filmerra-data.json', 'utf8'))
const [movie, series] = fixture.titles
const checkLayouts = !argv.includes('--data-only')
const browser = await chromium.launch({ executablePath: env.CHROMIUM_PATH })
const server = await preview({preview: {host: '127.0.0.1', port: 0}})
const base = server.resolvedUrls.local[0]

try {
  const context = await browser.newContext({viewport: {width: 1440, height: 900}, colorScheme: 'light'})
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(base).origin})
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('request', request => {
    if (!request.url().startsWith(base) && !request.url().startsWith('blob:')) errors.push(request.url())
  })
  const button = name => page.getByRole('button', {name:buttonName(name), exact: true})
  const dialog = page.getByRole('dialog', {name: 'AI Sync'})
  const download = async (target, name) => {
    const event = target.waitForEvent('download')
    await target.getByRole('button', {name:buttonName(name), exact: true}).click()
    return JSON.parse(await readFile(await (await event).path(), 'utf8'))
  }
  const saved = target => target.getByText('Saved to file', {exact:true}).waitFor()
  const setFile = (input, name, raw) => input.setInputFiles({
    name, mimeType: 'application/json', buffer: Buffer.from(raw),
  })
  await installFilePicker(page)
  await page.goto(base + '#library') // test legacy deep-link compatibility
  await page.waitForURL(base)
  await selectFile(page, JSON.stringify(fixture))
  await button('Open library').click()
  await saved(page)
  await button('Files').click()
  await page.getByRole('region',{name:'Library file actions'}).getByRole('button',{name:'AI Sync (Prompt & Merge)',exact:true}).click()
  await dialog.getByText('2 eligible titles · 3 blank fields').waitFor()
  const exported = await download(page, 'Download enrichment JSON')
  const {contractVersion, datasetId, exportId, baseRevision, titles} = exported
  assert.equal(contractVersion,2)
  assert(exported.vocabularies.categories.includes('Sci-Fi'))
  assert(exported.vocabularies.watchingExperiences.includes('Slow-burn'))
  assert.deepEqual(titles.map(title => title.eligibleFields), [['watchPriority'], ['category', 'watchingExperience']])
  assert.doesNotMatch(JSON.stringify(exported), /notes|seasonProgress|lastWatchedOn|legacy|runtimeMinutes/)
  await button('Copy prompt').click()
  await dialog.getByText('Prompt copied.').waitFor()
  const clipboard = async () => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')
  assert.equal(await clipboard(),
    await dialog.getByLabel('Enrichment prompt').inputValue())
  await button('Copy prompt + JSON').click()
  await dialog.getByText('Prompt and enrichment JSON copied.').waitFor()
  assert((await clipboard()).endsWith(JSON.stringify(exported, null, 2)))
  if (checkLayouts) {
    await mkdir('.local', {recursive: true})
    await dialog.screenshot({path: '.local/enrichment-export-desktop.png'})
  }
  await button('Cancel').click()
  assert.deepEqual(await download(page, 'Download backup JSON'), fixture)
  await button('Files').click()
  await button('More filters').click()
  await button('AI Sync').focus()
  await page.keyboard.press('Enter')
  await button('Continue to import').click()
  const paste = dialog.getByLabel('Paste response JSON')
  const check = name => dialog.getByRole('checkbox', {name, exact: true})
  assert(await paste.evaluate(node => node === document.activeElement))
  await paste.fill('bad JSON')
  await button('Review pasted JSON').click()
  await dialog.getByRole('alert').getByText('Use valid JSON or a single Markdown JSON code fence.').waitFor()
  const response = JSON.stringify({
    contractVersion, datasetId, exportId, baseRevision,
    fills: [
      {id: movie.id, watchPriority: 'P1', myRating: 'D'},
      {id: series.id, category: ['Quiet'], watchingExperience: ['Quiet']},
    ],
  })
  await paste.fill(JSON.stringify({...JSON.parse(response),contractVersion:1}))
  await button('Review pasted JSON').click()
  await dialog.getByRole('alert').getByText(/Unsupported response envelope/).waitFor()
  await paste.fill(response.replace('"watchPriority":"P1"','"watchPriority":"S"'))
  await button('Review pasted JSON').click()
  await dialog.getByText(/Use a priority tier from P1/).waitFor()
  await paste.fill('\x60\x60\x60json\n' + response + '\n\x60\x60\x60')
  await button('Review pasted JSON').click()
  await dialog.getByText('3 eligible · 1 blocked · 2 new vocabulary tags').waitFor()
  await dialog.getByText('Paper Observatory · myRating · This field is read-only.').waitFor()
  const reviewHeading = dialog.getByRole('heading', {name:'Proposal review'})
  assert(await reviewHeading.evaluate(node => node === document.activeElement))
  await check('Paper Observatory · Watch priority').check()
  await paste.fill(response.replace('"baseRevision":', '"baseRevision":0,"baseRevision":'))
  await button('Review pasted JSON').click()
  await dialog.getByRole('alert').getByText(/duplicate object member/).waitFor()
  assert(await button('Apply approved fills (0)').isDisabled())
  for (const [raw,reason] of [
    [response.replace('"myRating":','"\\u005f_proto__":{},"myRating":'),/dangerous object member/],
    [response.replace('"myRating":"D"','"notes":'+'['.repeat(200)+'0'+']'.repeat(200)),/nesting/],
  ]) {
    await paste.fill(raw)
    await button('Review pasted JSON').click()
    await dialog.getByRole('alert').getByText(reason).waitFor()
    assert(await button('Apply approved fills (0)').isDisabled())
  }
  await setFile(dialog.locator('input[type=file]'),'invalid-utf8.json',Buffer.from([0xc0,0xaf]))
  await dialog.getByRole('alert').getByText(/UTF-8/).waitFor()
  assert(await button('Apply approved fills (0)').isDisabled())
  await paste.fill(response)
  await button('Review pasted JSON').click()
  await reviewHeading.waitFor()
  assert(!(await check('Paper Observatory · Watch priority').isChecked()))
  assert(await button('Apply approved fills (0)').isDisabled())
  await page.keyboard.press('Escape')
  await button('AI Sync').and(page.locator(':focus')).waitFor()
  await button('Files').click()
  assert.deepEqual(await download(page, 'Download backup JSON'), fixture)
  await button('Files').click()

  const openFileReview = async () => {
    await button('AI Sync').click()
    await button('Continue to import').click()
    await setFile(dialog.locator('input[type=file]'), 'response.json', response)
    await reviewHeading.waitFor()
  }
  for (const width of checkLayouts ? [1440, 768, 390, 320] : []) {
    await page.setViewportSize({width, height: 800})
    for (const theme of ['light', 'dark']) {
      if (await page.locator('html').getAttribute('data-theme') !== theme)
        await switchTheme(page, theme)
      await openFileReview()
      assert(await button('Apply approved fills (0)').isDisabled())
      await check('Cloudline Station · Category').check()
      await check('Cloudline Station · Watching experience').check()
      await check('Approve watching experience tag Quiet').check()
      assert(await button('Apply approved fills (1)').isEnabled())
      await dialog.evaluate(node => {
        const rect = node.getBoundingClientRect()
        if (rect.left < 0 || rect.right > innerWidth || rect.top < 0 || rect.bottom > innerHeight)
          throw new Error('AI Sync is outside the viewport')
        const content = node.querySelector('.editor-body')
        if (content.scrollWidth > content.clientWidth) throw new Error('AI Sync overflows horizontally')
      })
      const apply = await button('Apply approved fills (1)').boundingBox()
      assert(apply && apply.y >= 0 && apply.y + apply.height <= 800)
      if (width === 1440 || width === 390) {
        await reviewHeading.evaluate(node => node.scrollIntoView({block:'start'}))
        await dialog.screenshot({path: '.local/enrichment-review-' + width + '-' + theme + '.png'})
      }
      await button('Cancel').click()
    }
  }

  await openFileReview()
  await check('Paper Observatory · Watch priority').check()
  await check('Cloudline Station · Category').check()
  await check('Cloudline Station · Watching experience').check()
  await check('Approve watching experience tag Quiet').check()
  await page.evaluate(() => {
    const proto = window.IDBObjectStore.prototype
    const put = proto.put
    proto.put = function () {
      proto.put = put
      throw new DOMException('Synthetic quota failure', 'QuotaExceededError')
    }
  })
  await button('Apply approved fills (2)').click()
  await dialog.getByRole('alert').getByText(/Could not save approved fills/).waitFor()
  assert.equal(await page.getByText(/approved fills saved/).count(), 0)
  assert(await check('Paper Observatory · Watch priority').isChecked())
  assert(await check('Cloudline Station · Watching experience').isChecked())
  const second = await context.newPage()
  await second.goto(base + '#library'); await reconnect(second)
  await saved(second)
  await second.getByRole('button', {name:buttonName('Files'), exact:true}).click()
  assert.deepEqual(await download(second, 'Download backup JSON'), fixture)
  await second.close()
  // A failed journal write pauses editing. Reconnect unchanged file, resume the
  // durable ticket, and explicitly review/approve again before applying.
  await button('Cancel').click()
  await reconnect(page)
  await button('Files').click()
  await button('AI Sync (Prompt & Merge)').click()
  await button('Continue to import').click()
  await setFile(dialog.locator('input[type=file]'), 'response.json', response)
  await check('Paper Observatory · Watch priority').check()
  await check('Cloudline Station · Watching experience').check()
  await check('Approve watching experience tag Quiet').check()
  await button('Apply approved fills (2)').click()
  await page.getByText('2 approved fills saved to the linked JSON file.').waitFor()
  await button('Files').click()
  const pending = await download(page, 'Download backup JSON')
  assert.deepEqual(pending, {
    ...fixture, updatedAt: pending.updatedAt, revision: fixture.revision + 1,
    titles: [
      {...movie, watchPriority: 'P1', updatedAt: pending.updatedAt},
      {...series, watchingExperience: ['Quiet'], updatedAt: pending.updatedAt},
    ],
    vocabularies: {...fixture.vocabularies, watchingExperiences: ['Immersive', 'Quiet']},
  })
  await page.getByRole('region',{name:'Library file actions'}).getByRole('button',{name:'AI Sync (Prompt & Merge)',exact:true}).click()
  const renewed = await download(page, 'Download enrichment JSON')
  assert.notEqual(renewed.exportId, exportId)
  assert.equal(renewed.baseRevision, fixture.revision + 1)
  await button('Continue to import').click()
  await setFile(dialog.locator('input[type=file]'), 'old-response.json', response)
  await dialog.getByRole('alert').getByText(/different export/).waitFor()
  await button('Cancel').click()

  await page.reload(); await reconnect(page)
  await saved(page)
  await button('Files').click()
  assert.deepEqual(await download(page, 'Download backup JSON'), pending)

  await page.getByRole('region',{name:'Library file actions'}).getByRole('button',{name:'AI Sync (Prompt & Merge)',exact:true}).click()
  const latest = await download(page, 'Download enrichment JSON')
  await button('Continue to import').click()
  await setFile(dialog.locator('input[type=file]'), 'next-response.json', JSON.stringify({
    contractVersion, datasetId, exportId: latest.exportId, baseRevision: latest.baseRevision,
    fills: [{id: series.id, category: ['Mystery']}],
  }))
  await check('Cloudline Station · Category').check()
  const writer = await context.newPage()
  await writer.goto(base + '#library'); await reconnect(writer)
  await writer.getByRole('button', {name: 'Edit Paper Observatory', exact: true}).click()
  await writer.getByLabel('Personal rating', {exact: true}).selectOption('B')
  await writer.getByRole('button', {name: 'Save title', exact: true}).click()
  await saved(writer)
  await button('Apply approved fills (1)').click()
  await dialog.getByRole('alert').getByText(/recovery copy changed in another tab/).waitFor()
  await writer.getByRole('button', {name: buttonName('Files'), exact: true}).click()
  const durable = await download(writer, 'Download backup JSON')
  assert.equal(durable.revision, pending.revision + 1)
  assert.equal(durable.titles[0].myRating, 'B')
  assert.deepEqual(durable.titles[1], pending.titles[1])
  await writer.close()
  assert.deepEqual(errors, [])
  log('AI Sync verified: clipboard, JSON export and import, review, approvals, cancellation, stale responses, quota recovery, reload and cross-tab conflicts.')
} finally {
  await browser.close()
  server.httpServer.close()
}
