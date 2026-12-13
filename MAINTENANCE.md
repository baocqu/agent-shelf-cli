# Maintenance log

Project owner and initial maintainer: [baocqu](https://github.com/baocqu).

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
3. Evaluate opt-in changes with previews and rollback before introducing writes.

Record future maintenance with links to issues, reviews, commits and releases. Keep personal application notes outside this repository.
