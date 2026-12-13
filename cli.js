#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { scan, display } from './inventory.js'

const usage = `agent-shelf [--project DIR | --user] [--json] [--check]
  Default: current project. --user scans your home directory instead.
  --check exits 1 on diagnostics. Missing optional sources are normal.
  Reports include names. Review before sharing.`

try {
  const { values } = parseArgs({ options: {
    project: { type: 'string' }, user: { type: 'boolean' },
    json: { type: 'boolean' }, check: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' }
  } })
  if (values.help) {
    console.log(usage)
  } else {
    if (values.project === '' || (values.user && values.project !== undefined)) throw Error()
    const report = scan(values.user ? homedir() : resolve(values.project ?? '.'), values.user ? 'user' : 'project')
    console.log(values.json ? JSON.stringify(report, null, 2) : display(report))
    if (values.check && report.issues.length) process.exitCode = 1
  }
} catch {
  console.error('Check arguments and directory access.\n' + usage)
  process.exitCode = 2
}
