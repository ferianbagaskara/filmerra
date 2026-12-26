import { expect, test, vi } from 'vitest'
import { formatBoundedJSON, MAX_JSON_BYTES, MAX_JSON_DEPTH, parseStrictJSON, readJsonBlob } from '../src/lib/strictJSON'

test('valid string escapes, significance of decoded names, repeated names across siblings, arrays and BOM', () => {
  const value = [{ name: 'literal { [ } ] \\ "name": __proto__', nested:{name:'ordinary'} }, {name:'sibling'}]
  const raw = JSON.stringify(value).replace('"name":','"\\u006eame":')
  expect(parseStrictJSON(raw)).toEqual(value)
  expect(parseStrictJSON('\uFEFF'+raw)).toEqual(value)
  expect(parseStrictJSON('```json\n'+raw+'\n```',{allowFence:true})).toEqual(value)
  expect(parseStrictJSON('{"a":1,"A":2}')).toEqual({a:1,A:2})
})

test('strict syntax, decoded duplicate names and dangerous keys at all nesting levels', () => {
  for (const raw of ['{','[','{"a":3,}', '[1,]', '{"a" "b"}','{"a":"bad\\q"}','"unterminated','{"a":01}','{"a":true}x','{"a":[}']) {
    expect(()=>parseStrictJSON(raw)).toThrow(/not valid JSON/)
  }
  for (const raw of ['{"a":1,"a":2}', '[{"x":true,"\\u0078":false}]', '{"a":{"n":1,"n":null}}']) {
    expect(()=>parseStrictJSON(raw)).toThrow(/duplicate object member/)
  }
  for (const key of ['__proto__','constructor','prototype','\\u0063onstructor','__pr\\u006fto__']) {
    expect(()=>parseStrictJSON('{"ordinary":[{"'+key+'":{}}]}')).toThrow(/dangerous object member/)
  }
})

test('rejects excess nesting before allocating nested JSON and bounds UTF-8 bytes including pasted fences', () => {
  const atLimit = '['.repeat(MAX_JSON_DEPTH)+'0'+']'.repeat(MAX_JSON_DEPTH)
  expect(parseStrictJSON(atLimit)).toBeDefined()
  expect(()=>parseStrictJSON('['+atLimit+']')).toThrow(/nesting/)
  expect(()=>parseStrictJSON('{"a":'.repeat(MAX_JSON_DEPTH+1)+'0'+'}'.repeat(MAX_JSON_DEPTH+1))).toThrow(/nesting/)
  expect(()=>parseStrictJSON('"é'.padEnd(MAX_JSON_BYTES/2+1,'é')+'"')).toThrow(/size limit/)
  expect(()=>parseStrictJSON('```json\n'+ ' '.repeat(MAX_JSON_BYTES)+'\n{}```',{allowFence:true})).toThrow(/size limit/)
})

test('bounded fatal UTF-8 reader checks advertised size before read and actual bytes after read', async () => {
  const oversize = {size:MAX_JSON_BYTES+1,arrayBuffer:vi.fn()} as unknown as Blob
  await expect(readJsonBlob(oversize)).rejects.toThrow(/size limit/)
  expect(oversize.arrayBuffer).not.toHaveBeenCalled()
  const wrongSize = {size:1,arrayBuffer:async()=>new ArrayBuffer(MAX_JSON_BYTES+1)} as unknown as Blob
  await expect(readJsonBlob(wrongSize)).rejects.toThrow(/size limit/)
  for (const bytes of [[0xc0,0xaf],[0xed,0xa0,0x80],[0xff],[0xf0,0x9f]]) {
    await expect(readJsonBlob(new Blob([Uint8Array.from(bytes)]))).rejects.toThrow(/UTF-8/)
  }
  expect(await readJsonBlob(new Blob(['\uFEFF{"title":"映画"}']))).toBe('\uFEFF{"title":"映画"}')
})

test('generated JSON uses compact output if only that preserves all fields within the byte cap', () => {
  expect(formatBoundedJSON({a:1},'The response',true)).toBe('{\n  "a": 1\n}\n')
  const value={a:'x'.repeat(MAX_JSON_BYTES-8)}
  expect(formatBoundedJSON(value)).toBe(JSON.stringify(value))
  expect(new TextEncoder().encode(formatBoundedJSON(value)).length).toBe(MAX_JSON_BYTES)
  expect(()=>formatBoundedJSON({a:value.a+'x'},'The response')).toThrow(/size limit/)
})
