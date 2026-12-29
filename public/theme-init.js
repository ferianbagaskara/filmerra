// Apply the existing app preference before the module graph or React mount.
// Do not write storage here; denied storage still permits system theme.
let initialTheme
try {
  initialTheme = window.localStorage.getItem('filmmi:theme')
} catch { /* Browser storage may be disabled. */ }
if (initialTheme !== 'light' && initialTheme !== 'dark') {
  initialTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}
document.documentElement.dataset.theme = initialTheme
