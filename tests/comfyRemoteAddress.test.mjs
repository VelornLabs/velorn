// "Use ComfyUI on another computer": the window's side. Off, the connection is
// this computer exactly as before. On, it is the address the person typed.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  COMFY_CONNECTION_CHANGED_EVENT, COMFY_REMOTE_SETTING_KEY, checkLocalComfyConnection, getComfyRemoteSettingSync,
  getLocalComfyConnectionSync, getLocalComfyHttpBaseSync, getLocalComfyWsBaseSync, getOwnComputerComfyPortSync,
  isComfyRemoteActive, parseComfyRemoteAddress, saveComfyRemoteConnection, saveLocalComfyConnectionPort,
} from '../src/services/localComfyConnection.js'
import { buildRemoteInstallList, remoteInstallListText } from '../src/services/remoteModelList.mjs'

function fixture({ save = async () => ({ success: true }) } = {}) {
  const saved = [], events = [], storage = new Map()
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }
  globalThis.CustomEvent = class { constructor(type, options) { this.type = type; this.detail = options.detail } }
  globalThis.window = { dispatchEvent: event => events.push(event), electronAPI: { setSetting: async (key, value) => { saved.push([key, value]); return save(key, value) } } }
  return { saved, events, storage }
}
const LOCAL = { host: '127.0.0.1', port: 8188, httpBase: 'http://127.0.0.1:8188', wsBase: 'ws://127.0.0.1:8188' }

test('an address is read the way a person types it', () => {
  const ok = (text, protocol, host, port) => assert.deepEqual(parseComfyRemoteAddress(text), { success: true, protocol, host, port }, text)
  ok('192.168.1.50:8188', 'http:', '192.168.1.50', 8188)
  ok('  192.168.1.50  ', 'http:', '192.168.1.50', 8188)
  ok('http://192.168.1.50:8000/', 'http:', '192.168.1.50', 8000)
  ok('workstation:9000', 'http:', 'workstation', 9000)
  ok('WORKSTATION.local', 'http:', 'workstation.local', 8188)
  // A typed port that is the usual one for its kind is kept.
  ok('http://192.168.1.50:80', 'http:', '192.168.1.50', 80)
  ok('https://comfy.example.com', 'https:', 'comfy.example.com', 443)
  ok('https://comfy.example.com:8443', 'https:', 'comfy.example.com', 8443)
  for (const bad of ['', '   ', 'ftp://192.168.1.50', 'http://user:pass@192.168.1.50:8188', '192.168.1.50:8188/view', '192.168.1.50:8188?x=1',
    '192.168.1.50:99999', 'not an address', 'a'.repeat(300)]) {
    const answer = parseComfyRemoteAddress(bad)
    assert.equal(answer.success, false, bad)
    assert.ok(answer.error, bad)
  }
  // This computer goes through the port setting, not through this switch.
  for (const own of ['127.0.0.1:8188', 'localhost', 'http://127.0.0.2:8188', '[::1]:8188']) assert.match(parseComfyRemoteAddress(own).error, /this computer/, own)
})

test('switching on points everything at the other computer; switching off puts this computer back', async () => {
  const f = fixture()
  await saveLocalComfyConnectionPort(8188)
  assert.deepEqual(getLocalComfyConnectionSync(), LOCAL)
  assert.equal(isComfyRemoteActive(), false)

  // A bad address changes and saves nothing.
  const before = f.saved.length
  assert.equal((await saveComfyRemoteConnection({ enabled: true, address: '127.0.0.1:8188' })).success, false)
  assert.equal((await saveComfyRemoteConnection({ enabled: true, address: '' })).success, false)
  assert.equal(f.saved.length, before)
  assert.deepEqual(getLocalComfyConnectionSync(), LOCAL)

  const on = await saveComfyRemoteConnection({ enabled: true, address: '192.168.1.50:8000' })
  assert.equal(on.success, true)
  assert.deepEqual(f.saved.at(-1), [COMFY_REMOTE_SETTING_KEY, { enabled: true, protocol: 'http:', host: '192.168.1.50', port: 8000 }])
  assert.deepEqual(getLocalComfyConnectionSync(), { host: '192.168.1.50', port: 8000, httpBase: 'http://192.168.1.50:8000', wsBase: 'ws://192.168.1.50:8000', remote: true })
  assert.equal(getLocalComfyHttpBaseSync(), 'http://192.168.1.50:8000')
  assert.equal(getLocalComfyWsBaseSync(), 'ws://192.168.1.50:8000')
  assert.equal(isComfyRemoteActive(), true)
  assert.deepEqual(getComfyRemoteSettingSync(), { enabled: true, address: '192.168.1.50:8000' })
  // Listeners are told the address in use.
  assert.equal(f.events.at(-1).type, COMFY_CONNECTION_CHANGED_EVENT)
  assert.equal(f.events.at(-1).detail.httpBase, 'http://192.168.1.50:8000')
  // The port on this computer is kept apart, and can still be changed.
  assert.equal(getOwnComputerComfyPortSync(), 8188)
  const port = await saveLocalComfyConnectionPort(8189)
  assert.equal(port.config.httpBase, 'http://127.0.0.1:8189')
  assert.equal(getOwnComputerComfyPortSync(), 8189)
  assert.equal(getLocalComfyHttpBaseSync(), 'http://192.168.1.50:8000')
  assert.equal(f.events.at(-1).detail.httpBase, 'http://192.168.1.50:8000')

  // Off: this computer again, and the address is remembered for next time.
  const off = await saveComfyRemoteConnection({ enabled: false })
  assert.equal(off.success, true)
  assert.deepEqual(f.saved.at(-1), [COMFY_REMOTE_SETTING_KEY, { enabled: false, protocol: 'http:', host: '192.168.1.50', port: 8000 }])
  assert.deepEqual(getLocalComfyConnectionSync(), { ...LOCAL, port: 8189, httpBase: 'http://127.0.0.1:8189', wsBase: 'ws://127.0.0.1:8189' })
  assert.equal(isComfyRemoteActive(), false)
  assert.deepEqual(getComfyRemoteSettingSync(), { enabled: false, address: '192.168.1.50:8000' })
  await saveLocalComfyConnectionPort(8188)
})

test('a save that fails leaves the connection as it was', async () => {
  fixture({ save: async () => ({ success: false, error: 'Disk is full' }) })
  const answer = await saveComfyRemoteConnection({ enabled: true, address: '192.168.1.50' })
  assert.deepEqual(answer, { success: false, error: 'Disk is full' })
  assert.equal(isComfyRemoteActive(), false)
  assert.equal(getLocalComfyHttpBaseSync(), 'http://127.0.0.1:8188')
})

test('the connection check asks the other computer while the switch is on, and this computer while it is off', async t => {
  fixture()
  const asked = []
  const realFetch = globalThis.fetch
  t.after(async () => { globalThis.fetch = realFetch; await saveComfyRemoteConnection({ enabled: false }) })
  let status = 200
  globalThis.fetch = async url => { asked.push(String(url)); if (status === 0) throw new TypeError('Failed to fetch'); return { ok: status === 200, status } }

  await saveComfyRemoteConnection({ enabled: true, address: 'https://comfy.example.com' })
  assert.equal(getLocalComfyWsBaseSync(), 'wss://comfy.example.com')
  // A port passed by an older caller does not send the check to this computer.
  assert.deepEqual(await checkLocalComfyConnection({ port: 8188 }), { ok: true, status: 200, httpBase: 'https://comfy.example.com', port: 443, remote: true })
  assert.deepEqual(asked, ['https://comfy.example.com/system_stats'])
  status = 403
  assert.match((await checkLocalComfyConnection()).error, /--enable-cors-header/)
  status = 0
  const down = await checkLocalComfyConnection()
  assert.equal(down.ok, false)
  assert.match(down.error, /Could not reach ComfyUI at https:\/\/comfy\.example\.com/)
  // Asking for this computer on purpose still works while the switch is on.
  status = 200; asked.length = 0
  assert.equal((await checkLocalComfyConnection({ local: true })).httpBase, 'http://127.0.0.1:8188')
  assert.deepEqual(asked, ['http://127.0.0.1:8188/system_stats'])
  await saveComfyRemoteConnection({ enabled: false })
  asked.length = 0
  assert.equal((await checkLocalComfyConnection()).httpBase, 'http://127.0.0.1:8188')
  assert.deepEqual(asked, ['http://127.0.0.1:8188/system_stats'])
})

test('the list for the other computer names each file, its folder and where to get it', () => {
  const list = buildRemoteInstallList({
    models: [{ filename: 'h3.safetensors', targetSubdir: 'diffusion_models', downloadUrl: 'https://huggingface.co/x/h3.safetensors', sizeBytes: 5e9 }],
    manualModels: [{ filename: 'voice.pt', targetSubdir: '', install: { sourceUrl: 'https://example.com/voice' } }],
    nodePacks: [{ id: 'kjnodes', displayName: 'KJNodes', repoUrl: 'https://github.com/kijai/ComfyUI-KJNodes' }],
    manualNodes: [{ classType: 'SomeNode', install: { notes: 'Ask its maker.' } }],
    coreNodes: [{ classType: 'NewCoreNode' }],
  })
  assert.deepEqual(list.files, [
    { name: 'h3.safetensors', folder: 'ComfyUI/models/diffusion_models', url: 'https://huggingface.co/x/h3.safetensors', sizeBytes: 5e9 },
    { name: 'voice.pt', folder: 'ComfyUI/models', url: 'https://example.com/voice', sizeBytes: null },
  ])
  assert.deepEqual(list.nodes.map(node => node.name), ['KJNodes', 'SomeNode'])
  assert.deepEqual(list.updates, ['NewCoreNode'])
  assert.equal(list.count, 5)
  const text = remoteInstallListText(list, 'MiniMax H3')
  for (const part of ['for MiniMax H3', '- h3.safetensors', 'put it in: ComfyUI/models/diffusion_models', 'download: https://huggingface.co/x/h3.safetensors',
    '- KJNodes: https://github.com/kijai/ComfyUI-KJNodes', 'Update ComfyUI', 'Restart ComfyUI on that computer']) assert.ok(text.includes(part), part)
  // Nothing missing, nothing listed.
  assert.deepEqual(buildRemoteInstallList(null), { files: [], nodes: [], updates: [], count: 0 })
})
