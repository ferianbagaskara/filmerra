import { buttonName } from './accessible-name.mjs'
import { installFilePicker, selectFile, reconnect } from './native-file.mjs'
import { switchTheme } from './theme.mjs'
/* global document, innerWidth, window, DOMException */
import assert from 'node:assert/strict'
import { log } from 'node:console'
import { mkdir, readFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const fixture = JSON.parse(await readFile('example-filmerra-data.json', 'utf8'))
const [movie, series] = fixture.titles
const activeMovie = {
  ...movie, id: '00000000-0000-4000-8000-00000000000c', title: 'North Window',
  watchStatus: 'Watching', createdAt: '2026-01-03T12:00:00Z', updatedAt: '2026-01-03T12:00:00Z',
}
fixture.titles.push(activeMovie)

const browser = await chromium.launch({ executablePath: env.CHROMIUM_PATH })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const base = server.resolvedUrls.local[0]
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', locale: 'en-US',
    timezoneId: 'America/Los_Angeles' })
  page.setDefaultTimeout(5000)
  await page.clock.setFixedTime(new Date('2026-02-02T03:00:00Z'))
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('request', request => {
    if (!request.url().startsWith(base) && !request.url().startsWith('blob:')) errors.push(request.url())
  })
  const button = name => page.getByRole('button', { name:buttonName(name), exact: true })
  const saved = () => page.getByText('Saved to file', { exact: true }).first().waitFor()
  const seriesButton = button('Log episode · ' + series.title)
  const episodeDialog = page.getByRole('dialog', { name: 'Log episode' })
  const next = page.getByLabel('Episode watched')
  const recent = page.getByRole('region', { name: 'Recently added' })
  const addedOrder = [activeMovie.createdAt, series.createdAt, movie.createdAt]
  const exportCopy = async (label = 'Download backup JSON') => {
    const download = page.waitForEvent('download')
    await button(label).click()
    return JSON.parse(await readFile(await (await download).path(), 'utf8'))
  }

  await installFilePicker(page)
  await page.goto(base)
  await button('Create new file').click()
  await saved()
  const insights = page.getByRole('button', { name: 'Insights', exact: true })
  await insights.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'No titles to summarize' }).waitFor()
  await page.getByRole('button', { name: 'View library', exact: true }).click()
  await button('Files').click()
  await button('Close / Switch file').click()
  await selectFile(page, JSON.stringify(fixture))
  await button('Open library').click()
  await saved()
  await page.getByRole('button', { name: 'Overview', exact: true }).click()
  await recent.waitFor()
  assert.deepEqual(await page.getByRole('region',{name:'Viewing summary'}).locator('.metric-card > dd:not(.metric-detail)').allTextContents(), ['3','1','2','0'])
  assert.deepEqual(await recent.locator('time').evaluateAll(nodes => nodes.map(node => node.dateTime)), addedOrder)

  await seriesButton.focus()
  await page.keyboard.press('Enter')
  assert.equal(await episodeDialog.locator('input[type=date]').count(),0)
  assert(await button('Save episode').isDisabled())
  assert.deepEqual(await next.locator('option').allTextContents(),
    ['Choose an episode', 'Season 2, episode 4', 'Season 3, episode 1'])
  await episodeDialog.locator(':focus').waitFor()
  await page.keyboard.press('Escape')
  await episodeDialog.waitFor({ state: 'hidden' })
  await seriesButton.and(page.locator(':focus')).waitFor({ state: 'attached' })

  await mkdir('.local', { recursive: true })
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    for (const theme of ['light', 'dark']) {
      if (await page.locator('html').getAttribute('data-theme') !== theme)
        await switchTheme(page, theme)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await page.getByRole('heading', { name: 'Viewing breakdown' }).scrollIntoViewIfNeeded()
      if (width < 768) {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
        const nav = await page.getByRole('navigation', { name: 'Main' }).boundingBox()
        const breakdown = await page.getByRole('region', { name: 'Viewing breakdown' }).boundingBox()
        assert(breakdown.y + breakdown.height <= nav.y)
      }
      await page.evaluate(() => window.scrollTo(0, 0))
      if (width === 1440 || width === 390)
        await page.screenshot({ path: '.local/overview-' + width + '-' + theme + '.png', fullPage: true })
    }
  }

  await seriesButton.click()
  await episodeDialog.screenshot({ path: '.local/overview-log-mobile-dark.png' })
  await next.selectOption('3')
  await page.evaluate(() => {
    const proto = window.IDBObjectStore.prototype
    const put = proto.put
    proto.put = function () {
      proto.put = put
      throw new DOMException('Synthetic quota failure', 'QuotaExceededError')
    }
  })
  await button('Save episode').click()
  await page.getByText('Unsaved changes', { exact: true }).waitFor()
  assert(await button('Save episode').isDisabled())
  await episodeDialog.getByRole('alert').waitFor()
  assert.equal(await next.inputValue(),'3')
  await button('Cancel').click()
  assert.deepEqual(await exportCopy('Download recovery JSON'),fixture)
  await reconnect(page)
  await seriesButton.click();await next.selectOption('3');await button('Save episode').click()
  await saved()
  await button('Files').click()
  const pending = await exportCopy()
  await page.keyboard.press('Escape')
  assert.equal(pending.revision, fixture.revision + 1)
  assert.deepEqual(pending.titles[1].seasonProgress, [
    ...series.seasonProgress,
    { seasonNumber: 3, episodesWatched: 1, episodeCount: null },
  ])
  assert.equal(pending.titles[1].watchStatus, 'Watching')
  await page.reload(); await reconnect(page)
  await page.getByText('Season 3 · 1 episode watched', { exact: true }).waitFor()
  assert.deepEqual(await recent.locator('time').evaluateAll(nodes => nodes.map(node => node.dateTime)),addedOrder)

  await button('Mark watched · ' + activeMovie.title).click()
  assert.equal(await page.getByRole('dialog').locator('input[type=date]').count(),0)
  await button('Confirm watched').click()
  await saved()
  await page.reload(); await reconnect(page)
  await recent.getByText(activeMovie.title).waitFor()
  assert.deepEqual(await recent.locator('time').evaluateAll(nodes => nodes.map(node => node.dateTime)),
    addedOrder)
  assert.deepEqual(await page.getByRole('region',{name:'Viewing summary'}).locator('.metric-card > dd:not(.metric-detail)').allTextContents(),['3','2','1','0'])
  await button('Files').click()
  const final = await exportCopy()
  assert.equal(final.revision, fixture.revision + 2)
  assert.deepEqual(final.titles[1], pending.titles[1])
  assert.deepEqual(final.titles[2], {
    ...activeMovie, watchStatus: 'Completed',
    updatedAt: final.titles[2].updatedAt,
  })
  await button('Files').click()
  await insights.click()
  const completion = page.getByRole('region', { name: 'Completion and status' })
  await completion.waitFor()
  assert.match(await completion.innerText(), /66\.7% complete · 2 of 3 library titles/)
  await page.getByText('2 of 3 titles rated', { exact: true }).waitFor()
  const progress = page.getByRole('region',{name:'Series progress'})
  await progress.getByText(/100% of known episodes watched/).waitFor()
  await progress.getByText(/1 of 3 tracked seasons have episode totals/).waitFor()
  await progress.getByText(/Partial coverage, not whole-series completion/).waitFor()
  await progress.getByText('8 of 8 known episodes watched', {exact: true}).waitFor()
  await page.getByRole('region',{name:'Watchlist priorities'}).getByText('No titles marked Not Started. Add titles or change their status in Library.').waitFor()
  assert.equal(await page.getByRole('heading',{name:'Known viewing time'}).count(),0)
  const taste = page.getByRole('region', { name: 'Taste profile' })
  await taste.getByText(/2 titles rated S or A/).waitFor()
  assert.deepEqual(await taste.locator('dt').allTextContents(), ['Drama', 'Mystery', 'Immersive'])
  assert.deepEqual(await taste.locator('dd').allTextContents(), ['2', '2', '2'])
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    for (const theme of ['light', 'dark']) {
      if (await page.locator('html').getAttribute('data-theme') !== theme)
        await switchTheme(page, theme)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if (width < 768) {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
        const nav = await page.getByRole('navigation', { name: 'Main' }).boundingBox()
        const profile = await taste.boundingBox()
        assert(profile.y + profile.height <= nav.y)
      }
      await page.evaluate(() => window.scrollTo(0, 0))
      if (width === 1440 || width === 390)
        await page.screenshot({ path: '.local/insights-' + width + '-' + theme + '.png', fullPage: true })
    }
  }
  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await button('Edit ' + series.title).click()
  await page.getByLabel('Personal rating', { exact: true }).selectOption('S')
  await button('Save title').click()
  await saved()
  await insights.click()
  await page.getByText('3 of 3 titles rated', { exact: true }).waitFor()
  await taste.getByText(/3 titles rated S or A/).waitFor()
  assert.deepEqual(await taste.locator('dd').allTextContents(), ['2', '2', '2'])
  assert.deepEqual(errors, [])
  log('Overview and Insights verified: responsive themes, keyboard, derived metrics, edits, quota recovery and persistence.')
} finally {
  await browser.close()
  server.httpServer.close()
}
