'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const crypto = require('node:crypto')

// Exercise the existing desktop handler and its actual embedded-frame scripts
// without starting Electron or replacing a user's live ComfyUI graph.
const source = fs.readFileSync(path.join(__dirname, '../electron/main.js'), 'utf8')
const loaderStart = source.indexOf('async function loadWorkflowGraphInEmbeddedComfy(')
const loaderEnd = source.indexOf('// Converts a UI-format workflow', loaderStart)
const ipcStart = source.indexOf("ipcMain.handle('comfyui:loadWorkflowGraph'")
const ipcEnd = source.indexOf("ipcMain.handle('comfyui:convertWorkflowGraph'", ipcStart)
assert.ok(loaderStart >= 0 && loaderEnd > loaderStart, 'Native graph loader must be found')
assert.ok(ipcStart >= 0 && ipcEnd > ipcStart, 'Native graph IPC must be found')

function harness({ noFrame = false, loadError, afterPreparation, projectKey = null, timelineId = null } = {}) {
  const state = {
    context: { session: 'synthetic-renderer', projectKey, timelineId },
    contextReads: 0,
    loadCalls: 0,
    loaded: [],
    frameRequests: [],
  }
  const frameGlobals = {
    setTimeout,
    app: {
      canvasEl: { getBoundingClientRect: () => ({ width: 640, height: 480 }) },
      loadGraphData: async graph => {
        state.loadCalls += 1
        if (loadError) throw new Error(loadError)
        state.loaded.push(JSON.parse(JSON.stringify(graph)))
      },
    },
  }
  const frameContext = vm.createContext(frameGlobals)
  const frame = {
    executeJavaScript: async script => {
      const result = await vm.runInContext(script, frameContext)
      if (result?.prepared) afterPreparation?.(state)
      return result
    },
  }
  const loadWorkflowGraphInEmbeddedComfy = new Function('findEmbeddedComfyFrame', 'crypto',
    `${source.slice(loaderStart, loaderEnd)}; return loadWorkflowGraphInEmbeddedComfy`)(
    async (url, waitForMs) => {
      state.frameRequests.push({ url, waitForMs })
      return noFrame ? null : frame
    }, crypto)

  const mainFrame = {}
  const webContents = { mainFrame, isDestroyed: () => false }
  const mainWindow = { webContents, isDestroyed: () => false }
  const handlers = new Map()
  vm.runInNewContext(source.slice(ipcStart, ipcEnd), {
    ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    mainWindow,
    exportJobs: { activeId: null },
    performMcpRendererAction: async request => {
      assert.equal(request.action, 'get_transport_state')
      state.contextReads += 1
      return { agentContext: { context: { ...state.context } } }
    },
    loadWorkflowGraphInEmbeddedComfy,
  })
  const invoke = payload => handlers.get('comfyui:loadWorkflowGraph')(
    { sender: webContents, senderFrame: mainFrame }, payload)
  const preparedKeys = () => Object.keys(frameGlobals).filter(key => key.startsWith('__velornPreparedWorkflow_'))
  return { state, invoke, preparedKeys }
}

const workflowGraph = { version: 1, nodes: [{ id: 1, type: 'SyntheticNode' }], links: [] }
const payload = fixture => ({ workflowGraph, expectedContext: { ...fixture.state.context },
  comfyBaseUrl: 'http://127.0.0.1:18189', waitForMs: 1234 })

test('native graph IPC opens in an empty project with its actual captured timeline identity', async () => {
  for (const timelineId of [null, 'default-timeline']) {
    const fixture = harness({ timelineId })
    const result = await fixture.invoke(payload(fixture))
    assert.equal(result.success, true)
    assert.equal(fixture.state.contextReads, 2, 'Identity is checked before preparation and before loading')
    assert.equal(fixture.state.loadCalls, 1)
    assert.deepEqual(fixture.state.loaded, [workflowGraph])
    assert.deepEqual(fixture.state.frameRequests, [{ url: 'http://127.0.0.1:18189', waitForMs: 1234 }])
    assert.deepEqual(fixture.preparedKeys(), [])
  }
})

test('native graph IPC reports frontend load rejection instead of claiming the workflow opened', async () => {
  const fixture = harness({ loadError: 'Synthetic graph load rejected' })
  const result = await fixture.invoke(payload(fixture))
  assert.equal(result.success, false)
  assert.match(result.error, /Synthetic graph load rejected/)
  assert.equal(fixture.state.loadCalls, 1)
  assert.deepEqual(fixture.state.loaded, [])
  assert.deepEqual(fixture.preparedKeys(), [])
})

test('native graph IPC reports a missing embedded frame without a graph load', async () => {
  const fixture = harness({ noFrame: true })
  const result = await fixture.invoke(payload(fixture))
  assert.equal(result.success, false)
  assert.match(result.error, /Could not locate the embedded ComfyUI tab/)
  assert.equal(fixture.state.contextReads, 1)
  assert.equal(fixture.state.loadCalls, 0)
  assert.deepEqual(fixture.preparedKeys(), [])
})

test('native graph IPC refuses identity changes after preparation and clears staged graph data', async () => {
  for (const field of ['session', 'projectKey', 'timelineId']) {
    const fixture = harness({ afterPreparation: state => {
      assert.equal(state.loadCalls, 0, 'Frontend preparation has not yet replaced the graph')
      state.context[field] = `changed-${field}`
    } })
    const result = await fixture.invoke(payload(fixture))
    assert.equal(result.success, false, field)
    assert.match(result.error, /project or timeline changed/)
    assert.equal(fixture.state.contextReads, 2)
    assert.equal(fixture.state.loadCalls, 0, field)
    assert.deepEqual(fixture.state.loaded, [])
    assert.deepEqual(fixture.preparedKeys(), [], 'Rejected preparation must not linger in the frame')
  }
})

// --- Workflow import: is the ComfyUI page in Velorn's ComfyUI tab ready? ---
// (public issue 95: preview said conversion was possible, apply then failed)
const convertStart = source.indexOf('async function convertWorkflowGraphInEmbeddedComfy(')
const convertEnd = source.indexOf('// Captures whatever graph is CURRENTLY open', convertStart)
const convertIpcStart = source.indexOf("ipcMain.handle('comfyui:convertWorkflowGraph'")
const convertIpcEnd = source.indexOf('// The embedded ComfyUI iframe is cross-origin', convertIpcStart)
assert.ok(convertStart >= 0 && convertEnd > convertStart, 'Workflow converter must be found')
assert.ok(convertIpcStart >= 0 && convertIpcEnd > convertIpcStart, 'Workflow converter IPC must be found')

// The frame runs on a pretend clock, so a slow page costs the test no time.
function convertHarness({ noFrame = false, appReadyAtMs = 0 } = {}) {
  const clock = { now: 0 }
  const calls = { loaded: 0, frameWaits: [] }
  const comfyApp = {
    loadGraphData: async () => { calls.loaded += 1 },
    graphToPrompt: async () => ({ output: { 1: { class_type: 'SyntheticNode', inputs: {} } } }),
  }
  const frameGlobals = {
    Date: { now: () => clock.now },
    setTimeout: (fn, ms) => { clock.now += Number(ms) || 0; Promise.resolve().then(fn) },
  }
  Object.defineProperty(frameGlobals, 'app', { get: () => (clock.now >= appReadyAtMs ? comfyApp : undefined) })
  const frameContext = vm.createContext(frameGlobals)
  const frame = { executeJavaScript: async script => vm.runInContext(script, frameContext) }
  const built = new Function('findEmbeddedComfyFrame',
    `${source.slice(convertStart, convertEnd)}; return { convertWorkflowGraphInEmbeddedComfy, probeEmbeddedComfyFrontend, EMBEDDED_COMFY_APP_WAIT_MS }`)(
    async (url, waitForMs) => { calls.frameWaits.push(waitForMs); return noFrame ? null : frame })
  const handlers = new Map()
  vm.runInNewContext(source.slice(convertIpcStart, convertIpcEnd), {
    ipcMain: { handle: (name, handler) => handlers.set(name, handler) }, ...built,
  })
  return { ...built, calls, clock, invoke: request => handlers.get('comfyui:convertWorkflowGraph')({}, request) }
}

const NEXT_STEP = /Open a project in Velorn, open the ComfyUI tab once and wait until its graph is showing, then try again/

test('readiness probe reports a loaded ComfyUI page without loading or converting anything', async () => {
  const fixture = convertHarness()
  const result = await fixture.invoke({ probeOnly: true, comfyBaseUrl: 'http://127.0.0.1:18189' })
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { success: true, frontendReady: true, frameFound: true, reason: '' })
  assert.equal(fixture.calls.loaded, 0)
})

test('readiness probe says in plain words what to do when no ComfyUI page exists or it is still loading', async () => {
  const missing = await convertHarness({ noFrame: true }).invoke({ probeOnly: true })
  assert.equal(missing.success, true); assert.equal(missing.frontendReady, false); assert.equal(missing.frameFound, false)
  assert.match(missing.reason, /no ComfyUI page loaded/); assert.match(missing.reason, NEXT_STEP)

  const loading = await convertHarness({ appReadyAtMs: 3000 }).invoke({ probeOnly: true })
  assert.equal(loading.frontendReady, false); assert.equal(loading.frameFound, true)
  assert.match(loading.reason, /has not finished loading/); assert.match(loading.reason, NEXT_STEP)
  for (const reason of [missing.reason, loading.reason]) assert.doesNotMatch(reason, /ComfyStudio|frontend app is not ready yet/)
})

test('apply waits for a ComfyUI page that needs longer than the old five seconds', async () => {
  const fixture = convertHarness({ appReadyAtMs: 12000 })
  assert.ok(fixture.EMBEDDED_COMFY_APP_WAIT_MS >= 20000 && fixture.EMBEDDED_COMFY_APP_WAIT_MS <= 30000)
  const result = await fixture.invoke({ workflowGraph })
  assert.equal(result.success, true); assert.equal(result.output[1].class_type, 'SyntheticNode')
  assert.equal(fixture.calls.loaded, 1)
})

test('apply that never gets a ready ComfyUI page stops after the wait and explains the next step', async () => {
  const never = convertHarness({ appReadyAtMs: Infinity })
  const result = await never.invoke({ workflowGraph })
  assert.equal(result.success, false); assert.equal(never.calls.loaded, 0)
  assert.match(result.error, /has not finished loading/); assert.match(result.error, NEXT_STEP)
  assert.ok(never.clock.now >= never.EMBEDDED_COMFY_APP_WAIT_MS && never.clock.now < never.EMBEDDED_COMFY_APP_WAIT_MS + 1000)

  const noPage = await convertHarness({ noFrame: true }).invoke({ workflowGraph })
  assert.equal(noPage.success, false); assert.match(noPage.error, /no ComfyUI page loaded/); assert.match(noPage.error, NEXT_STEP)
})

// The preview side lives in the renderer (ESM); run its two small functions as written.
const importerSource = fs.readFileSync(path.join(__dirname, '../src/services/templateImporter.js'), 'utf8')
const readinessStart = importerSource.indexOf('export async function probeEmbeddedComfyFrontend(')
const readinessEnd = importerSource.indexOf('/**\n * Preview engine for arbitrary workflow imports', readinessStart)
assert.ok(readinessStart >= 0 && readinessEnd > readinessStart, 'Preview readiness helpers must be found')
function previewReadiness(electronAPI) {
  const requests = []
  const api = electronAPI && { convertComfyWorkflowGraph: async request => { requests.push(request); return electronAPI(request) } }
  const built = new Function('window', 'getLocalComfyConnectionSync',
    `${importerSource.slice(readinessStart, readinessEnd).replace(/export (async )?function/g, '$1function')}
     return { probeEmbeddedComfyFrontend, describeConversionReadiness }`)(
    api ? { electronAPI: api } : undefined, () => ({ httpBase: 'http://127.0.0.1:18189' }))
  return { ...built, requests }
}

test('preview asks the desktop app read-only and passes its answer on', async () => {
  const ready = previewReadiness(async () => ({ success: true, frontendReady: true, frameFound: true, reason: '' }))
  assert.deepEqual(await ready.probeEmbeddedComfyFrontend(), { frontendReady: true, reason: '' })
  assert.deepEqual(ready.requests, [{ probeOnly: true, comfyBaseUrl: 'http://127.0.0.1:18189' }])

  const blocked = previewReadiness(async () => ({ success: true, frontendReady: false, frameFound: false, reason: 'Open a project.' }))
  assert.deepEqual(await blocked.probeEmbeddedComfyFrontend(), { frontendReady: false, reason: 'Open a project.' })

  // An older desktop build answers the probe as a failed conversion: unknown, not "not ready".
  const older = previewReadiness(async () => ({ success: false, error: 'Missing ComfyUI workflow graph payload.' }))
  assert.deepEqual(await older.probeEmbeddedComfyFrontend(), { frontendReady: null, reason: '' })
  assert.deepEqual(await previewReadiness(null).probeEmbeddedComfyFrontend(), { frontendReady: null, reason: '' })
})

test('preview only promises a conversion when the ComfyUI page is ready too', () => {
  const { describeConversionReadiness } = previewReadiness(null)
  const base = { comfyUiConnected: true, unknownNodeTypes: [] }
  assert.deepEqual(describeConversionReadiness({ ...base, frontend: { frontendReady: true, reason: '' } }),
    { frontendReady: true, conversionPossibleNow: true, conversionBlockedReason: null })

  const blocked = describeConversionReadiness({ ...base, frontend: { frontendReady: false, reason: 'Open a project in Velorn.' } })
  assert.deepEqual(blocked, { frontendReady: false, conversionPossibleNow: false, conversionBlockedReason: 'Open a project in Velorn.' })
  const noReason = describeConversionReadiness({ ...base, frontend: { frontendReady: false, reason: '' } })
  assert.equal(noReason.conversionPossibleNow, false); assert.match(noReason.conversionBlockedReason, NEXT_STEP)

  // Unknown (cannot be asked) keeps today's answer instead of blocking.
  const unknown = describeConversionReadiness({ ...base, frontend: { frontendReady: null, reason: '' } })
  assert.equal(unknown.frontendReady, null); assert.equal(unknown.conversionPossibleNow, true)

  const offline = describeConversionReadiness({ comfyUiConnected: false, unknownNodeTypes: null, frontend: { frontendReady: false } })
  assert.equal(offline.conversionPossibleNow, false); assert.equal(offline.frontendReady, false); assert.match(offline.conversionBlockedReason, /not running/)
  const missingNodes = describeConversionReadiness({ ...base, unknownNodeTypes: ['X'], frontend: { frontendReady: true } })
  assert.equal(missingNodes.conversionPossibleNow, false); assert.match(missingNodes.conversionBlockedReason, /node types/)
})

test('the import preview result carries the readiness fields', () => {
  const analyzeStart = importerSource.indexOf('export async function analyzeWorkflowForImport(')
  const analyze = importerSource.slice(analyzeStart, importerSource.indexOf('\n}\n', analyzeStart))
  assert.match(analyze, /comfyUiConnected \? await probeFrontend\(\)/)
  for (const field of ['frontendReady: readiness.frontendReady', 'conversionPossibleNow: readiness.conversionPossibleNow', 'conversionBlockedReason: readiness.conversionBlockedReason']) {
    assert.ok(analyze.includes(field), field)
  }
})
