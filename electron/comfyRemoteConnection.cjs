'use strict'
// "Use ComfyUI on another computer" (Settings, off by default).
//
// Everywhere else Velorn only talks to a ComfyUI on this computer. This file
// holds the one exception: the address the person typed, and only while their
// switch is on. While it is off `activeOrigin()` is empty and every check that
// asks here answers "no", so nothing behaves differently from before.
//
// The setting is { enabled, protocol, host, port } under SETTING_KEY. The
// window's copy of these rules is in src/services/localComfyConnection.js.
const SETTING_KEY = 'comfyRemoteConnection'

let active = ''

function isLoopbackHostname(hostname) {
  const name = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '')
  return name === 'localhost' || name === '::1' || /^127(?:\.\d{1,3}){3}$/.test(name)
}

// The origin ("http://192.168.1.50:8188") a saved setting stands for, or ''
// when the switch is off or the setting does not read as a plain address on
// another computer.
function originFromSetting(raw) {
  if (!raw || typeof raw !== 'object' || raw.enabled !== true) return ''
  if (typeof raw.host !== 'string' || !raw.host || raw.host.length > 255) return ''
  const port = Number(raw.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) return ''
  let url
  try { url = new URL(`${raw.protocol === 'https:' ? 'https:' : 'http:'}//${raw.host}:${port}`) } catch { return '' }
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return ''
  if (!url.hostname || isLoopbackHostname(url.hostname)) return ''
  return url.origin
}

// Called by the main process whenever it reads or writes Settings.
function activate(raw) {
  active = originFromSetting(raw)
  return active
}

function activeOrigin() {
  return active
}

// True only for the exact address the person switched on.
function isActiveRemoteOrigin(origin) {
  return active !== '' && origin === active
}

module.exports = { SETTING_KEY, activate, activeOrigin, isActiveRemoteOrigin, isLoopbackHostname, originFromSetting }
