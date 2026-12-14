import { t, language, translateMarkup } from './locale.js'
const $ = id => document.getElementById(id)
translateMarkup()
const profile = new URL(location.href).searchParams.get('env') || 'default'
const key = location.hash.slice(1)
const clients = { codex: 'Codex', claude: 'Claude Code', cursor: 'Cursor' }
const pages = { all: t('工作空间总览'), MCP: t('MCP 服务'), Skill: t('Skills 管理'), history: t('历史与备份') }
const changes = { install: t('安装'), update: t('更新'), uninstall: t('卸载'), shared: t('已共享'), unchanged: t('无变化'),
  add: t('新增'), replace: t('替换'), restore: t('恢复'), 'remove created file': t('删除同步时新建的文件'),
  added: t('新增'), removed: t('移除'), changed: t('修改') }
let page = 'all'
let items = []
let categories = new Map()
let categoriesUnavailable = false
let updateInfo = { theme: 'system', auto: false }
const systemDark = matchMedia('(prefers-color-scheme: dark)')

function theme() {
  const { theme } = updateInfo
  document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && systemDark.matches))
}
systemDark.addEventListener('change', theme)

function showUpdates(info) {
  updateInfo = info
  theme()
  $('settings').disabled = !!info.preferencesUnavailable
  $('settings').textContent = info.available ? t('发现新版') + ' ' + info.latest : t('外观与更新')
}

function settings() {
  open(t('外观与更新'), t('保存'), async () => {
    await api('preferences', [appearance.value, automatic.value])
    showUpdates({ ...updateInfo, theme: appearance.value, auto: automatic.value === 'yes' })
    dialog.close()
    if (updateInfo.auto) checkOnStartup()
  })
  const appearance = field(t('主题'), { system: t('跟随系统'), light: t('浅色'), dark: t('深色') })
  appearance.value = updateInfo.theme
  const automatic = field(t('自动检查更新'), { no: t('关闭'), yes: t('每天首次打开时') })
  automatic.value = updateInfo.auto ? 'yes' : 'no'
  note(t('仅向 GitHub 查询正式版号，不会自动下载安装。'))
  const status = el('p')
  status.setAttribute('role', 'status')
  const describe = () => {
    const { latest, failed, available, version } = updateInfo
    status.textContent = 'v' + version + ' · ' + (failed ? t('检查失败，请稍后重试') :
      !latest ? t('尚未检查') : available ? t('发现新版') + ' ' + latest : t('暂无更高版本') + ' (' + latest + ')')
  }
  describe()
  const check = button(t('立即检查'), async () => {
    check.disabled = true
    status.textContent = t('检查中…')
    try {
      const info = await api('updates', ['manual'])
      if (info.preferencesUnavailable) {
        dialog.close()
        await refresh()
      } else {
        showUpdates(info)
        describe()
      }
    }
    catch { status.textContent = t('检查失败，请稍后重试') }
    finally { check.disabled = false }
  })
  const releases = el('a', t('查看发布页'))
  releases.href = 'https://github.com/baocqu/agent-shelf-cli/releases'
  releases.target = '_blank'
  releases.rel = 'noreferrer'
  $('fields').append(status, check, releases)
}

function classify(item) {
  open(t('设置分类') + ' · ' + item.name, t('保存'), async () => {
    const value = input.value.trim()
    if (value) await api('classify', [item.name, value])
    else await api('unclassify', [item.name])
    $('category').value = ''
    await finish(t('分类已更新'))
  })
  const input = field(t('分类名称（留空移除）'))
  input.required = false
  input.maxLength = 40
  input.value = categories.get(item.name) || ''
  input.setAttribute('list', 'existing')
  const list = el('datalist')
  list.id = 'existing'
  for (const value of new Set(categories.values())) if (value) list.append(new Option(value, value))
  $('fields').append(list)
}

const states = {
  disabled: '未启用', unsupported: '不支持检查', changed: '配置已变化，请重试', ok: '端点可达',
  auth: '需要认证或无权限', method: '收到响应，不支持 HEAD', redirect: '重定向未跟随',
  http: 'HTTP 错误', timeout: '连接超时', offline: '连接失败'
}

async function checkServer(item) {
  const targets = Object.entries(item.clients).filter(([, state]) => state === 'url')
  const entries = await Promise.all(targets.map(async ([name]) =>
    [name, await api('endpoint', [name, item.name])]))
  const ready = entries.filter(([, endpoint]) => endpoint.id)
  open(t('检查连接') + ' · ' + item.name, ready.length ? t('发送检查请求') : '', async () => {
    const [client, endpoint] = ready[Number(select.value)]
    select.disabled = true
    status.textContent = t('检查中…')
    try {
      const result = await api('probe', [client, item.name, endpoint.id])
      status.textContent = client + ' · ' + t(states[result.state]) + (result.status ? ' · HTTP ' + result.status : '')
    } finally { select.disabled = false }
  })
  if (ready.length) {
    note(t('仅对选中的可信端点发送一次 HEAD，不附带配置的请求头，不验证 MCP 功能。'))
  }
  const select = ready.length ? field(t('检查目标'), Object.fromEntries(ready.map(([client, info], i) =>
    [i, client + ' · ' + info.origin]))) : null
  for (const [client, value] of Object.entries(item.clients)) {
    if (value !== 'url') note(client + ' · ' + (value === 'command' ? t('不会启动本地命令') : t('未启用或未知')))
  }
  for (const [name, result] of entries) if (!result.id) note(name + ' · ' + t(states[result.state]))
  const status = el('p')
  status.setAttribute('role', 'status')
  $('fields').append(status)
  if (select) select.onchange = () => { status.textContent = '' }
}
let records = []
const dialog = document.querySelector('dialog')

async function api(command, args = [], apply, password) {
  const response = await fetch('/api', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shelf': key },
    body: JSON.stringify({ command, args, apply, password, profile })
  })
  const data = await response.json()
  if (!response.ok) throw Error(t(data.message || '请使用终端显示的完整链接重新打开面板。'))
  return data
}

function el(tag, text, cls) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (cls) node.className = cls
  return node
}
function button(text, action) {
  const b = el('button', text)
  b.type = 'button'
  b.onclick = action
  return b
}
function notice(text, bad = false) {
  $('status').hidden = !text
  $('status').className = bad ? 'bad' : ''
  $('status').textContent = text
}
function grid(headers, rows, cls) {
  const table = el('table', null, cls)
  const head = table.createTHead().insertRow()
  headers.forEach(h => head.append(el('th', h)))
  const body = table.createTBody()
  for (const row of rows) {
    const tr = body.insertRow()
    row.forEach((item, index) => {
      const cell = tr.insertCell()
      if (Array.isArray(item)) cell.append(...item)
      else cell.append(item)
      if (headers[index] in clientLabels) cell.dataset.label = headers[index]
    })
  }
  return table
}
const clientLabels = Object.fromEntries(Object.values(clients).map(c => [c, true]))
function state(value) {
  if (!value) return el('span', '—', 'dim')
  const labels = { url: 'HTTP', command: 'stdio', present: t('已安装'), disabled: t('已禁用'), duplicate: t('重复'), unknown: t('未知') }
  return el('span', labels[value] || value, 'badge ' + (['disabled', 'unknown', 'duplicate'].includes(value) ? 'warn' : ''))
}
function render() {
  const history = page === 'history'
  document.querySelectorAll('nav button').forEach(b => {
    if (b.dataset.page === page) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  })
  document.querySelector('h1').textContent = pages[page]
  $('label').textContent = history ? t('历史记录') : t('配置清单')
  $('install').hidden = history || page === 'MCP'
  $('search').hidden = history
  $('category').hidden = page !== 'Skill'
  $('note').textContent = history ? t('快照保留名称和文件摘要。加密备份另含配置原文。技能恢复副本单独保存在本机。')
    : t('— 表示未发现对应条目。状态来自配置文件，不代表服务正在运行。')
  if (history) {
    const rows = records.map(r => {
      const actions = []
      if (r.backedUp) actions.push(button(t('解包'), () => unpack(r.id)))
      if (r.sync) actions.push(button(t('回滚'), () => preview('rollback', [r.id])))
      return [new Date(r.created).toLocaleString(language), r.sync ? t('同步备份') : r.backedUp ? t('加密备份') : t('快照'), String(r.count), actions]
    })
    $('list').replaceChildren(rows.length ? grid([t('时间'), t('类型'), t('条目'), t('操作')], rows, 'history') : el('div', t('暂无历史记录，先保存一份快照。'), 'empty'))
    if (records.length > 1) $('list').prepend(button(t('比较两条记录'), compare))
    return
  }
  const filter = page === 'Skill' ? $('category').value : ''
  const query = $('search').value.trim().toLowerCase()
  const rows = items.filter(item => {
    const category = item.kind === 'Skill' && categories.get(item.name) || ''
    return (page === 'all' || page === item.kind) &&
      (!filter || (filter === '-' ? !category : category === filter.slice(1))) &&
      [item.name, category].some(value => value.toLowerCase().includes(query))
  }).map(item => {
    const mcp = item.kind === 'MCP'
    const actions = [button(mcp ? t('同步') : t('复制'), () => transfer(item))]
    if (mcp) actions.push(button(t('检查连接'), () => checkServer(item).catch(e => notice(e.message, true))))
    else {
      const edit = button(t('分类'), () => classify(item))
      edit.disabled = categoriesUnavailable
      actions.push(edit)
    }
    if (!mcp) actions.push(button(t('更新'), () => localSkill('update', item)), button(t('卸载'), () => localSkill('uninstall', item)))
    return [[el('span', item.kind, 'badge ' + (mcp ? '' : 'purple')), '  ' + item.name, !mcp && categories.get(item.name) ? el('span', categories.get(item.name), 'tag') : ''],
      ...Object.values(clients).map(client => state(item.clients[client])), actions]
  })
  $('list').replaceChildren(rows.length ? grid([t('名称'), ...Object.values(clients), t('操作')], rows)
    : el('div', items.length ? t('没有匹配的条目。') : t('当前范围暂无配置。可以安装本地 Skill 后刷新。'), 'empty'))
}
async function refresh(message = '') {
  $('refresh').disabled = true
  try {
    const [data, prefs] = await Promise.all([api('scan'), api('updates', ['cached'])])
    showUpdates(prefs)
    items = data.items
    categories = new Map(data.categories)
    categoriesUnavailable = data.categoriesUnavailable
    $('category').disabled = categoriesUnavailable
    const previous = $('category').value
    const labels = [...new Set(categories.values())].filter(Boolean).sort()
    $('category').replaceChildren(new Option(t('全部分类'), ''), new Option(t('未分类'), '-'),
      ...labels.map(label => new Option(label, '+' + label)))
    if (previous === '-' || labels.includes(previous.slice(1))) $('category').value = previous
    $('assistants').replaceChildren(...data.assistants.map(info => {
      const node = el('div')
      node.append(el('strong', info.name), el('span', info.executable ? t('找到程序') : t('未找到程序'),
        info.executable ? 'found' : ''), el('span', info.configured ? t('发现配置') : t('无配置')))
      return node
    }))
    $('export').disabled = false
    $('export').onclick = () => {
      const report = { scope: data.scope, items: data.items, issues: data.issues }
      const link = el('a')
      link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }))
      link.download = 'agent-shelf-' + data.scope + '.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      notice(t('已请求导出完整清单。报告包含服务与技能名称，分享前请检查。'))
    }
    $('scope').textContent = (data.scope === 'user' ? t('用户目录') : t('项目')) + '   /   ' + data.root
    $('scope').title = data.root
    $('mcp').textContent = items.filter(x => x.kind === 'MCP').length
    $('skills').textContent = items.filter(x => x.kind === 'Skill').length
    $('issues').replaceChildren(...data.issues.map(x => el('div', x.source + ' · ' + t(x.problem))))
    if (updateInfo.preferencesUnavailable) {
      $('issues').append(el('div', t('偏好文件无法读取，已暂停更新检查。请备份并修复 preferences.json，然后刷新。')))
    }
    if (categoriesUnavailable) {
      $('issues').append(el('div', t('分类暂不可用。请备份并修复当前环境的 categories 文件，然后刷新。')))
    }
    records = []
    try {
      records = await api('history')
      notice(message)
    } catch { notice(message + t(' 历史读取失败，请检查本地存储。'), true) }
    $('historyCount').textContent = records.length
    render()
  } catch (e) { notice(e.message, true) }
  finally { $('refresh').disabled = false }
}

function open(title, submit, action) {
  $('fields').replaceChildren()
  $('title').textContent = title
  $('error').textContent = ''
  $('submit').hidden = !submit
  $('submit').textContent = submit || ''
  $('cancel').textContent = submit ? t('取消') : t('关闭')
  $('form').onsubmit = async event => {
    event.preventDefault()
    if (!action || $('submit').disabled) return
    $('submit').disabled = true
    $('cancel').disabled = true
    $('error').textContent = ''
    try { await action() }
    catch (error) { $('error').textContent = error.message }
    finally {
      $('submit').disabled = false
      $('cancel').disabled = false
    }
  }
  if (!dialog.open) dialog.showModal()
}
function note(text) { $('fields').append(el('p', text)) }
function field(text, options, type = 'text') {
  const label = el('label', text)
  const input = el(options ? 'select' : 'input')
  if (options) {
    for (const [value, title] of Object.entries(options)) input.add(new Option(title, value))
  } else {
    input.type = type
    if (type === 'password') {
      input.minLength = 12
      input.autocomplete = 'new-password'
    }
  }
  input.required = true
  label.append(input)
  $('fields').append(label)
  return input
}
function phrase() { return field(t('备份口令（至少 12 个字符）'), null, 'password') }
async function finish(message) {
  dialog.close()
  await refresh(message)
}
function localSkill(action, item) {
  open(changes[action] + ' Skill', t('预览变更'), async () => {
    const input = path ? path.value : item.name
    if (item && path && input.replace(/[\\/]+$/, '').split(/[\\/]/).pop() !== item.name) throw Error(t('更新目录名称须与所选技能一致。'))
    await preview('skill', [action, client.value, input])
  })
  if (item) note(item.name)
  const choices = item ? available(item) : clients
  const client = field(t('目标助手'), choices)
  const path = action === 'uninstall' ? null : field(t('本地技能目录的绝对路径'))
  note(t('只选择可信目录。Cursor 可读取 Codex 的共享技能，更新或卸载共享目录请选择 Codex。'))
}
function available(item) {
  return Object.fromEntries(Object.entries(clients).filter(([, label]) => item.clients[label]))
}
function transfer(item) {
  const mcp = item.kind === 'MCP'
  open((mcp ? t('同步 MCP 服务') : t('复制 Skill')), t('预览变更'), () =>
    preview(mcp ? 'sync' : 'skill', [...(mcp ? [] : ['copy']), from.value, to.value, item.name]))
  note(item.name)
  const from = field(t('来源助手'), available(item))
  const to = field(t('目标助手'), clients)
  from.onchange = () => {
    for (const option of to.options) option.disabled = option.value === from.value
    to.value = [...to.options].find(o => !o.disabled).value
  }
  from.onchange()
}
async function preview(command, args) {
  if (command === 'rollback') {
    open(t('回滚同步'), t('预览回滚'), async () => {
      const result = await api(command, args, undefined, pass.value)
      confirmPlan(command, args, result)
    })
    note(t('同步备份 ') + args[0])
    const pass = phrase()
  } else confirmPlan(command, args, await api(command, args))
}
function confirmPlan(command, args, plan) {
  const skill = command === 'skill'
  open(t('变更预览 · ') + (changes[plan.change] || plan.change), plan.token ? t('确认应用') : '', async () => {
    const result = await api(command, args, plan.token, pass?.value)
    await finish(t('已应用变更 · ') + result.target + (result.backup ? t(' · 备份 ') + result.backup : ''))
  })
  if (command === 'sync') {
    note(plan.name + ' · ' + clients[args[0]] + ' → ' + clients[args[1]])
    note(t('来源文件 · ') + plan.source)
  } else note(args.join('  →  '))
  note(t('目标文件或目录 · ') + plan.target)
  if (command === 'sync') {
    const summary = {
      create: '将新建目标文件。',
      append: '将在已有文件中新增服务，保留其他条目。',
      replace: '将完整替换同名服务，保留其他条目。',
      none: '配置等效，不会写入文件。'
    }
    note(t(summary[plan.targetAction]))
    const rows = Object.entries(plan.fieldChanges).filter(([, keys]) => keys.length)
      .map(([kind, keys]) => [changes[kind], keys.join(', ')])
    if (rows.length) $('fields').append(grid([t('操作'), t('字段名')], rows, 'field-changes'))
  }
  if (plan.changes) note(t('新增 ') + plan.changes.added + t(' · 修改 ') + plan.changes.modified + t(' · 移除 ') + plan.changes.removed)
  for (const warning of plan.notices ?? []) note(warning.startsWith('The shared directory')
    ? t('共享目录中的变更也会影响 Cursor。') : t('Cursor 还能在另一个目录中看到同名技能。'))
  if (!plan.token) return
  if (skill) note(t('请检查技能内容。更新或卸载将替换或移除整个目录，旧版保留为明文恢复副本。'))
  else note(command === 'rollback' ? t('再次输入原口令以恢复同步前状态。') : t('请核对来源配置。应用前会自动加密备份，务必保存口令。'))
  const pass = skill ? null : phrase()
}
function save(backup) {
  open(backup ? t('创建加密备份') : t('保存快照'), backup ? t('创建备份') : t('保存'), async () => {
    if (backup && pass.value !== again.value) throw Error(t('两次口令不一致。'))
    const result = await api(backup ? 'backup' : 'snapshot', [], undefined, pass?.value)
    await finish(t('已保存 · ') + result.id)
  })
  note(t('清单名称和摘要以明文保存。') + (backup ? t('配置原文将加密，遗失口令无法解密。') : t('快照不包含可恢复的配置原文。')))
  const pass = backup ? phrase() : null
  const again = backup ? field(t('确认口令'), null, 'password') : null
}
function unpack(id) {
  open(t('解包加密备份'), t('解包到新目录'), async () => {
    const result = await api('unpack', [id, path.value], undefined, pass.value)
    await finish(t('已解包 ') + result.files.length + t(' 个文件，请妥善保管明文。'))
  })
  note(t('将写入明文。请选择仓库之外、尚不存在的私有目录。'))
  const path = field(t('新目录绝对路径'))
  const pass = phrase()
}
function compare() {
  open(t('比较历史记录'), t('查看差异'), async () => {
    if (a.value === b.value) throw Error(t('请选择两条不同的记录。'))
    const delta = await api('diff', [a.value, b.value])
    open(t('变更明细'), '')
    if (!delta.length) note(t('两条记录没有差异。'))
    else $('fields').append(grid([t('变化'), t('条目'), t('详情')], delta.map(d => [
      changes[d.change], d.kind + ' · ' + d.name, d.client ? d.client + ' ' + (d.from || '—') + ' → ' + (d.to || '—') : t('文件内容')
    ])))
  })
  const choices = Object.fromEntries(records.map(r => [r.id, new Date(r.created).toLocaleString(language) + ' · ' + r.id.slice(-6)]))
  const a = field(t('较早记录'), choices)
  const b = field(t('较新记录'), choices)
  a.selectedIndex = 1
}
document.querySelectorAll('[data-page]').forEach(b => b.onclick = () => {
  page = b.dataset.page
  $('search').value = ''
  render()
})
$('category').onchange = render
$('settings').onclick = settings
$('search').oninput = render
$('refresh').onclick = () => refresh()
$('backup').onclick = () => save(true)
$('snapshot').onclick = () => save(false)
$('install').onclick = () => localSkill('install')
$('cancel').onclick = () => dialog.close()
dialog.oncancel = e => { if ($('submit').disabled) e.preventDefault() }
dialog.onclose = () => { $('fields').replaceChildren(); $('form').onsubmit = null }

// Reloading clears dialogs, passwords, cached exports and previews for the old root.
function navigate(param, value) {
  const url = new URL(location.href)
  url.searchParams.set(param, value)
  if (url.href === location.href) location.reload()
  else location.replace(url)
}
$('language').textContent = language === 'en' ? '中文' : 'English'
$('language').onclick = () => navigate('lang', language === 'en' ? 'zh-CN' : 'en')
$('profile').onchange = () => navigate('env', $('profile').value)

function editProfile(entry, remove = false) {
  const action = remove ? 'remove' : entry ? 'rename' : 'add'
  const title = remove ? t('移除环境') : entry ? t('重命名环境') : t('添加项目环境')
  open(title, remove ? t('确认移除') : t('保存'), async () => {
    const args = remove ? [action, entry.id] : [action, entry?.id ?? path.value.trim(), name.value.trim()]
    const result = await api('profiles', args)
    navigate('env', remove && profile !== entry.id ? profile : result.id)
  })
  if (remove) {
    note(entry.name + ' · ' + entry.root)
    note(t('只移除登记，不会删除项目、配置或历史。'))
    return
  }
  const name = field(t('环境名称'))
  name.maxLength = 48
  name.value = entry?.name ?? ''
  const path = entry ? null : field(t('已有项目目录的绝对路径'))
  note(t('名称和路径会保存在本机。请使用唯一名称及不同的项目目录。'))
}
async function manage() {
  try {
    const entries = await api('profiles')
    open(t('管理环境'), t('添加项目环境'), () => editProfile())
    for (const entry of entries) {
      const row = el('div', null, 'profile-row')
      row.append(el('span', profileName(entry) + '\n' + entry.root))
      if (entry.name) row.append(button(t('重命名'), () => editProfile(entry)), button(t('移除'), () => editProfile(entry, true)))
      $('fields').append(row)
    }
  } catch (error) { notice(error.message, true) }
}
function profileName(entry) {
  return entry.name ?? (entry.scope === 'user' ? t('用户目录') : t('启动项目'))
}
async function checkOnStartup() {
  try {
    const info = await api('updates', ['startup'])
    if (info.preferencesUnavailable) return refresh()
    showUpdates({ ...updateInfo, latest: info.latest, available: info.available, failed: info.failed })
  } catch { notice(t('检查失败，请稍后重试'), true) }
}
async function init() {
  try {
    const entries = await api('profiles')
    if (entries.length) {
      for (const entry of entries) $('profile').add(new Option(profileName(entry), entry.id))
      $('profile').value = profile
      $('manage').onclick = manage
      $('profile').hidden = $('manage').hidden = false
      if (!$('profile').value) throw Error(t('环境已移除，请重新选择。'))
    }
    await refresh()
    if (updateInfo.auto) checkOnStartup()
  } catch (error) { notice(error.message, true) }
}
init()
