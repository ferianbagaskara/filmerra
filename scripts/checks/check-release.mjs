import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { log } from 'node:console'

const read=name=>readFileSync(new URL('../../'+name,import.meta.url),'utf8')
const manifest=JSON.parse(read('package.json'))
const lock=JSON.parse(read('package-lock.json'))
assert.match(manifest.version,/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/,'Use a stable Semantic Version (major.minor.patch)')
assert.equal(lock.version,manifest.version,'package-lock top-level version must match package.json')
assert.equal(lock.packages?.['']?.version,manifest.version,'package-lock root package version must match package.json')
assert.match(read('CHANGELOG.md'),/^## \[Unreleased\]\s*$/m,'Keep an Unreleased changelog section')
log(`Release metadata verified: ${manifest.name} ${manifest.version}; lockfile versions match; Unreleased present.`)
