import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { createComfyStudioMcpServer } = require('../electron/mcpServer.js')

const snapshot = () => ({
  app: { name: 'Velorn' },
  project: { name: 'LUT fixture', path: '/synthetic/lut' },
  timelines: [{ id: 'tl', name: 'Main' }],
  currentTimeline: {
    id: 'tl', name: 'Main', fps: 24, duration: 10, playheadPosition: 0,
    tracks: [{ id: 'v1', name: 'V1', type: 'video', locked: false }], clips: [], transitions: [], markers: [],
  },
  assets: [], folders: [], generatedAt: new Date().toISOString(),
})

const serverWith = (luts = [{ lutId: 'lut-neutral-1', name: 'Neutral', size: 33 }], rendererResult = { created: true }) => {
  const calls = []
  const server = createComfyStudioMcpServer({
    performAction: async (request) => {
      calls.push(request)
      if (request.action === 'list_luts') return { luts, count: luts.length }
      return rendererResult
    },
  })
  server.updateSnapshot(snapshot())
  return { server, calls }
}
const read = (response) => {
  assert.notEqual(response.isError, true, response.content?.[0]?.text)
  return JSON.parse(response.content[0].text)
}

test('list_luts is published, read-only, and returns the renderer LUT library', async () => {
  const { server, calls } = serverWith()
  const tool = server.tools.find((entry) => entry.name === 'list_luts')
  assert.ok(tool, 'list_luts is in the tool list')
  assert.match(tool.description, /Velorn LUT library/)
  const result = read(await server.callTool('list_luts', {}))
  assert.deepEqual(result.luts, [{ lutId: 'lut-neutral-1', name: 'Neutral', size: 33 }])
  assert.deepEqual(calls.map((call) => call.action), ['list_luts'])
  const adjustment = server.tools.find((entry) => entry.name === 'add_adjustment_clip')
  assert.match(adjustment.inputSchema.properties.adjustments.description, /lutId.*list_luts/)
  assert.ok(adjustment.inputSchema.properties.adjustments.properties.lut.properties.lutId)
})

test('adjustments.lut { lutId, amount } leaves the MCP server intact', async () => {
  const { server, calls } = serverWith()
  const args = { startSeconds: 1, durationSeconds: 2, adjustments: { contrast: 10, lut: { lutId: ' lut-neutral-1 ', amount: 250 } } }
  const preview = read(await server.callTool('add_adjustment_clip', args))
  assert.equal(preview.previewOnly, true)
  assert.deepEqual(preview.plan.adjustments.lut, { lutId: 'lut-neutral-1', amount: 100 })
  assert.deepEqual(preview.suggestedApplyCall.arguments.adjustments.lut, { lutId: 'lut-neutral-1', amount: 100 })
  assert.equal(preview.warnings, undefined)
  assert.equal(preview.ignoredAdjustmentKeys, undefined)

  const applied = read(await server.callTool('add_adjustment_clip', { ...args, adjustments: { lut: { lutId: 'lut-neutral-1', amount: 40 } }, previewOnly: false }))
  assert.equal(applied.success, true)
  const sent = calls.find((call) => call.action === 'add_adjustment_clip')
  assert.deepEqual(sent.payload.adjustments.lut, { lutId: 'lut-neutral-1', amount: 40 })
  assert.equal(applied.warnings, undefined)
})

test('unknown and unusable adjustment keys are reported, and the call still succeeds', async () => {
  const { server, calls } = serverWith()
  const applied = read(await server.callTool('add_adjustment_clip', {
    previewOnly: false,
    adjustments: { brightness: 5, temperature: 20, gain: 'warm', shadows: { hue: 4, blur: 3 } },
  }))
  assert.equal(applied.success, true)
  assert.deepEqual(applied.ignoredAdjustmentKeys, ['adjustments.temperature', 'adjustments.gain', 'adjustments.shadows.blur'])
  assert.equal(applied.warnings.length, 3)
  assert.match(applied.warnings[0], /adjustments\.temperature is not a supported adjustment setting and was ignored\. Supported: .*lut/)
  const sent = calls.find((call) => call.action === 'add_adjustment_clip')
  assert.equal(sent.payload.adjustments.brightness, 5)
  assert.equal(sent.payload.adjustments.shadows.hue, 4)
})

test('a LUT given as a file path or object without lutId warns and points at list_luts', async () => {
  for (const lut of ['/abs/path/my.cube', { path: '/abs/path/my.cube', name: 'My LUT' }, { file: '/abs/path/my.cube' }]) {
    const { server, calls } = serverWith()
    const applied = read(await server.callTool('add_adjustment_clip', { previewOnly: false, adjustments: { lut } }))
    assert.equal(applied.success, true)
    assert.deepEqual(applied.ignoredAdjustmentKeys, ['adjustments.lut'])
    assert.match(applied.warnings[0], /adjustments\.lut was ignored.*lutId from list_luts.*File paths cannot be used/)
    assert.equal(calls.find((call) => call.action === 'add_adjustment_clip').payload.adjustments.lut, null)
  }
})

test('an unknown lutId warns in the preview and the renderer warning reaches the agent on apply', async () => {
  const rendererWarning = 'adjustments.lut.lutId "lut-missing" is not in the Velorn LUT library, so no LUT was applied.'
  const { server } = serverWith([], { created: true, warnings: [rendererWarning] })
  const args = { adjustments: { lut: { lutId: 'lut-missing', path: '/x.cube' } } }
  const preview = read(await server.callTool('add_adjustment_clip', args))
  assert.deepEqual(preview.ignoredAdjustmentKeys, ['adjustments.lut.path'])
  assert.ok(preview.warnings.some((warning) => /"lut-missing" is not in the Velorn LUT library.*list_luts/.test(warning)))
  const applied = read(await server.callTool('add_adjustment_clip', { ...args, previewOnly: false }))
  assert.equal(applied.success, true)
  assert.ok(applied.warnings.includes(rendererWarning))
})

// Renderer side: the real mcpActions handlers against a small in-memory
// stand-in for the IndexedDB LUT store.
const root = fileURLToPath(new URL('../', import.meta.url))
const loadRenderer = () => {
  const code = buildSync({ stdin: { contents: `
    export { runMcpAction } from './src/services/mcpActions';
    export { default as timeline } from './src/stores/timelineStore';
    export { default as project } from './src/stores/projectStore';`, resolveDir: root },
    bundle: true, write: false, format: 'cjs', platform: 'node', external: ['react', 'react-dom', 'react/*', 'zustand', 'zustand/*'],
    loader: { '.glsl': 'text', '.png': 'dataurl', '.svg': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl', '.css': 'empty' },
    define: { 'import.meta.env': '{}' }, logLevel: 'silent',
  }).outputFiles[0].text
  const rows = [{ id: 'lut-neutral-1', name: 'Neutral', size: 2, rgba8: new Uint8Array(32) }]
  const settle = (request, result) => { queueMicrotask(() => { request.result = result; request.onsuccess?.() }); return request }
  const indexedDB = { open: () => settle({}, {
    objectStoreNames: { contains: () => true }, close() {},
    transaction: () => {
      const tx = { objectStore: () => ({ getAll: () => {
        const request = { result: rows }
        queueMicrotask(() => tx.oncomplete?.())
        return request
      } }) }
      return tx
    },
  }) }
  const memoryStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, localStorage: memoryStorage }
  const module = { exports: {} }
  Function('require', 'module', 'exports', 'localStorage', 'window', 'document', 'indexedDB', 'CustomEvent', code)(
    require, module, module.exports, memoryStorage, window, { createElement: () => ({ getContext: () => null }) }, indexedDB, class {})
  return module.exports
}

test('renderer: list_luts reads the library, a known lutId is applied, an unknown one warns', async () => {
  const priorStorage = globalThis.localStorage
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  try {
    const { runMcpAction, timeline, project } = loadRenderer()
    project.setState({ currentProjectHandle: '/synthetic/lut', currentTimelineId: 'tl', currentProject: {
      name: 'LUT fixture', settings: { width: 1920, height: 1080, fps: 24 }, timelines: [{ id: 'tl', name: 'Main' }] } })
    timeline.setState({ clips: [], tracks: [{ id: 'v1', name: 'V1', type: 'video', locked: false, visible: true }], timelineFps: 24, playheadPosition: 0 })

    const listed = await runMcpAction('list_luts', {})
    assert.deepEqual(listed.luts, [{ lutId: 'lut-neutral-1', name: 'Neutral', size: 2 }])

    const good = await runMcpAction('add_adjustment_clip', { previewOnly: false, trackId: 'v1', startSeconds: 0, durationSeconds: 1,
      adjustments: { lut: { lutId: 'lut-neutral-1', amount: 60 } } })
    assert.equal(good.created, true)
    assert.equal(good.warnings, undefined)
    assert.deepEqual(good.clip.adjustments.lut, { lutId: 'lut-neutral-1', amount: 60 })
    assert.deepEqual(timeline.getState().clips.find((clip) => clip.id === good.clip.id).adjustments.lut, { lutId: 'lut-neutral-1', amount: 60 })

    const bad = await runMcpAction('add_adjustment_clip', { previewOnly: false, trackId: 'v1', startSeconds: 2, durationSeconds: 1,
      adjustments: { temperature: 3, lut: { lutId: 'lut-missing' } } })
    assert.equal(bad.created, true)
    assert.equal(bad.clip.adjustments.lut, null)
    assert.equal(bad.warnings.length, 2)
    assert.match(bad.warnings[0], /adjustments\.temperature is not a supported adjustment setting/)
    assert.match(bad.warnings[1], /"lut-missing" is not in the Velorn LUT library.*lutId from list_luts/)

    const path = await runMcpAction('add_adjustment_clip', { previewOnly: true, trackId: 'v1', adjustments: { lut: '/abs/path/my.cube' } })
    assert.match(path.warnings[0], /adjustments\.lut was ignored.*File paths cannot be used/)
  } finally {
    if (priorStorage === undefined) delete globalThis.localStorage; else globalThis.localStorage = priorStorage
  }
})
