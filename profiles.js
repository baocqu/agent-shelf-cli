import { randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'

const info = path => lstatSync(path, { throwIfNoEntry: false })
const validName = name => typeof name === 'string' && name.trim() === name &&
  name.length > 0 && name.length <= 48 && !/[\p{Cc}\p{Cf}]/u.test(name)

export function profiles(root, scope, home = join(homedir(), '.agent-shelf')) {
  const directory = join(home, 'profiles')
  const initial = { id: 'default', root: realpathSync(root), scope }
  const pathFor = id => join(directory, id + '.json')
  function list() {
    const entries = [initial]
    if (scope !== 'user') entries.push({ id: 'user', root: homedir(), scope: 'user' })
    for (const path of [home, directory]) {
      const stat = info(path)
      if (!stat) return entries
      if (!stat.isDirectory()) throw Error()
    }
    for (const file of readdirSync(directory).sort()) {
      if (!/^[a-f0-9-]{36}\.json$/.test(file)) continue
      const path = join(directory, file)
      const stat = lstatSync(path)
      if (!stat.isFile() || stat.size > 32768) throw Error()
      const { name, root } = JSON.parse(readFileSync(path, 'utf8'))
      if (!validName(name) || typeof root !== 'string' || !isAbsolute(root)) throw Error()
      entries.push({ id: file.slice(0, -5), scope: 'project', name, root })
    }
    return entries
  }

  function select(id) {
    const entry = list().find(item => item.id === id)
    if (!entry || !lstatSync(entry.root).isDirectory() || realpathSync(entry.root) !== entry.root) throw Error()
    return entry
  }

  function manage(args) {
    const entries = list()
    if (!args.length) return entries
    const [action, value, label] = args
    const old = entries.find(item => item.id === value && item.name)
    if (action === 'remove' && old && args.length === 2) {
      unlinkSync(pathFor(old.id))
      return { id: 'default' }
    }
    if (args.length !== 3 || !validName(label) ||
        entries.some(e => e !== old && e.name?.toLowerCase() === label.toLowerCase())) throw Error()
    let entry
    if (action === 'add' && isAbsolute(value) && lstatSync(value).isDirectory()) {
      const path = realpathSync(value)
      if (entries.some(e => e.root === path)) throw Error()
      entry = { id: randomUUID(), root: path, name: label }
    } else if (action === 'rename' && old) entry = { ...old, name: label }
    else throw Error()
    for (const path of [home, directory]) {
      if (!info(path)) mkdirSync(path, { mode: 0o700 })
      if (!lstatSync(path).isDirectory()) throw Error()
    }
    const temp = join(directory, randomUUID() + '.tmp')
    writeFileSync(temp, JSON.stringify({ root: entry.root, name: entry.name }), { flag: 'wx', mode: 0o600 })
    renameSync(temp, pathFor(entry.id))
    return { id: entry.id }
  }
  return { select, manage }
}
