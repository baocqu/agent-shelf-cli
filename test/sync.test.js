import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, symlinkSync } from 'node:fs'
import { history } from '../history.js'
import { sync, rollback } from '../sync.js'
import { scan } from '../inventory.js'

const password = () => 'synthetic password only'
const clients = { codex: '.codex/config.toml', cursor: '.cursor/mcp.json', claude: '.mcp.json' }
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'shelf-sync-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const root = join(dir, 'project')
  const folder = join(dir, 'store')
  mkdirSync(root)
  const db = history(root, 'project', folder)
  function write(name, data) {
    const path = join(root, clients[name] ?? name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, data)
  }
  const run = (args, input = '') => spawnSync(process.execPath, [
    fileURLToPath(new URL('../cli.js', import.meta.url)), ...args, '--project', root, '--json'
  ], { input, encoding: 'utf8', env: { ...process.env, AGENT_SHELF_HOME: folder } })
  const plan = (from, to, token) => sync(root, 'project', db, [from, to, 'docs'], token, password)
  return { root, folder, db, write, run, plan }
}

for (const from of Object.keys(clients)) {
  for (const to of Object.keys(clients)) {
    if (to === from) continue
    test(from + ' to ' + to + ' previews, applies once and removes only the created file on rollback', t => {
      const { root, folder, db, write, plan } = setup(t)
      const src = from === 'codex' ? '[mcp_servers.docs]\ncommand="demo"\nargs=["PRIVATE"]'
        : '{"mcpServers":{"docs":{"command":"demo","args":["PRIVATE"]}}}'
      write(from, src)
      const target = join(root, clients[to])
      const preview = plan(from, to)
      assert.equal(preview.change, 'add')
      assert.equal(preview.targetAction, 'create')
      assert.deepEqual(preview.fieldChanges.added, preview.fields)
      assert.doesNotMatch(JSON.stringify(preview), /PRIVATE/)
      assert.equal(existsSync(folder), false)
      assert.equal(existsSync(target), false)
      const change = plan(from, to, preview.token)
      assert.equal(change.applied, true)
      assert.match(readFileSync(target, 'utf8'), /PRIVATE/)
      assert.equal(Object.keys(scan(root).items[0].clients).length, 2)
      assert.equal(plan(from, to).change, 'unchanged')
      assert.equal(db.list().length, 1)
      const undo = rollback(root, db, change.backup, undefined, password)
      assert.ok(existsSync(target))
      rollback(root, db, change.backup, undo.token, password)
      assert.equal(existsSync(target), false)
      assert.equal(readFileSync(join(root, clients[from]), 'utf8'), src)
    })
  }
}

test('replacement describes every changed destination key without revealing values', t => {
  const { root, write, plan } = setup(t)
  write('claude', '{"mcpServers":{"docs":{"command":"PRIVATE_NEW"}}}')
  const original = '{"mcpServers":{"docs":{"type":"stdio","enabled":true,"command":"PRIVATE_OLD","args":["PRIVATE_ARG"]}}}'
  write('cursor', original)
  const path = join(root, clients.cursor)
  const preview = plan('claude', 'cursor')
  assert.equal(preview.targetAction, 'replace')
  assert.deepEqual(preview.fieldChanges, {
    added: [], modified: ['command'], removed: ['type', 'enabled', 'args']
  })
  assert.deepEqual(preview.fields, ['type', 'enabled', 'command', 'args'])
  assert.doesNotMatch(JSON.stringify(preview), /PRIVATE/)
  assert.equal(readFileSync(path, 'utf8'), original)
  const applied = plan('claude', 'cursor', preview.token)
  assert.deepEqual(applied.fieldChanges, preview.fieldChanges)
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')).mcpServers.docs, { command: 'PRIVATE_NEW' })
})

test('equivalent entries keep optional fields without reporting removals', t => {
  const { write, plan } = setup(t)
  write('claude', '{"mcpServers":{"docs":{"command":"tool"}}}')
  write('codex', '[mcp_servers.docs]\nenabled=true\ncommand="tool"')
  const preview = plan('claude', 'codex')
  assert.equal(preview.targetAction, 'none')
  assert.deepEqual(preview.fieldChanges, { added: [], modified: [], removed: [] })
  assert.equal(preview.token, undefined)
})

test('adding to an existing file shows the actual destination fields in CLI output', t => {
  const { root, write, plan } = setup(t)
  write('cursor', '{"mcpServers":{"docs":{"command":"PRIVATE"}}}')
  write('claude', '{"mcpServers":{"other":{"command":"keep"}}}')
  const preview = plan('cursor', 'claude')
  assert.equal(preview.targetAction, 'append')
  assert.deepEqual(preview.fieldChanges.added, ['type', 'command'])
  const cli = spawnSync(process.execPath, [fileURLToPath(new URL('../cli.js', import.meta.url)),
    'sync', 'cursor', 'claude', 'docs', '--project', root], { encoding: 'utf8' })
  assert.equal(cli.status, 0, cli.stderr)
  assert.match(cli.stdout, /Add a server to the existing file/)
  assert.match(cli.stdout, /Added fields: type, command/)
  assert.doesNotMatch(cli.stdout, /PRIVATE/)
})

test('CLI preserves unrelated JSON, restores exact bytes and rejects bad credentials', t => {
  const { root, write, run } = setup(t)
  write('codex', '[mcp_servers.docs]\nurl="https://example.org/PRIVATE"')
  const original = '\uFEFF{"big":9007199254740993,"mcpServers":{"docs":{"command":"old"},"other":{"command":"keep"}}}\r\n'
  write('claude', original)
  const path = join(root, '.mcp.json')
  const args = ['sync', 'codex', 'claude', 'docs']
  const preview = JSON.parse(run(args).stdout)
  assert.equal(preview.change, 'replace')
  const apply = [...args, '--apply', preview.token]
  assert.equal(run(apply, 'short').status, 2)
  assert.equal(readFileSync(path, 'utf8'), original)
  const result = run(apply, password())
  assert.equal(result.status, 0, result.stderr)
  assert.doesNotMatch(result.stdout, /PRIVATE/)
  const id = JSON.parse(result.stdout).backup
  const saved = readFileSync(path, 'utf8')
  assert.match(saved, /9007199254740993/)
  assert.match(saved, /keep/)
  assert.equal(JSON.parse(saved.slice(1)).mcpServers.docs.type, 'http')
  const undo = ['rollback', id]
  const token = JSON.parse(run(undo, password()).stdout).token
  assert.equal(run([...undo, '--apply', token], 'incorrect password').status, 2)
  assert.equal(readFileSync(path, 'utf8'), saved)
  assert.equal(run([...undo, '--apply', token], password()).status, 0)
  assert.equal(readFileSync(path, 'utf8'), original)
})

test('TOML replacement retains adjacent settings and refuses later local edits', t => {
  const { root, write, plan, db } = setup(t)
  write('cursor', '{"mcpServers":{"docs":{"url":"https://example.org/mcp"}}}')
  write('codex', '# Keep me\nmodel="demo"\n[mcp_servers.docs]\ncommand="old"\n[tools]\nsample=true\n')
  const { backup } = plan('cursor', 'codex', plan('cursor', 'codex').token)
  const path = join(root, clients.codex)
  assert.match(readFileSync(path, 'utf8'), /# Keep me[\s\S]*example.org[\s\S]*sample=true/)
  const undo = rollback(root, db, backup, undefined, password)
  write('codex', 'model="new"')
  assert.throws(() => rollback(root, db, backup, undo.token, password), /changed/)
  assert.equal(readFileSync(path, 'utf8'), 'model="new"')
})

test('stale input, linked targets and unsupported server settings fail closed', t => {
  const { root, write, plan, db } = setup(t)
  write('cursor', '{"mcpServers":{"docs":{"command":"old"}}}')
  const { token } = plan('cursor', 'claude')
  write('cursor', '{"mcpServers":{"docs":{"command":"new"}}}')
  assert.throws(() => plan('cursor', 'claude', token), /expired/)
  for (const value of [{ enabled: false }, { env: {} }, { headers: {} }, { type: 'sse' }]) {
    write('cursor', JSON.stringify({ mcpServers: { docs: { command: 'new', ...value } } }))
    assert.throws(() => plan('cursor', 'claude'), /unsupported/)
  }
  write('cursor', '{"mcpServers":{"docs":{"command":"x","command":"y"}}}')
  assert.throws(() => plan('cursor', 'claude'), /Duplicate/)
  write('cursor', '{"mcpServers":{"docs":{"command":"new"}}}')
  symlinkSync(join(root, '.cursor'), join(root, '.codex'), 'junction')
  assert.throws(() => plan('cursor', 'codex'))
  assert.deepEqual(db.list(), [])
})

test('user scope selects the Claude home file without changing the project file', t => {
  const { root, write, folder } = setup(t)
  write('cursor', '{"mcpServers":{"docs":{"command":"demo"}}}')
  write('claude', '{}')
  const db = history(root, 'user', folder)
  const args = ['cursor', 'claude', 'docs']
  const preview = sync(root, 'user', db, args)
  assert.equal(preview.target, '.claude.json')
  sync(root, 'user', db, args, preview.token, password)
  assert.equal(readFileSync(join(root, '.mcp.json'), 'utf8'), '{}')
  assert.match(readFileSync(join(root, '.claude.json'), 'utf8'), /demo/)
})
