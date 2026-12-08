export const COMFY_CONNECTION_SETTING_KEY = 'comfyConnection'
export const COMFY_CONNECTION_LOCAL_KEY = 'comfystudio-comfy-connection'
export const COMFY_CONNECTION_CHANGED_EVENT = 'comfystudio-comfy-connection-changed'

export const LOCAL_COMFY_HOST = '127.0.0.1'
export const DEFAULT_COMFY_PORT = 8188

// "Use ComfyUI on another computer" (Settings). Off unless the person switched
// it on. While it is off nothing below changes: the address is this computer
// and only the port can be set. While it is on, the address Velorn talks to is
// the one they typed; the port setting above is kept for when it goes off.
export const COMFY_REMOTE_SETTING_KEY = 'comfyRemoteConnection'
export const COMFY_REMOTE_LOCAL_KEY = 'comfystudio-comfy-remote'

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])

let cachedPort = DEFAULT_COMFY_PORT
let cachedRemote = { enabled: false, protocol: 'http:', host: '', port: DEFAULT_COMFY_PORT }
let hydrated = false
let hydrationPromise = null
let connectionVersion = 0
let connectionSaveQueue = Promise.resolve()

function normalizePort(value) {
  const parsed = Number(value)
  if (!Number.isInteger(parsed)) return null
  if (parsed < 1 || parsed > 65535) return null
  return parsed
}

function isLoopbackHost(hostname) {
  const normalized = String(hostname || '').trim().toLowerCase()
  if (!normalized) return false
  if (LOOPBACK_HOSTS.has(normalized)) return true
  if (!/^127(?:\.\d{1,3}){3}$/.test(normalized)) return false
  return normalized
    .split('.')
    .map((part) => Number(part))
    .every((value) => Number.isInteger(value) && value >= 0 && value <= 255)
}

function buildConnection(port) {
  const safePort = normalizePort(port) || DEFAULT_COMFY_PORT
  return {
    host: LOCAL_COMFY_HOST,
    port: safePort,
    httpBase: `http://${LOCAL_COMFY_HOST}:${safePort}`,
    wsBase: `ws://${LOCAL_COMFY_HOST}:${safePort}`,
  }
}

function activeRemote() {
  return cachedRemote.enabled && cachedRemote.host ? cachedRemote : null
}

function buildRemoteConnection(remote) {
  const httpBase = new URL(`${remote.protocol}//${remote.host}:${remote.port}`).origin
  return { host: remote.host, port: remote.port, httpBase, wsBase: httpBase.replace(/^http/, 'ws'), remote: true }
}

// What is kept in Settings: { enabled, protocol, host, port }. Anything that
// does not read as a plain address on another computer counts as "off".
function normalizeRemoteSetting(raw) {
  const off = { enabled: false, protocol: 'http:', host: '', port: DEFAULT_COMFY_PORT }
  if (!raw || typeof raw !== 'object' || typeof raw.host !== 'string' || !raw.host) return off
  const protocol = raw.protocol === 'https:' ? 'https:' : 'http:'
  const parsed = parseComfyRemoteAddress(`${protocol}//${raw.host}:${raw.port}`)
  if (!parsed.success) return off
  return { enabled: raw.enabled === true, protocol: parsed.protocol, host: parsed.host, port: parsed.port }
}

function remoteAddressText(remote) {
  if (!remote?.host) return ''
  return `${remote.protocol === 'https:' ? 'https://' : ''}${remote.host}:${remote.port}`
}

function readLocalStorageRemote() {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(COMFY_REMOTE_LOCAL_KEY)
    return raw ? normalizeRemoteSetting(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

function writeLocalStorageRemote(remote) {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(COMFY_REMOTE_LOCAL_KEY, JSON.stringify(remote))
  } catch {
    // Ignore storage write failures.
  }
}

function readLocalStoragePort() {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(COMFY_CONNECTION_LOCAL_KEY)
    if (!raw) return null
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      parsed = raw
    }
    const fromStored = parseStoredPortValue(parsed)
    return fromStored.success ? fromStored.port : null
  } catch {
    return null
  }
}

function writeLocalStoragePort(port) {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(COMFY_CONNECTION_LOCAL_KEY, JSON.stringify({ port }))
  } catch {
    // Ignore storage write failures.
  }
}

function dispatchConnectionChanged(config) {
  try {
    if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return
    window.dispatchEvent(new CustomEvent(COMFY_CONNECTION_CHANGED_EVENT, { detail: config }))
  } catch {
    // Ignore event dispatch failures.
  }
}

function parseStoredPortValue(raw) {
  if (raw && typeof raw === 'object') {
    if (raw.port !== undefined) {
      const normalized = normalizePort(raw.port)
      if (normalized) return { success: true, port: normalized }
    }
    if (raw.httpBase) {
      return parseLocalComfyPortInput(raw.httpBase)
    }
    if (raw.url) {
      return parseLocalComfyPortInput(raw.url)
    }
  }
  if (typeof raw === 'number') {
    const normalized = normalizePort(raw)
    if (normalized) return { success: true, port: normalized }
  }
  if (typeof raw === 'string') {
    return parseLocalComfyPortInput(raw)
  }
  return { success: false, error: 'No local ComfyUI setting found' }
}

function hydrateFromLocalStorage() {
  const fromLocalStorage = readLocalStoragePort()
  if (fromLocalStorage) {
    cachedPort = fromLocalStorage
  }
  const remote = readLocalStorageRemote()
  if (remote) cachedRemote = remote
}

hydrateFromLocalStorage()

export function parseLocalComfyPortInput(input) {
  const raw = String(input ?? '').trim()
  if (!raw) {
    return { success: true, port: DEFAULT_COMFY_PORT }
  }

  if (/^\d+$/.test(raw)) {
    const port = normalizePort(raw)
    if (!port) {
      return { success: false, error: 'Port must be between 1 and 65535.' }
    }
    return { success: true, port }
  }

  let candidate = raw
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    candidate = `http://${candidate}`
  }

  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { success: false, error: 'Use a local http URL (or just the port number).' }
    }
    if (!isLoopbackHost(parsed.hostname)) {
      return { success: false, error: 'Remote ComfyUI is disabled. Use localhost/127.0.0.1 only.' }
    }
    const port = normalizePort(parsed.port || DEFAULT_COMFY_PORT)
    if (!port) {
      return { success: false, error: 'Port must be between 1 and 65535.' }
    }
    return { success: true, port }
  } catch {
    return { success: false, error: 'Invalid value. Use a local port like 8188.' }
  }
}

// The address of a ComfyUI on another computer, as a person types it:
// "192.168.1.50:8188", "workstation:8188", "http://192.168.1.50:8188".
export function parseComfyRemoteAddress(input) {
  const raw = String(input ?? '').trim()
  const example = 'Use something like 192.168.1.50:8188.'
  if (!raw) return { success: false, error: `Type the address of the other computer. ${example}` }
  if (raw.length > 255) return { success: false, error: `That does not look like an address. ${example}` }
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw) ? raw : `http://${raw}`
  let parsed
  try {
    parsed = new URL(candidate)
  } catch {
    return { success: false, error: `That does not look like an address. ${example}` }
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { success: false, error: `The address must start with http:// or https://, or have neither. ${example}` }
  }
  if (parsed.username || parsed.password) return { success: false, error: 'Leave the user name and password out of the address.' }
  if ((parsed.pathname && parsed.pathname !== '/') || parsed.search || parsed.hash) {
    return { success: false, error: `Use only the address and the port, with nothing after them. ${example}` }
  }
  const host = parsed.hostname
  if (!host) return { success: false, error: `That does not look like an address. ${example}` }
  if (isLoopbackHost(host.replace(/^\[|\]$/g, ''))) {
    return { success: false, error: 'That address is this computer. Switch this off and set the port instead.' }
  }
  // new URL() drops a port that is the usual one for http or https, so read a typed one back.
  const typed = /:(\d{1,5})\/?$/.exec(candidate)
  const port = normalizePort(parsed.port || typed?.[1] || (parsed.protocol === 'https:' ? 443 : DEFAULT_COMFY_PORT))
  if (!port) return { success: false, error: 'Port must be between 1 and 65535.' }
  return { success: true, protocol: parsed.protocol, host, port }
}

export function isLoopbackHttpUrl(value) {
  try {
    const parsed = new URL(String(value || ''))
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    return isLoopbackHost(parsed.hostname)
  } catch {
    return false
  }
}

// The ComfyUI Velorn talks to: this computer, unless "ComfyUI on another
// computer" is switched on.
export function getLocalComfyConnectionSync() {
  const remote = activeRemote()
  return remote ? buildRemoteConnection(remote) : buildConnection(cachedPort)
}

// The port on this computer, whatever the switch says. For the port box in Settings.
export function getOwnComputerComfyPortSync() {
  return cachedPort
}

export function isComfyRemoteActive() {
  return Boolean(activeRemote())
}

// What Settings shows: is the switch on, and the address last typed.
export function getComfyRemoteSettingSync() {
  return { enabled: Boolean(activeRemote()), address: remoteAddressText(cachedRemote) }
}

export function getLocalComfyHttpBaseSync() {
  return getLocalComfyConnectionSync().httpBase
}

export function getLocalComfyWsBaseSync() {
  return getLocalComfyConnectionSync().wsBase
}

export async function hydrateLocalComfyConnection() {
  if (hydrated) {
    return getLocalComfyConnectionSync()
  }
  if (hydrationPromise) {
    return hydrationPromise
  }

  hydrationPromise = (async () => {
    const startVersion = connectionVersion
    hydrateFromLocalStorage()

    if (typeof window !== 'undefined' && window?.electronAPI?.getSetting) {
      try {
        const stored = await window.electronAPI.getSetting(COMFY_CONNECTION_SETTING_KEY)
        let parsed = parseStoredPortValue(stored)

        // Legacy migration path if previous versions ever stored a free-form URL key.
        if (!parsed.success) {
          const legacyUrl = await window.electronAPI.getSetting('comfyUrl')
          parsed = parseStoredPortValue(legacyUrl)
        }

        if (parsed.success && startVersion === connectionVersion) {
          cachedPort = parsed.port
          writeLocalStoragePort(cachedPort)
        }
        const remote = normalizeRemoteSetting(await window.electronAPI.getSetting(COMFY_REMOTE_SETTING_KEY))
        if (startVersion === connectionVersion) {
          cachedRemote = remote
          writeLocalStorageRemote(remote)
        }
      } catch {
        // Ignore settings read failures and keep local/default values.
      }
    }

    hydrated = true
    const config = getLocalComfyConnectionSync()
    hydrationPromise = null
    return config
  })()

  return hydrationPromise
}

export function saveLocalComfyConnectionPort(input, { isCurrent } = {}) {
  const operation = connectionSaveQueue.then(() => persistLocalComfyConnectionPort(input, isCurrent))
  connectionSaveQueue = operation.catch(() => {})
  return operation
}

async function persistLocalComfyConnectionPort(input, isCurrent) {
  const parsed = parseLocalComfyPortInput(input)
  if (!parsed.success) {
    return { success: false, error: parsed.error }
  }

  const config = buildConnection(parsed.port)
  // The guide may close while an earlier settings write holds the queue.
  // This synchronous check is immediately before persistence, not enqueue.
  if (isCurrent !== undefined) {
    try {
      if (typeof isCurrent !== 'function' || isCurrent() !== true) return { success: false, cancelled: true }
    } catch { return { success: false, cancelled: true } }
  }
  connectionVersion += 1

  try {
    if (typeof window !== 'undefined' && window?.electronAPI?.setSetting) {
      const result = await window.electronAPI.setSetting(COMFY_CONNECTION_SETTING_KEY, {
        host: config.host,
        port: config.port,
      })
      if (result?.success === false) throw new Error(result.error || 'Could not save the ComfyUI connection.')
    }
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'Failed to persist local ComfyUI setting.',
    }
  }

  // Do not relabel an already-started IPC save as cancelled: it may have
  // committed, and the shared cache/event must reflect that actual result.
  cachedPort = config.port
  writeLocalStoragePort(config.port)
  // Listeners get the address in use: the same as `config` unless ComfyUI on
  // another computer is switched on.
  dispatchConnectionChanged(getLocalComfyConnectionSync())
  return { success: true, config }
}

// Settings: switch "ComfyUI on another computer" on or off. Switching it off
// keeps the address, so switching it back on does not need it typed again.
export function saveComfyRemoteConnection({ enabled, address } = {}) {
  const operation = connectionSaveQueue.then(() => persistComfyRemoteConnection(enabled === true, address))
  connectionSaveQueue = operation.catch(() => {})
  return operation
}

async function persistComfyRemoteConnection(enabled, address) {
  let next
  if (enabled || String(address ?? '').trim()) {
    const parsed = parseComfyRemoteAddress(address)
    if (!parsed.success) {
      if (enabled) return { success: false, error: parsed.error }
      next = { ...cachedRemote, enabled: false }
    } else {
      next = { enabled, protocol: parsed.protocol, host: parsed.host, port: parsed.port }
    }
  } else {
    next = { ...cachedRemote, enabled: false }
  }
  connectionVersion += 1

  try {
    if (typeof window !== 'undefined' && window?.electronAPI?.setSetting) {
      const result = await window.electronAPI.setSetting(COMFY_REMOTE_SETTING_KEY, next)
      if (result?.success === false) throw new Error(result.error || 'Could not save the ComfyUI address.')
    }
  } catch (err) {
    return { success: false, error: err?.message || 'Could not save the ComfyUI address.' }
  }

  cachedRemote = next
  writeLocalStorageRemote(next)
  const config = getLocalComfyConnectionSync()
  dispatchConnectionChanged(config)
  return { success: true, config, remote: getComfyRemoteSettingSync() }
}

// Asks the ComfyUI on the other computer whether it is there. It goes from the
// window itself, the same way every later request does, so a "yes" here means
// those will get through too.
async function checkRemoteComfyConnection(config, timeoutMs) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = setTimeout(() => { if (controller) controller.abort() }, timeoutMs)
  const where = { httpBase: config.httpBase, port: config.port, remote: true }
  try {
    const response = await fetch(`${config.httpBase}/system_stats`, { signal: controller?.signal })
    if (response.ok) return { ok: true, status: response.status, ...where }
    return {
      ok: false,
      status: response.status,
      ...where,
      error: response.status === 403
        ? `ComfyUI at ${config.httpBase} refused Velorn. Start ComfyUI on that computer with --listen and --enable-cors-header, then try again.`
        : `ComfyUI at ${config.httpBase} returned HTTP ${response.status}.`,
    }
  } catch (err) {
    return {
      ok: false,
      ...where,
      error: err?.name === 'AbortError'
        ? `Timed out connecting to ${config.httpBase}. Check that the other computer is on and the address is right.`
        : `Could not reach ComfyUI at ${config.httpBase}. Check that the other computer is on, that ComfyUI there was started with --listen and --enable-cors-header, and that the address and port are right.`,
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function checkLocalComfyConnection(options = {}) {
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 4500
  // ComfyUI on another computer: that is the one to ask, whatever port was passed.
  const remote = options.local === true ? null : activeRemote()
  if (remote) return checkRemoteComfyConnection(buildRemoteConnection(remote), timeoutMs)
  const maybePort = options.port ?? cachedPort
  const normalizedPort = normalizePort(maybePort)
  if (!normalizedPort) {
    return { ok: false, error: 'Invalid local ComfyUI port.' }
  }

  const config = buildConnection(normalizedPort)

  if (typeof window !== 'undefined' && window?.electronAPI?.checkLocalComfyConnection) {
    try {
      const result = await window.electronAPI.checkLocalComfyConnection({
        port: config.port,
        timeoutMs,
      })
      if (result?.ok) {
        return {
          ok: true,
          status: result.status,
          httpBase: result.httpBase || config.httpBase,
          port: result.port || config.port,
          source: 'electron-main',
        }
      }
      const status = Number(result?.status) || null
      return {
        ok: false,
        status,
        httpBase: result?.httpBase || config.httpBase,
        port: result?.port || config.port,
        source: 'electron-main',
        error: status
          ? `ComfyUI returned HTTP ${status}.`
          : result?.timedOut
            ? `Timed out connecting to ${config.httpBase}.`
            : `Could not connect to ${config.httpBase}: ${result?.error || 'Unknown error'}`,
      }
    } catch {
      // Fall back to renderer fetch so browser/dev builds still get a result.
    }
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = setTimeout(() => {
    if (controller) controller.abort()
  }, timeoutMs)

  try {
    const response = await fetch(`${config.httpBase}/system_stats`, {
      signal: controller?.signal,
    })
    if (response.ok) {
      return {
        ok: true,
        status: response.status,
        httpBase: config.httpBase,
        port: config.port,
      }
    }
    return {
      ok: false,
      status: response.status,
      httpBase: config.httpBase,
      port: config.port,
      error: response.status === 403
        ? 'ComfyUI returned HTTP 403. If this is a standalone ComfyUI session, launch it with --enable-cors-header * or use Velorn’s built-in launcher.'
        : `ComfyUI returned HTTP ${response.status}.`,
    }
  } catch (err) {
    const isTimeout = err?.name === 'AbortError'
    return {
      ok: false,
      httpBase: config.httpBase,
      port: config.port,
      error: isTimeout
        ? `Timed out connecting to ${config.httpBase}.`
        : `Could not connect to ${config.httpBase}: ${err?.message || 'Unknown error'}`,
    }
  } finally {
    clearTimeout(timer)
  }
}
