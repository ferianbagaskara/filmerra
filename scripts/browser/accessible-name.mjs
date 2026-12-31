// Current file utility names include their visible dynamic status. Permit the
// earlier bare name only for tests that open a retained older production build.
export function buttonName(name) {
  if (name === 'Files') return /^Files(?:: .+)?$/
  // The same responsive disclosure names its additional mobile sort control.
  const filters = /^More filters( \(\d+\))?$/.exec(name)
  if (filters) return new RegExp('^(?:More filters|Filters & sort)' + (filters[1] ? ' \\(' + filters[1].slice(2,-1) + '\\)' : '') + '$')
  return name
}
