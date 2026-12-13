import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { scan, sources } from './inventory.js'

const hash = value => createHash('sha256').update(value).digest('hex')
const idPattern = /^\d{17}-[a-f0-9]{12}$/
const suffix = '.shelf.json'
const encode = bytes => bytes.toString('base64')
const decode = value => Buffer.from(value, 'base64')

function key(password, salt) {
  if (typeof password !== 'string' || password.trim().length < 12) {
    throw Error('Supply a passphrase of at least 12 characters via stdin.')
  }
  return scryptSync(password, salt, 32, { N: 65536, maxmem: 128 * 1024 * 1024 })
}

function seal(files, password, context) {
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(password, salt), iv)
  cipher.setAAD(Buffer.from(context))
  const payload = Object.entries(files).map(([file, bytes]) => [file, encode(bytes)])
  const data = Buffer.concat([cipher.update(JSON.stringify(payload)), cipher.final()])
  return { salt: encode(salt), iv: encode(iv), tag: encode(cipher.getAuthTag()), data: encode(data) }
}

export function history(root, scope, store = join(homedir(), '.agent-shelf')) {
  if (!lstatSync(root).isDirectory()) throw Error('Invalid root.')
  const namespace = hash(scope + ':' + realpathSync(root))
  const folder = join(store, namespace)
  function available(create = false) {
    for (const path of [store, folder]) {
      if (create && !lstatSync(path, { throwIfNoEntry: false })) mkdirSync(path, { mode: 0o700 })
      const info = lstatSync(path, { throwIfNoEntry: false })
      if (!info) return false
      if (!info.isDirectory()) throw Error('Invalid history location.')
    }
    return true
  }

  function save(password = null, operation = null) {
    const files = {}
    const report = scan(root, scope, files)
    if (report.issues.length) throw Error('Resolve scan diagnostics before saving.')
    const backedUp = password !== null
    if (backedUp && !Object.keys(files).length) throw Error('No configuration files to back up.')
    const created = new Date().toISOString()
    const id = created.replace(/\D/g, '') + '-' + randomBytes(6).toString('hex')
    const digests = Object.fromEntries(Object.entries(files).map(([file, bytes]) => [file, hash(bytes)]))
    const summary = { id, created, scope, backedUp, count: report.items.length }
    if (operation) {
      const { source, target, before, input, after } = operation
      if (!backedUp || digests[target] !== before || digests[source] !== input) throw Error('Stale plan.')
      summary.sync = { target, after }
    }
    const context = namespace + id + (summary.sync ? JSON.stringify(summary.sync) : '')
    const encrypted = backedUp ? seal(files, password, context) : undefined
    const record = { version: 1, summary, items: report.items, digests, encrypted }
    const serialized = JSON.stringify(record)
    if (Buffer.byteLength(serialized) > 64 * 1024 * 1024) throw Error('Snapshot too large.')
    available(true)
    writeFileSync(join(folder, id + suffix), serialized, { flag: 'wx', mode: 0o600 })
    return summary
  }

  function load(id) {
    if (!idPattern.test(id) || !available()) throw Error('Unknown snapshot.')
    const file = join(folder, id + suffix)
    const stat = lstatSync(file)
    if (!stat.isFile() || stat.size > 64 * 1024 * 1024) throw Error('Invalid snapshot.')
    const record = JSON.parse(readFileSync(file, 'utf8'))
    if (record.version !== 1 || record.summary.id !== id || record.summary.scope !== scope ||
        !Array.isArray(record.items) || !record.digests) throw Error('Invalid snapshot.')
    return record
  }

  function list() {
    if (!available()) return []
    return readdirSync(folder).filter(name => name.endsWith(suffix))
      .map(name => name.slice(0, -suffix.length)).filter(id => idPattern.test(id))
      .sort().reverse().map(id => load(id).summary)
  }

  function decrypt(id, password) {
    const { encrypted: box, summary } = load(id)
    if (!box) throw Error('Snapshot has no backup.')
    const cipher = createDecipheriv('aes-256-gcm', key(password, decode(box.salt)), decode(box.iv), { authTagLength: 16 })
    cipher.setAAD(Buffer.from(namespace + id + (summary.sync ? JSON.stringify(summary.sync) : '')))
    cipher.setAuthTag(decode(box.tag))
    const files = JSON.parse(Buffer.concat([cipher.update(decode(box.data)), cipher.final()]).toString())
    if (!files.every(([file]) => sources(scope).includes(file))) throw Error('Unexpected path.')
    return { files, sync: summary.sync }
  }

  function rollbackData(id, password) {
    const { files, sync } = decrypt(id, password)
    if (!sync || !sources(scope).includes(sync.target)) throw Error('Not a sync backup.')
    const prior = files.find(([file]) => file === sync.target)
    return { ...sync, prior: prior ? decode(prior[1]) : null }
  }

  function unpack(id, target, password) {
    const { files } = decrypt(id, password)
    // Authenticate first. Never merge with an existing destination or live configuration.
    mkdirSync(target, { mode: 0o700 })
    for (const [file, content] of files) {
      const path = join(target, file)
      if (file.includes('/')) mkdirSync(dirname(path), { mode: 0o700 })
      writeFileSync(path, decode(content), { flag: 'wx', mode: 0o600 })
    }
    return { id, files: files.map(([file]) => file) }
  }

  return { save, list, unpack, rollbackData, diff: (from, to) => compare(load(from), load(to)) }
}

function compare(before, after) {
  const changes = []
  for (const name of new Set([...Object.keys(before.digests), ...Object.keys(after.digests)])) {
    const a = before.digests[name]
    const b = after.digests[name]
    if (a !== b) changes.push({ kind: 'File', name, change: !a ? 'added' : !b ? 'removed' : 'changed' })
  }
  function rows(record) {
    const index = new Map()
    for (const { kind, name, clients } of record.items) {
      for (const [client, state] of Object.entries(clients)) {
        index.set(JSON.stringify([kind, name, client]), state)
      }
    }
    return index
  }
  const left = rows(before)
  const right = rows(after)
  for (const key of new Set([...left.keys(), ...right.keys()])) {
    const [kind, name, client] = JSON.parse(key)
    const from = left.get(key) ?? null
    const to = right.get(key) ?? null
    if (from !== to) changes.push({ kind, name, client, from, to, change: !from ? 'added' : !to ? 'removed' : 'changed' })
  }
  return changes
}
