import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

const root = fileURLToPath(new URL('../../src/', import.meta.url))

const banned = /gradient\(|bg-gradient|backdrop-blur|shadow-(lg|xl|2xl)|text-(4|5|6|7|8|9)xl|https?:\/\/|[\p{Extended_Pictographic}]/u
for (const file of readdirSync(root, { recursive: true })) {
  if (!/\.(tsx?|css)$/.test(file)) continue
  const match = readFileSync(join(root, file), 'utf8').match(banned)
  if (match) throw new Error(file + ' contains ' + match[0])
}
