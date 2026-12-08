'use strict'
// The search for a Comfy.org login token in the embedded ComfyUI page
// (electron/comfyCloudTokenScan.cjs). Public issue 148: it used to loop forever
// on stored text that looks like JSON but is not, freezing the ComfyUI page.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const { findAccessToken } = require('../electron/comfyCloudTokenScan.cjs')

const TOKEN = 'eyJhbGciOiJSUzI1NiJ9.test-token-long-enough'

test('text that looks like JSON but is not does not hang the search', () => {
  const values = ['[object Object]', '{not json', '[1, 2,', '{', '[']
  // Run in a vm with a time limit, so a return of the old loop fails the test
  // instead of hanging the whole run.
  const context = vm.createContext({ values, result: null })
  vm.runInContext(`${findAccessToken.toString()}; result = findAccessToken(values)`, context, { timeout: 2000 })
  assert.equal(context.result, '')
})

test('a broken text next to a real login still finds the token', () => {
  const values = ['[object Object]', JSON.stringify({ stsTokenManager: { accessToken: TOKEN } })]
  assert.equal(findAccessToken(values), TOKEN)
})

test('the known places a token is kept are all found', () => {
  assert.equal(findAccessToken([{ stsTokenManager: { accessToken: TOKEN } }]), TOKEN)
  assert.equal(findAccessToken([{ fbase_key: 'k', value: { stsTokenManager: { accessToken: TOKEN } } }]), TOKEN)
  assert.equal(findAccessToken([{ accessToken: TOKEN }]), TOKEN)
  assert.equal(findAccessToken([{ oauthAccessToken: TOKEN }]), TOKEN)
  assert.equal(findAccessToken([{ deep: { deeper: [{ accessToken: TOKEN }] } }]), TOKEN)
})

test('short tokens and empty input give nothing', () => {
  assert.equal(findAccessToken([{ accessToken: 'short' }]), '')
  assert.equal(findAccessToken([]), '')
  assert.equal(findAccessToken(undefined), '')
  assert.equal(findAccessToken([null, 0, '', 'plain words', 42, true]), '')
})

test('JSON kept as text inside JSON is opened', () => {
  const inner = JSON.stringify({ accessToken: TOKEN })
  assert.equal(findAccessToken([JSON.stringify({ saved: inner })]), TOKEN)
  assert.equal(findAccessToken([JSON.stringify(inner)]), TOKEN)
  assert.equal(findAccessToken([`  ${inner}`]), TOKEN)
})

test('objects that point back at themselves end the search', () => {
  const a = { name: 'a' }
  const b = { name: 'b', a }
  a.b = b
  assert.equal(findAccessToken([a]), '')
  a.accessToken = TOKEN
  assert.equal(findAccessToken([b]), TOKEN)
})

test('the search stops after a fixed number of items', () => {
  const many = Array.from({ length: 60000 }, (_, i) => ({ i }))
  assert.equal(findAccessToken([...many, { accessToken: TOKEN }]), '')
  assert.equal(findAccessToken([{ accessToken: TOKEN }, ...many]), TOKEN)
})

test('the function stands on its own, as main.js pastes it into the page', () => {
  const context = vm.createContext({})
  const result = vm.runInContext(
    `${findAccessToken.toString()}; findAccessToken([{ accessToken: ${JSON.stringify(TOKEN)} }])`,
    context,
    { timeout: 2000 },
  )
  assert.equal(result, TOKEN)
  const main = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.js'), 'utf8')
  assert.match(main, /require\('\.\/comfyCloudTokenScan\.cjs'\)/)
  assert.match(main, /\$\{findComfyCloudAccessToken\.toString\(\)\}/)
  assert.doesNotMatch(main, /parseMaybeJson/)
})
