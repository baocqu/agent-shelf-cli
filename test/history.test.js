import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { history } from '../history.js'

const pass = 'synthetic fixture only'
const sample = '\uFEFF{"mcpServers":{"docs":{"url":"PRIVATE"}}}\r\n'
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'shelf-history-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const root = join(dir, 'repo')
  const store = join(dir, 'history')
  const config = join(root, '.mcp.json')
  mkdirSync(root)
  writeFileSync(config, sample)
  const db = history(root, 'project', store)
  const saved = id => join(store, readdirSync(store)[0], id + '.shelf.json')
  const run = (args, input = '') => spawnSync(process.execPath, [
    fileURLToPath(new URL('../cli.js', import.meta.url)), ...args, '--project', root, '--json'
  ], { input, encoding: 'utf8', env: { ...process.env, AGENT_SHELF_HOME: store } })
  return { db, dir, root, store, config, saved, run }
}

test('snapshot holds no raw config and detects value-only changes', t => {
  const { db, config, saved } = fixture(t)
  const a = db.save()
  assert.doesNotMatch(readFileSync(saved(a.id), 'utf8'), /PRIVATE|encrypted/)
  writeFileSync(config, sample.replace('PRIVATE', 'different'))
  const b = db.save()
  assert.deepEqual(db.diff(a.id, b.id), [{ kind: 'File', name: '.mcp.json', change: 'changed' }])
  assert.deepEqual(db.diff(a.id, a.id), [])
  assert.equal(db.list().length, 2)
})

test('compares per-client changes, additions and removals', t => {
  const { db, root, config } = fixture(t)
  const a = db.save()
  writeFileSync(config, '{"mcpServers":{"docs":{"command":"demo"}}}')
  mkdirSync(join(root, '.cursor/skills/example'), { recursive: true })
  writeFileSync(join(root, '.cursor/skills/example/SKILL.md'), 'hello')
  const b = db.save()
  const delta = db.diff(a.id, b.id)
  assert.deepEqual(delta[1], { kind: 'MCP', name: 'docs', client: 'Claude Code', from: 'url', to: 'command', change: 'changed' })
  assert.equal(delta[2].change, 'added')
  assert.equal(db.diff(b.id, a.id)[2].change, 'removed')
  rmSync(config)
  assert.equal(db.diff(b.id, db.save().id)[0].change, 'removed')
})

test('scope and root isolate histories, IDs cannot traverse paths', t => {
  const { db, root, dir, store } = fixture(t)
  const { id } = db.save()
  assert.deepEqual(history(root, 'user', store).list(), [])
  assert.deepEqual(history(dir, 'project', store).list(), [])
  assert.throws(() => db.diff('../bad', id))
})

test('invalid or empty inputs do not create partial backups', t => {
  const { db, config, store } = fixture(t)
  assert.throws(() => db.save('short'))
  writeFileSync(config, '{')
  assert.throws(() => db.save())
  rmSync(config)
  assert.throws(() => db.save(pass))
  assert.equal(existsSync(store), false)
})

test('authenticates before extraction and refuses existing directories', t => {
  const { db, dir, root, saved } = fixture(t)
  const { id } = db.save(pass)
  const target = join(dir, 'dest')
  assert.throws(() => db.unpack(id, target, pass + 'wrong'))
  assert.equal(existsSync(target), false)
  assert.throws(() => db.unpack(id, root, pass))
  const record = JSON.parse(readFileSync(saved(id)))
  record.encrypted.data = Buffer.from('modified').toString('base64')
  writeFileSync(saved(id), JSON.stringify(record))
  assert.throws(() => db.unpack(id, target, pass))
  assert.equal(existsSync(target), false)
})

test('CLI round trips exact bytes and never prints secrets', t => {
  const { run, dir, root, saved } = fixture(t)
  mkdirSync(join(root, '.codex'))
  writeFileSync(join(root, '.codex/config.toml'), '# demo\n')
  const first = JSON.parse(run(['snapshot']).stdout)
  const backup = run(['backup'], pass + '\r\n')
  assert.equal(backup.status, 0, backup.stderr)
  const { id } = JSON.parse(backup.stdout)
  assert.doesNotMatch(readFileSync(saved(id), 'utf8') + backup.stdout, /PRIVATE|synthetic fixture/)
  assert.equal(JSON.parse(run(['history']).stdout).length, 2)
  assert.deepEqual(JSON.parse(run(['diff', first.id, id]).stdout), [])
  const target = join(dir, 'export')
  assert.equal(run(['unpack', first.id, target], pass).status, 2)
  const result = run(['unpack', id, target], pass)
  assert.equal(result.status, 0, result.stderr)
  assert.doesNotMatch(result.stdout + result.stderr, /PRIVATE|synthetic fixture/)
  assert.equal(readFileSync(join(target, '.mcp.json'), 'utf8'), sample)
  assert.equal(readFileSync(join(target, '.codex/config.toml'), 'utf8'), '# demo\n')
})
