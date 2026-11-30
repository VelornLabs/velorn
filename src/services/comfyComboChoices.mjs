// One reader for the choice list of a ComfyUI input, shared by the
// dependency checker and the queue-time model path fix so they cannot drift.
// ComfyUI describes a dropdown in three shapes:
//   [["a", "b"], {...}]            older nodes: the choices are the first item
//   ["COMBO", { options: [...] }]  current nodes
//   { options: [...] }             bare object (some custom nodes)

function asStringList(values) {
  if (!Array.isArray(values)) return []
  return values
    .map((value) => String(value || '').trim())
    .filter(Boolean)
}

function choicesFromObject(configuration) {
  if (!configuration || typeof configuration !== 'object') return []
  return asStringList(configuration.options || configuration.choices || configuration.values || configuration.enum)
}

export function extractComboChoices(inputSpec) {
  if (!inputSpec) return []
  if (Array.isArray(inputSpec)) {
    const [first, configuration] = inputSpec
    if (Array.isArray(first)) return asStringList(first)
    if (first === 'COMBO') return choicesFromObject(configuration)
    if (first && typeof first === 'object') return choicesFromObject(first)
    return []
  }
  if (typeof inputSpec === 'object') return choicesFromObject(inputSpec)
  return []
}
