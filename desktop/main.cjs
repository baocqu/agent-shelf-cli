const { app, BrowserWindow, dialog } = require('electron')
const { mkdirSync, existsSync, renameSync, mkdtempSync, cpSync } = require('node:fs')
const { join, dirname } = require('node:path')

const smoke = process.argv.includes('--smoke-test')
const data = join(dirname(process.execPath), 'data')
let server
let win

function fail(error) {
  if (smoke) console.error(error.message)
  else dialog.showErrorBox('Agent Shelf', '启动失败，请解压到可写目录。\nExtract the entire archive to a writable directory.')
  app.exit(1)
}

async function start() {
  mkdirSync(data, { recursive: true })
  app.setPath('userData', data)
  if (!app.requestSingleInstanceLock()) return app.exit(smoke ? 1 : 0)
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore()
    win?.focus()
  })
  await app.whenReady()
  const demo = join(data, 'demo')
  if (!existsSync(demo)) {
    const temp = mkdtempSync(join(data, 'seed-'))
    cpSync(join(__dirname, 'examples/demo'), temp, { recursive: true })
    renameSync(temp, demo)
  }
  const { dashboard } = await import('./dashboard.js')
  const session = await dashboard(demo, 'project', join(data, 'shelf'), true)
  server = session.server
  const url = new URL(session.url)
  win = new BrowserWindow({
    width: 1220, height: 820, show: false, backgroundColor: '#fafafa',
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: false }
  })
  win.removeMenu()
  const view = win.webContents
  view.setWindowOpenHandler(() => ({ action: 'deny' }))
  view.session.setPermissionRequestHandler((_sender, _permission, done) => done(false))
  view.on('will-navigate', (event, target) => {
    if (new URL(target).origin !== url.origin) event.preventDefault()
  })
  await win.loadURL(url.href)
  if (!smoke) return win.show()

  for (const language of ['zh-CN', 'en']) {
    if (language === 'en') {
      url.searchParams.set('lang', language)
      await win.loadURL(url.href)
    }
    const ok = await view.executeJavaScript(`(async () => {
      for (let i = 0; i < 100; i++) {
        if (document.documentElement.lang === '${language}' &&
            document.querySelector('#mcp')?.textContent === '3' &&
            document.querySelector('#skills')?.textContent === '1' &&
            typeof require === 'undefined') return true
        await new Promise(resolve => setTimeout(resolve, 50))
      }
      return false
    })()`)
    if (!ok) throw Error('Dashboard smoke test failed for ' + language)
  }
  require('node:fs').writeFileSync(join(data, 'smoke.ok'), 'zh-CN en')
  win.close()
}

app.on('window-all-closed', () => {
  server?.close()
  app.quit()
})
start().catch(fail)
