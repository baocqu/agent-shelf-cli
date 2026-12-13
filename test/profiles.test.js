import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { profiles } from '../profiles.js'
import { browserCommand } from '../launcher.js'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'shelf-env-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const root = join(dir, 'root')
  const other = join(dir, 'other')
  const home = join(dir, 'state')
  mkdirSync(root)
  mkdirSync(other)
  return { dir, root, other, home, db: profiles(root, 'project', home) }
}

test('project names survive restarts without changing the startup root', t => {
  const { root, other, home, db } = fixture(t)
  const { id } = db.manage(['add', other, '研发'])
  const restarted = profiles(root, 'project', home)
  assert.equal(restarted.select(id).name, '研发')
  assert.equal(restarted.select('default').scope, 'project')
  assert.equal(restarted.select('user').scope, 'user')
  assert.throws(() => restarted.manage(['remove', 'default']))
  assert.throws(() => restarted.manage(['remove', 'user']))
})

test('invalid registrations and unknown selections cannot redirect writes', t => {
  const { root, other, db, dir } = fixture(t)
  for (const path of ['.', root, join(dir, 'missing')]) assert.throws(() => db.manage(['add', path, 'temp']))
  assert.throws(() => db.manage(['add', other, '   ']))
  db.manage(['add', other, 'QA'])
  assert.throws(() => db.manage(['add', other, 'other']))
  assert.throws(() => db.manage(['add', dir, 'qa']))
  assert.throws(() => db.select('../other'))
})

test('a removed project or replacement link never falls back to the initial root', t => {
  const { db, root, other } = fixture(t)
  const { id } = db.manage(['add', other, 'testing'])
  rmSync(other, { recursive: true })
  assert.throws(() => db.select(id))
  symlinkSync(root, other, 'junction')
  assert.throws(() => db.select(id))
  db.manage(['remove', id])
})

test('launcher uses platform arguments and only accepts a local dashboard link', () => {
  const url = 'http://127.0.0.1:12345/#abc123'
  for (const [os, tool] of [['win32', 'rundll32.exe'], ['darwin', 'open'], ['linux', 'xdg-open']]) {
    const [bin, args] = browserCommand(url, os)
    assert.equal(bin, tool)
    assert.equal(args.at(-1), url)
  }
  assert.throws(() => browserCommand('https://example.org'))
})

test('native starter changes directory and forwards dashboard options without a real browser', t => {
  const { dir } = fixture(t)
  const path = join(dir, 'demo folder')
  mkdirSync(path)
  const win = process.platform === 'win32'
  const script = win ? 'start.cmd' : 'start.command'
  copyFileSync(new URL('../' + script, import.meta.url), join(path, script))
  mkdirSync(join(path, 'node_modules'))
  for (const dep of ['smol-toml', 'jsonc-parser']) writeFileSync(join(path, 'node_modules', dep + '.js'), '')
  writeFileSync(join(path, 'cli.js'), 'console.log(JSON.stringify(process.argv.slice(2)))')
  const output = execFileSync(win ? 'cmd.exe' : 'sh',
    win ? ['/d', '/c', 'call "demo folder\\start.cmd"'] : ['demo folder/start.command'],
    { cwd: dir, encoding: 'utf8', windowsHide: true, timeout: 15000, windowsVerbatimArguments: win })
  assert.deepEqual(JSON.parse(output.trim()), ['dashboard', '--profiles', '--open', '--project', 'examples/demo'])
})
