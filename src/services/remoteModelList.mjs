// "ComfyUI on another computer" is switched on: Velorn cannot put files on that
// computer. Instead of downloading, it lists what is missing, where each file
// belongs and where to get it, for the person to install over there.
//
// `plan` is what buildWorkflowInstallPlan makes (workflowSetupManager.js).

const clean = (value) => String(value ?? '').trim()

export function buildRemoteInstallList(plan) {
  const files = []
  const addFile = (model, url) => {
    const name = clean(model?.filename)
    if (!name) return
    const sub = clean(model?.targetSubdir).replace(/^[\\/]+|[\\/]+$/g, '')
    const size = Number(model?.sizeBytes)
    files.push({ name, folder: sub ? `ComfyUI/models/${sub}` : 'ComfyUI/models', url: clean(url), sizeBytes: Number.isFinite(size) && size > 0 ? size : null })
  }
  for (const model of plan?.models || []) addFile(model, model?.downloadUrl)
  for (const model of plan?.manualModels || []) addFile(model, model?.install?.sourceUrl || model?.install?.docsUrl)

  const nodes = []
  for (const pack of plan?.nodePacks || []) {
    const name = clean(pack?.displayName) || clean(pack?.id)
    if (name) nodes.push({ name, url: clean(pack?.repoUrl), note: '' })
  }
  for (const node of plan?.manualNodes || []) {
    const name = clean(node?.classType)
    if (name) nodes.push({ name, url: clean(node?.install?.docsUrl), note: clean(node?.install?.notes) })
  }
  const updates = (plan?.coreNodes || []).map((node) => clean(node?.classType)).filter(Boolean)

  return { files, nodes, updates, count: files.length + nodes.length + (updates.length ? 1 : 0) }
}

// The same list as plain text, to paste into a note or a message.
export function remoteInstallListText(list, name = '') {
  const lines = [`Missing on the computer that runs ComfyUI${name ? ` (for ${name})` : ''}:`]
  if (list?.files?.length) {
    lines.push('', 'Model files:')
    for (const file of list.files) {
      lines.push(`- ${file.name}`, `  put it in: ${file.folder}`)
      if (file.url) lines.push(`  download: ${file.url}`)
    }
  }
  if (list?.nodes?.length) {
    lines.push('', 'Custom nodes (install with ComfyUI Manager):')
    for (const node of list.nodes) lines.push(`- ${node.name}${node.url ? `: ${node.url}` : ''}`)
  }
  if (list?.updates?.length) {
    lines.push('', `Update ComfyUI to its latest version (it is missing: ${list.updates.join(', ')}).`)
  }
  lines.push('', 'Restart ComfyUI on that computer afterwards.')
  return lines.join('\n')
}
