# Maintenance log

Project owner and initial maintainer: [baocqu](https://github.com/baocqu).

## 2026-12-14 · v0.8.2 source · Recovery from unreadable local settings

- Reproduced a dashboard startup failure with truncated preference and category files during a maintainer review.
- Kept the inventory available, paused affected controls and added localized recovery guidance. Refresh retries the files after repair.
- Added tests for independent failures, recovery and a third packaged launch with both files truncated in the disposable test copy.

## 2026-12-13 · v0.8.1 source · MCP sync previews

- Reproduced an incomplete replacement preview during a maintainer review. Normalizing the destination before comparing fields hid removals such as `enabled` and `type`.
- Kept the existing equivalence and write logic. The desktop, browser and CLI now show which file or entry will change and group field names without exposing values.
- Added regression coverage for replacement, equivalent entries and adding a server to an existing file. Extended the packaged check to preview and cancel a demo sync in both languages.

## 2026-12-13 · [v0.8.0](https://github.com/baocqu/agent-shelf-cli/releases/tag/v0.8.0)

- Distinguished executable discovery from workspace configuration. Added manual HTTP reachability checks with origin confirmation and stale target detection.
- Added local skill categories, search and filtering, system/light/dark themes, and opt-in GitHub release checks. Kept scans offline.
- Extended dashboard and packaged tests to cover category persistence, theme restoration and endpoint selection. Checked both language layouts at desktop and narrow widths.
- Published the portable Windows x64 ZIP and SHA-256 file from [verified CI](https://github.com/baocqu/agent-shelf-cli/actions/runs/49099835394) at commit 100a136. Downloaded both public assets, verified the checksum and checked all 154 archive entries against the locally tested package, allowing for line endings.

## 2026-12-13 · Desktop walkthrough and user feedback

- Captured the v0.7.0 desktop inventory and MCP preview in both languages using a separate demo folder.
- Updated both guides with a preview-and-cancel exercise and added bilingual [bug reports](https://github.com/baocqu/agent-shelf-cli/issues/new?template=bug_report.md) and [feedback](https://github.com/baocqu/agent-shelf-cli/issues/new?template=feedback.md).

## 2026-12-13 · [v0.7.0](https://github.com/baocqu/agent-shelf-cli/releases/tag/v0.7.0)

- Prepared the Windows x64 portable ZIP with a SHA-256 file and bilingual migration instructions.
- Added a localized desktop menu, zoom controls, data folder shortcut and language persistence. Each launch starts in the demo.
- Extended the packaged tests to verify the displayed version and language restoration across launches.

## 2026-12-13 · Windows x64 desktop preview

- Packaged the local dashboard in a sandboxed Electron window with a writable demo and separate portable history. Added an archive checksum and a Windows CI artifact after the test matrix.
- Added packaged startup checks for both languages, demo inventory and preservation of a local edit across restarts.

## 2026-12-13 · v0.6.0

- Published the [stable source release](https://github.com/baocqu/agent-shelf-cli/releases/tag/v0.6.0) from b4ece0b after [six CI jobs passed](https://github.com/baocqu/agent-shelf-cli/actions/runs/49082690225).

- Added Chinese and English UI switching, platform starters and optional browser launch. Existing single-scope dashboard commands still work.
- Added opt-in project registration, rename, removal and per-tab selection. Registry files contain local names and paths only. Each request resolves its selected root before using existing configuration and history operations.
- Verified language switching and the project lifecycle in Chrome with an isolated demo, including a 390-pixel viewport. Added tests for startup arguments, persistence, removed directories and isolated tabs. Developed and tested with OpenAI Codex assistance.

## 2026-12-13 · v0.5.0

- Verified a fresh public checkout with Node.js 22 on Windows. All 44 tests passed. Added a dashboard screenshot from an isolated demo directory and source archive instructions in both languages.

- Added a locally served Chinese dashboard for inventory search, diagnostics, JSON export, snapshot comparison, backup and extraction, MCP sync and rollback, and skill management. The launch command selects a single project or user scope.
- Reused the existing operations and content-bound previews. The dashboard listens only on IPv4 loopback, with a fresh private link for each launch. No frontend build step or additional runtime dependency is required.
- Added four HTTP integration tests. Verified desktop and mobile layouts in Chrome with a disposable project, including saving snapshots, cancelling an MCP preview, confirming a skill removal and comparing the resulting records.
- Updated both guides. Developed and tested with OpenAI Codex assistance. [CI history](https://github.com/baocqu/agent-shelf-cli/actions/workflows/ci.yml)

## 2026-12-13 · v0.4.0

- Implemented local skill install, update, uninstall and cross-client copy with content-bound previews. Added Cursor shared-folder handling and verified plaintext recovery copies before replacement or removal.
- Added 14 tests covering all six directions, asset preservation, stale previews, scope separation, links, size limits and failed backup storage. Windows clean install passed all 40 tests. [CI history](https://github.com/baocqu/agent-shelf-cli/actions/workflows/ci.yml)
- Updated both guides, including manual recovery and limitations. Developed and tested with OpenAI Codex assistance.

## 2026-12-13 · v0.3.0

- Added single-server MCP sync in all six directions between Codex, Claude Code and Cursor. Preview lists changed fields without printing values. Nonportable entries are rejected.
- Bound confirmation tokens to the selected scope and input files. Added encrypted pre-change backups and target-only rollback with drift checks. Kept v0.2.0 backup support.
- Added ten tests for conversion, repeated execution, missing targets, rollback, wrong passwords, unsupported settings and stale previews. All 26 local tests passed on Windows with synthetic fixtures.
- Updated both guides and used OpenAI Codex for development and testing. [CI history](https://github.com/baocqu/agent-shelf-cli/actions/workflows/ci.yml)

## 2026-12-13 · v0.2.0

- Added local snapshots, scoped history and offline comparisons by file and client. File-only changes are visible without printing configuration values.
- Added opt-in encrypted backups of supported configuration files. Extraction requires a new directory and leaves live files untouched. Skills remain inventory-only.
- Verified 16 tests on Windows, including exact byte recovery, rejected overwrites, tampering, wrong passphrases and scope isolation. See [CI runs](https://github.com/baocqu/agent-shelf-cli/actions/workflows/ci.yml).
- Updated the English and Chinese guides. Developed with OpenAI Codex assistance.

## 2026-12-13 · Initial development

- Defined a read-only inventory for three clients. Chose separate project and user reports to keep source boundaries visible.
- Added TOML and JSON parsing, skill folder discovery, duplicate detection, diagnostics, CLI exit codes, bilingual documentation and a synthetic demo.
- Verified on Windows with Node 22.17.0. All 10 local tests passed. The demo reported four entries and zero issues.
- Added a [CI matrix](https://github.com/baocqu/agent-shelf-cli/actions) for Node 22 and 24 on Linux, macOS and Windows.
- Developed with OpenAI Codex assistance.

## Next work

1. Collect examples of missing configuration layouts using synthetic fixtures.
2. Explore retention preferences for local history.
3. Gather reproducible examples of additional portable MCP settings.

Record future maintenance with links to issues, reviews, commits and releases. Keep personal application notes outside this repository.
