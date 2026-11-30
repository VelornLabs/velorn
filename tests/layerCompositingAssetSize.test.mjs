import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { buildSync } = require('esbuild')
const bundled = buildSync({
  entryPoints: [new URL('../src/utils/layerCompositing.js', import.meta.url).pathname],
  bundle: true, write: false, format: 'esm', logLevel: 'silent',
}).outputFiles[0].text
const { cullVisualLayerEntries, isClipFullyObscuringLowerLayers } = await import(
  `data:text/javascript;base64,${Buffer.from(bundled).toString('base64')}`
)

// Issue 136: a wide clip over a blurred copy of itself, on a tall timeline.
const tall = { timelineWidth: 1080, timelineHeight: 1920, time: 1 }
const clip = (id, transform = {}) => ({ id, type: 'video', assetId: 'a1', startTime: 0, transform: { scaleX: 100, scaleY: 100, opacity: 100, ...transform } })
const layers = [{ clip: clip('background', { scaleX: 320, scaleY: 320, opacity: 80, blur: 40 }) }, { clip: clip('gameplay') }]
const ids = (entries) => entries.map((entry) => entry.clip.id)

test('a wide clip on a tall timeline does not hide the layer under it', () => {
  const getAssetById = () => ({ id: 'a1', type: 'video', width: 1920, height: 1080 })
  assert.equal(isClipFullyObscuringLowerLayers(layers[1].clip, { ...tall, getAssetById }), false)
  assert.deepEqual(ids(cullVisualLayerEntries(layers, { ...tall, getAssetById })), ['background', 'gameplay'])
})

test('a clip whose picture size is unknown never hides the layer under it', () => {
  const getAssetById = () => ({ id: 'a1', type: 'video', settings: {} })
  assert.equal(isClipFullyObscuringLowerLayers(layers[1].clip, { ...tall, getAssetById }), false)
  assert.deepEqual(ids(cullVisualLayerEntries(layers, { ...tall, getAssetById })), ['background', 'gameplay'])
})

test('a clip that really fills the frame still hides the layer under it', () => {
  const getAssetById = () => ({ id: 'a1', type: 'video', width: 1080, height: 1920 })
  assert.deepEqual(ids(cullVisualLayerEntries(layers, { ...tall, getAssetById })), ['gameplay'])
})

test('both export routes hand the picture size to the export window', () => {
  for (const file of ['../src/components/ExportPanel.jsx', '../src/services/mcpActions.js']) {
    const source = fs.readFileSync(new URL(file, import.meta.url), 'utf8')
    assert.match(source, /width: a(sset)?\.width,\n\s+height: a(sset)?\.height,\n\s+settings: a(sset)?\.settings,/)
  }
})
