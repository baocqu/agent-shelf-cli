const { app, BrowserWindow, dialog, Menu, shell } = require('electron')
const { mkdirSync, existsSync, renameSync, mkdtempSync, cpSync, readFileSync, writeFileSync } = require('node:fs')
const { join, dirname } = require('node:path')

const smoke = process.argv.includes('--smoke-test')
const data = join(dirname(process.execPath), 'data')
const preference = join(data, 'language.txt')

function installMenu(english) {
  const label = (zh, en) => english ? en : zh
  win.setMenu(Menu.buildFromTemplate([{
    label: 'Agent Shelf',
    submenu: [
      { label: label('打开数据目录', 'Open data folder'), accelerator: 'Ctrl+Shift+D',
        click: async () => {
          const error = await shell.openPath(data)
          if (error) dialog.showErrorBox('Agent Shelf', error)
        } },
      { type: 'separator' },
      { role: 'reload', label: label('刷新', 'Reload') },
      { role: 'zoomIn', label: label('放大', 'Zoom in') },
      { role: 'zoomOut', label: label('缩小', 'Zoom out') },
      { role: 'resetZoom', label: label('恢复默认缩放', 'Reset zoom') },
      { type: 'separator' },
      { role: 'quit', label: label('退出', 'Quit') }
    ]
  }]))
}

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
  // Only restore the language. Always start in the demo with a fresh session.
  const initial = existsSync(preference) && readFileSync(preference, 'utf8') === 'en' ? 'en' : 'zh-CN'
  url.searchParams.set('lang', initial)
  const view = win.webContents
  view.setWindowOpenHandler(({ url }) => {
    if (url === 'https://github.com/baocqu/agent-shelf-cli/releases') shell.openExternal(url).catch(() => {})
    return { action: 'deny' }
  })
  view.session.setPermissionRequestHandler((_sender, _permission, done) => done(false))
  view.on('will-navigate', (event, target) => {
    if (new URL(target).origin !== url.origin) event.preventDefault()
  })
  view.on('did-finish-load', () => {
    const current = new URL(view.getURL())
    if (current.origin !== url.origin) return
    const english = current.searchParams.get('lang') === 'en'
    installMenu(english)
    try {
      writeFileSync(preference, english ? 'en' : 'zh-CN')
    } catch {
      if (smoke) return app.exit(1)
      dialog.showErrorBox('Agent Shelf', '无法保存语言设置。 Unable to save language preference.')
    }
  })
  await win.loadURL(url.href)
  if (!smoke) return win.show()

  const next = initial === 'en' ? 'zh-CN' : 'en'
  for (const language of [initial, next]) {
    if (language === next) {
      url.searchParams.set('lang', next)
      await win.loadURL(url.href)
    }
    const ok = await view.executeJavaScript(`(async () => {
      for (let i = 0; i < 100; i++) {
        if (document.documentElement.lang === '${language}' &&
            document.querySelector('#mcp')?.textContent === '3' &&
            document.querySelector('#skills')?.textContent === '1' &&
            document.querySelectorAll('#list tbody tr').length === 4 &&
            document.querySelector('.foot span')?.textContent === 'v${app.getVersion()}' &&
            typeof require === 'undefined') return true
        await new Promise(resolve => setTimeout(resolve, 50))
      }
      return false
    })()`)
    if (!ok) throw Error('Dashboard smoke test failed for ' + language)
    if (process.argv.includes('--expect-storage-warning')) {
      const warned = await view.executeJavaScript(`
        document.querySelector('#settings').disabled &&
        document.querySelector('#category').disabled &&
        document.querySelectorAll('#issues > div').length === 2 &&
        document.querySelector('#issues').textContent.includes('preferences.json') &&
        document.querySelector('#issues').textContent.includes('categories') &&
        document.querySelector('#issues').textContent.includes('${language}' === 'en' ? 'Update checks paused' : '已暂停更新检查')
      `)
      if (!warned) throw Error('Storage warning check failed for ' + language)
    }
  }
  if (process.argv.includes('--expect-storage-warning')) {
    writeFileSync(join(data, 'smoke.ok'), 'storage warnings')
    return win.close()
  }
  await view.executeJavaScript(`(async () => {
    const find = selector => document.querySelector(selector)
    async function wait(test) {
      for (let i = 0; i < 100; i++) {
        if (test()) return
        await new Promise(resolve => setTimeout(resolve, 50))
      }
      throw Error('Desktop interaction timed out: ' + test)
    }
    if (document.querySelectorAll('#assistants strong').length !== 3) throw Error('Missing assistants')
    if ('${initial}' === 'en' && (!find('html.dark') || find('.tag')?.textContent !== 'QA')) {
      throw Error('Preferences or category lost on restart')
    }
    find('#settings').click()
    find('#fields select').value = 'dark'
    find('#submit').click()
    await wait(() => find('html.dark') && !find('dialog[open]'))
    find('nav [data-page=Skill]').click()
    find('#list tbody button:nth-of-type(2)').click()
    find('#fields input').value = 'QA'
    find('#submit').click()
    await wait(() => !find('dialog[open]') && find('.tag')?.textContent === 'QA')
    find('#category').value = '+QA'
    find('#category').dispatchEvent(new Event('change'))
    find('#search').value = 'qa'
    find('#search').dispatchEvent(new Event('input'))
    if (!find('#list tbody')) throw Error('Category search failed')
    find('nav [data-page=MCP]').click()
    const docs = [...document.querySelectorAll('#list tbody tr')].find(row => row.textContent.includes('docs'))
    docs.querySelector('button:nth-of-type(2)').click()
    await wait(() => find('#fields select')?.textContent.includes('docs.example.org'))
    find('#cancel').click()
    await wait(() => !find('#fields select'))
    const sample = [...document.querySelectorAll('#list tbody tr')].find(row => row.textContent.includes('preview'))
    sample.querySelector('button').click()
    find('#submit').click()
    await wait(() => find('.field-changes td:last-child')?.textContent === 'command')
    const text = find('#fields').textContent
    if (!text.includes('.cursor/mcp.json') || !text.includes('.codex/config.toml') || text.includes('demo-only')) {
      throw Error('Unexpected sync preview')
    }
    find('#cancel').click()
  })()`)
  writeFileSync(join(data, 'smoke.ok'), initial + ' ' + next)
  win.close()
}

app.on('window-all-closed', () => {
  server?.close()
  app.quit()
})
start().catch(fail)
