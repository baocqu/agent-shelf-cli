const $ = id => document.getElementById(id)
const key = location.hash.slice(1)
const clients = { codex: 'Codex', claude: 'Claude Code', cursor: 'Cursor' }
const pages = { all: '工作空间总览', MCP: 'MCP 服务', Skill: 'Skills 管理', history: '历史与备份' }
const changes = { install: '安装', update: '更新', uninstall: '卸载', shared: '已共享', unchanged: '无变化',
  add: '新增', replace: '替换', restore: '恢复', 'remove created file': '删除同步时新建的文件',
  added: '新增', removed: '移除', changed: '修改' }
let page = 'all'
let items = []
let records = []
const dialog = document.querySelector('dialog')

async function api(command, args = [], apply, password) {
  const response = await fetch('/api', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shelf': key },
    body: JSON.stringify({ command, args, apply, password })
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.message || '请使用终端显示的完整链接重新打开面板。')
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
  const labels = { url: 'HTTP', command: 'stdio', present: '已安装', disabled: '已禁用', duplicate: '重复', unknown: '未知' }
  return el('span', labels[value] || value, 'badge ' + (['disabled', 'unknown', 'duplicate'].includes(value) ? 'warn' : ''))
}
function render() {
  const history = page === 'history'
  document.querySelectorAll('nav button').forEach(b => {
    if (b.dataset.page === page) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  })
  document.querySelector('h1').textContent = pages[page]
  $('label').textContent = history ? '历史记录' : '配置清单'
  $('install').hidden = history || page === 'MCP'
  $('search').hidden = history
  $('note').textContent = history ? '快照保留名称和文件摘要。加密备份另含配置原文。技能恢复副本单独保存在本机。'
    : '— 表示未发现对应条目。状态来自配置文件，不代表服务正在运行。'
  if (history) {
    const rows = records.map(r => {
      const actions = []
      if (r.backedUp) actions.push(button('解包', () => unpack(r.id)))
      if (r.sync) actions.push(button('回滚', () => preview('rollback', [r.id])))
      return [new Date(r.created).toLocaleString('zh-CN'), r.sync ? '同步备份' : r.backedUp ? '加密备份' : '快照', String(r.count), actions]
    })
    $('list').replaceChildren(rows.length ? grid(['时间', '类型', '条目', '操作'], rows, 'history') : el('div', '暂无历史记录，先保存一份快照。', 'empty'))
    if (records.length > 1) $('list').prepend(button('比较两条记录', compare))
    return
  }
  const rows = items.filter(item => (page === 'all' || page === item.kind) &&
    item.name.toLowerCase().includes($('search').value.trim().toLowerCase())).map(item => {
    const mcp = item.kind === 'MCP'
    const actions = [button(mcp ? '同步' : '复制', () => transfer(item))]
    if (!mcp) actions.push(button('更新', () => localSkill('update', item)), button('卸载', () => localSkill('uninstall', item)))
    return [[el('span', item.kind, 'badge ' + (mcp ? '' : 'purple')), '  ' + item.name],
      ...Object.values(clients).map(client => state(item.clients[client])), actions]
  })
  $('list').replaceChildren(rows.length ? grid(['名称', ...Object.values(clients), '操作'], rows)
    : el('div', items.length ? '没有匹配的条目。' : '当前范围暂无配置。可以安装本地 Skill 后刷新。', 'empty'))
}
async function refresh(message = '') {
  $('refresh').disabled = true
  try {
    const data = await api('scan')
    items = data.items
    $('export').disabled = false
    $('export').onclick = () => {
      const report = { scope: data.scope, items: data.items, issues: data.issues }
      const link = el('a')
      link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }))
      link.download = 'agent-shelf-' + data.scope + '.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      notice('已请求导出完整清单。报告包含服务与技能名称，分享前请检查。')
    }
    $('scope').textContent = (data.scope === 'user' ? '用户目录' : '项目') + '   /   ' + data.root
    $('scope').title = data.root
    $('mcp').textContent = items.filter(x => x.kind === 'MCP').length
    $('skills').textContent = items.filter(x => x.kind === 'Skill').length
    $('issues').replaceChildren(...data.issues.map(x => el('div', x.source + ' · ' + x.problem)))
    records = []
    try {
      records = await api('history')
      notice(message)
    } catch { notice(message + ' 历史读取失败，请检查本地存储。', true) }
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
  $('cancel').textContent = submit ? '取消' : '关闭'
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
function phrase() { return field('备份口令（至少 12 个字符）', null, 'password') }
async function finish(message) {
  dialog.close()
  await refresh(message)
}
function localSkill(action, item) {
  open(changes[action] + ' Skill', '预览变更', async () => {
    const input = path ? path.value : item.name
    if (item && path && input.replace(/[\\/]+$/, '').split(/[\\/]/).pop() !== item.name) throw Error('更新目录名称须与所选技能一致。')
    await preview('skill', [action, client.value, input])
  })
  if (item) note(item.name)
  const choices = item ? available(item) : clients
  const client = field('目标助手', choices)
  const path = action === 'uninstall' ? null : field('本地技能目录的绝对路径')
  note('只选择可信目录。Cursor 可读取 Codex 的共享技能，更新或卸载共享目录请选择 Codex。')
}
function available(item) {
  return Object.fromEntries(Object.entries(clients).filter(([, label]) => item.clients[label]))
}
function transfer(item) {
  const mcp = item.kind === 'MCP'
  open((mcp ? '同步 MCP 服务' : '复制 Skill'), '预览变更', () =>
    preview(mcp ? 'sync' : 'skill', [...(mcp ? [] : ['copy']), from.value, to.value, item.name]))
  note(item.name)
  const from = field('来源助手', available(item))
  const to = field('目标助手', clients)
  from.onchange = () => {
    for (const option of to.options) option.disabled = option.value === from.value
    to.value = [...to.options].find(o => !o.disabled).value
  }
  from.onchange()
}
async function preview(command, args) {
  if (command === 'rollback') {
    open('回滚同步', '预览回滚', async () => {
      const result = await api(command, args, undefined, pass.value)
      confirmPlan(command, args, result)
    })
    note('同步备份 ' + args[0])
    const pass = phrase()
  } else confirmPlan(command, args, await api(command, args))
}
function confirmPlan(command, args, plan) {
  const skill = command === 'skill'
  open('变更预览 · ' + (changes[plan.change] || plan.change), plan.token ? '确认应用' : '', async () => {
    const result = await api(command, args, plan.token, pass?.value)
    await finish('已应用变更 · ' + result.target + (result.backup ? ' · 备份 ' + result.backup : ''))
  })
  note(args.join('  →  '))
  note('目标文件或目录 · ' + plan.target)
  if (plan.fields?.length) note('变化字段 · ' + plan.fields.join(', '))
  if (plan.changes) note('新增 ' + plan.changes.added + ' · 修改 ' + plan.changes.modified + ' · 移除 ' + plan.changes.removed)
  for (const warning of plan.notices ?? []) note(warning.startsWith('The shared directory')
    ? '共享目录中的变更也会影响 Cursor。' : 'Cursor 还能在另一个目录中看到同名技能。')
  if (!plan.token) return
  if (skill) note('请检查技能内容。更新或卸载将替换或移除整个目录，旧版保留为明文恢复副本。')
  else note(command === 'rollback' ? '再次输入原口令以恢复同步前状态。' : '请核对来源配置。应用前会自动加密备份，务必保存口令。')
  const pass = skill ? null : phrase()
}
function save(backup) {
  open(backup ? '创建加密备份' : '保存快照', backup ? '创建备份' : '保存', async () => {
    if (backup && pass.value !== again.value) throw Error('两次口令不一致。')
    const result = await api(backup ? 'backup' : 'snapshot', [], undefined, pass?.value)
    await finish('已保存 · ' + result.id)
  })
  note('清单名称和摘要以明文保存。' + (backup ? '配置原文将加密，遗失口令无法解密。' : '快照不包含可恢复的配置原文。'))
  const pass = backup ? phrase() : null
  const again = backup ? field('确认口令', null, 'password') : null
}
function unpack(id) {
  open('解包加密备份', '解包到新目录', async () => {
    const result = await api('unpack', [id, path.value], undefined, pass.value)
    await finish('已解包 ' + result.files.length + ' 个文件，请妥善保管明文。')
  })
  note('将写入明文。请选择仓库之外、尚不存在的私有目录。')
  const path = field('新目录绝对路径')
  const pass = phrase()
}
function compare() {
  open('比较历史记录', '查看差异', async () => {
    if (a.value === b.value) throw Error('请选择两条不同的记录。')
    const delta = await api('diff', [a.value, b.value])
    open('变更明细', '')
    if (!delta.length) note('两条记录没有差异。')
    else $('fields').append(grid(['变化', '条目', '详情'], delta.map(d => [
      changes[d.change], d.kind + ' · ' + d.name, d.client ? d.client + ' ' + (d.from || '—') + ' → ' + (d.to || '—') : '文件内容'
    ])))
  })
  const choices = Object.fromEntries(records.map(r => [r.id, new Date(r.created).toLocaleString('zh-CN') + ' · ' + r.id.slice(-6)]))
  const a = field('较早记录', choices)
  const b = field('较新记录', choices)
  a.selectedIndex = 1
}
document.querySelectorAll('[data-page]').forEach(b => b.onclick = () => {
  page = b.dataset.page
  $('search').value = ''
  render()
})
$('search').oninput = render
$('refresh').onclick = () => refresh()
$('backup').onclick = () => save(true)
$('snapshot').onclick = () => save(false)
$('install').onclick = () => localSkill('install')
$('cancel').onclick = () => dialog.close()
dialog.oncancel = e => { if ($('submit').disabled) e.preventDefault() }
dialog.onclose = () => { $('fields').replaceChildren(); $('form').onsubmit = null }
refresh()
