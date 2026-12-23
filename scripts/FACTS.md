# Facts ledger

Outside facts this template states, where each was read, and when to look again. Check a row before you change the text that relies on it. Update the row in the same change.

| Fact | Used in | Source | Read | Look again |
| --- | --- | --- | --- | --- |
| Gemini CLI stopped serving free, Pro and Ultra logins on 2026-06-18. Paid API keys still work. Antigravity CLI replaces it. | README, SECURITY, GEMINI.md, `Guide/14`, `Prompts/` | https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/ | 2026-12-23 | 2027-03 |
| Antigravity CLI reads MCP servers from `~/.gemini/config/mcp_config.json` or `.agents/mcp_config.json`, with `serverUrl`; `httpUrl` is not supported. | `Guide/19` | https://antigravity.google/docs/mcp and https://antigravity.google/docs/gcli-migration | 2026-12-23 | 2027-03 |
| Antigravity reads `GEMINI.md` and `AGENTS.md`. | `Guide/14` | https://antigravity.google/docs/rules | 2026-12-23 | 2027-03 |
| Antigravity CLI speaks the Agent Client Protocol with `agy acp`. Not tried in this vault. | `Guide/14` | https://antigravity.google/docs/cli/acp/ | 2026-12-23 | 2027-03 |
| Claude Code needs a Pro, Max, Ultra, Team, Enterprise or Console account. The free plan does not include it. | `Guide/14` | https://code.claude.com/docs/en/setup | 2026-12-23 | 2027-03 |
| Claude Code checks permission rules in the order deny, ask, allow, so an `ask` rule wins over an `allow` rule. | SECURITY, `Guide/19`, `.claude/settings.json` | https://code.claude.com/docs/en/permissions | 2026-12-23 | 2027-03 |
| Agent Client suggests AppImage or .deb instead of Flatpak. It documents no `flatpak override`. | `Guide/14` | https://github.com/RAIT-09/obsidian-agent-client/blob/master/docs/help/troubleshooting.md | 2026-12-23 | 2027-06 |
| Vault Lens gives port 51361 for Omnisearch, and asks for a vault name only with several vaults. | `Guide/17` | https://vaultlens.com/getting-started.html | 2026-12-23 | 2027-06 |
| Titles of the ten videos by Mike Schmitz. | `Guide/12` | YouTube oEmbed, for example https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=tp-Ez0shm9c&format=json | 2026-12-23 | 2027-12 |
| Node 20 support ended 2026-04-30. Node 24 is supported until 2028-04-30. | `verify.yml`, CONTRIBUTING | https://github.com/nodejs/Release/blob/main/schedule.json | 2026-12-23 | 2027-10 |
| Current action releases: checkout v7.0.1, setup-node v7.2.0, setup-python v7.1.0, pinned by commit. | `verify.yml` | https://github.com/actions/checkout/releases , https://github.com/actions/setup-node/releases , https://github.com/actions/setup-python/releases | 2026-12-23 | 2027-06 |

## Bundled plugins

A gap between the two versions is a decision to make, not an instruction to update. Obsidian's own store may point to an older version than the newest release.

| Plugin | Shipped | Newest release | Released | Source | Read | Look again |
| --- | --- | --- | --- | --- | --- | --- |
| dataview | 0.5.68 | 0.5.70 | 2025-04-07 | https://github.com/blacksmithgu/obsidian-dataview/releases | 2026-12-23 | 2027-02 |
| templater-obsidian | 2.25.0 | 2.27.0 | 2026-11-09 | https://github.com/SilentVoid13/Templater/releases | 2026-12-23 | 2027-02 |
| periodic-notes | 0.0.17 | 1.0.0-beta.3 (beta) | 2022-04-14 | https://github.com/liamcain/obsidian-periodic-notes/releases | 2026-12-23 | 2027-02 |
| quickadd | 2.23.0 | 2.36.0 | 2026-12-21 | https://github.com/chhoumann/quickadd/releases | 2026-12-23 | 2027-02 |
| obsidian-tasks-plugin | 8.4.0 | 8.7.0 | 2026-11-25 | https://github.com/obsidian-tasks-group/obsidian-tasks/releases | 2026-12-23 | 2027-02 |
| obsidian-kanban | 2.0.51 | 2.0.51 | 2024-05-31 | https://github.com/community-archive/obsidian-kanban/releases | 2026-12-23 | 2027-02 |
| omnisearch | 1.30.1 | 1.32.0 | 2026-10-24 | https://github.com/scambier/obsidian-omnisearch/releases | 2026-12-23 | 2027-02 |
| obsidian-local-rest-api | 5.1.0 | 5.6.0 | 2026-11-27 | https://github.com/coddingtonbear/obsidian-local-rest-api/releases | 2026-12-23 | 2027-02 |
| agent-client | 0.12.1 | 0.13.3 | 2026-12-15 | https://github.com/RAIT-09/obsidian-agent-client/releases | 2026-12-23 | 2027-02 |
| seo | 0.5.6 | 0.5.7 | 2026-09-17 | https://github.com/davidvkimball/obsidian-seo/releases | 2026-12-23 | 2027-02 |
