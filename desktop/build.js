import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, renameSync, copyFileSync, readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

assert.equal(process.platform, 'win32')
assert.equal(process.arch, 'x64')
const runtime = 'electron-v45.7.0-win32-x64.zip'
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex')
const work = mkdtempSync(join(tmpdir(), 'shelf-build-'))
const pkg = JSON.parse(readFileSync('package.json'))
const name = 'Agent-Shelf-Desktop-v' + pkg.version + '-win-x64'
const root = join(work, name)
const app = join(root, 'resources/app')
const run = (exe, args, options = {}) => execFileSync(exe, args, { windowsHide: true, ...options })

function copyFolder(from, to) {
  mkdirSync(to, { recursive: true })
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name)
    const dest = join(to, entry.name)
    if (entry.isDirectory()) copyFolder(src, dest)
    else if (entry.isFile()) copyFileSync(src, dest)
    else throw Error('Unexpected entry ' + src)
  }
}

try {
  const zip = process.env.ELECTRON_ZIP || join(work, runtime)
  if (!process.env.ELECTRON_ZIP) {
    run('curl.exe', ['-fsSL', '--retry', '3', '-o', zip,
      'https://github.com/electron/electron/releases/download/v45.7.0/' + runtime])
  }
  assert.equal(digest(zip), '911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82')
  mkdirSync(app, { recursive: true })
  run('tar.exe', ['-xf', zip, '-C', root])
  renameSync(join(root, 'electron.exe'), join(root, 'Agent Shelf.exe'))
  rmSync(join(root, 'resources/default_app.asar'))
  writeFileSync(join(app, 'package.json'), JSON.stringify({
    name: 'agent-shelf-desktop', version: pkg.version, type: 'module', main: 'main.cjs'
  }))
  copyFileSync('desktop/main.cjs', join(app, 'main.cjs'))
  for (const file of ['dashboard.js', 'workspace.js', 'history.js', 'inventory.js', 'profiles.js', 'skills.js', 'sync.js', 'LICENSE']) {
    copyFileSync(file, join(app, file))
  }
  for (const dep of Object.keys(pkg.dependencies)) {
    copyFolder('node_modules/' + dep, join(app, 'node_modules', dep))
  }
  // Never bundle local projects or edits made while trying the demo.
  const seed = join(work, 'seed.tar')
  run('git', ['archive', '-o', seed, 'HEAD', 'examples/demo'])
  run('tar.exe', ['-xf', seed, '-C', app])
  mkdirSync(join(app, 'web'))
  for (const asset of ['index.html', 'style.css', 'app.js', 'locale.js']) {
    copyFileSync(join('web', asset), join(app, 'web', asset))
  }
  copyFileSync('desktop/START.txt', join(root, 'START.txt'))
  const archive = join(work, name + '.zip')
  run('tar.exe', ['-acf', archive, '-C', work, name])
  const check = join(work, '解压 test')
  mkdirSync(check)
  // Windows tar can corrupt a Unicode -C argument on English runners.
  run('tar.exe', ['-xf', archive], { cwd: check })
  const cwd = join(check, name)
  const marker = join(cwd, 'data/smoke.ok')
  const config = join(cwd, 'data/demo/.mcp.json')
  for (const attempt of [1, 2]) {
    run(join(cwd, 'Agent Shelf.exe'), ['--smoke-test'], { cwd, timeout: 45000, stdio: 'inherit' })
    assert.equal(readFileSync(marker, 'utf8'), attempt === 1 ? 'zh-CN en' : 'en zh-CN')
    rmSync(marker)
    // A harmless user edit must survive a restart.
    if (attempt === 1) writeFileSync(config, readFileSync(config, 'utf8') + '   ')
    else assert.ok(readFileSync(config, 'utf8').endsWith('   '))
  }
  // Corrupt only the disposable extracted copy, never the distributed ZIP.
  const shelf = join(cwd, 'data/shelf')
  const categoryFile = readdirSync(shelf).find(name => name.startsWith('categories-'))
  assert.ok(categoryFile)
  for (const name of ['preferences.json', categoryFile]) writeFileSync(join(shelf, name), '{')
  run(join(cwd, 'Agent Shelf.exe'), ['--smoke-test', '--expect-storage-warning'],
    { cwd, timeout: 45000, stdio: 'inherit' })
  assert.equal(readFileSync(marker, 'utf8'), 'storage warnings')
  for (const name of ['preferences.json', categoryFile]) assert.equal(readFileSync(join(shelf, name), 'utf8'), '{')
  mkdirSync('dist', { recursive: true })
  const out = resolve('dist', name + '.zip')
  copyFileSync(archive, out)
  writeFileSync(out + '.sha256', digest(out) + '  ' + name + '.zip\n')
  console.log('Packaged dashboard passed both languages:', out)
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5 })
}
