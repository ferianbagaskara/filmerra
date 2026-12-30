// Optional cross-engine QA uses the lockfile browser builds. Chromium remains
// the default for the already-required production CI gates.
import assert from 'node:assert/strict'
import { env } from 'node:process'
import { chromium, firefox, webkit } from 'playwright-core'

const engines = { chromium, firefox, webkit }
export const engineName = env.FILMERRA_ENGINE ?? 'chromium'
assert(Object.hasOwn(engines, engineName), 'FILMERRA_ENGINE must be chromium, firefox, or webkit')
export const browserType = engines[engineName]
const executablePath = env[`${engineName.toUpperCase()}_PATH`]
export const launchOptions = { headless: true, ...(executablePath ? { executablePath } : {}) }
