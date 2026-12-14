import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { workspace, connection, detect, newer } from '../workspace.js'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'shelf-workspace-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const home = join(root, 'storage')
  const api = workspace(root, 'project', home)
  function server(config) {
    writeFileSync(join(root, '.mcp.json'), JSON.stringify({ mcpServers: { sample: config } }))
  }
  return { api, root, home, server }
}

test('executable discovery distinguishes configuration and never launches a command', t => {
  const { root, server } = fixture(t)
  server({})
  writeFileSync(join(root, process.platform === 'win32' ? 'codex.cmd' : 'codex'), '', { mode: 0o700 })
  const result = detect(root, 'project', [], root, root)
  assert.deepEqual(result.map(x => [x.executable, x.configured]), [[true, false], [false, true], [false, false]])
  assert.ok(!JSON.stringify(result).includes(root))
})

test('category persistence is scoped, reversible and does not modify skills', t => {
  const { root, api, home } = fixture(t)
  const folder = join(root, '.agents/skills/review')
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'SKILL.md'), 'demo')
  assert.throws(() => api.classify('missing', 'X'))
  assert.throws(() => api.classify('review', 'a'.repeat(41)))
  api.classify('review', ' 文档 ')
  assert.deepEqual(workspace(root, 'project', home).inventory().categories, [['review', '文档']])
  assert.deepEqual(workspace(root, 'user', home).inventory().categories, [['review', '']])
  api.classify('review', '')
  assert.deepEqual(api.inventory().categories, [['review', '']])
  assert.ok(existsSync(join(folder, 'SKILL.md')))
})

test('connection check uses HEAD only after confirmation and sends no configured headers', async t => {
  const { root, api, server } = fixture(t)
  const hits = []
  const http = createServer((req, res) => {
    hits.push([req.method, req.url, req.headers.authorization])
    res.writeHead(401).end()
  })
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve))
  t.after(() => http.close())
  const origin = 'http://127.0.0.1:' + http.address().port
  server({ url: origin + '/mcp', headers: { Authorization: 'demo-only' } })
  const args = [root, 'project', 'Claude Code', 'sample']
  const plan = await connection(...args)
  assert.equal(plan.origin, origin)
  assert.doesNotMatch(JSON.stringify(api.inventory()), /demo-only|127\.0\.0\.1/)
  assert.equal(hits.length, 0)
  assert.deepEqual(await connection(...args, plan.id), { state: 'auth', status: 401 })
  server({ url: origin + '/other' })
  assert.equal((await connection(...args, plan.id)).state, 'changed')
  assert.deepEqual(hits, [['HEAD', '/mcp', undefined]])
})

test('skip disabled, local commands and unsupported URLs', async t => {
  const { root, server } = fixture(t)
  for (const config of [{ command: 'never-run' }, { url: 'https://example.org', disabled: true },
    { url: 'http://example.org' }, { url: 'https://user@example.org' }, { url: 'https://example.org/?key=demo' },
    { url: 'file:///demo' }, { url: 'https://example.org/#fragment' }]) {
    server(config)
    const result = await connection(root, 'project', 'Claude Code', 'sample')
    assert.ok(['disabled', 'unsupported'].includes(result.state))
  }
})

test('HTTP errors, redirects and timeouts are distinct from a successful response', async t => {
  const { root, server } = fixture(t)
  server({ url: 'https://example.org/mcp' })
  const args = [root, 'project', 'Claude Code', 'sample']
  const { id } = await connection(...args)
  for (const [status, expected] of [[200, 'ok'], [302, 'redirect'], [405, 'method'], [500, 'http']]) {
    const result = await connection(...args, id, async (_, options) => {
      assert.equal(options.redirect, 'manual')
      return new Response(null, { status })
    })
    assert.equal(result.state, expected)
  }
  const timeout = async () => { throw new DOMException('slow', 'TimeoutError') }
  assert.equal((await connection(...args, id, timeout)).state, 'timeout')
})

test('broken preferences neither contact GitHub nor get overwritten, and recover after repair', async t => {
  const { api, home } = fixture(t)
  api.preferences('dark', 'yes')
  const file = join(home, 'preferences.json')
  const saved = readFileSync(file)
  const incomplete = '{"auto":true,"theme":'
  writeFileSync(file, incomplete)
  let calls = 0
  for (const mode of ['cached', 'startup', 'manual']) {
    const result = await api.updates(mode, () => { calls++ })
    assert.equal(result.preferencesUnavailable, true)
    assert.equal(result.theme, 'system')
    assert.equal(result.auto, false)
  }
  assert.equal(calls, 0)
  assert.throws(() => api.preferences('light', 'no'))
  assert.equal(readFileSync(file, 'utf8'), incomplete)
  writeFileSync(file, saved)
  assert.equal((await api.updates('cached')).theme, 'dark')
})

test('unreadable categories leave inventory and preferences available, without replacing the file', async t => {
  const { root, api, home, server } = fixture(t)
  server({ command: 'demo' })
  const folder = join(root, '.claude/skills/review')
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'SKILL.md'), 'demo')
  api.classify('review', 'QA')
  const file = join(home, readdirSync(home).find(name => name.startsWith('categories-')))
  const saved = readFileSync(file)
  for (const invalid of ['{"PRIVATE":', '[]', 'null']) {
    writeFileSync(file, invalid)
    const inventory = api.inventory()
    assert.equal(inventory.categoriesUnavailable, true)
    assert.equal(inventory.items.length, 2)
    assert.deepEqual(inventory.categories, [['review', '']])
    assert.doesNotMatch(JSON.stringify(inventory), /PRIVATE/)
    assert.throws(() => api.classify('review', 'new'))
    assert.equal(readFileSync(file, 'utf8'), invalid)
    api.preferences('light', 'no')
    assert.equal((await api.updates('cached')).theme, 'light')
  }
  writeFileSync(file, saved)
  assert.equal(api.inventory().categoriesUnavailable, false)
  assert.deepEqual(api.inventory().categories, [['review', 'QA']])
})

test('release comparisons are numeric and ignore prerelease and invalid tags', () => {
  assert.equal(newer('v0.10.0', '0.9.9'), true)
  for (const tag of ['v0.7.0', 'v0.8.0', 'v0.9.0-beta', 'latest', null]) assert.equal(newer(tag, '0.8.0'), false)
})

test('automatic checks opt in, persist theme, throttle and keep the last success on failure', async t => {
  const { api, root, home } = fixture(t)
  let calls = 0
  const request = async url => {
    calls++
    assert.equal(url, 'https://api.github.com/repos/baocqu/agent-shelf-cli/releases/latest')
    return Response.json({ tag_name: 'v99.0.0' })
  }
  await api.updates('startup', request)
  assert.equal(calls, 0)
  assert.equal(existsSync(home), false)
  assert.throws(() => api.preferences('invalid', 'yes'))
  api.preferences('dark', 'yes')
  const again = workspace(root, 'project', home)
  assert.equal((await again.updates('cached', request)).theme, 'dark')
  assert.equal(calls, 0)
  assert.equal((await again.updates('startup', request, 1000)).available, true)
  await again.updates('startup', request, 2000)
  assert.equal(calls, 1)
  await again.updates('startup', request, 86401000)
  assert.equal(calls, 2)
  const failure = await again.updates('manual', async () => Response.json({ tag_name: 'v100.0.0', prerelease: true }))
  assert.equal(failure.failed, true)
  assert.equal(failure.latest, 'v99.0.0')
})
