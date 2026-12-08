// "Use ComfyUI on another computer": the main-process side. Off, nothing but
// this computer is accepted, exactly as before. On, exactly the one address the
// person switched on is accepted as well.
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')

const remote = require('../electron/comfyRemoteConnection.cjs')
const { REQUEST_HEADER_REWRITE_URLS, requestHeaderRewriteUrls, rewriteAppRequestHeaders } = require('../electron/requestHeaderRewrite')
const { createGenerationRuns } = require('../electron/generationRuns.cjs')
const { localTrustCandidate } = require('../electron/generationLocalWorkflowTrust.cjs')

test.afterEach(() => { remote.activate(null) })

test('a saved setting only counts when it is switched on and reads as a plain address on another computer', () => {
  const on = { enabled: true, protocol: 'http:', host: '192.168.1.50', port: 8188 }
  assert.equal(remote.originFromSetting(on), 'http://192.168.1.50:8188')
  assert.equal(remote.originFromSetting({ ...on, protocol: 'https:', host: 'comfy.example.com', port: 443 }), 'https://comfy.example.com')
  assert.equal(remote.originFromSetting({ ...on, host: 'workstation' }), 'http://workstation:8188')
  for (const off of [
    null, undefined, 'http://192.168.1.50:8188', { ...on, enabled: false }, { ...on, enabled: 'true' }, { ...on, host: '' },
    { ...on, port: 0 }, { ...on, port: 70000 }, { ...on, port: '8188x' },
    // This computer is never "another computer".
    { ...on, host: '127.0.0.1' }, { ...on, host: 'localhost' }, { ...on, host: '127.9.9.9' }, { ...on, host: '[::1]' },
    // Nothing may ride along in the host.
    { ...on, host: 'user:pass@192.168.1.50' }, { ...on, host: '192.168.1.50/path' }, { ...on, host: '192.168.1.50?x=1' }, { ...on, host: '192.168.1.50#x' },
    { ...on, host: 'a'.repeat(300) },
  ]) assert.equal(remote.originFromSetting(off), '', JSON.stringify(off))
})

test('off by default: no address is the switched-on one', () => {
  assert.equal(remote.activeOrigin(), '')
  assert.equal(remote.isActiveRemoteOrigin('http://192.168.1.50:8188'), false)
  assert.equal(remote.isActiveRemoteOrigin(''), false)
  remote.activate({ enabled: true, host: '192.168.1.50', port: 8188 })
  assert.equal(remote.isActiveRemoteOrigin('http://192.168.1.50:8188'), true)
  // Only that exact address: not another port, another computer, or https.
  for (const other of ['http://192.168.1.50:8189', 'http://192.168.1.51:8188', 'https://192.168.1.50:8188', 'http://127.0.0.1:8188']) {
    assert.equal(remote.isActiveRemoteOrigin(other), false, other)
  }
  remote.activate({ enabled: false, host: '192.168.1.50', port: 8188 })
  assert.equal(remote.isActiveRemoteOrigin('http://192.168.1.50:8188'), false)
})

test('the header rewrite list and rewrite are the loopback ones unless an address is switched on', () => {
  assert.equal(requestHeaderRewriteUrls(), REQUEST_HEADER_REWRITE_URLS)
  assert.equal(requestHeaderRewriteUrls(''), REQUEST_HEADER_REWRITE_URLS)
  assert.equal(requestHeaderRewriteUrls('not an address'), REQUEST_HEADER_REWRITE_URLS)
  const sent = { Origin: 'file://', 'Sec-Fetch-Site': 'cross-site', Accept: '*/*' }
  // Off: a request to another computer is left exactly as it was.
  assert.deepEqual(rewriteAppRequestHeaders({ url: 'http://192.168.1.50:8188/prompt', requestHeaders: sent }), sent)

  const origin = 'http://192.168.1.50:8188'
  assert.deepEqual(requestHeaderRewriteUrls(origin), [...REQUEST_HEADER_REWRITE_URLS, 'http://192.168.1.50/*', 'ws://192.168.1.50/*'])
  assert.deepEqual(requestHeaderRewriteUrls('https://comfy.example.com').slice(-2), ['https://comfy.example.com/*', 'wss://comfy.example.com/*'])
  assert.deepEqual(rewriteAppRequestHeaders({ url: 'http://192.168.1.50:8188/prompt', requestHeaders: sent }, origin),
    { Origin: origin, 'Sec-Fetch-Site': 'same-origin', Accept: '*/*' })
  assert.equal(rewriteAppRequestHeaders({ url: 'ws://192.168.1.50:8188/ws', requestHeaders: sent }, origin).Origin, origin)
  assert.equal(rewriteAppRequestHeaders({ url: 'wss://comfy.example.com/ws', requestHeaders: sent }, 'https://comfy.example.com').Origin, 'https://comfy.example.com')
  // Another port or another computer is still left alone, and loopback still works.
  assert.deepEqual(rewriteAppRequestHeaders({ url: 'http://192.168.1.50:9000/x', requestHeaders: sent }, origin), sent)
  assert.deepEqual(rewriteAppRequestHeaders({ url: 'http://192.168.1.51:8188/x', requestHeaders: sent }, origin), sent)
  assert.equal(rewriteAppRequestHeaders({ url: 'http://127.0.0.1:8188/x', requestHeaders: sent }, origin).Origin, 'http://127.0.0.1:8188')
})

test('generation runs take the switched-on address and nothing else', async t => {
  const storageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'velorn-remote-runs-'))
  t.after(() => fs.rm(storageDir, { recursive: true, force: true }))
  let endpoint = 'http://192.168.1.50:8188'
  const context = { session: 's', projectKey: '/p', timelineId: 't' }
  const fetched = []
  const runs = createGenerationRuns({ storageDir, getEndpoint: () => endpoint, getContext: () => ({ ...context }),
    fetchImpl: async url => { fetched.push(String(url)); return new Response(JSON.stringify({ queue_running: [], queue_pending: [] }), { status: 200, headers: { 'content-type': 'application/json' } }) } })
  t.after(() => runs.dispose?.())
  // Off: another computer is refused, and nothing is sent to it.
  const refused = await runs.observe({})
  assert.equal(refused.success, false)
  assert.match(refused.code, /INVALID_ENDPOINT/)
  assert.deepEqual(fetched, [])
  // On: the same address is accepted and asked.
  remote.activate({ enabled: true, host: '192.168.1.50', port: 8188 })
  const accepted = await runs.observe({})
  assert.equal(accepted.success, true, JSON.stringify(accepted))
  assert.equal(accepted.endpoint, 'http://192.168.1.50:8188')
  assert.deepEqual(fetched, ['http://192.168.1.50:8188/queue'])
  // On, but a different address than the switched-on one: still refused.
  endpoint = 'http://192.168.1.51:8188'
  assert.match((await runs.observe({})).code, /INVALID_ENDPOINT/)
})

test('a remembered local-workflow choice is never offered for another computer', () => {
  const answer = localTrustCandidate({ saved: { success: true, ready: true }, workflow: {}, endpoint: 'http://192.168.1.50:8188', objectInfo: {} })
  assert.equal(answer.eligible, false)
  assert.match(answer.reason, /this computer/)
  // On this computer the usual checks decide, as before.
  const local = localTrustCandidate({ saved: { success: false }, workflow: {}, endpoint: 'http://127.0.0.1:8188', objectInfo: {} })
  assert.match(local.reason, /Save this workflow/)
})
