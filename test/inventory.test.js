import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scan, display } from '../inventory.js'

const demo = fileURLToPath(new URL('../examples/demo', import.meta.url))
const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../cli.js', import.meta.url)), ...args], { encoding: 'utf8' })

function fixture(t, files = {}) {
  const root = mkdtempSync(join(tmpdir(), 'agent-shelf-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const [file, body] of Object.entries(files)) {
    const path = join(root, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, body)
  }
  return root
}

test('demo compares all three assistants and Codex disabled state', () => {
  const { items, issues } = scan(demo)
  assert.deepEqual(issues, [])
  assert.equal(items.length, 4)
  assert.equal(items[0].clients.Codex, 'disabled')
  assert.deepEqual(items[1].clients, { Codex: 'url', 'Claude Code': 'url', Cursor: 'url' })
  assert.equal(items[3].clients.Cursor, 'present')
})

test('user and project Claude configs stay separate', t => {
  const root = fixture(t, {
    '.claude.json': '{"mcpServers":{"home":{"command":"x"}}}',
    '.mcp.json': '{"mcpServers":{"local":{"command":"x"}}}'
  })
  assert.deepEqual(scan(root, 'user').items.map(x => x.name), ['home'])
  assert.deepEqual(scan(root).items.map(x => x.name), ['local'])
})

test('configuration values and skill contents stay out of both formats', t => {
  const root = fixture(t, {
    '.codex/config.toml': '[mcp_servers."docs.v2"]\nurl="PRIVATE"\n[mcp_servers."docs.v2".env]\nTEST="PRIVATE"',
    '.claude/skills/notes/SKILL.md': 'PRIVATE',
    '.cursor/mcp.json': '{"mcpServers":{"preview":{"command":"PRIVATE","args":["PRIVATE"]}}}'
  })
  const report = scan(root)
  assert.equal(report.items[0].name, 'docs.v2')
  assert.doesNotMatch(JSON.stringify(report) + display(report), /PRIVATE/)
})

test('bad input produces a partial report and a nonzero check result', t => {
  const root = fixture(t, { '.mcp.json': 'PRIVATE', '.codex/config.toml': '[broken', '.cursor/skills/a/SKILL.md': '' })
  const result = run('--project', root, '--json', '--check')
  assert.equal(result.status, 1)
  assert.equal(JSON.parse(result.stdout).issues.length, 2)
  assert.equal(JSON.parse(result.stdout).items.length, 1)
  assert.doesNotMatch(result.stdout + result.stderr, /PRIVATE/)
})

test('diagnoses missing files and Cursor duplicates', t => {
  const root = fixture(t, { '.cursor/skills/x/SKILL.md': '', '.agents/skills/x/SKILL.md': '', '.claude/skills/y/README': '' })
  const result = scan(root)
  assert.equal(result.issues.length, 2)
  assert.equal(result.items[0].clients.Cursor, 'duplicate')
})

test('does not follow a linked configuration directory', t => {
  const root = fixture(t)
  symlinkSync(join(demo, '.codex'), join(root, '.codex'), 'junction')
  assert.equal(scan(root).items.length, 0)
  assert.equal(scan(root).issues.length, 1)
})

test('rejects oversized and incorrectly shaped input', t => {
  const root = fixture(t, { '.mcp.json': ' '.repeat(4194305), '.cursor/mcp.json': '{"mcpServers":[]}' })
  assert.equal(scan(root).issues.length, 2)
})

test('terminal control codes in names are neutralized', t => {
  const root = fixture(t, { '.mcp.json': '{"mcpServers":{"\\u001b[31m":{"url":"test"}}}' })
  assert.doesNotMatch(display(scan(root)), /\x1b/)
})

test('optional sources may be absent', t => {
  assert.equal(run('--project', fixture(t), '--check').status, 0)
})

test('incompatible scope arguments are rejected', () => {
  assert.equal(run('--project', demo, '--user').status, 2)
})
