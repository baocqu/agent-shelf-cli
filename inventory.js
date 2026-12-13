import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'smol-toml'

export const clients = ['Codex', 'Claude Code', 'Cursor']
const object = x => !!x && typeof x === 'object' && !Array.isArray(x)
const limit = 4 * 1024 * 1024

// Only follow the explicitly chosen root. Never traverse linked descendants.
export function inspect(root, relative) {
  let path = root
  let stat
  for (const part of relative.split('/')) {
    path = join(path, part)
    stat = lstatSync(path, { throwIfNoEntry: false })
    if (!stat) return null
    if (stat.isSymbolicLink()) throw Error('link')
  }
  return stat
}

export function sources(scope) {
  return ['.codex/config.toml', scope === 'user' ? '.claude.json' : '.mcp.json', '.cursor/mcp.json']
}

export function scan(root, scope = 'project', capture = null, visitServer = null) {
  if (!lstatSync(root).isDirectory()) throw Error('invalid root')
  const rows = new Map()
  const issues = []
  function add(kind, name, owners, state) {
    const key = kind + ':' + name
    if (!rows.has(key)) rows.set(key, { kind, name, clients: {} })
    const entry = rows.get(key)
    for (const owner of owners) {
      if (entry.clients[owner]) {
        issues.push({ source: owner, problem: 'duplicate ' + kind + ' name' })
        entry.clients[owner] = 'duplicate'
      } else entry.clients[owner] = state
    }
  }

  const files = sources(scope)
  files.forEach((source, i) => {
    try {
      const stat = inspect(root, source)
      if (!stat) return
      if (!stat.isFile() || stat.size > limit) throw Error()
      const bytes = readFileSync(join(root, source))
      if (capture) capture[source] = bytes
      const raw = bytes.toString('utf8').replace(/^\uFEFF/, '')
      const config = i === 0 ? parse(raw) : JSON.parse(raw)
      if (!object(config)) throw Error()
      const servers = config[i === 0 ? 'mcp_servers' : 'mcpServers']
      if (servers === undefined) return
      if (!object(servers)) throw Error()
      for (const [name, server] of Object.entries(servers)) {
        if (!object(server) || !name.trim()) {
          issues.push({ source, problem: 'invalid server entry' })
          continue
        }
        const mode = ['command', 'url'].find(k => typeof server[k] === 'string' && server[k].trim())
        const state = i === 0 && server.enabled === false ? 'disabled' : mode || 'unknown'
        add('MCP', name, [clients[i]], state)
        visitServer?.(clients[i], name, state, server)
        if (state === 'unknown') issues.push({ source, problem: 'unrecognized server transport' })
      }
    } catch {
      issues.push({ source, problem: 'unreadable, linked, oversized or invalid config' })
    }
  })

  for (const [source, owners] of [
    ['.agents/skills', ['Codex', 'Cursor']],
    ['.claude/skills', ['Claude Code']],
    ['.cursor/skills', ['Cursor']]
  ]) {
    try {
      if (!inspect(root, source)) continue
      for (const dir of readdirSync(join(root, source), { withFileTypes: true })) {
        if (dir.isSymbolicLink()) {
          issues.push({ source, problem: 'linked skill skipped' })
          continue
        }
        if (!dir.isDirectory()) continue
        try {
          const file = inspect(root, source + '/' + dir.name + '/SKILL.md')
          if (file?.isFile()) add('Skill', dir.name, owners, 'present')
          else issues.push({ source, problem: 'missing SKILL.md' })
        } catch {
          issues.push({ source, problem: 'unreadable or linked skill' })
        }
      }
    } catch {
      issues.push({ source, problem: 'unreadable or linked skills directory' })
    }
  }
  const items = [...rows.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name))
  return { scope, items, issues }
}

export function display(report) {
  const lines = ['Agent Shelf | ' + report.scope, '']
  const table = [['Type', 'Name', ...clients]]
  for (const item of report.items) {
    const name = item.name.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '?')
    table.push([item.kind, name, ...clients.map(client => item.clients[client] || '-')])
  }
  const widths = table[0].map((_, i) => Math.max(...table.map(row => row[i].length)))
  for (const row of table) lines.push(row.map((cell, i) => cell.padEnd(widths[i])).join('  ').trimEnd())
  lines.push('', report.items.length + ' entries, ' + report.issues.length + ' issues')
  for (const issue of report.issues) lines.push('! ' + issue.source + ' — ' + issue.problem)
  return lines.join('\n')
}
