# Agent Shelf · AI 编程助手配置清单

在同一张表里对比 Codex、Claude Code 和 Cursor 的 MCP 服务与 Skills。v0.2.0 增加本地历史、快照比较与加密配置备份，源配置仍为只读。

## 快速体验

安装 Node.js 22 或更新版本，在终端执行以下命令。

```sh
git clone https://github.com/baocqu/agent-shelf-cli.git
cd agent-shelf-cli
npm ci --ignore-scripts
npm run demo
```

- 运行 `node cli.js --project examples/demo` 查看示例，可替换为自己的项目根目录。
- 运行 `node cli.js --user` 单独检查用户主目录。默认只检查当前目录。
- 运行 `node cli.js --project examples/demo --json --check` 获取机器可读报告。发现诊断项时返回 1，参数或根目录错误返回 2。

表中的横线表示该位置未读到同名条目。先检查诊断信息。相同名称不能证明配置内容一致。技能按目录名及 SKILL.md 是否存在识别。未模拟客户端权限、继承、插件或实际可用状态。详细路径见[支持范围](README.md#inspect-a-scope)。

扫描期间不联网、不执行服务、不改文件。报告保留名称，分享前请自行检查。请勿上传真实配置。使用可信且稳定的本地目录，单份配置上限 4 MiB，链接路径会跳过并报告。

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
