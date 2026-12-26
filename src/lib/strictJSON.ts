// All untrusted library and AI JSON crosses this bounded text/byte boundary.
// Domain schemas still validate the actual document or response contract.
export const MAX_JSON_BYTES = 10 * 1024 * 1024
export const MAX_JSON_DEPTH = 64

const dangerousMembers = new Set(['__proto__', 'constructor', 'prototype'])

export class JsonInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'JsonInputError'
  }
}

export function assertJsonSize(raw: string, label = 'The library'): void {
  if (raw.length > MAX_JSON_BYTES || new TextEncoder().encode(raw).length > MAX_JSON_BYTES) {
    throw new JsonInputError(label + ' exceeds the 10 MiB size limit.')
  }
}

// Generated JSON must also fit the same byte budget. Keep a readable format
// when it fits; fall back to a compact representation without dropping fields.
// Raw recovery downloads deliberately bypass this: the original must survive.
export function formatBoundedJSON(value: unknown, label = 'The library', newline = false): string {
  const compact = JSON.stringify(value)
  assertJsonSize(compact, label)
  const pretty = JSON.stringify(value, null, 2) + (newline ? '\n' : '')
  try {
    assertJsonSize(pretty, label)
    return pretty
  } catch (error) {
    if (!(error instanceof JsonInputError)) throw error
    return compact
  }
}

// Check Blob.size before allocation and actual length again after reading. Keep
// a leading UTF-8 BOM in the raw baseline; the parser accepts it explicitly.
export async function readJsonBlob(blob: Blob, label = 'The library'): Promise<string> {
  if (blob.size > MAX_JSON_BYTES) throw new JsonInputError(label + ' exceeds the 10 MiB size limit.')
  const bytes = await blob.arrayBuffer()
  if (bytes.byteLength > MAX_JSON_BYTES) throw new JsonInputError(label + ' exceeds the 10 MiB size limit.')
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    throw new JsonInputError(label + ' is not valid UTF-8 JSON.')
  }
}

// Scan structural tokens before JSON.parse so excessively nested inputs are
// rejected before constructing their object graph. Skip escaped delimiters in
// strings, decode only member names, and track uniqueness separately per object.
// Arrays count toward nesting too; malformed syntax is rejected by JSON.parse.
function checkMembers(json: string, invalid: () => JsonInputError): void {
  const tokens = /["{}[\]]/g
  const delimiters = /["\\]/g
  const memberSeparator = /[ \t\r\n]*:/y
  const stack: (Set<string> | null)[] = []
  for (let token = tokens.exec(json); token; token = tokens.exec(json)) {
    const symbol = token[0]
    if (symbol === '{' || symbol === '[') {
      if (stack.length >= MAX_JSON_DEPTH) throw new JsonInputError('JSON nesting exceeds the supported depth.')
      stack.push(symbol === '{' ? new Set() : null)
      continue
    }
    if (symbol === '}' || symbol === ']') {
      if (!stack.length || (stack.at(-1) === null) !== (symbol === ']')) throw invalid()
      stack.pop()
      continue
    }
    delimiters.lastIndex = tokens.lastIndex
    let end = false
    for (let delimiter = delimiters.exec(json); delimiter; delimiter = delimiters.exec(json)) {
      if (delimiter[0] === '"') { end = true; break }
      delimiters.lastIndex++
    }
    if (!end) throw invalid()
    tokens.lastIndex = delimiters.lastIndex
    memberSeparator.lastIndex = tokens.lastIndex
    if (!memberSeparator.test(json)) continue
    const members = stack.at(-1)
    if (!members) throw invalid()
    let key: string
    try { key = JSON.parse(json.slice(token.index, tokens.lastIndex)) as string }
    catch { throw invalid() }
    if (dangerousMembers.has(key)) throw new JsonInputError('JSON contains a dangerous object member.')
    if (members.has(key)) throw new JsonInputError('JSON contains a duplicate object member. Use each key once.')
    members.add(key)
  }
  if (stack.length) throw invalid()
}

export function parseStrictJSON(raw: string, options: { label?: string; allowFence?: boolean } = {}): unknown {
  const label = options.label ?? 'The library'
  assertJsonSize(raw, label)
  // Preserve raw bytes separately for CAS/recovery. Only ignore a leading BOM
  // while decoding; a library is never normalized merely by being read.
  let json = raw.startsWith('\uFEFF') ? raw.slice(1) : raw
  if (options.allowFence) {
    json = json.trim()
    json = /^\x60\x60\x60json[ \t]*\r?\n([\s\S]*?)\r?\n\x60\x60\x60$/i.exec(json)?.[1] ?? json
  }
  const invalid = () => new JsonInputError(options.allowFence
    ? 'Use valid JSON or a single Markdown JSON code fence.'
    : label + ' is not valid JSON.')
  checkMembers(json, invalid)
  try { return JSON.parse(json) }
  catch { throw invalid() }
}
