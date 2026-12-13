#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { scan, display } from './inventory.js'
import { history } from './history.js'
import { sync, rollback, SyncError } from './sync.js'
import { skill, SkillError } from './skills.js'
import { readFileSync } from 'node:fs'

const usage = `agent-shelf [command] [--project DIR | --user] [--json]
  scan [--check]       Show the inventory (default)
  dashboard            Start a local browser dashboard (Ctrl+C to stop)
  --open               Open the dashboard in your default browser
  --profiles           Enable switching between registered projects and your home
  snapshot             Save inventory and configuration hashes
  backup               Save snapshot plus encrypted configs (passphrase on stdin)
  history              List saved IDs, newest first
  diff OLD NEW         Compare two saved IDs
  unpack ID NEW_DIR    Decrypt into a new directory (passphrase on stdin)
  sync FROM TO NAME    Preview one MCP server (codex, claude, cursor)
  rollback ID          Preview undoing a sync (passphrase on stdin)
  skill install CLIENT DIR     Install a local skill folder
  skill update CLIENT DIR      Replace a matching skill folder
  skill uninstall CLIENT NAME  Remove a native skill folder
  skill copy FROM TO NAME      Install or update from another client
  --apply TOKEN        Confirm a preview (only MCP writes need a piped passphrase)
  Default: current project. --user scans your home directory instead.
  --check exits 1 on diagnostics. Missing optional sources are normal.
  Reports include names. Review before sharing.`

function password() {
  if (process.stdin.isTTY) throw Error('Use piped input.')
  return readFileSync(0, 'utf8').replace(/\r?\n$/, '')
}

function format(command, result) {
  if (command === 'skill') {
    const { added, modified, removed } = result.changes
    return [
      (result.applied ? 'Applied' : 'Preview') + ' (' + result.scope + '): ' + result.change + ' ' + result.target,
      'Entries: +' + added + ' ~' + modified + ' -' + removed,
      ...result.notices,
      !result.applied && ['update', 'uninstall'].includes(result.change) &&
        'The entire folder will be replaced or removed. A plaintext recovery copy will be kept.',
      result.backup && 'Recovery copy: ' + JSON.stringify(result.backup),
      result.token && 'Review all skill files locally, then repeat with --apply ' + result.token
    ].filter(Boolean).join('\n')
  }
  if (command === 'sync' || command === 'rollback') {
    return [
      (result.applied ? 'Applied' : 'Preview') + ': ' + result.change + ' ' + (result.name ?? ''),
      [result.source, result.target].filter(Boolean).join(' -> '),
      result.targetAction && ({
        create: 'Create the destination file.',
        append: 'Add a server to the existing file.',
        replace: 'Replace the entire matching server entry.',
        none: 'No write needed.'
      })[result.targetAction],
      ...Object.entries(result.fieldChanges ?? {}).filter(([, keys]) => keys.length)
        .map(([kind, keys]) => kind[0].toUpperCase() + kind.slice(1) + ' fields: ' + keys.join(', ')),
      result.backup && 'Backup: ' + result.backup,
      result.token && 'Review the source locally, then repeat with --apply ' + result.token + ' and a piped passphrase.'
    ].filter(Boolean).join('\n')
  }
  if (command === 'history') return result.map(row =>
    [row.id, row.created, row.sync ? 'sync backup' : row.backedUp ? 'backup' : 'snapshot', row.count + ' entries'].join('  ')
  ).join('\n') || 'No history.'
  if (command === 'diff') return result.map(row =>
    [row.change, row.kind, row.name, row.client, row.client && ((row.from ?? '-') + ' -> ' + (row.to ?? '-'))]
      .filter(Boolean).join('  ').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '?')
  ).join('\n') || 'No changes.'
  if (command === 'unpack') return 'Extracted ' + result.files.length + ' configuration files.'
  return 'Saved ' + command + ' ' + result.id
}

let message = 'Check arguments and directory access.\n' + usage
try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    project: { type: 'string' }, user: { type: 'boolean' },
    open: { type: 'boolean' }, profiles: { type: 'boolean' },
    apply: { type: 'string' },
    json: { type: 'boolean' }, check: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' }
  } })
  if (values.help) {
    console.log(usage)
  } else {
    if (values.project === '' || (values.user && values.project !== undefined)) throw Error()
    const [command = 'scan', ...args] = positionals
    if (command !== 'dashboard' && (values.open || values.profiles)) throw Error()
    const lengths = { dashboard: 0, scan: 0, history: 0, snapshot: 0, backup: 0, diff: 2, unpack: 2, sync: 3, rollback: 1 }
    if (values.apply !== undefined && !['sync', 'rollback', 'skill'].includes(command)) throw Error()
    if ((command !== 'skill' && lengths[command] !== args.length) || (values.check && command !== 'scan')) throw Error()
    const root = values.user ? homedir() : resolve(values.project ?? '.')
    const scope = values.user ? 'user' : 'project'
    if (command === 'dashboard') {
      const { dashboard } = await import('./dashboard.js')
      const { url } = await dashboard(root, scope, process.env.AGENT_SHELF_HOME || undefined, values.profiles)
      console.log(values.json ? JSON.stringify({ url }) : 'Open privately in your browser (Ctrl+C to stop):\n' + url)
      if (values.open) (await import('./launcher.js')).openBrowser(url)
    } else if (command === 'scan') {
      const report = scan(root, scope)
      console.log(values.json ? JSON.stringify(report, null, 2) : display(report))
      if (values.check && report.issues.length) process.exitCode = 1
    } else {
      const store = history(root, scope, process.env.AGENT_SHELF_HOME || undefined)
      let result
      switch (command) {
        case 'skill':
          message = 'Skill operation failed. Check directory access, linked paths and private backup storage.'
          result = skill(root, scope, args, values.apply, process.env.AGENT_SHELF_HOME || undefined)
          break
        case 'sync':
          message = 'Sync failed. Check scan diagnostics, passphrase, file formats and storage.'
          result = sync(root, scope, store, args, values.apply, password)
          break
        case 'rollback':
          message = 'Rollback failed. Check sync backup ID, file access and piped passphrase.'
          result = rollback(root, store, args[0], values.apply, password)
          break
        case 'history': result = store.list(); break
        case 'diff': result = store.diff(...args); break
        case 'snapshot':
        case 'backup':
          message = 'Cannot save. Check scan diagnostics and storage. Backup needs configs and a piped passphrase (12+ characters).'
          result = command === 'backup' ? store.save(password()) : store.save()
          break
        case 'unpack':
          message = 'Cannot unpack. Check backup ID, passphrase and new destination.'
          result = store.unpack(args[0], args[1], password())
      }
      console.log(values.json ? JSON.stringify(result, null, 2) : format(command, result))
    }
  }
} catch (error) {
  console.error(error instanceof SyncError || error instanceof SkillError ? error.message : message)
  process.exitCode = 2
}
