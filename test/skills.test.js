import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { skill } from '../skills.js'
import { scan } from '../inventory.js'

const paths = { codex: '.agents/skills', claude: '.claude/skills', cursor: '.cursor/skills' }
function put(file, data) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, data)
}
function setup(t) {
  const base = mkdtempSync(join(tmpdir(), 'shelf-skills-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const root = join(base, 'repo')
  const store = join(base, 'private')
  const src = join(base, 'demo')
  const dest = client => join(root, paths[client], 'demo')
  mkdirSync(root)
  put(join(src, 'SKILL.md'), '---\nname: demo\ndescription: Test fixture\n---\nPRIVATE')
  put(join(src, 'assets', 'data.bin'), Buffer.from([0, 255, 1]))
  const plan = (args, token) => skill(root, 'project', args, token, store)
  const apply = args => plan(args, plan(args).token)
  const cli = args => spawnSync(process.execPath, [
    fileURLToPath(new URL('../cli.js', import.meta.url)), 'skill', ...args, '--project', root, '--json'
  ], { env: { ...process.env, AGENT_SHELF_HOME: store }, encoding: 'utf8' })
  return { src, dest, root, store, plan, apply, cli }
}

test('CLI previews without writing, copies bytes and refuses reinstall', t => {
  const { cli, dest, src, store } = setup(t)
  const args = ['install', 'claude', src]
  const preview = cli(args)
  assert.equal(preview.status, 0, preview.stderr)
  assert.doesNotMatch(preview.stdout, /PRIVATE/)
  assert.ok(!existsSync(dest('claude')) && !existsSync(store))
  const applied = cli([...args, '--apply', JSON.parse(preview.stdout).token])
  assert.equal(applied.status, 0, applied.stderr)
  assert.equal(JSON.parse(applied.stdout).applied, true)
  assert.deepEqual(readFileSync(join(dest('claude'), 'assets/data.bin')), Buffer.from([0, 255, 1]))
  assert.equal(cli(args).status, 2)
})

test('update replaces the full tree and uninstall preserves separate recovery copies', t => {
  const { src, dest, apply, plan, root } = setup(t)
  const path = dest('codex')
  apply(['install', 'codex', src])
  rmSync(join(src, 'assets'), { recursive: true })
  put(join(src, 'SKILL.md'), 'revision two')
  const update = apply(['update', 'codex', src])
  assert.equal(update.changes.modified, 1)
  assert.equal(update.changes.removed, 2)
  assert.ok(!existsSync(join(path, 'assets')))
  assert.ok(existsSync(join(update.backup, 'assets/data.bin')))
  assert.equal(plan(['update', 'codex', src]).change, 'unchanged')
  assert.equal(scan(root).items[0].clients.Cursor, 'present')
  const removal = apply(['uninstall', 'codex', 'demo'])
  assert.ok(!existsSync(path))
  assert.equal(readFileSync(join(removal.backup, 'SKILL.md'), 'utf8'), 'revision two')
  assert.notEqual(removal.backup, update.backup)
  assert.ok(removal.notices.length)
})

for (const from of Object.keys(paths)) {
  for (const to of Object.keys(paths)) {
    if (from === to) continue
    test('copy ' + from + ' to ' + to + ' respects shared visibility', t => {
      const { src, apply, plan, dest } = setup(t)
      apply(['install', from, src])
      const args = ['copy', from, to, 'demo']
      if (from === 'codex' && to === 'cursor') {
        assert.equal(plan(args).change, 'shared')
        assert.ok(!existsSync(dest('cursor')))
        assert.throws(() => plan(['uninstall', 'cursor', 'demo']), /native/)
        assert.ok(existsSync(dest('codex')))
      } else {
        assert.equal(apply(args).change, 'install')
        assert.equal(plan(args).change, 'unchanged')
        assert.deepEqual(readFileSync(join(dest(to), 'SKILL.md')), readFileSync(join(dest(from), 'SKILL.md')))
        put(join(dest(from), 'SKILL.md'), 'revision two')
        assert.equal(apply(args).change, 'update')
      }
    })
  }
}

test('stale source and target confirmations cannot write', t => {
  const { src, dest, plan, apply } = setup(t)
  const args = ['install', 'claude', src]
  const token = plan(args).token
  put(join(src, 'assets/data.bin'), 'changed')
  assert.throws(() => plan(args, token), /Stale/)
  apply(args)
  const remove = ['uninstall', 'claude', 'demo']
  const preview = plan(remove)
  put(join(dest('claude'), 'local.txt'), 'keep')
  assert.throws(() => plan(remove, preview.token), /Stale/)
  assert.ok(existsSync(join(dest('claude'), 'local.txt')))
})

test('rejects traversal, missing manifests, hidden secrets and linked inputs', t => {
  const { plan, root, src } = setup(t)
  assert.throws(() => plan(['uninstall', 'cursor', '../demo']), /Invalid/)
  assert.throws(() => plan(['install', 'cursor', root]), /SKILL.md/)
  put(join(src, '.env'), 'test')
  assert.throws(() => plan(['install', 'cursor', src]), /private/)
  rmSync(join(src, '.env'))
  symlinkSync(root, join(src, 'linked'), 'junction')
  assert.throws(() => plan(['install', 'cursor', src]), /Linked/)
  symlinkSync(src, join(root, '.claude'), 'junction')
  assert.throws(() => plan(['uninstall', 'claude', 'demo']), /link/)
})

test('failed recovery storage leaves the installed tree unchanged', t => {
  const { apply, src, store, dest } = setup(t)
  apply(['install', 'claude', src])
  put(store, 'ordinary file')
  assert.throws(() => apply(['uninstall', 'claude', 'demo']), /backup/)
  assert.ok(existsSync(join(dest('claude'), 'SKILL.md')))
})

test('copy resolves Cursor shared sources and prevents duplicate installations', t => {
  const { src, apply, plan, dest } = setup(t)
  apply(['install', 'codex', src])
  apply(['copy', 'cursor', 'claude', 'demo'])
  assert.ok(existsSync(join(dest('claude'), 'SKILL.md')))
  put(join(src, 'SKILL.md'), 'newer')
  assert.throws(() => plan(['install', 'cursor', src]), /different shared skill/)
  assert.ok(!existsSync(dest('cursor')))
})

test('oversized inputs and changed recovery locations fail before writes', t => {
  const { root, src, apply, plan, dest, store } = setup(t)
  apply(['install', 'claude', src])
  const args = ['uninstall', 'claude', 'demo']
  const token = plan(args).token
  assert.throws(() => skill(root, 'project', args, token, store + '-other'), /Stale/)
  put(join(src, 'huge.bin'), Buffer.alloc(16 * 1024 * 1024))
  assert.throws(() => plan(['update', 'claude', src]), /16 MiB/)
  assert.ok(existsSync(dest('claude')))
})

test('scope is part of the preview and executable scripts are copied without running', t => {
  const { root, src, plan, store, dest } = setup(t)
  const args = ['install', 'cursor', src]
  writeFileSync(join(src, 'run.sh'), '#!/bin/sh\nexit 99\n', { mode: 0o700 })
  const token = plan(args).token
  assert.throws(() => skill(root, 'user', args, token, store), /Stale/)
  const preview = skill(root, 'user', args, undefined, store)
  skill(root, 'user', args, preview.token, store)
  if (process.platform !== 'win32') assert.ok(statSync(join(dest('cursor'), 'run.sh')).mode & 0o100)
})
