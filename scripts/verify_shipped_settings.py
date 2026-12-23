#!/usr/bin/env python3
"""Compare what the guides promise with the settings that ship.

    python3 scripts/verify_shipped_settings.py .                 the repository
    python3 scripts/verify_shipped_settings.py ../out/Candidate  a built copy

Reads files only. It does not open Obsidian.
"""
import json
import re
import sys
from pathlib import Path

HOTKEY_COMMANDS = {
    "Open the Life OS application": "life-os-app:open-home",
    "Open universal Capture": "life-os-app:open-capture",
    "Create or open today's daily note": "quickadd:choice:lifeos-daily",
    "Create or open this week's note": "quickadd:choice:lifeos-weekly",
    "Create or open this quarter's note": "quickadd:choice:lifeos-quarterly",
    "Journal entry": "quickadd:choice:lifeos-journal",
    "Log a win": "quickadd:choice:lifeos-win",
    "Gratitude": "quickadd:choice:lifeos-gratitude",
    "Add task to the master list": "quickadd:choice:lifeos-task",
    "Daily Questions Prompt": "templater-obsidian:Templates/Daily Questions Prompt.md",
}


# Statements that stopped being true. Sources and dates read: scripts/FACTS.md
RETIRED = {
    "Codex, Gemini CLI": "Gemini CLI no longer serves personal logins; name Antigravity CLI",
    "Codex or Gemini CLI": "Gemini CLI no longer serves personal logins; name Antigravity CLI",
    "Codex, or Gemini CLI": "Gemini CLI no longer serves personal logins; name Antigravity CLI",
    "Codex, and Gemini alike": "Gemini CLI no longer serves personal logins; name Antigravity CLI",
    '- "gemini"': "Gemini CLI no longer serves personal logins; name Antigravity CLI",
    "~/.gemini/settings.json": "Antigravity reads ~/.gemini/config/mcp_config.json",
    '"httpUrl"': "Antigravity does not support httpUrl; use serverUrl",
    "and a Claude account or API key": "the free Claude plan does not include Claude Code",
    "maintainer-documented alternative": "the plugin documents AppImage or .deb instead of Flatpak",
    "51736": "the Vault Lens quickstart now says 51361",
    "titles not verified": "the video titles are known",
}


def problems(root):
    root = Path(root)
    found = []
    for path in sorted(root.rglob("*.md")):
        rel = path.relative_to(root).as_posix()
        if rel in ("CHANGELOG.md", "scripts/FACTS.md") or rel.startswith(("scripts/template/", "build/", ".git/")):
            continue
        body = path.read_text(encoding="utf-8")
        found += ["%s still says %r: %s" % (rel, phrase, why) for phrase, why in RETIRED.items() if phrase in body]

    def expect(ok, message):
        if not ok:
            found.append(message)

    def text(rel):
        path = root / rel
        return path.read_text(encoding="utf-8") if path.is_file() else ""

    def data(rel):
        try:
            return json.loads(text(rel) or "{}")
        except ValueError:
            found.append("%s is not valid JSON" % rel)
            return {}

    start = text("README.md").split("## Quick start")[-1].split("\n2. ")[0]
    expect("Download the zip from Releases, or clone this repository." in start, "README quick start does not offer both the release zip and a clone")
    expect("1.0.2 zip does not have the Life OS application" in start, "README quick start does not say what the release zip lacks")

    expect("Overwrite file" in start and "**Do nothing**" in start, "README step 1 offers the 1.0.2 zip without its overwrite fault and the way around it")

    # Hotkeys: the table in Guide/02 and hotkeys.json say the same, both ways.
    promised = {}
    for keys, action in re.findall(r"^\| Ctrl/Cmd\+(\S+) \| (.+?) \|$", text("Guide/02 Plugins.md"), re.M):
        command = next((c for a, c in HOTKEY_COMMANDS.items() if action.startswith(a)), None)
        expect(command, "hotkey table row has no known command: %s" % action)
        promised[command] = "Mod+" + keys
    shipped = {command: "+".join(binding[0]["modifiers"] + [binding[0]["key"]])
               for command, binding in data(".obsidian/hotkeys.json").items() if binding}
    expect(len(promised) == len(HOTKEY_COMMANDS), "hotkey table lists %d of %d hotkeys" % (len(promised), len(HOTKEY_COMMANDS)))
    for command in sorted(set(promised) | set(shipped), key=str):
        expect(promised.get(command) == shipped.get(command),
               "hotkey %s: guide says %s, ships %s" % (command, promised.get(command), shipped.get(command)))

    # Boards: lanes as in Guide/13, in order. Kanban turns every heading into a lane.
    rows = re.findall(r"^\| `([^`]+ Board)` \| (.+?) \|", text("Guide/13 Kanban Boards.md"), re.M)
    expect(len(rows) == 5, "Guide/13 lists %d boards, expected 5" % len(rows))
    lanes = []
    for name, cell in rows:
        lanes = lanes if cell == "same" else [lane.strip() for lane in cell.split("\u2192")]
        board = text(name + ".md")
        headings = re.findall(r"^#+ (.+?)\s*$", board, re.M)
        expect(headings == lanes, "%s lanes: guide says %s, ships %s" % (name, lanes, headings))
        block = re.search(r"^%% kanban:settings\n```\n(.+)\n```\n%%", board, re.M)
        try:
            settings = json.loads(block.group(1)) if block else {}
        except ValueError:
            settings = {}
        expect(settings.get("new-note-folder") == name.rsplit("/", 1)[0], "%s: new cards do not become notes in its own folder" % name)
        template = settings.get("new-note-template", "")
        expect(template and (root / template).is_file(), "%s: note template missing from board settings" % name)

    # Captures: a heading QuickAdd inserts after must exist, because it will not create one.
    for choice in data(".obsidian/plugins/quickadd/data.json").get("choices", []):
        after, target = choice.get("insertAfter") or {}, choice.get("captureTo") or ""
        if after.get("enabled") and not after.get("createIfNotFound"):
            source = "Templates/Daily Note.md" if "{{DATE" in target else target
            expect(after["after"].strip() in [line.strip() for line in text(source).splitlines()],
                   "capture %s: no \"%s\" in %s" % (choice["id"], after["after"], source))

    kanban = data(".obsidian/plugins/obsidian-kanban/data.json")
    for key, value in {"date-trigger": "@", "link-date-to-daily-note": True, "show-relative-date": True, "prepend-archive-date": True}.items():
        expect(kanban.get(key) == value, "Kanban default %s differs from Guide/13" % key)

    snippets = data(".obsidian/appearance.json").get("enabledCssSnippets", [])
    for name in ("lifeos", "vault-colors"):
        expect(name in snippets, "CSS snippet %s is not switched on" % name)
        expect((root / ".obsidian/snippets" / (name + ".css")).is_file(), "CSS snippet %s is missing" % name)

    viewer = data(".obsidian/webviewer.json")
    expect(viewer == {"openExternalURLs": True, "enableAdblocking": True, "markdownPath": "07 Library"},
           "Web viewer settings differ from Guide/16: %s" % viewer)

    app = data(".obsidian/app.json")
    expect(app.get("attachmentFolderPath") == "Meta/attachments", "attachments do not go to Meta/attachments")
    expect(app.get("alwaysUpdateLinks") is True, "links are not updated when a note is renamed")

    agent = data(".obsidian/plugins/agent-client/data.json")
    export = agent.get("exportSettings", {})
    expect(agent.get("defaultAgentId") == "claude-code-acp", "Agent Client has no default agent")
    expect(export.get("defaultFolder") == "Meta/Agent Chats", "chat export folder differs from Guide/14")
    expect(export.get("frontmatterTag") == "agent-client", "chat export tag differs from Guide/14")
    expect(export.get("autoExportOnNewChat") is False and export.get("autoExportOnCloseChat") is False, "chat auto-export is not off")

    # "ask" wins over any "allow" a person has elsewhere, so these always stop for a yes in Claude Code.
    rules = data(".claude/settings.json").get("permissions", {})
    risky = {"mcp__obsidian__" + tool for tool in ("vault_write", "vault_move", "vault_copy", "vault_delete", "command_execute")}
    expect(risky <= set(rules.get("ask", [])), "Claude Code does not always ask before: %s" % ", ".join(sorted(risky - set(rules.get("ask", [])))))
    expect(not risky & set(rules.get("allow", [])), "a risky tool is pre-approved")

    for rel in (".claude/settings.json", ".claude-obsidian.json"):
        expect(data(rel), "%s is promised by the README but does not ship" % rel)
    return found


if __name__ == "__main__":
    result = problems(sys.argv[1] if len(sys.argv) > 1 else ".")
    for item in result:
        print("FAIL", item)
    print("Shipped settings match the guides" if not result else "%d settings differ from the guides" % len(result))
    sys.exit(1 if result else 0)
