# Agent Shelf

[English](README.md) · [Windows x64 免安装包](https://github.com/baocqu/agent-shelf-cli/releases/download/v0.8.0/Agent-Shelf-Desktop-v0.8.0-win-x64.zip) · [发布说明](https://github.com/baocqu/agent-shelf-cli/releases/latest) · [报告问题](https://github.com/baocqu/agent-shelf-cli/issues/new?template=bug_report.md) · [使用反馈与建议](https://github.com/baocqu/agent-shelf-cli/issues/new?template=feedback.md)

在同一个窗口对比 **Codex、Claude Code 和 Cursor** 的 MCP 服务与 Skills。找出哪款助手缺少配置，预览要写入的文件和字段，再决定是否同步。加密备份保存在本机。

[![持续集成](https://github.com/baocqu/agent-shelf-cli/actions/workflows/ci.yml/badge.svg)](https://github.com/baocqu/agent-shelf-cli/actions/workflows/ci.yml) · [MIT 许可证](LICENSE) · [维护记录](MAINTENANCE.md)

![桌面版总览，横向对比三款助手的三个 MCP 服务和一个共享技能](docs/desktop-zh-CN.png)

## v0.8.0 新功能

[下载 Windows 免安装版](https://github.com/baocqu/agent-shelf-cli/releases/tag/v0.8.0)或[从源码运行](#从源码运行)。

- **助手检测**随清单刷新。分别显示是否找到程序和当前范围是否有配置。在 PATH 和常见目录中查找 codex、claude、cursor，不执行程序。自定义安装位置可能无法识别。
- **MCP 服务 → 检查连接**会列出配置中的服务地址。核对原始配置并选择可信目标，点击「发送检查请求」。程序向配置路径发送一次 HEAD，4.5 秒超时，不带配置的请求头，不跟随重定向。仅支持 HTTPS 或 localhost、127.0.0.1、[::1] 上的 HTTP。跳过含账号信息、查询参数或片段的地址。服务器会收到路径，请先确认其中没有敏感信息。不会启动本地命令或已禁用的服务。401、405 等响应表明收到 HTTP 回应，不能证明 MCP 握手成功或工具可用。
- **Skills → 分类**可给当前项目或用户范围内的同名技能设置一个标签。试着给 review 设置 QA，再搜索 qa 或使用分类筛选。清空名称并保存即可移除。分类独立存放，不改写 SKILL.md，也不进入配置备份或清单导出。
- **外观与更新**提供跟随系统、浅色、深色三种主题。可「立即检查」，或开启自动检查，在距上次查询满 24 小时后首次打开时查询 GitHub 最新正式版。默认关闭自动检查，不发送清单，不自动下载或安装。

偏好与分类保存在桌面版的 `data/shelf` 或面板存储目录（默认 `~/.agent-shelf`）。分类可能包含项目相关信息，请妥善保管。

### 本地设置异常时如何恢复（v0.8.2 源码）

无法读取 `preferences.json` 时，面板跟随系统主题并暂停更新检查。无法读取 `categories-*.json` 时，当前环境暂停分类编辑和筛选，仍可查看清单。请先备份存储目录，再修复对应文件或从可靠备份恢复，最后点击「刷新」重试。v0.8.0 正式版尚未包含此改进。

## Windows x64 快速上手

1. 下载 [v0.8.0 免安装 ZIP](https://github.com/baocqu/agent-shelf-cli/releases/download/v0.8.0/Agent-Shelf-Desktop-v0.8.0-win-x64.zip) 和 [校验文件](https://github.com/baocqu/agent-shelf-cli/releases/download/v0.8.0/Agent-Shelf-Desktop-v0.8.0-win-x64.zip.sha256)。在下载目录用 PowerShell 运行 `Get-FileHash .\Agent-Shelf-Desktop-v0.8.0-win-x64.zip`，核对 SHA-256。程序尚未签名。
2. 将文件**完整解压**到可写目录，双击 **Agent Shelf.exe**，无需安装 Node.js。若界面为英文，点击顶部的「中文」。
3. 确认当前是「启动项目」。初次打开会看到 3 个 MCP 服务和 1 个 Skill。横线表示未找到对应配置。清单无法判断服务是否在线。

使用 macOS、Linux 或命令行？请看[从源码运行](#从源码运行)。

## 练习一次同步预览

1. 在「总览」里搜索 `preview`。演示项目中只有 Cursor 配置了这个服务。点击该行的「同步」。
2. 来源助手选 **Cursor**，目标助手选 **Codex**，点击「预览变更」。
3. 核对目标文件 `.codex/config.toml` 和变化字段 `command`，点击「取消」后刷新。Codex 一栏仍是横线，配置没有被改动。

![从 Cursor 向 Codex 新增演示服务时的确认窗口，显示目标文件与变化字段](docs/preview-zh-CN.png)

### 切换到自己的项目

选择「管理环境 → 添加项目环境」，输入名称和已有项目的绝对路径。先确认当前路径，点击「保存快照」方便日后比较清单。实际同步 MCP 时请核对来源配置，妥善保管备份口令。在「历史与备份」中回滚同步时需要原口令。

桌面版会记住界面语言，每次启动都先打开演示项目。按 **Ctrl+Shift+D** 打开私有的 `data` 目录。升级前请先退出程序并备份该目录，首次启动新版前将它复制到新版程序旁。项目登记使用绝对路径。

### 获取帮助或提出建议

[搜索已有问题](https://github.com/baocqu/agent-shelf-cli/issues) · [报告故障](https://github.com/baocqu/agent-shelf-cli/issues/new?template=bug_report.md) · [分享使用体验或功能建议](https://github.com/baocqu/agent-shelf-cli/issues/new?template=feedback.md)

GitHub Issue 公开可见，欢迎使用中文或英文。请用演示数据复现问题，移除个人路径、面板链接、凭据和真实配置。

## 从源码运行

请安装 Node.js 22 或更高版本及 npm。在可信的源码目录中，Windows 双击 **start.cmd**，macOS 打开 **start.command**。Linux 或解压后丢失可执行权限时，执行 `sh start.command`。依赖缺失时，脚本会运行 `npm ci --ignore-scripts`，首次使用需要联网安装依赖，并会重建本项目的 node_modules。安装后也可直接运行 `npm start`。

启动器会在默认浏览器中打开演示项目。点击 **English** 或 **中文** 可切换语言，选择保留在当前标签页的网址中。若浏览器未自动打开，请手动打开终端显示的私有链接。按 Ctrl+C 停止服务。

1. 点击「管理环境」→「添加项目环境」，输入唯一名称和已有目录的绝对路径。
2. 在顶部选择启动项目、用户目录或已登记的环境。各标签页独立选择。切换环境会清空当前界面和待确认的预览。
3. 可重命名或移除登记。移除不会删除项目、配置或历史。名称及路径明文保存于 `~/.agent-shelf/profiles` 或 `AGENT_SHELF_HOME/profiles`，历史按实际目录与范围隔离。

一键启动默认启用 `--profiles`，可访问已登记项目和用户目录，仅在可信设备使用。如要限制为单个目录，可运行 `node cli.js dashboard --open --project /path/to/project`。每个项目环境对应一个目录，不会替换同一目录下的多套配置文件。

## 快速体验

安装 Node.js 22 或更新版本和 npm，在终端执行以下命令。如果已下载源码 ZIP，请先解压，在解压后的项目根目录从 `npm ci` 开始执行。

```sh
git clone https://github.com/baocqu/agent-shelf-cli.git
cd agent-shelf-cli
npm ci --ignore-scripts
npm run demo
node cli.js dashboard --project examples/demo
```

打开终端最后输出的私有链接。搜索 **preview**，点击「同步 → 预览变更」，核对后点击「取消」。此流程使用虚构配置，不会修改个人助手设置。按 Ctrl+C 停止面板。

- 运行 `node cli.js --project examples/demo` 查看示例，可替换为自己的项目根目录。
- 运行 `node cli.js --user` 单独检查用户主目录。默认只检查当前目录。
- 运行 `node cli.js --project examples/demo --json --check` 获取机器可读报告。发现诊断项时返回 1，参数或根目录错误返回 2。

表中的横线表示该位置未读到同名条目。先检查诊断信息。相同名称不能证明配置内容一致。技能按目录名及 SKILL.md 是否存在识别。未模拟客户端权限、继承、插件或实际可用状态。详细路径见[支持范围](README.md#inspect-a-scope)。

扫描期间不联网、不执行服务、不改文件。报告保留名称，分享前请自行检查。请勿上传真实配置。使用可信且稳定的本地目录，单份配置上限 4 MiB，链接路径会跳过并报告。

## 单范围本地面板

安装依赖后，从仓库根目录任选一条命令启动。把项目路径换成实际目录，首次体验建议使用临时副本。直接对 examples/demo 应用变更会改动仓库示例。

```sh
node cli.js dashboard --project /path/to/project
node cli.js dashboard --user
```

在本机浏览器中打开终端输出的完整私有链接。每次启动固定一个项目或用户范围，切换范围请先按 Ctrl+C 停止服务，再重新启动。

| 入口 | 可执行操作 |
| --- | --- |
| 总览 | 搜索配置、查看诊断、刷新清单、导出完整 JSON 清单、保存快照和加密备份 |
| MCP 服务 | 选择来源和目标、预览字段变更、确认同步 |
| Skills | 安装、跨助手复制、更新或卸载，查看恢复副本路径 |
| 历史与备份 | 比较快照、解包到新目录、预览并回滚 MCP 同步 |

技能来源和解包目录请填写运行服务的本机绝对路径。通过对话框输入备份口令。变更预览不写文件，确认前请自行核对源文件。技能恢复副本是明文，妥善保管。

面板仅监听本机 127.0.0.1 的随机端口。链接包含本次启动的访问凭证，拥有链接并可访问本机服务的人能够修改文件。请勿分享链接、转发端口或在不可信机器上运行。关闭网页不会停止服务，操作完毕请按 Ctrl+C 使链接失效。

## 本地 Skills 管理

在仓库根目录运行下列命令，将项目路径替换为已有的测试目录。每条命令先预览，核对源文件和目标后，在原命令末尾加上该次返回的 `--apply TOKEN` 再执行。技能操作无需口令。可用 `--json` 输出结构化结果，或用 `--user` 替代项目参数来管理用户目录。

```sh
node cli.js skill install claude examples/demo/.claude/skills/review --project /path/to/project
node cli.js skill copy claude codex review --project /path/to/project
node cli.js skill update claude /path/to/new-version/review --project /path/to/project
node cli.js skill uninstall claude review --project /path/to/project
```

- 安装和更新使用可信的本地目录。目录名就是技能名，限 1 至 64 个英文字母、数字、连字符或下划线，以字母或数字开头。目录须含非空 SKILL.md。工具不下载远程包、不校验前置元数据、不执行脚本。请先审阅整个目录。
- 安装拒绝覆盖，更新要求已有安装。跨助手复制可新增或更新。更新会替换完整目录，原有的本地修改和新版本未包含的文件也会移出。预览统计包括文件和子目录。源或目标变化后需重新预览，操作期间请关闭其它写入程序。
- Codex 写入共享的 .agents/skills，卸载时可能影响 Cursor。Cursor 读技能时优先使用自己的目录。已有相同共享技能时，向 Cursor 复制可返回 `shared`，不重复安装。以 Cursor 为目标更新或卸载时只操作 .cursor/skills。
- 更新或卸载前，旧目录会复制到 `~/.agent-shelf/skill-backup-*/技能名` 并校验，也可用 `AGENT_SHELF_HOME` 指定仓库外的私有目录。**恢复副本为明文**，不在 MCP 加密历史中。保存操作返回的路径，需要恢复时将它作为本地源目录，已卸载用 install，仍存在用 update。预览后确认。不会还原原始所有者、时间戳和全部权限。
- 每个目录树限 512 个条目、16 MiB、16 层子目录。拒绝链接、特殊文件、.git、.env 及其点分变体、node_modules。其它隐藏文件可能一并复制。

## MCP 同步、预览与回滚

使用 `sync 来源 目标 服务名`，来源与目标从 `codex`、`claude`、`cursor` 中任选两个不同的客户端。下面用 Bash 或 Git Bash 复制一份演示项目操作，避免修改原始示例。

```bash
demo=$(mktemp -d)
cp -R examples/demo/. "$demo/"
node cli.js sync cursor codex preview --project "$demo"
# 检查来源配置，将 TOKEN 替换成预览确认码
read -rs -p "Backup passphrase: " phrase
printf '%s' "$phrase" | node cli.js sync cursor codex preview --project "$demo" --apply TOKEN
node cli.js history --project "$demo"
# 用同步备份编号替换 ID，再用回滚预览的确认码替换 UNDO_TOKEN
printf '%s' "$phrase" | node cli.js rollback ID --project "$demo"
printf '%s' "$phrase" | node cli.js rollback ID --project "$demo" --apply UNDO_TOKEN
unset phrase
```

- 全程使用同一项目路径，或全程使用 `--user`。支持 `--json`。v0.8.1 源码的预览会区分新建文件、向已有文件追加服务、完整替换同名服务和无需写入。字段名按新增、修改、移除分组，例如替换命令时也可能移除旧的 `args`。字段值始终隐藏。JSON 输出保留 `fields`，增加 `targetAction` 和 `fieldChanges`。上方的 v0.8.0 免安装包仍使用旧预览。确认前请自行检查原文，客户端可能执行同步的命令或连接其 URL。不要复制不可信的配置或含凭据的参数。
- 支持普通 stdio 命令、字符串参数和 HTTP(S) URL。服务名限英文字母、数字、下划线和连字符。禁用项、环境变量、认证头、变量插值、含凭据或查询参数的 URL 和专属选项需手动处理。替换 TOML 时只接受常规无引号、无注释的服务区块。
- 应用前须通过扫描，使用标准输入提供备份口令。确认码绑定路径、范围、服务及文件内容。写入前先生成加密备份。相同配置不会重复写入。操作时请关闭其它编辑器和客户端，文件比对无法完全排除并发写入。
- 回滚仅处理目标文件，恢复原始字节或删除本次新建的文件，可能留下空目录。不会还原文件权限和时间戳。若目标已被改动，工具拒绝回滚，可解包到新目录后手动比较。

## 历史、备份与恢复

以下示例在同一项目范围操作。检查用户配置时将每条命令的 `--project examples/demo` 换成 `--user`。

```sh
node cli.js snapshot --project examples/demo
# 修改配置后再次保存快照
node cli.js snapshot --project examples/demo
node cli.js history --project examples/demo
node cli.js diff OLD NEW --project examples/demo
```

用历史中的两个 ID 替换 OLD 与 NEW。支持 `--json`。快照明文保存条目名称、客户端状态和文件摘要。即使只有内容或空格改变，也会标记文件变化。Skills 只记录目录清单，不备份正文或资源。先处理扫描诊断再保存。

在 Bash 或 Git Bash 里可按下例隐藏输入口令。请使用独立的长口令并自行妥善保管。至少 12 个字符，从标准输入读取 UTF-8，末尾去掉一个换行符。

```bash
read -rs -p "Backup passphrase: " phrase
printf '%s' "$phrase" | node cli.js backup --project examples/demo
# 替换 BACKUP_ID，选择 Git 仓库以外的新目录
printf '%s' "$phrase" | node cli.js unpack BACKUP_ID "$HOME/shelf-export" --project examples/demo
unset phrase
```

备份会额外用 scrypt 派生密钥，以 AES-256-GCM 加密所支持配置文件的全部内容，其中可能包含凭据。口令遗失无法解密。解包产生明文，须在私有目录中核对后手动恢复。工具拒绝覆盖已有目录。

默认存放于 `~/.agent-shelf`，按项目真实路径和范围隔离。移动项目会改变历史标识。可用 `AGENT_SHELF_HOME` 指定仓库外的私有存储目录。请检查系统访问权限，特别是 Windows 文件夹权限。历史不会自动过期，也不会自动异地备份。

[维护记录](MAINTENANCE.md) · [贡献指南](CONTRIBUTING.md) · [MIT 许可证](LICENSE)

## 构建 Windows 桌面版

在 Windows x64 的干净 Git 工作区依次运行 `npm ci --ignore-scripts` 和 `npm run desktop:build`。构建会校验 Electron 45.7.0，使用 Git 已提交的演示文件，解压并三次启动验证后输出至 `dist`。可用 `ELECTRON_ZIP` 指向已缓存的运行时压缩包。
