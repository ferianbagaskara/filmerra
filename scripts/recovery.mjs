import assert from 'node:assert/strict'

export async function verifyRecovery(browser, url) {
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  try {
    await page.route('**/*.js', route => route.abort())
    await page.goto(url)
    const retry = page.getByRole('link', { name: 'Retry startup' })
    await retry.waitFor()
    assert.equal(await page.title(), 'Filmerra')
    await page.getByRole('heading', { name: 'Filmerra', exact: true }).waitFor()
    assert.match(await page.locator('#message').innerText(), /check your connection/i)
    await page.unroute('**/*.js')
    await retry.click()
    await page.getByRole('heading', {name:'Your local-first movie and series library'}).waitFor()

    const handled = await page.evaluate(() => {
      localStorage.setItem('sibling', 'safe')
      return !window.dispatchEvent(new window.Event('vite:preloadError', { cancelable: true }))
    })
    assert(handled)
    await retry.waitFor()
    assert(await retry.evaluate(link => link === document.activeElement))
    await retry.click()
    await page.getByRole('heading', {name:'Your local-first movie and series library'}).waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('sibling')), 'safe')
  } finally {
    await page.close()
  }
}
