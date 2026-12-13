import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { connection, workspace } from './workspace.js'
import { history } from './history.js'
import { sync, rollback, SyncError } from './sync.js'
import { skill, SkillError } from './skills.js'
import { profiles } from './profiles.js'

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/locale.js', ['locale.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']]
])

function dispatch(root, scope, home, store, request) {
  const { command, args = [], apply, password } = request
  const sizes = { scan: 0, history: 0, snapshot: 0, backup: 0, diff: 2, unpack: 2, sync: 3, rollback: 1, skill: null,
    endpoint: 2, probe: 3, classify: 2, unclassify: 1, preferences: 2, updates: 1 }
  if (!Object.hasOwn(sizes, command) || !Array.isArray(args) || args.some(v => typeof v !== 'string' || !v) ||
    (command !== 'skill' && args.length !== sizes[command]) ||
    (apply !== undefined && !/^[0-9a-f]{20}$/.test(String(apply)))) throw Error()
  const phrase = () => {
    if (typeof password !== 'string' || password.trim().length < 12) throw Error()
    return password
  }
  switch (command) {
    case 'scan': return workspace(root, scope, home).inventory()
    case 'endpoint':
    case 'probe': return connection(root, scope, ...args)
    case 'classify': return workspace(root, scope, home).classify(...args)
    case 'unclassify': return workspace(root, scope, home).classify(args[0], '')
    case 'preferences': return workspace(root, scope, home).preferences(...args)
    case 'updates': return workspace(root, scope, home).updates(...args)
    case 'history': return store.list()
    case 'snapshot': return store.save()
    case 'backup': return store.save(phrase())
    case 'diff': return store.diff(...args)
    case 'unpack':
      if (!isAbsolute(args[1])) throw Error()
      return store.unpack(args[0], args[1], phrase())
    case 'sync': return sync(root, scope, store, args, apply, phrase)
    case 'rollback': return rollback(root, store, args[0], apply, phrase)
    case 'skill':
      if (['install', 'update'].includes(args[0]) && !isAbsolute(args[2])) throw Error()
      return skill(root, scope, args, apply, home)
  }
}

export async function dashboard(root, scope, home, multiple = false) {
  const registry = multiple ? profiles(root, scope, home) : null
  const initial = history(root, scope, home)
  const key = randomBytes(32).toString('hex')
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + req.socket.localPort
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const send = (status, body) => res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(body))
    if (req.headers.host !== host) return send(403, {})
    try {
      if (req.method === 'GET' && req.url === '/favicon.ico') return res.writeHead(204).end()
      const path = req.url.split('?', 1)[0]
      if (req.method === 'GET' && assets.has(path)) {
        const [file, type] = assets.get(path)
        const bytes = readFileSync(new URL('./web/' + file, import.meta.url))
        return res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' }).end(bytes)
      }
      if (req.method !== 'POST' || req.url !== '/api') return send(404, {})
      if (req.headers.origin !== 'http://' + host || req.headers['x-shelf'] !== key ||
          req.headers['content-type'] !== 'application/json') return send(403, {})
      let size = 0
      const chunks = []
      for await (const part of req) {
        size += part.length
        if (size > 32768) return send(413, {})
        chunks.push(part)
      }
      const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if (data.command === 'profiles') {
        if (!Array.isArray(data.args)) return send(400, {})
        if (!registry) return data.args.length ? send(403, {}) : send(200, [])
        return send(200, registry.manage(data.args))
      }
      const id = data.profile ?? 'default'
      if (!registry && id !== 'default') return send(403, {})
      // Selection belongs to the request, never to the server shared by other tabs.
      const selected = registry ? registry.select(id) : { root, scope }
      const store = registry ? history(selected.root, selected.scope, home) : initial
      send(200, await dispatch(selected.root, selected.scope, home, store, data))
    } catch (error) {
      const message = error instanceof SkillError || error instanceof SyncError
        ? error.message : '请检查配置诊断、绝对路径、目录权限或备份口令。'
      send(400, { message })
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  return { server, url: 'http://127.0.0.1:' + server.address().port + '/#' + key }
}
