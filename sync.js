import { createHash, randomUUID } from 'node:crypto'
import { linkSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { parse, stringify } from 'smol-toml'
import json from 'jsonc-parser'
import { inspect, sources } from './inventory.js'

const names = ['codex', 'claude', 'cursor']
const digest = data => data == null ? undefined : createHash('sha256').update(data).digest('hex')
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const limit = 4 * 1024 * 1024

export class SyncError extends Error {}
function requireSafe(ok, message) {
  if (!ok) throw new SyncError(message)
}

function read(root, file) {
  const stat = inspect(root, file)
  if (!stat) return null
  requireSafe(stat.isFile() && stat.size <= limit && stat.nlink === 1, 'Unsupported file size or link.')
  return readFileSync(join(root, file))
}

function checkKeys(tree) {
  if (tree.type === 'object') {
    const keys = tree.children.map(node => node.children[0].value)
    requireSafe(new Set(keys).size === keys.length, 'Duplicate JSON keys.')
  }
  for (const child of tree.children ?? []) checkKeys(child)
}

function document(bytes, client) {
  const toml = client === 'codex'
  const text = bytes ? new TextDecoder('utf-8', { fatal: true }).decode(bytes) : toml ? '' : '{}'
  const key = toml ? 'mcp_servers' : 'mcpServers'
  const config = toml ? parse(text) : JSON.parse(text)
  if (!toml) checkKeys(json.parseTree(text))
  requireSafe(object(config) && (!Object.hasOwn(config, key) || object(config[key])), 'Invalid server map.')
  return { text, config, key, servers: config[key] ?? {}, toml }
}

// Support a narrow, portable intersection. Never drop client-specific restrictions.
function convert(entry, dest) {
  requireSafe(object(entry), 'Server not found or invalid.')
  const local = Object.hasOwn(entry, 'command')
  const allowed = local ? ['type', 'command', 'args', 'enabled'] : ['type', 'url', 'enabled']
  const type = local ? 'stdio' : 'http'
  requireSafe(Object.keys(entry).every(k => allowed.includes(k)) &&
    (!Object.hasOwn(entry, 'enabled') || entry.enabled === true) &&
    (!Object.hasOwn(entry, 'type') || entry.type === type || (!local && entry.type === 'streamable-http')),
  'Disabled, restricted or unsupported server. Review manually.')
  const output = dest === 'claude' ? { type } : {}
  if (local) {
    requireSafe(typeof entry.command === 'string' && entry.command.trim() &&
      (entry.args === undefined || (Array.isArray(entry.args) && entry.args.every(v => typeof v === 'string'))),
    'Invalid stdio command or arguments.')
    output.command = entry.command
    if (entry.args !== undefined) output.args = entry.args
  } else {
    requireSafe(typeof entry.url === 'string' && URL.canParse(entry.url), 'Invalid server URL.')
    const url = new URL(entry.url)
    requireSafe(['https:', 'http:'].includes(url.protocol) && !url.username && !url.password &&
      !url.search && !url.hash, 'Unsupported URL or URL contains credentials, query or fragment.')
    output.url = entry.url
  }
  requireSafe(!JSON.stringify(output).includes('$' + '{'), 'Variable expansion requires manual review.')
  return output
}

function edit(doc, name, entry, original, client) {
  const { text, toml, key, config, servers } = doc
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  let result
  if (toml) {
    const block = stringify({ [key]: { [name]: entry } }).replaceAll('\n', eol)
    if (Object.hasOwn(servers, name)) {
      const lines = text.split(eol)
      const start = lines.findIndex(line => line.trim() === '[mcp_servers.' + name + ']')
      requireSafe(start >= 0, 'Cannot safely replace this TOML layout.')
      let end = start + 1
      while (end < lines.length && !lines[end].trimStart().startsWith('[')) end++
      const section = lines.slice(start, end)
      requireSafe(!section.some(line => line.includes('#')), 'Cannot replace commented TOML section.')
      lines.splice(start, end - start, block.trimEnd(), '')
      result = lines.join(eol)
    } else result = text + (text ? eol : '') + block
  } else {
    const edits = json.modify(text, [key, name], entry, {
      formattingOptions: { insertSpaces: true, tabSize: 2, eol }
    })
    result = json.applyEdits(text, edits)
  }
  const bom = original?.subarray(0, 3).toString() === '\uFEFF' ? '\uFEFF' : ''
  const bytes = Buffer.from(bom + result)
  const expected = { ...config, [key]: { ...servers, [name]: entry } }
  // TOML tables have null prototypes. Normalize only the edited tables.
  const parsed = document(bytes, client)
  const actual = { ...parsed.config, [key]: { ...parsed.servers, [name]: { ...parsed.servers[name] } } }
  requireSafe(bytes.length <= limit && isDeepStrictEqual(actual, expected),
    'Edit would alter unrelated settings or exceed size limit.')
  return bytes
}

function replace(root, file, expected, next) {
  const path = join(root, file)
  requireSafe(digest(read(root, file)) === expected, 'Destination changed. No write performed.')
  if (next === null) return unlinkSync(path)
  if (!lstatSync(dirname(path), { throwIfNoEntry: false })) mkdirSync(dirname(path), { mode: 0o700 })
  const temp = path + '.' + randomUUID() + '.tmp'
  writeFileSync(temp, next, { flag: 'wx', mode: 0o600, flush: true })
  try {
    requireSafe(digest(read(root, file)) === expected, 'Destination changed. No write performed.')
    // Creating a link fails if another writer has just created this target.
    if (expected === undefined) linkSync(temp, path)
    else renameSync(temp, path)
  } finally {
    if (lstatSync(temp, { throwIfNoEntry: false })) unlinkSync(temp)
  }
}

export function sync(root, scope, store, [from, to, name], apply, password) {
  requireSafe(names.includes(from) && names.includes(to) && from !== to, 'Choose two different clients: codex, claude, cursor.')
  requireSafe(/^[a-zA-Z0-9_-]+$/.test(name) && !(name in Object.prototype), 'Unsupported server name.')
  const paths = sources(scope)
  const source = paths[names.indexOf(from)]
  const target = paths[names.indexOf(to)]
  const input = read(root, source)
  const original = read(root, target)
  const src = document(input, from)
  const dest = document(original, to)
  const entry = convert(src.servers[name], to)
  const exists = Object.hasOwn(dest.servers, name)
  const old = exists ? convert(dest.servers[name], to) : null
  const change = !exists ? 'add' : isDeepStrictEqual(old, entry) ? 'unchanged' : 'replace'
  // Normalization decides equivalence, but a replacement writes the whole entry.
  // Compare against the actual destination so optional fields are accounted for.
  const before = exists ? dest.servers[name] : {}
  const after = change === 'unchanged' ? before : entry
  const fieldChanges = { added: [], modified: [], removed: [] }
  const fields = []
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (isDeepStrictEqual(before[key], after[key])) continue
    const kind = !Object.hasOwn(before, key) ? 'added' : !Object.hasOwn(after, key) ? 'removed' : 'modified'
    fieldChanges[kind].push(key)
    fields.push(key)
  }
  const targetAction = change === 'unchanged' ? 'none' : exists ? 'replace' : original ? 'append' : 'create'
  const plan = { scope, source, target, name, change, fields, fieldChanges, targetAction, applied: false }
  if (change === 'unchanged') return plan
  const bytes = edit(dest, name, entry, original, to)
  const op = { source, target, input: digest(input), before: digest(original), after: digest(bytes) }
  const token = digest(JSON.stringify([realpathSync(root), scope, name, op])).slice(0, 20)
  if (apply === undefined) return { ...plan, token }
  requireSafe(apply === token, 'Preview expired. Run the preview again.')
  const backup = store.save(password(), op)
  replace(root, target, op.before, bytes)
  return { ...plan, applied: true, backup: backup.id }
}

export function rollback(root, store, id, apply, password) {
  const { target, after, prior } = store.rollbackData(id, password())
  requireSafe(digest(read(root, target)) === after, 'Destination changed since sync. Rollback refused.')
  const token = digest(JSON.stringify([id, target, after, digest(prior)])).slice(0, 20)
  const plan = { target, change: prior ? 'restore' : 'remove created file', backup: id }
  if (apply === undefined) return { ...plan, applied: false, token }
  requireSafe(token === apply, 'Invalid rollback preview token.')
  replace(root, target, after, prior)
  return { ...plan, applied: true }
}
