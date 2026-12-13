@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)" || goto :missing
node -e "require.resolve('smol-toml');require.resolve('jsonc-parser')" 2>nul
if errorlevel 1 (
  call npm ci --ignore-scripts
  if errorlevel 1 goto :failed
)
node cli.js dashboard --profiles --open --project examples/demo
if errorlevel 1 goto :failed
exit /b 0
:missing
echo Install Node.js 22 or newer with npm.
:failed
pause
exit /b 1
