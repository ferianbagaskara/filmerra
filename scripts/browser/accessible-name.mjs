// Current file utility names include their visible dynamic status. Permit the
// earlier bare name only for tests that open a retained older production build.
export function buttonName(name) {
  return name === 'Files' ? /^Files(?:: .+)?$/ : name
}
