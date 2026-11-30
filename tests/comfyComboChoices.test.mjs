import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { extractComboChoices } from '../src/services/comfyComboChoices.mjs'

test('reads the choice list in every shape ComfyUI sends', () => {
  assert.deepEqual(extractComboChoices([['a.safetensors', 'WAN/b.safetensors'], {}]), ['a.safetensors', 'WAN/b.safetensors'])
  assert.deepEqual(extractComboChoices(['COMBO', { options: ['WAN/b.safetensors'] }]), ['WAN/b.safetensors'])
  assert.deepEqual(extractComboChoices([{ values: ['x.gguf'] }]), ['x.gguf'])
  assert.deepEqual(extractComboChoices({ options: ['y.ckpt'] }), ['y.ckpt'])
})

test('returns nothing for inputs that are not a list of choices', () => {
  for (const spec of [null, undefined, ['STRING', { default: '' }], ['COMBO'], ['COMBO', {}], ['INT', { min: 0 }], 'COMBO']) {
    assert.deepEqual(extractComboChoices(spec), [])
  }
})

test('the queue-time model path fix and the dependency check share this reader', () => {
  for (const file of ['../src/services/comfyui.js', '../src/services/workflowDependencies.js']) {
    const source = fs.readFileSync(new URL(file, import.meta.url), 'utf8')
    assert.match(source, /import \{ extractComboChoices \} from '\.\/comfyComboChoices\.mjs'/)
    assert.doesNotMatch(source, /function extract(ComboChoicesFromSpec|ChoiceListFromSpec)/)
  }
})
