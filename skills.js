import { createHash } from 'node:crypto'
import {
  chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, renameSync, rmSync, writeFileSync
} from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { homedir } from 'node:os'
import { inspect } from './inventory.js'

const dirs = { codex: '.agents/skills', claude: '.claude/skills', cursor: '.cursor/skills' }
const hash = value => createHash('sha256').update(value).digest('hex')
const stat = path => lstatSync(path, { throwIfNoEntry: false })

export class SkillError extends Error {}
function check(ok, message) {
  if (!ok) throw new SkillError(message)
}

// Capture exactly the bytes used for the preview. Never execute skill files.
function capture(dir) {
  check(stat(dir)?.isDirectory(), 'Expected a local skill directory.')
  const files = new Map()
  let size = 0
  function visit(path, prefix, depth) {
    check(depth <= 16, 'Skill nesting exceeds 16 levels.')
    for (const name of readdirSync(path).sort()) {
      check(files.size < 512, 'Skill exceeds 512 entries.')
      check(!/[\p{Cc}\p{Cf}\\:]/u.test(name) && !/^(\.git|\.env(?:\..*)?|node_modules)$/i.test(name),
        'Remove private, dependency or unsupported paths from the skill.')
      const file = join(path, name)
      const info = lstatSync(file)
      const key = prefix + name
      if (info.isDirectory()) {
        files.set(key, { mode: 'dir' })
        visit(file, key + '/', depth + 1)
      } else {
        check(info.isFile() && info.nlink === 1, 'Linked or special entries are not supported.')
        size += info.size
        check(size <= 16 * 1024 * 1024, 'Skill exceeds 16 MiB.')
        const bytes = readFileSync(file)
        files.set(key, { bytes, mode: info.mode & 0o111 ? 'exec' : 'file', digest: hash(bytes) })
      }
    }
  }
  visit(dir, '', 0)
  check(files.get('SKILL.md')?.bytes?.toString('utf8').trim(), 'A nonempty SKILL.md is required.')
  const digest = hash(JSON.stringify([...files].map(([key, f]) => [key, f.mode, f.digest])))
  return { files, digest }
}

function materialize(dir, tree) {
  mkdirSync(dir, { mode: 0o700 })
  for (const [key, file] of tree.files) {
    const path = join(dir, key)
    if (file.mode === 'dir') mkdirSync(path, { mode: 0o700 })
    else {
      writeFileSync(path, file.bytes, { mode: 0o600, flag: 'wx' })
      if (file.mode === 'exec') chmodSync(path, 0o700)
    }
  }
  check(capture(dir).digest === tree.digest, 'Staged skill verification failed.')
}

function within(parent, child) {
  const path = relative(parent, child)
  return !isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep)
}

function commit(root, target, prior, next, store) {
  const dest = join(root, target)
  let backup
  if (prior) {
    check(!within(dest, resolve(store)), 'Use a backup location outside the skill.')
    if (!stat(store)) mkdirSync(store, { mode: 0o700 })
    check(stat(store).isDirectory() && !within(dest, realpathSync(store)), 'Invalid backup location.')
    const archive = mkdtempSync(join(store, 'skill-backup-'))
    backup = join(archive, basename(dest))
    materialize(backup, prior)
  }
  inspect(root, target)
  mkdirSync(dirname(dest), { recursive: true, mode: 0o700 })
  const stage = mkdtempSync(join(dirname(dest), '.shelf-'))
  const old = join(stage, 'old')
  const fresh = join(stage, 'new')
  try {
    if (next) materialize(fresh, next)
    check(Boolean(inspect(root, target)) === Boolean(prior), 'Target changed. Preview again.')
    if (prior) renameSync(dest, old)
    try {
      if (prior) check(capture(old).digest === prior.digest, 'Target changed. Preview again.')
      if (next) renameSync(fresh, dest)
    } catch (error) {
      if (prior && !stat(dest)) renameSync(old, dest)
      throw error
    }
    // The old tree has been verified against the private recovery copy.
    if (prior) rmSync(old, { recursive: true })
  } finally {
    // Preserve the original on disk if restoration itself was interrupted.
    if (!stat(old)) rmSync(stage, { recursive: true, force: true })
  }
  return backup
}

export function skill(root, scope, args, apply, store = join(homedir(), '.agent-shelf')) {
  const [action, first, second, third] = args
  const copy = action === 'copy'
  const remove = action === 'uninstall'
  const client = copy ? second : first
  check(['install', 'update', 'uninstall', 'copy'].includes(action) &&
    args.length === (copy ? 4 : 3) && Object.hasOwn(dirs, client) &&
    (!copy || (Object.hasOwn(dirs, first) && first !== client)), 'Check skill arguments and client names.')
  const name = copy ? third : remove ? second : basename(resolve(second))
  check(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name) &&
    !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name), 'Invalid skill folder name.')
  const target = dirs[client] + '/' + name
  const shared = dirs.codex + '/' + name
  const present = inspect(root, target)
  const prior = present ? capture(join(root, target)) : null
  check(action !== 'install' || !prior, 'Already installed. Use update explicitly.')
  if (remove || action === 'update') check(prior, 'No native installation for this client.')
  let source
  if (copy) {
    let path = dirs[first] + '/' + name
    if (!inspect(root, path) && first === 'cursor') path = shared
    check(inspect(root, path), 'Source skill not found.')
    source = join(root, path)
  } else if (!remove) source = resolve(second)

  const next = source ? capture(source) : null
  const same = prior && next && prior.digest === next.digest
  let change = remove ? 'uninstall' : same ? 'unchanged' : prior ? 'update' : 'install'
  if (client === 'cursor' && !prior && inspect(root, shared)) {
    check(capture(join(root, shared)).digest === next.digest, 'Cursor already sees a different shared skill.')
    change = 'shared'
  }
  const notices = []
  if (client === 'codex') notices.push('The shared directory also affects Cursor.')
  if (client !== 'claude' && inspect(root, client === 'codex' ? dirs.cursor + '/' + name : shared)) {
    notices.push('Cursor can see another location with this name.')
  }
  const before = prior?.files ?? new Map()
  const after = next?.files ?? new Map()
  const changes = { added: 0, modified: 0, removed: 0 }
  if (change !== 'shared') {
    for (const key of new Set([...before.keys(), ...after.keys()])) {
      if (!before.has(key)) changes.added++
      else if (!after.has(key)) changes.removed++
      else if (before.get(key).digest !== after.get(key).digest || before.get(key).mode !== after.get(key).mode) changes.modified++
    }
  }
  const plan = { scope, action, name, target, change, changes, notices, applied: false }
  if (same || change === 'shared') return plan
  if (source) {
    const dest = join(realpathSync(root), target)
    check(!within(realpathSync(source), dest) && !within(dest, realpathSync(source)), 'Overlapping skill paths.')
  }
  const token = hash(JSON.stringify([
    realpathSync(root), plan, source, prior?.digest, next?.digest, prior && resolve(store)
  ])).slice(0, 20)
  if (apply === undefined) return { ...plan, token }
  check(token === apply, 'Stale preview. Check source and target and preview again.')
  const backup = commit(root, target, prior, next, store)
  return { ...plan, applied: true, backup }
}
