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
