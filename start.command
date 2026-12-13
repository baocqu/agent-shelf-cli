#!/bin/sh
set -eu
cd "$(dirname "$0")"
node -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)" || {
  echo "Install Node.js 22 or newer with npm." >&2
  exit 1
}
node -e "require.resolve('smol-toml');require.resolve('jsonc-parser')" 2>/dev/null || npm ci --ignore-scripts
exec node cli.js dashboard --profiles --open --project examples/demo
