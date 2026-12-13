import test from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dashboard } from '../dashboard.js'

const demo = fileURLToPath(new URL('../examples/demo', import.meta.url))
const password = 'dashboard fixture phrase'
function send(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = request(url, { method: options.method, headers: options.headers }, res => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', part => { body += part })
      res.on('error', reject)
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }))
    })
    req.on('error', reject)
    req.end(options.body)
  })
}
async function fixture(t, multiple = false) {
  const dir = mkdtempSync(join(tmpdir(), 'shelf-web-'))
  const root = join(dir, 'project')
  for (const file of ['.mcp.json', '.codex/config.toml', '.cursor/mcp.json',
    '.agents/skills/review/SKILL.md', '.claude/skills/review/SKILL.md']) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), readFileSync(join(demo, file)))
  }
  const { url, server } = await dashboard(root, 'project', join(dir, 'history'), multiple)
  t.after(() => {
    server.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const { origin, hash } = new URL(url)
  const post = (data, headers = {}) => send(origin + '/api', {
    method: 'POST', body: JSON.stringify(data),
    headers: { origin, 'x-shelf': hash.slice(1), 'content-type': 'application/json', ...headers }
  })
  async function call(command, args = [], apply, phrase) {
    const res = await post({ command, args, apply, password: phrase })
    const result = JSON.parse(res.body)
    assert.equal(res.status, 200, result.message)
    return result
  }
  return { origin, post, call, dir, root }
}

test('dashboard stores skill categories and preferences without changing the demo', async t => {
  const { call, post, root } = await fixture(t)
  const original = readFileSync(join(root, '.agents/skills/review/SKILL.md'))
  await call('classify', ['review', 'QA'])
  const report = await call('scan')
  assert.deepEqual(report.categories, [['review', 'QA']])
  assert.equal(report.assistants.length, 3)
  await call('unclassify', ['review'])
  assert.deepEqual((await call('scan')).categories, [['review', '']])
  assert.deepEqual(readFileSync(join(root, '.agents/skills/review/SKILL.md')), original)
  await call('preferences', ['dark', 'no'])
  assert.equal((await call('updates', ['cached'])).theme, 'dark')
  assert.equal((await post({ command: 'updates', args: ['invalid'] })).status, 400)
})

test('dashboard checks only configured entries and rejects stale HTTP confirmations', async t => {
  const { call, root } = await fixture(t)
  const pair = ['Claude Code', 'docs']
  const plan = await call('endpoint', pair)
  assert.equal(plan.origin, 'https://docs.example.org')
  writeFileSync(join(root, '.mcp.json'), JSON.stringify({ mcpServers: { docs: { url: 'https://example.org' } } }))
  assert.equal((await call('probe', [...pair, plan.id])).state, 'changed')
  assert.equal((await call('endpoint', ['Cursor', 'preview'])).state, 'unsupported')
})

test('dashboard serves only bundled assets and requires its own browser session', async t => {
  const { origin, post } = await fixture(t)
  assert.match(origin, /^http:\/\/127\.0\.0\.1:/)
  for (const path of ['/', '/?lang=en&env=default', '/app.js', '/style.css', '/locale.js']) {
    const response = await send(origin + path)
    assert.equal(response.status, 200)
    assert.equal(response.headers['cache-control'], 'no-store')
    assert.ok(response.body.length > 0)
  }
  assert.equal((await send(origin + '/.mcp.json')).status, 404)
  assert.equal((await post({ command: 'snapshot' }, { origin: 'https://example.org' })).status, 403)
  assert.equal((await post({ command: 'scan' }, { 'x-shelf': '' })).status, 403)
  assert.equal((await post({ command: 'unknown' })).status, 400)
  assert.equal((await post({ command: 'scan', profile: 'user' })).status, 403)
  assert.equal((await post({ command: 'profiles', args: ['add', tmpdir(), 'test'] })).status, 403)
  assert.equal((await post({ command: 'scan', args: ['x'.repeat(33000)] })).status, 413)
})

test('inventory, encrypted backups, history, diff and extraction share a fixed root', async t => {
  const { call, post, dir, root } = await fixture(t)
  const report = await call('scan')
  assert.equal(report.root, root)
  assert.equal(report.items.length, 4)
  assert.doesNotMatch(JSON.stringify(report), /docs\.example|demo-only/)
  const a = await call('snapshot')
  assert.equal((await post({ command: 'backup' })).status, 400)
  const b = await call('backup', [], undefined, password)
  assert.equal((await call('history')).length, 2)
  assert.deepEqual(await call('diff', [a.id, b.id]), [])
  const out = join(dir, 'restored')
  assert.equal((await post({ command: 'unpack', args: [b.id, out], password: 'wrong password' })).status, 400)
  assert.equal(existsSync(out), false)
  await call('unpack', [b.id, out], undefined, password)
  assert.deepEqual(readFileSync(join(out, '.mcp.json')), readFileSync(join(root, '.mcp.json')))
})

test('MCP preview is read-only and rollback restores original bytes', async t => {
  const { call, root, post } = await fixture(t)
  const args = ['cursor', 'codex', 'preview']
  const path = join(root, '.codex/config.toml')
  const original = readFileSync(path)
  const plan = await call('sync', args)
  assert.equal(plan.change, 'add')
  assert.equal((await post({ command: 'sync', args, apply: '0'.repeat(20), password })).status, 400)
  assert.deepEqual(readFileSync(path), original)
  const result = await call('sync', args, plan.token, password)
  assert.notDeepEqual(readFileSync(path), original)
  const undo = await call('rollback', [result.backup], undefined, password)
  await call('rollback', [result.backup], undo.token, password)
  assert.deepEqual(readFileSync(path), original)
})

test('skill preview, copy, uninstall, install and update use existing file guards', async t => {
  const { call, root, post } = await fixture(t)
  const path = join(root, '.claude/skills/review')
  const perform = async args => {
    const preview = await call('skill', args)
    assert.equal(preview.applied, false)
    assert.ok(preview.token)
    return call('skill', args, preview.token)
  }
  assert.equal((await post({ command: 'skill', args: ['install', 'claude', '../review'] })).status, 400)
  const change = await perform(['copy', 'codex', 'claude', 'review'])
  await perform(['uninstall', 'claude', 'review'])
  assert.equal(existsSync(path), false)
  await perform(['install', 'claude', change.backup])
  await perform(['update', 'claude', join(root, '.agents/skills/review')])
  assert.equal(existsSync(join(path, 'SKILL.md')), true)
})

test('independent tabs only operate on the requested environment', async t => {
  const { post, dir, root, call } = await fixture(t, true)
  const staging = join(dir, 'staging')
  mkdirSync(staging)
  const file = join(staging, '.mcp.json')
  writeFileSync(file, '{"mcpServers":{"test":{"command":"fixture"}}}')
  const { id } = await call('profiles', ['add', staging, 'Staging'])
  const request = async (command, args = [], apply) => {
    const result = await post({ profile: id, command, args, apply })
    assert.equal(result.status, 200)
    return JSON.parse(result.body)
  }
  const [a, b] = await Promise.all([call('scan'), request('scan')])
  assert.equal(a.root, realpathSync(root))
  assert.equal(b.items[0].name, 'test')
  await request('snapshot')
  assert.equal((await call('history')).length, 0)
  const [snapshot] = await request('history')
  await call('profiles', ['rename', id, '预发布'])
  assert.equal((await request('history'))[0].id, snapshot.id)
  const args = ['uninstall', 'claude', 'review']
  const preview = await call('skill', args)
  assert.equal((await post({ command: 'skill', profile: id, args, apply: preview.token })).status, 400)
  assert.ok(existsSync(join(root, '.claude/skills/review/SKILL.md')))
  await call('profiles', ['remove', id])
  assert.equal((await post({ command: 'snapshot', profile: id })).status, 400)
  assert.ok(existsSync(file))
  const other = await call('profiles', ['add', staging, 'Again'])
  assert.notEqual(other.id, id)
  assert.equal(JSON.parse((await post({ command: 'history', profile: other.id })).body)[0].id, snapshot.id)
})
