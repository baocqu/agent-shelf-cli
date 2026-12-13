# Agent Shelf · AI 编程助手配置清单

在同一张表里对比 Codex、Claude Code 和 Cursor 的 MCP 服务与 Skills。适合切换编辑器前检查配置差异。首版提供只读管理，暂不写入、同步或安装配置。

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

[维护记录](MAINTENANCE.md) · [贡献指南](CONTRIBUTING.md) · [MIT 许可证](LICENSE)
