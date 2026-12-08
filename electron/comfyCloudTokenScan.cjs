'use strict'
// Looks through what the embedded ComfyUI page has stored for a Comfy.org
// login token. Velorn uses it only to show the credit balance.
//
// main.js pastes this function's source into the ComfyUI page, so it must not
// use any name from outside itself.
//
// Public issue 148: a stored text that starts with "{" or "[" but is not valid
// JSON (for example "[object Object]") used to be put back on the list again
// and again, which froze the ComfyUI page for good. Each text is now read
// once, and the search stops after VISIT_LIMIT items whatever the page holds.
function findAccessToken(values) {
  const VISIT_LIMIT = 50000
  const queue = Array.isArray(values) ? values.slice() : []
  const seenObjects = new Set()
  const seenTexts = new Set()

  for (let index = 0; index < queue.length && index < VISIT_LIMIT; index += 1) {
    let current = queue[index]
    queue[index] = null

    if (typeof current === 'string') {
      const first = current.trimStart()[0]
      if (first !== '{' && first !== '[' && first !== '"') continue
      if (seenTexts.has(current)) continue
      seenTexts.add(current)
      try {
        current = JSON.parse(current)
      } catch (_) {
        continue
      }
      // JSON kept as text inside JSON: the inner text is shorter, so this ends.
      if (typeof current === 'string') {
        queue.push(current)
        continue
      }
    }

    if (!current || typeof current !== 'object') continue
    if (seenObjects.has(current)) continue
    seenObjects.add(current)

    const token = current?.stsTokenManager?.accessToken
      || current?.value?.stsTokenManager?.accessToken
      || current?.accessToken
      || current?.oauthAccessToken
    if (typeof token === 'string' && token.length > 20) {
      return token
    }

    for (const value of Object.values(current)) {
      if (value && (typeof value === 'object' || typeof value === 'string')) {
        queue.push(value)
      }
    }
  }

  return ''
}

module.exports = { findAccessToken }
