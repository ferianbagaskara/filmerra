// Independent of the module graph. Only offer a user-initiated reload.
const fallback = document.getElementById('startup')
const retry = fallback.querySelector('a')
retry.addEventListener('click', event => {
  event.preventDefault()
  window.location.reload()
})
function failed() {
  if (!fallback.hidden) {
    document.getElementById('message').textContent =
      'Filmerra could not start. Check your connection and retry. Your local data is untouched.'
  }
}
window.addEventListener('error', failed, true)
window.addEventListener('unhandledrejection', failed)
window.addEventListener('vite:preloadError', event => {
  event.preventDefault()
  fallback.hidden = false
  failed()
  retry.focus()
})
setTimeout(failed, 8000)
