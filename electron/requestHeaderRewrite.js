const YOUTUBE_EMBED_APP_REFERER = 'https://com.comfystudio.app/'

const REQUEST_HEADER_REWRITE_URLS = Object.freeze([
  'http://127.0.0.1/*',
  'http://localhost/*',
  'ws://127.0.0.1/*',
  'ws://localhost/*',
  'https://www.youtube-nocookie.com/embed/*',
  'https://www.youtube.com/embed/*',
])

// The same list, plus the one ComfyUI on another computer the person switched
// on in Settings (see comfyRemoteConnection.cjs). With no such address this is
// the list above, unchanged.
function requestHeaderRewriteUrls(remoteOrigin = '') {
  let remote
  try { remote = remoteOrigin ? new URL(remoteOrigin) : null } catch { remote = null }
  if (!remote || (remote.protocol !== 'http:' && remote.protocol !== 'https:')) return REQUEST_HEADER_REWRITE_URLS
  const socket = remote.protocol === 'https:' ? 'wss:' : 'ws:'
  return Object.freeze([...REQUEST_HEADER_REWRITE_URLS, `${remote.protocol}//${remote.hostname}/*`, `${socket}//${remote.hostname}/*`])
}

function isRemoteComfyRequest(target, remoteOrigin = '') {
  if (!remoteOrigin) return false
  const scheme = target.protocol === 'ws:' ? 'http:' : target.protocol === 'wss:' ? 'https:' : target.protocol
  return `${scheme}//${target.host}` === remoteOrigin
}

function setHeader(headers, name, value) {
  const existingKey = Object.keys(headers).find((key) => key.toLowerCase() === name.toLowerCase())
  headers[existingKey || name] = value
}

function isLoopbackRequest(target) {
  return (
    (target.protocol === 'http:' || target.protocol === 'ws:')
    && (target.hostname === '127.0.0.1' || target.hostname === 'localhost')
  )
}

function isYouTubeEmbedRequest(target) {
  if (target.protocol !== 'https:') return false
  if (target.hostname !== 'www.youtube.com' && target.hostname !== 'www.youtube-nocookie.com') return false
  return target.pathname.startsWith('/embed/')
}

function rewriteAppRequestHeaders(details = {}, remoteOrigin = '') {
  const headers = { ...(details.requestHeaders || {}) }

  let target
  try {
    target = new URL(String(details.url || ''))
  } catch {
    return headers
  }

  if (isLoopbackRequest(target) || isRemoteComfyRequest(target, remoteOrigin)) {
    // WebSocket handshakes carry an http(s) Origin, not ws(s).
    const scheme = target.protocol === 'ws:' ? 'http:' : target.protocol === 'wss:' ? 'https:' : target.protocol
    const originValue = `${scheme}//${target.host}`
    for (const key of Object.keys(headers)) {
      const lower = key.toLowerCase()
      if (lower === 'origin') headers[key] = originValue
      else if (lower === 'sec-fetch-site') headers[key] = 'same-origin'
    }
  }

  if (isYouTubeEmbedRequest(target)) {
    // YouTube requires embedded desktop players to identify their API client
    // with an HTTPS Referer. Packaged Electron pages load from file:// and do
    // not produce one automatically, which otherwise yields player error 153.
    setHeader(headers, 'Referer', YOUTUBE_EMBED_APP_REFERER)
  }

  return headers
}

module.exports = {
  REQUEST_HEADER_REWRITE_URLS,
  YOUTUBE_EMBED_APP_REFERER,
  isLoopbackRequest,
  isRemoteComfyRequest,
  requestHeaderRewriteUrls,
  isYouTubeEmbedRequest,
  rewriteAppRequestHeaders,
}
