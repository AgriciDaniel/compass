#!/usr/bin/env python3
"""Synthetic, temporary-directory release safety tests. No live note reads."""
import importlib.util
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import hashlib
import zipfile
from verify_archive_restore import verify_archive, safe_name

HERE = pathlib.Path(__file__).resolve().parent
PRIVATE_SENTINEL = "SYNTHETIC_PRIVATE_SENTINEL"
spec = importlib.util.spec_from_file_location("builder", HERE / "build_template.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)

class ReleaseSafety(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="life-os-safety-")
        self.base = pathlib.Path(self.temp.name)
        self.live = self.base / "fixture"
        self.live.mkdir()
        self.output = self.base / "output"
    def tearDown(self):
        self.temp.cleanup()
    def test_unsafe_names(self):
        for name in ["..", ".", "../escape", "/absolute", "nested/name", ""]:
            with self.assertRaises(ValueError): builder.validate_destination(self.live, self.output, name)
    def test_overlap_and_existing(self):
        for output in [self.live, self.live / "build", self.base]:
            with self.assertRaises(ValueError): builder.validate_destination(self.live, output, "Candidate")
        (self.output / "Candidate").mkdir(parents=True)
        with self.assertRaises(ValueError): builder.validate_destination(self.live, self.output, "Candidate")
    def test_output_symlink(self):
        self.output.symlink_to(self.live, target_is_directory=True)
        with self.assertRaises(ValueError): builder.validate_destination(self.live, self.output, "Candidate")
    def test_safe_settings_before_copy(self):
        for plugin in ["obsidian-local-rest-api", "agent-client", "quickadd"]:
            folder = self.live / ".obsidian/plugins" / plugin
            folder.mkdir(parents=True)
            (folder / "data.json").write_text(json.dumps({"apiKey": PRIVATE_SENTINEL, "savedSessions": ["SYNTHETIC_SESSION"], "choices": [], "ai": {"providers": [{"apiKey": PRIVATE_SENTINEL}]}}))
        self.output.mkdir()
        builder.copy_tree(str(self.live), str(self.output))
        for file in self.output.rglob("data.json"):
            self.assertNotIn("SYNTHETIC_PRIVATE_SENTINEL", file.read_text())
            self.assertNotIn("SYNTHETIC_SESSION", file.read_text())
        agent = json.loads((self.output / ".obsidian/plugins/agent-client/data.json").read_text())
        self.assertFalse(agent["autoAllowPermissions"])
        self.assertFalse(agent["autoMentionActiveNote"])
    def test_source_symlink_rejected(self):
        (self.live / "link.md").symlink_to(HERE / "RELEASE.md")
        self.output.mkdir()
        with self.assertRaises(ValueError): builder.copy_tree(str(self.live), str(self.output))
    def test_verifier_redacts_live_state(self):
        p = self.live / ".obsidian/plugins/obsidian-local-rest-api"
        p.mkdir(parents=True)
        (p / "data.json").write_text(json.dumps({"apiKey": PRIVATE_SENTINEL}))
        result = subprocess.run([sys.executable, str(HERE / "verify_template.py"), str(self.live), "--json"], text=True, capture_output=True)
        self.assertEqual(result.returncode, 1)
        self.assertNotIn("SYNTHETIC_PRIVATE_SENTINEL", result.stdout + result.stderr)
        self.assertIn("content scan skipped", result.stdout)
    def test_manifest_is_inside_package(self):
        (self.live / "fixture.txt").write_text("synthetic")
        builder.manifest(str(self.live))
        self.assertIn("fixture.txt", (self.live / "MANIFEST.sha256").read_text())
        self.assertFalse((self.base / "MANIFEST.sha256").exists())
    def test_private_defaults_never_staged(self):
        for rel in ["Meta/Compass Config.md", "03 Planning/Life Theme.md", "08 Tasks/Tasks.md"]:
            path = self.live / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("SYNTHETIC_PRIVATE_SENTINEL")
        self.output.mkdir()
        builder.copy_tree(str(self.live), str(self.output))
        self.assertEqual(list(self.output.rglob("*.md")), [])
    def test_boards_do_not_bypass_personal_content_filter(self):
        for rel in ["04 Projects/Projects Board.md", "04 Projects/Private Board.md"]:
            path = self.live / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("## Private lane\n- [ ] SYNTHETIC_PRIVATE_SENTINEL")
        self.output.mkdir()
        builder.copy_tree(str(self.live), str(self.output))
        self.assertFalse((self.output / "04 Projects/Private Board.md").exists())
        self.assertNotIn("SYNTHETIC_PRIVATE_SENTINEL", (self.output / "04 Projects/Projects Board.md").read_text())
    @unittest.skipUnless((HERE / "template/defaults").is_dir(), "repository only")
    def test_personal_core_settings_never_staged(self):
        folder = self.live / ".obsidian"
        (folder / "snippets").mkdir(parents=True)
        for name in ["app", "appearance", "hotkeys", "types", "webviewer"]:
            (folder / (name + ".json")).write_text(json.dumps({"private": PRIVATE_SENTINEL}))
        (folder / "snippets/private.css").write_text(PRIVATE_SENTINEL)
        (folder / "snippets/lifeos.css").write_text("/* shipped */")
        (self.live / ".claude").mkdir()
        (self.live / ".claude/settings.json").write_text(json.dumps({"private": PRIVATE_SENTINEL}))
        (self.live / ".claude/settings.local.json").write_text(json.dumps({"private": PRIVATE_SENTINEL}))
        self.output.mkdir()
        builder.copy_tree(str(self.live), str(self.output))
        builder.reset_defaults(str(self.output))
        for file in self.output.rglob("*"):
            if file.is_file(): self.assertNotIn(PRIVATE_SENTINEL, file.read_text(), file.name)
        self.assertTrue((self.output / ".obsidian/snippets/lifeos.css").is_file())
        self.assertFalse((self.output / ".obsidian/snippets/private.css").exists())
        self.assertTrue((self.output / ".claude/settings.json").is_file())
        self.assertFalse((self.output / ".claude/settings.local.json").exists())
    @unittest.skipUnless((HERE / "template/defaults").is_dir(), "repository only")
    def test_repository_uses_the_reviewed_defaults(self):
        root, defaults = HERE.parent, HERE / "template/defaults"
        for file in [*(defaults / ".obsidian").glob("*.json"), defaults / ".claude/settings.json", defaults / ".claude-obsidian.json"]:
            self.assertEqual(file.read_text(), (root / file.relative_to(defaults)).read_text(), file.name)
        for board in builder.BOARD_DEFAULTS:
            self.assertEqual(builder.empty_board(board), (root / board).read_text(), board)
    def test_agent_key_file_never_staged(self):
        # Antigravity CLI reads MCP servers, with their key, from this file in the vault.
        (self.live / ".agents/nested").mkdir(parents=True)
        for name in ["mcp_config.json", "mcp_config.json.bak", "nested/mcp_config.json"]:
            (self.live / ".agents" / name).write_text(json.dumps({"key": PRIVATE_SENTINEL}))
        (self.live / "Guide").mkdir()
        (self.live / "Guide/kept.md").write_text("synthetic")
        self.output.mkdir()
        builder.copy_tree(str(self.live), str(self.output))
        self.assertTrue((self.output / "Guide/kept.md").is_file())
        self.assertEqual([p.as_posix() for p in self.output.rglob("*") if ".agents" in p.parts], [])
        result = subprocess.run([sys.executable, str(HERE / "verify_template.py"), str(self.live)], text=True, capture_output=True)
        self.assertEqual(result.returncode, 1)
        self.assertIn("content scan skipped", result.stdout)
        self.assertNotIn(PRIVATE_SENTINEL, result.stdout + result.stderr)
    def test_archive_path_rules(self):
        for path in ["../escape", "/absolute", "root/../escape", "root\\escape", "C:/escape", "root//file"]:
            self.assertFalse(safe_name(path))
        self.assertTrue(safe_name("Candidate/Guide/Start Here.md"))
    def test_restore_rejects_traversal_and_bad_hash(self):
        archive = self.base / "unsafe.zip"
        with zipfile.ZipFile(archive, "w") as bundle:
            bundle.writestr("../escape", "synthetic")
        checksum = pathlib.Path(str(archive) + ".sha256")
        checksum.write_text(hashlib.sha256(archive.read_bytes()).hexdigest() + "  " + archive.name)
        with self.assertRaises(ValueError): verify_archive(archive)
        checksum.write_text("0" * 64 + "  " + archive.name)
        with self.assertRaises(ValueError): verify_archive(archive)

# .github and the reviewed defaults exist in the repository only, not in a built copy.
@unittest.skipUnless((HERE.parent / ".github").is_dir(), "repository only")
class MaintainerDocs(unittest.TestCase):
    root = HERE.parent
    def docs(self):
        for file in ["README.md", "CONTRIBUTING.md", "SECURITY.md", "scripts/RELEASE.md", ".github/PULL_REQUEST_TEMPLATE.md"]:
            yield file, (self.root / file).read_text()
    def test_documented_builds_can_run(self):
        found = 0
        for name, text in self.docs():
            for command in re.findall(r"^python3 scripts/build_template\.py (.+)$", text, re.M):
                found += 1
                with self.subTest(file=name, command=command):
                    self.assertIn("--version", command)
                    output = (self.root / re.search(r"--out (\S+)", command).group(1)).resolve()
                    self.assertNotIn(self.root.resolve(), [output, *output.parents], "output must be outside the vault")
        self.assertGreaterEqual(found, 3)
    def test_docs_never_verify_the_checkout(self):
        for name, text in self.docs():
            self.assertNotRegex(text, r"verify_template\.py \.(?![./\w])", name + ": only a build has a manifest, so this always fails")
    # Where agent tools keep settings, sessions and keys inside a project. A name nobody has thought of
    # yet stands at the end: the rules allow known names, they do not chase new ones.
    AGENT_FILES = [
        ".mcp.json", ".claude/settings.local.json", ".claude/agents/private.md", ".agents/mcp_config.json", ".codex/config.toml", ".codex/auth.json",
        ".gemini/settings.json", ".gemini/config/mcp_config.json", ".cursor/mcp.json", ".cursor/rules/private.mdc", ".vscode/mcp.json",
        ".opencode/config.json", ".kiro/settings/mcp.json", ".vibe/config.toml", ".hermes/config.yaml", ".env", ".env.local",
        "Guide/.codex/config.toml", "mcp.json", "mcp_config.json", "opencode.json", "opencode.jsonc", ".tool-of-next-year/keys.json",
    ]
    def git(self, *arguments):
        return subprocess.run(["git", *arguments], cwd=self.root, text=True, capture_output=True)
    @unittest.skipUnless((HERE.parent / ".git").exists(), "needs a git checkout")
    def test_git_ignores_files_that_hold_keys(self):
        for file in self.AGENT_FILES:
            with self.subTest(file=file):
                self.assertEqual(self.git("check-ignore", "-q", "--no-index", file).returncode, 0, file + " could be committed")
                self.assertEqual(self.git("ls-files", file).stdout, "")
        self.assertEqual(self.git("ls-files", "--cached", "--ignored", "--exclude-standard").stdout, "", "a file of the template is ignored")
    def test_nothing_private_reaches_the_build_or_the_zip(self):
        marker = "-".join(["SYNTHETIC", "MARKER", "7F3A"])  # joined here, because this file ships too
        private = self.AGENT_FILES + [
            "Finances/accounts.md", "private note.md", ".obsidian/.hidden/state.json", ".obsidian/private.json", ".obsidian/workspace.json",
            ".obsidian/plugins/quickadd/.env", ".obsidian/plugins/unknown-plugin/data.json", ".obsidian/plugins/agent-client/sessions/one.json",
            "Meta/Agent Chats/chat.md", "Meta/attachments/photo.txt", "01 Journal/Daily/2020-01-01.md", "05 People/Private.md", "inbox/clip.md", "wiki/sources/private.md",
            # Visible files inside folders that do ship.
            "Guide/mine.md", "Guide/mcp.json", "Meta/mine.md", "Templates/mine.md", "scripts/mine.txt", "00 Dashboards/mine.md", "09 Reading/mine.md",
            ".obsidian/plugins/unknown-plugin/main.js", ".obsidian/snippets/mine/lifeos.css", "04 Projects/My example.md",
        ]
        with tempfile.TemporaryDirectory(prefix="life-os-marker-") as temp:
            live, out = pathlib.Path(temp, "live"), pathlib.Path(temp, "out")
            shutil.copytree(self.root, live, ignore=shutil.ignore_patterns(".git", "__pycache__"))
            for file in private:
                target = live / file
                target.parent.mkdir(parents=True, exist_ok=True)
                # The last one carries the tag of the template's own example notes.
                target.write_text(f"---\ntags:\n  - example\n---\n{marker}\n" if file.endswith("My example.md") else json.dumps({"note": marker}))
            built = subprocess.run([sys.executable, str(HERE / "build_template.py"), "--live", str(live), "--out", str(out), "--name", "Marked", "--version", "1.1.0", "--zip"],
                                   text=True, capture_output=True)
            self.assertEqual(built.returncode, 0, built.stdout[-600:] + built.stderr[-600:])
            files = [file for file in (out / "Marked").rglob("*") if file.is_file()]
            self.assertGreater(len(files), 200)
            self.assertEqual([str(file.relative_to(out)) for file in files if marker.encode() in file.read_bytes()], [])
            with zipfile.ZipFile(out / "Marked-template-v1.1.0.zip") as bundle:
                self.assertEqual([name for name in bundle.namelist() if marker.encode() in bundle.read(name)], [])
            # The verifier is a second lock: it refuses such a file even if the builder let it through.
            for file, answer in [("Guide/.codex/config.toml", "no hidden files beyond"), (".codex/config.toml", "content scan skipped")]:
                stray = out / "Marked" / file
                stray.parent.mkdir(parents=True)
                stray.write_text(marker)
                result = subprocess.run([sys.executable, str(HERE / "verify_template.py"), str(out / "Marked")], text=True, capture_output=True)
                self.assertEqual(result.returncode, 1)
                self.assertIn(answer, result.stdout)
                shutil.rmtree(stray.parent)
    @unittest.skipUnless((HERE.parent / ".git").exists(), "needs a git checkout")
    def test_every_top_level_name_is_shipped_or_held_back_on_purpose(self):
        tracked = {name.split("/")[0] for name in self.git("-c", "core.quotepath=off", "ls-files").stdout.splitlines()}
        # .claude and .claude-obsidian.json ship from the reviewed defaults.
        self.assertEqual(tracked - {".github", ".claude", ".claude-obsidian.json"}, set(builder.TOP_LEVEL))
    @unittest.skipUnless((HERE.parent / ".git").exists(), "needs a git checkout")
    def test_the_list_of_template_files_is_complete(self):
        listed = (HERE / "template/files.txt").read_text(encoding="utf-8")
        self.assertEqual(listed, self.git("-c", "core.quotepath=off", "ls-files").stdout, "run: git -c core.quotepath=off ls-files > scripts/template/files.txt")
    def test_ci_is_pinned_supported_and_complete(self):
        workflow = (self.root / ".github/workflows/verify.yml").read_text()
        for action in re.findall(r"uses: (\S+)", workflow):
            self.assertRegex(action, r"@[0-9a-f]{40}$")
        self.assertGreaterEqual(int(re.search(r'node-version: "(\d+)', workflow).group(1)), 22)
        for script in (self.root / "scripts").glob("verify_*"):
            # The two browser fixtures need Playwright and run by hand.
            if script.name not in ("verify_brain_view.mjs", "verify_dashboard_view.mjs"):
                self.assertIn(script.name, workflow)
    def test_facts_ledger_is_complete(self):
        text = (self.root / "scripts/FACTS.md").read_text()
        rows = [[cell.strip() for cell in line.strip("|").split("|")] for line in text.splitlines() if re.match(r"\| (?!Fact |Plugin |---)", line)]
        self.assertGreater(len(rows), 15)
        for row in rows:
            with self.subTest(row=row[0]):
                self.assertTrue(any("https://" in cell for cell in row))
                self.assertRegex(row[-2], r"^20\d\d-\d\d-\d\d$")
                self.assertRegex(row[-1], r"^20\d\d-\d\d$")
        for manifest in (self.root / ".obsidian/plugins").glob("*/manifest.json"):
            plugin = json.loads(manifest.read_text())
            if plugin["id"] != "life-os-app":
                self.assertIn("| %s | %s |" % (plugin["id"], plugin["version"]), text)

if __name__ == "__main__":
    unittest.main()
