# Agent Shelf

[中文指南](README.zh-CN.md) · [Maintenance log](MAINTENANCE.md) · [CI](https://github.com/baocqu/agent-shelf-cli/actions)

Compare MCP servers and skill folders across **Codex, Claude Code and Cursor** in one local, read-only view. Spot a disabled Codex server or a missing skill before switching editors.

## Try the fixture

Use Node.js 22 or newer and npm. Run from a source checkout.

```sh
git clone https://github.com/baocqu/agent-shelf-cli.git
cd agent-shelf-cli
npm ci --ignore-scripts
npm run demo
```

```text
Type   Name     Codex     Claude Code  Cursor
MCP    archive  disabled  -            -
MCP    docs     url       url          url
MCP    preview  -         -            command
Skill  review   present   present      present
```

## Inspect a scope

```sh
node cli.js --project /path/to/repo
node cli.js --user
node cli.js --project examples/demo --json --check
```

The default root is the current directory. Use one scope at a time. A dash indicates no matching entry was read. Check diagnostics before interpreting gaps. Equal names do not guarantee identical definitions or runtime availability.

| Client | Project MCP | User MCP | Skill directories relative to the selected root |
| --- | --- | --- | --- |
| [Codex](https://developers.openai.com/codex/mcp/) | .codex/config.toml | .codex/config.toml | [.agents/skills](https://developers.openai.com/codex/skills/) |
| [Claude Code](https://code.claude.com/docs/en/mcp) | .mcp.json | .claude.json | [.claude/skills](https://code.claude.com/docs/en/skills) |
| [Cursor](https://cursor.com/guides/coding-agent-mcp) | .cursor/mcp.json | .cursor/mcp.json | [.cursor/skills and .agents/skills](https://cursor.com/docs/skills) |

Reads top-level `mcp_servers` in TOML and `mcpServers` in strict JSON. Classifies command and URL transports. Skills use immediate folder names containing a regular SKILL.md. Only these paths are covered. No ancestor search, custom home overrides, plugin discovery, nested Claude project settings, policy resolution or skill frontmatter validation.

## Privacy and exit codes

The scanner runs offline. It never launches a configured command, contacts a server or edits your files. It reads configuration locally and omits command values, URLs, arguments, environment values and skill bodies from reports. **Names remain visible.** Review reports before sharing. Use trusted, stable local directories. Linked paths are skipped with diagnostics and each config has a 4 MiB limit.

Exit 0 means the report was produced. With `--check`, diagnostics return 1. Invalid arguments or an inaccessible root return 2. Missing optional files are normal.

## Contribute

Run `npm test` and `npm run demo`. Include synthetic fixtures and expected behavior with parser changes. Never post real configuration files. See [contributing](CONTRIBUTING.md). Independent community tool under the [MIT license](LICENSE).
