import { buttonName } from './accessible-name.mjs'
import { installFilePicker, selectFile, reconnect } from './native-file.mjs'
import { switchTheme } from './theme.mjs'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { env } from 'node:process'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const fixture = JSON.parse(await readFile('example-filmerra-data.json', 'utf8'))
const [paper, cloudline] = fixture.titles
const amber = 'Amber Harbor'
const birch = 'Birch Harbor'
const cedar = 'Cedar Harbor'
const delta = 'Delta Harbor'
const longTitle = 'UnbrokenHarborName'.repeat(7)
const movie = (id, title, overrides) => ({
  ...paper,
  id: '00000000-0000-4000-8000-00000000000' + id,
  title,
  watchStatus: 'Not Started',
  notes: null,
  ...overrides,
})
fixture.titles.push(
  movie('c', amber, {
    myRating: 'C', watchPriority: 'P2', category: ['Mystery'],
    createdAt: '2025-12-28T12:00:00Z', updatedAt: '2025-12-31T13:00:00Z',
  }),
  movie('d', birch, {
    myRating: 'C', watchPriority: 'P1', category: ['Drama'],
    createdAt: '2025-12-31T14:00:00Z', updatedAt: '2025-12-31T14:00:00Z',
  }),
  movie('e', cedar, {
    myRating: null, watchPriority: null, category: ['Mystery'], watchingExperience: [],
    createdAt: '2025-12-29T12:00:00Z', updatedAt: '2025-12-29T12:00:00Z',
  }),
  movie('f', delta, {
    watchStatus: 'On Hold', myRating: 'B', watchPriority: 'P3',
    category: ['Mystery'], watchingExperience: [],
    createdAt: '2025-12-27T12:00:00Z', updatedAt: '2025-12-31T15:00:00Z',
  }),
  movie('9', longTitle, {
    watchStatus: 'Dropped', myRating: null, watchPriority: null,
    category: [], watchingExperience: [],
  }),
)
const byTitle = [amber, birch, cedar, cloudline.title, delta, paper.title, longTitle]

const browser = await chromium.launch({executablePath: env.CHROMIUM_PATH})
const server = await preview({preview:{host:'127.0.0.1', port:0}})
const base = server.resolvedUrls.local[0]
const context = await browser.newContext({colorScheme:'light', viewport:{width:1440,height:900}})
context.setDefaultTimeout(5000)
const page = await context.newPage()
const errors = []
page.on('console', message => {
  if (message.type() === 'error') errors.push(message.text())
})
page.on('pageerror', error => errors.push(error.message))
page.on('request', request => {
  if (!request.url().startsWith(base) && !request.url().startsWith('blob:'))
    errors.push(request.url())
})
await page.exposeFunction('recordPolicyViolation', directive => { errors.push('CSP: ' + directive) })
await page.addInitScript(() => {
  document.addEventListener('securitypolicyviolation', event => window.recordPolicyViolation(event.violatedDirective))
})

const button = name => page.getByRole('button', {name:buttonName(name), exact:true})
const field = name => page.getByRole('combobox', {name, exact:true})
const search = page.getByRole('searchbox', {name:'Search titles', exact:true})
const edits = page.getByRole('button', {name:/^Edit /})
const watchlistResults = page.getByRole('region', {name:'Watchlist results', exact:true})
const saved = () => page.getByText('Saved to file', {exact:true}).first().waitFor()
const rows = async (expected, rowButtons = edits) => {
  if (expected.length) await rowButtons.and(button('Edit ' + expected[0])).waitFor()
  assert.deepEqual(await rowButtons.evaluateAll(items =>
    items.map(item => item.getAttribute('aria-label').slice('Edit '.length))), expected)
  assert.deepEqual(await rowButtons.evaluateAll(items =>
    items.map(item => item.closest('tr').querySelector('.record-title-name')?.textContent.trim())), expected,
  'Edit names should contain the visible title text')
  assert(await rowButtons.evaluateAll(items => items.every(item => {
    const description = item.ownerDocument.getElementById(item.getAttribute('aria-describedby'))
    return !!description?.textContent && item.closest('tr').contains(description)
  })), 'The explicit Edit action retains its meaningful visible row description')
}
const watchlistRows = async expected => {
  await watchlistResults.waitFor()
  await rows(expected, watchlistResults.getByRole('button', {name:/^Edit /}))
}
const count = expected => page.getByText(
  `${expected} ${expected === 1 ? 'title' : 'titles'}`, {exact:true},
).waitFor()
const exportCopy = async () => {
  await button('Files').click()
  const pendingDownload = page.waitForEvent('download')
  await button('Download backup JSON').click()
  const actual = JSON.parse(await readFile(await (await pendingDownload).path(), 'utf8'))
  await button('Files').click()
  return actual
}
const noOverflow = async () => {
  assert(await page.locator('html').evaluate(element => {
    const width = element.ownerDocument.defaultView.innerWidth
    return element.scrollWidth <= width && element.ownerDocument.body.scrollWidth <= width
  }), 'Catalog should fit the viewport width')
}
const screenshot = async (view, size, theme) => {
  assert.equal(await page.locator('html').getAttribute('data-theme'), theme)
  await noOverflow()
  await page.screenshot({path:`.local/catalog-${view}-${size}-${theme}.png`})
}
const lastRowClearsNav = async () => {
  await page.locator('html').evaluate(element => {
    element.ownerDocument.defaultView.scrollTo(0, element.scrollHeight)
  })
  const last = await edits.last().boundingBox()
  const nav = await page.getByRole('navigation', {name:'Main', exact:true}).boundingBox()
  assert(last && nav && last.y + last.height <= nav.y, 'Bottom navigation should leave the last title reachable')
  await page.locator('html').evaluate(element => element.ownerDocument.defaultView.scrollTo(0, 0))
}

try {
  await mkdir('.local', {recursive:true})
  await installFilePicker(page)
  await page.goto(base + '#library')
  await selectFile(page, JSON.stringify(fixture))
  await button('Open library').click()
  await saved()
  await count(7)
  assert.deepEqual(await exportCopy(), fixture)

  await field('Sort by').selectOption('title')
  await rows(byTitle)
  assert.equal(await button('Edit ' + cloudline.title).evaluate(edit =>
    edit.ownerDocument.getElementById(edit.getAttribute('aria-describedby'))?.textContent),
  'Series · S2 · 3 episodes')
  await field('Sort by').selectOption('added')
  assert.equal(await edits.first().getAttribute('aria-label'), 'Edit ' + cloudline.title)
  assert.equal(await edits.last().getAttribute('aria-label'), 'Edit ' + delta)
  await field('Sort by').selectOption('updated')
  assert.equal(await edits.nth(1).getAttribute('aria-label'), 'Edit ' + delta)
  await field('Sort by').selectOption('rating')
  assert.equal(await edits.first().getAttribute('aria-label'), 'Edit ' + paper.title)
  await field('Sort by').selectOption('priority')
  assert.equal(await edits.first().getAttribute('aria-label'), 'Edit ' + birch)
  await field('Sort by').selectOption('title')

  await button('Series').click()
  await rows([cloudline.title])
  await button('Movies').click()
  await search.fill('  HARBOR  ')
  await field('Status').selectOption('Not Started')
  await rows([amber, birch, cedar])
  assert(!(await field('Rating').isVisible()), 'Desktop advanced filters start collapsed')
  await button('More filters').click()
  assert(await field('Rating').isVisible(), 'Desktop secondary filters remain accessible')
  await field('Rating').selectOption('C')
  await rows([amber, birch])
  await field('Priority').selectOption('P2')
  await field('Category').selectOption('Mystery')
  await field('Watching experience').selectOption('Immersive')
  await rows([amber])
  await count(1)
  await button('Edit ' + amber).click()
  const editor = page.getByRole('dialog', {name:'Edit title', exact:true})
  assert.equal(await editor.getByLabel('Title', {exact:true}).inputValue(), amber)
  await editor.getByRole('button', {name:'Cancel', exact:true}).click()
  await editor.waitFor({state:'hidden'})
  await rows([amber])
  await field('Priority').selectOption('P1')
  await page.getByText('No matching titles', {exact:true}).waitFor()
  await rows([])
  await button('Clear filters').first().click()
  assert(await search.evaluate(input => input === input.ownerDocument.activeElement))
  await field('Sort by').selectOption('title')
  await rows(byTitle)
  await count(7)
  assert.equal(await search.inputValue(), '')

  const needsEnrichment = page.getByRole('checkbox', {name:/^Missing details/})
  assert(await needsEnrichment.isVisible(), 'Missing details filter is visible')
  await needsEnrichment.check()
  await rows([cedar, cloudline.title, delta, paper.title, longTitle])
  await needsEnrichment.uncheck()
  await field('Priority').selectOption('unset')
  await rows([cedar, paper.title, longTitle])
  await button('Clear filters').first().click()
  await count(7)
  assert.deepEqual(await exportCopy(), fixture)

  await button('More filters').click()
  await screenshot('library', 'desktop', 'light')
  await switchTheme(page, 'dark')
  await screenshot('library', 'desktop', 'dark')
  await page.setViewportSize({width:768,height:900})
  await noOverflow()
  await page.setViewportSize({width:390,height:844})
  assert(!(await field('Rating').isVisible()), 'Mobile filters start collapsed')
  await button('More filters').press('Enter')
  assert(await field('Rating').isVisible())
  await button('More filters').press('Enter')
  assert(!(await field('Rating').isVisible()))
  await page.setViewportSize({width:320,height:844})
  await noOverflow()
  await page.setViewportSize({width:390,height:844})
  await screenshot('library', 'mobile', 'dark')
  await lastRowClearsNav()
  await switchTheme(page, 'light')
  await screenshot('library', 'mobile', 'light')

  await page.setViewportSize({width:390,height:460})
  await search.focus()
  const focusedEdits = new Set()
  for (let step = 0; step < 50 && focusedEdits.size < byTitle.length; step++) {
    await page.keyboard.press('Tab')
    const result = await edits.evaluateAll(items => {
      const active = items.find(item => item === item.ownerDocument.activeElement)
      if (!active) return null
      const {x, y, width, height} = active.getBoundingClientRect()
      return {
        label: active.getAttribute('aria-label'),
        unobscured: active.contains(active.ownerDocument.elementFromPoint(x + width / 2, y + height / 2)),
      }
    })
    if (!result) continue
    assert(result.unobscured, result.label + ' should remain visible above mobile navigation')
    focusedEdits.add(result.label)
  }
  assert.equal(focusedEdits.size, byTitle.length)
  await page.setViewportSize({width:390,height:844})

  await page.getByRole('button', {name:'Watchlist', exact:true}).click()
  await page.getByRole('heading',{name:'Watchlist',exact:true}).waitFor()
  assert.equal(page.url(),base)
  await watchlistRows([birch, amber, cedar])
  const includeHeld = page.getByRole('checkbox', {name:'Include On Hold', exact:true})
  await includeHeld.check()
  await watchlistRows([birch, amber, delta, cedar])
  await button('Resume ' + delta).waitFor()
  await screenshot('watchlist', 'mobile', 'light')
  await lastRowClearsNav()
  await switchTheme(page, 'dark')
  await screenshot('watchlist', 'mobile', 'dark')
  await page.setViewportSize({width:768,height:900})
  await noOverflow()
  await page.setViewportSize({width:1440,height:900})
  await screenshot('watchlist', 'desktop', 'dark')
  await switchTheme(page, 'light')
  await screenshot('watchlist', 'desktop', 'light')
  await includeHeld.uncheck()
  await watchlistRows([birch, amber, cedar])
  assert.deepEqual(await exportCopy(), fixture)

  await button('Start watching ' + birch).click()
  await saved()
  await watchlistRows([amber, cedar])
  assert(await watchlistResults.evaluate(
    region => region === region.ownerDocument.activeElement))
  await saved()
  await page.reload(); await reconnect(page)
  await saved()
  await watchlistRows([amber, cedar])
  const persisted = await exportCopy()
  assert.equal(persisted.titles.find(t => t.title === birch).watchStatus, 'Watching')
  assert.equal(persisted.revision, fixture.revision + 1)
  const original = fixture.titles.find(t => t.title === birch)
  const expected = fixture.titles.map(t => t.id === original.id
    ? {...original, watchStatus:'Watching', updatedAt:persisted.updatedAt}
    : t)
  assert.deepEqual(persisted, {...fixture, titles:expected, revision:fixture.revision + 1, updatedAt:persisted.updatedAt})
  await includeHeld.check()
  await button('Resume ' + delta).click()
  await saved()
  await watchlistRows([amber, cedar])
  await page.reload(); await reconnect(page)
  await saved()
  await includeHeld.check()
  await watchlistRows([amber, cedar])
  const resumed = await exportCopy()
  assert.equal(resumed.titles.find(t => t.title === delta).watchStatus, 'Watching')
  assert.equal(resumed.revision, fixture.revision + 2)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.httpServer.close()
}
