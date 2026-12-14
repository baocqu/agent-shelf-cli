# Agent Shelf

[简体中文](README.zh-CN.md) · [Windows x64 ZIP](https://github.com/baocqu/agent-shelf-cli/releases/download/v0.8.0/Agent-Shelf-Desktop-v0.8.0-win-x64.zip) · [Releases](https://github.com/baocqu/agent-shelf-cli/releases/latest) · [Report a bug](https://github.com/baocqu/agent-shelf-cli/issues/new?template=bug_report.md) · [Give feedback](https://github.com/baocqu/agent-shelf-cli/issues/new?template=feedback.md)

Compare MCP servers and local skills across **Codex, Claude Code and Cursor**. See which assistant is missing a server, preview the fields that would change and keep encrypted backups on your machine.

[![CI](https://github.com/baocqu/agent-shelf-cli/actions/workflows/ci.yml/badge.svg)](https://github.com/baocqu/agent-shelf-cli/actions/workflows/ci.yml) · [MIT license](LICENSE) · [Maintenance log](MAINTENANCE.md)

![Agent Shelf desktop showing three MCP servers and a shared skill across three assistants](docs/desktop-en.png)

## What’s new in v0.8.0

[Download the portable Windows build](https://github.com/baocqu/agent-shelf-cli/releases/tag/v0.8.0) or [run from source](#run-from-source).

- **Assistant detection** runs on refresh. Compare executable discovery with evidence of configuration in the selected scope. The app looks for codex, claude and cursor on PATH and in common locations without running them. Custom installations can be missed.
- **MCP servers → Check connection** shows the configured origin. Select a trusted endpoint and choose **Send request**. One HEAD request goes to the configured path with a 4.5 second timeout, no configured headers and no redirect following. Use HTTPS or local HTTP on localhost, 127.0.0.1 or [::1]. URLs with credentials, queries or fragments are skipped. Paths are sent to the server, so check the original configuration first. Disabled entries and local commands are never started. A response such as 401 or 405 confirms HTTP contact only. This does not perform an MCP handshake or test tools.
- **Skills → Category** assigns one custom label per skill name in the current project or user scope. Try assigning QA to review, then search for qa or use the category filter. Clear the label to remove it. Labels persist separately from SKILL.md and are excluded from configuration backups and exports.
- **Appearance & updates** offers system, light and dark themes. Choose **Check now** or opt into a check on first launch after 24 hours. The app queries the public GitHub latest release endpoint without sending inventory data. It never downloads or installs updates automatically. Automatic queries default to off.

Preferences and labels live under `data/shelf` on the desktop or the dashboard storage directory (by default `~/.agent-shelf`). Keep them private. Category names can reveal project details.

### Recovering local settings (v0.8.2 source)

If `preferences.json` cannot be read, the dashboard uses the system theme and pauses update checks. An unreadable `categories-*.json` disables category editing and filtering for that workspace. You can still inspect the inventory. Back up the storage directory before repairing the affected file or restoring a known good copy. Click **Refresh** to retry. The v0.8.0 release predates this behavior.

## Start on Windows x64

1. Download the [v0.8.0 desktop ZIP](https://github.com/baocqu/agent-shelf-cli/releases/download/v0.8.0/Agent-Shelf-Desktop-v0.8.0-win-x64.zip) and [checksum](https://github.com/baocqu/agent-shelf-cli/releases/download/v0.8.0/Agent-Shelf-Desktop-v0.8.0-win-x64.zip.sha256). In the download folder run `Get-FileHash .\Agent-Shelf-Desktop-v0.8.0-win-x64.zip` in PowerShell and compare the SHA-256 values. The app is unsigned.
2. Extract **all files** to a writable folder. Open **Agent Shelf.exe**. No Node.js installation is needed. Click **English** if the window opens in Chinese.
3. Check **Startup project**. A fresh demo lists three MCP servers and one skill. A dash means an entry is missing. The inventory cannot tell you whether a server is online.

Using macOS, Linux or a terminal? [Run from source](#run-from-source).

## Try a sync without changing configuration

1. In **Overview**, search for `preview`. Only Cursor has this sample server. Click **Sync** on its row.
2. Choose **Cursor** as the source and **Codex** as the destination. Click **Preview changes**.
3. Check the proposed addition to `.codex/config.toml`. The changed field is `command`. Click **Cancel** and refresh. The Codex column still shows a dash.

![Preview of adding the Cursor sample server to Codex before confirmation](docs/preview-en.png)

### Move to your project

Choose **Environments → Add project** and enter a name and an existing absolute directory path. Check the selected path. Use **Save snapshot** to compare inventories later. To apply a supported MCP sync, review the source and keep the backup passphrase safe. You need it to roll back from **History & backups**.

The desktop app remembers the language and opens the demo on every launch. Press **Ctrl+Shift+D** to locate the private `data` folder. To upgrade, quit, back up that folder and copy it beside the new executable before first launch. Registered paths are absolute.

### Get help or suggest a change

[Search issues](https://github.com/baocqu/agent-shelf-cli/issues) · [Report a bug](https://github.com/baocqu/agent-shelf-cli/issues/new?template=bug_report.md) · [Share a use case or suggestion](https://github.com/baocqu/agent-shelf-cli/issues/new?template=feedback.md)

Issues are public. Use demo data and remove personal paths, dashboard links, credentials and real configurations. English and Chinese are welcome.

## Run from source

Install Node.js 22+ with npm, then use a trusted checkout or extracted source archive. On Windows double-click **start.cmd**. On macOS open **start.command**. On Linux or if the archive lost executable permissions, run `sh start.command`. The scripts run `npm ci --ignore-scripts` if dependencies are missing, which requires registry access on first use and replaces the local node_modules directory. After installation, `npm start` works on all three platforms.

The starter opens the demo project in the default browser. Click **English** or **中文** to switch languages. The selection stays in that tab's URL. If no browser opens, use the private link in the terminal. Stop the server with Ctrl+C.

Choose **Environments → Add project** and enter a unique name and an existing absolute project path. Each tab selects a project or your user home independently. Changing the selection clears the current view and pending previews. Rename or remove a saved project from **Environments**. Removing the registration leaves files and history in place. Names and paths persist as plaintext under `~/.agent-shelf/profiles` or `AGENT_SHELF_HOME/profiles`. History follows the actual path and scope, not the label.

The starter enables `--profiles`, which grants the local dashboard access to registered projects and your user scope. Only use it on a trusted machine. To restrict a session to a single project and still open your browser, run `node cli.js dashboard --open --project /path/to/project` without `--profiles`. Environments point to separate folders, so they do not swap configuration files inside one project.

## Quick start

Use Node.js 22 or newer and npm. If you downloaded the source ZIP, extract it, open a terminal in the extracted directory and start at `npm ci`.

```sh
git clone https://github.com/baocqu/agent-shelf-cli.git
cd agent-shelf-cli
npm ci --ignore-scripts
npm run demo
node cli.js dashboard --project examples/demo
```

Open the private URL printed by the last command. Try searching for **preview**, select **Sync → Preview changes**, then **Cancel**. This uses synthetic data. Stop the dashboard with Ctrl+C. The CLI demo prints the same inventory.

```text
Type   Name     Codex     Claude Code  Cursor
MCP    archive  disabled  -            -
MCP    docs     url       url          url
MCP    preview  -         -            command
Skill  review   present   present      present
```

## Single-scope dashboard

Run one command, then open the complete private URL printed in the terminal. Use a disposable project for experiments. The sample project lives in this checkout and applying changes there modifies tracked fixtures.

```sh
node cli.js dashboard --project /path/to/project
node cli.js dashboard --user
```

**Overview** shows inventory, search and diagnostics. **MCP servers** previews synchronization. **Skills** manages local folders. **History & backups** compares two records, extracts backups and previews sync rollback. The top actions save a snapshot or encrypted backup. Use absolute paths on the machine running Agent Shelf for skill imports and extraction. Enter passphrases in the dialog, never in a URL.

The Node process listens on a random IPv4 loopback port. Each launch has its own access link and fixed project or home scope. Treat the link like a password. Anyone with the link and local access can make changes. Do not forward the port, share the URL or run on an untrusted machine. Ctrl+C stops the server and invalidates the link. Closing a browser tab alone leaves it running.

Scan and preview do not write. Inspect source files locally before confirming changes. The dashboard uses the same filesystem operations as the CLI, including plaintext skill recovery copies. **导出 JSON** downloads the full inventory, including names, without the absolute root path. The regular CLI remains available for automation.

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

## Manage local skills (v0.4.0)

Run these examples from the checkout with an existing, disposable project directory. Each command previews a change. Inspect the source files and the destination, then repeat **that command** with its own `--apply TOKEN`. No passphrase is needed for skills. Use `--json` for structured results or replace the project option with `--user` for your home directory.

```sh
node cli.js skill install claude examples/demo/.claude/skills/review --project /path/to/project
node cli.js skill copy claude codex review --project /path/to/project
node cli.js skill update claude /path/to/new-version/review --project /path/to/project
node cli.js skill uninstall claude review --project /path/to/project
```

- Install and update take a trusted **local directory**. Its basename identifies the skill. Use 1–64 ASCII letters, digits, hyphens or underscores starting with a letter or digit. A nonempty SKILL.md is required. The CLI does not validate frontmatter, download packages or run scripts. Review the entire folder before allowing an assistant to use it.
- Install refuses existing folders. Update requires an existing folder. Copy installs or updates a named skill from another client. Updates replace the complete tree, including local edits and files missing from the new version. The preview counts files and subdirectories. A changed source or target invalidates the token. Close other writers while applying changes.
- Codex uses the shared .agents/skills directory. Cursor can also see it. Copying an identical shared skill to Cursor can return `shared` without creating another folder. Cursor reads prefer its native folder. Cursor update and uninstall operate only on .cursor/skills. A Codex uninstall may affect Cursor.
- Before a replacement or uninstall, the old tree is copied and verified under `~/.agent-shelf/skill-backup-*/NAME` or the private `AGENT_SHELF_HOME` override. These are **plaintext directories** outside MCP history. Keep them private and outside repositories. Save the printed path. To recover, use that path as the source for install if absent or update if still installed. Review and confirm the new preview. Original ownership, timestamps and exact permissions are not preserved.
- Each tree is limited to 512 entries, 16 MiB and 16 nested directory levels. Links, special files, .git, .env variants and node_modules are refused. Other files, including hidden ones, may be copied. Use only trusted, stable paths.

## Sync one MCP server (v0.3.0)

Use `sync FROM TO NAME` with two different clients from `codex`, `claude`, `cursor`. Stay in the same project or use `--user` throughout. Preview is read-only. The following Bash or Git Bash example uses a **disposable copy** of the synthetic demo.

```bash
demo=$(mktemp -d)
cp -R examples/demo/. "$demo/"
node cli.js sync cursor codex preview --project "$demo"
# Inspect the source first. Replace TOKEN with the preview token.
read -rs -p "Backup passphrase: " phrase
printf '%s' "$phrase" | node cli.js sync cursor codex preview --project "$demo" --apply TOKEN
node cli.js history --project "$demo"
# Replace ID with the sync backup ID, then UNDO_TOKEN with the rollback preview token.
printf '%s' "$phrase" | node cli.js rollback ID --project "$demo"
printf '%s' "$phrase" | node cli.js rollback ID --project "$demo" --apply UNDO_TOKEN
unset phrase
```

- In the v0.8.1 source, the preview distinguishes creating a file, adding to an existing file, replacing an entire matching server, and making no change. It groups destination field names by addition, modification and removal. For example, replacing a command can also remove old `args`. Values stay hidden. JSON output keeps `fields` and adds `targetAction` and `fieldChanges`. The v0.8.0 ZIP above uses the previous preview. Read the source locally before confirming. A client may execute a copied command or contact its URL. Do not sync untrusted definitions or arguments containing credentials.
- Supports plain stdio commands with optional string arguments and HTTP(S) URLs. Names use letters, digits, underscores and hyphens. Disabled entries, env, headers, interpolation, URL credentials or queries, unsupported options and complex TOML replacements require manual review. Only standard unquoted and uncommented TOML server sections can be replaced.
- A token binds the root, scope, selection and file contents. Applying a change requires a clean scan and a piped passphrase. The tool saves an encrypted pre-change backup before writing one target. Identical entries do nothing. Close other editors and clients during writes. The tool checks for changes but cannot lock out external writers.
- Rollback authenticates the backup and checks that the target still matches the applied bytes. It restores the original bytes or removes the file it created. It leaves other files alone. A newly created parent directory may remain. File permissions and timestamps are not restored. If the target has changed, unpack to a new folder for manual comparison. Use `--json` for structured output.

## Local history and backups (v0.2.0)

Run from the checkout. Use the same project directory or `--user` on every command. Replace OLD and NEW with IDs from history.

```sh
node cli.js snapshot --project examples/demo
# Edit a configuration, then save another snapshot.
node cli.js snapshot --project examples/demo
node cli.js history --project examples/demo
node cli.js diff OLD NEW --project examples/demo --json
```

Snapshots contain names, client states and SHA-256 file digests in plaintext. The diff shows added, removed and changed entries by client. A file-only change can mean a changed URL, comment or whitespace. Skill folders are inventoried, but skill text and auxiliary files are excluded. Resolve scan diagnostics before saving. Missing optional files are omitted.

For a recoverable backup, pipe a long unique passphrase from a trusted source on standard input. The following Bash example prompts without echo. Keep the passphrase separately. Loss of the passphrase prevents decryption.

```bash
read -rs -p "Backup passphrase: " phrase
printf '%s' "$phrase" | node cli.js backup --project examples/demo
# Replace BACKUP_ID with the printed ID. Choose a new private path outside Git.
printf '%s' "$phrase" | node cli.js unpack BACKUP_ID "$HOME/shelf-export" --project examples/demo
unset phrase
```

Input is UTF-8, at least 12 characters, with one final line ending stripped. Backup adds an AES-256-GCM encrypted copy of the **entire supported configuration files**, including unrelated settings and credentials, to a snapshot. Keys use scrypt with a fresh salt. Inventory metadata remains visible. Unpack writes plaintext only to a new directory. Inspect the result privately before manual recovery. No live configuration is replaced.

History lives under `~/.agent-shelf`, grouped by canonical root path and scope. Moving the project changes its history key. Use `AGENT_SHELF_HOME` for a trusted private location outside repositories. Keep access restricted with OS permissions, especially on Windows. Storage is local and has no automatic expiry. A local backup alone cannot protect against device loss.

## Privacy and exit codes

The scanner runs offline. It never launches a configured command, contacts a server or edits your files. It reads configuration locally and omits command values, URLs, arguments, environment values and skill bodies from reports. **Names remain visible.** Review reports before sharing. Use trusted, stable local directories. Linked paths are skipped with diagnostics and each config has a 4 MiB limit.

Exit 0 means success. With `scan --check`, diagnostics return 1. Invalid arguments, an inaccessible root or failed history operations return 2. Missing optional files are normal.

## Contribute

Run `npm test` and `npm run demo`. Include synthetic fixtures and expected behavior with parser changes. Never post real configuration files. See [contributing](CONTRIBUTING.md). Independent community tool under the [MIT license](LICENSE).

## Build the Windows desktop

To build from a clean Windows x64 Git checkout, run `npm ci --ignore-scripts` and `npm run desktop:build`. The build verifies Electron 45.7.0, uses committed demo files, and tests the extracted app three times before writing to `dist`. Set `ELECTRON_ZIP` to a cached runtime archive for offline packaging.
