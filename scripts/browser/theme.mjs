// Also supports retained builds with either a single theme toggle or settings.
export async function switchTheme(page, theme) {
  const current = await page.locator('html').getAttribute('data-theme')
  const target = theme ?? (current === 'dark' ? 'light' : 'dark')
  const settings = page.getByRole('button', {name:'Settings', exact:true})
  if (await settings.isVisible()) await settings.click()
  const segment = page.getByRole('button', {name: target === 'dark' ? 'Dark' : 'Light', exact:true})
  if (await segment.isVisible()) {
    await segment.click()
  } else {
    await page.getByRole('button', {name: 'Switch to ' + target + ' mode'}).click()
  }
}
