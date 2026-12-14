import { accessSync, constants, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { clients, inspect, scan, sources } from './inventory.js'

const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url))).version
const digest = value => createHash('sha256').update(value).digest('hex')

export function detect(root, scope, items, path = process.env.PATH || '', home = homedir()) {
  const folders = path.split(delimiter).map(p => p.replace(/^"|"$/g, '')).filter(p => isAbsolute(p))
  folders.push(join(home, '.local', 'bin'))
  const windows = process.platform === 'win32'
  const commands = ['codex', 'claude', 'cursor']
  return clients.map((name, index) => {
    const files = folders.flatMap(folder => (windows ? ['.cmd', '.exe', '.bat', '.ps1'] : [''])
      .map(ext => join(folder, commands[index] + ext)))
    if (name === 'Cursor') {
      if (windows) files.push(join(home, 'AppData/Local/Programs/cursor/Cursor.exe'))
      if (process.platform === 'darwin') files.push('/Applications/Cursor.app/Contents/MacOS/Cursor')
    }
    const executable = files.some(file => {
      try {
        accessSync(file, constants.X_OK)
        return statSync(file).isFile()
      } catch { return false }
    })
    let configured = items.some(item => item.clients[name])
    try { configured ||= !!inspect(root, sources(scope)[index])?.isFile() } catch {}
    return { name, executable, configured }
  })
}

// The browser selects a configured entry. It never supplies a URL or headers.
export async function connection(root, scope, client, name, ticket, request = fetch) {
  let entry
  scan(root, scope, null, (owner, key, state, config) => {
    if (client === owner && key === name) entry = { state, config }
  })
  if (!entry || entry.config.enabled === false || entry.config.disabled === true) return { state: 'disabled' }
  if (entry.state !== 'url') return { state: 'unsupported' }
  let url
  try { url = new URL(entry.config.url) } catch { return { state: 'unsupported' } }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
      url.username || url.password || url.search || url.hash || /[{}$]/.test(entry.config.url)) {
    return { state: 'unsupported' }
  }
  const id = digest(url.href)
  if (!ticket) return { state: 'ready', origin: url.origin, id }
  if (ticket !== id) return { state: 'changed' }
  try {
    const response = await request(url, {
      method: 'HEAD', redirect: 'manual', credentials: 'omit', signal: AbortSignal.timeout(4500)
    })
    const status = response.status
    const state = response.ok ? 'ok' : [401, 403].includes(status) ? 'auth'
      : status === 405 ? 'method' : status < 400 ? 'redirect' : 'http'
    return { state, status }
  } catch (error) {
    return { state: error.name === 'TimeoutError' ? 'timeout' : 'offline' }
  }
}

function fileStore(home, file) {
  const path = join(home, file)
  function read() {
    const folder = lstatSync(home, { throwIfNoEntry: false })
    if (!folder) return {}
    if (!folder.isDirectory()) throw Error()
    const stat = inspect(home, file)
    if (!stat) return {}
    if (!stat.isFile() || stat.size > 1024 * 1024) throw Error()
    const data = JSON.parse(readFileSync(path, 'utf8'))
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error()
    return data
  }
  function write(changes) {
    const data = { ...read(), ...changes }
    const bytes = JSON.stringify(data)
    if (Buffer.byteLength(bytes) > 1024 * 1024) throw Error()
    mkdirSync(home, { recursive: true, mode: 0o700 })
    const tmp = path + '.' + randomUUID()
    writeFileSync(tmp, bytes, { flag: 'wx', mode: 0o600 })
    renameSync(tmp, path)
  }
  return { read, write }
}

const stable = /^v\d{1,8}\.\d{1,8}\.\d{1,8}$/
export function newer(tag, current = version) {
  if (typeof tag !== 'string' || !stable.test(tag)) return false
  const parts = current.split('.').map(Number)
  const diff = tag.slice(1).split('.').map((v, i) => Number(v) - parts[i])
  return diff.find(n => n !== 0) > 0
}

export function workspace(root, scope, home = join(homedir(), '.agent-shelf')) {
  const settings = fileStore(home, 'preferences.json')
  const tags = fileStore(home, 'categories-' + digest(scope + ':' + realpathSync(root)) + '.json')
  const label = value => typeof value === 'string' && value.length <= 40 && !/[\p{Cc}\p{Cf}]/u.test(value)
  function inventory() {
    const report = scan(root, scope)
    let values
    try { values = tags.read() } catch { values = null }
    const categories = report.items.filter(x => x.kind === 'Skill').map(({ name }) =>
      [name, values && Object.hasOwn(values, name) && label(values[name]) ? values[name] : ''])
    return { ...report, root, categories, categoriesUnavailable: values === null,
      assistants: detect(root, scope, report.items) }
  }
  function classify(name, value) {
    if (!label(value) || !scan(root, scope).items.some(x => x.kind === 'Skill' && x.name === name)) throw Error()
    tags.write({ [name]: value.trim() })
    return {}
  }
  function preferences(theme, auto) {
    if (!['light', 'dark', 'system'].includes(theme) || !['yes', 'no'].includes(auto)) throw Error()
    settings.write({ theme, auto: auto === 'yes' })
    return {}
  }
  async function updates(mode, request = fetch, now = Date.now()) {
    if (!['cached', 'startup', 'manual'].includes(mode)) throw Error()
    let prefs
    try { prefs = settings.read() } catch {
      // Keep the inventory usable, but never guess consent or overwrite unreadable settings.
      return { theme: 'system', auto: false, version, latest: null, failed: true,
        available: false, preferencesUnavailable: true }
    }
    const auto = prefs.auto === true
    const theme = ['light', 'dark'].includes(prefs.theme) ? prefs.theme : 'system'
    let latest = typeof prefs.latest === 'string' && stable.test(prefs.latest) ? prefs.latest : null
    let failed = prefs.failed === true
    if (mode === 'manual' || (mode === 'startup' && auto && (!prefs.checked || now - prefs.checked >= 86400000))) {
      settings.write({ checked: now })
      try {
        const res = await request('https://api.github.com/repos/baocqu/agent-shelf-cli/releases/latest', {
          redirect: 'error', signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'Agent-Shelf' }
        })
        if (!res.ok) throw Error()
        const info = await res.json()
        if (info.draft || info.prerelease || typeof info.tag_name !== 'string' || !stable.test(info.tag_name)) throw Error()
        latest = info.tag_name
        failed = false
      } catch { failed = true }
      settings.write({ latest, failed })
    }
    return { theme, auto, version, latest, failed, available: newer(latest) }
  }
  return { inventory, classify, preferences, updates }
}
