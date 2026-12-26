// Also supports the retained pre-rebrand build in the compatibility regression.
export async function switchTheme(page, theme) {
  const settings = page.getByRole('button', {name:'Settings', exact:true})
  if (await settings.isVisible()) await settings.click()
  await page.getByRole('button', {name: theme ? 'Switch to ' + theme + ' mode' : /Switch to/}).click()
}
