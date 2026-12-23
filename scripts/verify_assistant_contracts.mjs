#!/usr/bin/env node
// Read system workflow definitions only. Never connects to an agent or provider.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const root = path.resolve(process.argv[2] || ".");
const source = fs.readFileSync(path.join(root, "00 Dashboards/Assistant.md"), "utf8");
const buttons = [...source.matchAll(/```agent\n([\s\S]*?)```/g)];
assert.equal(buttons.length, 16, "All 16 assistant workflows must remain available");
for (const [, block] of buttons) {
  assert.match(block, /^autoSend: false$/m, "Workflow must require a separate send action");
  assert.match(block, /^type: button$/m);
  const promptPath = block.match(/Read (Prompts\/[^"\n]+?\.md) with vault_read/);
  assert.ok(promptPath, "Workflow must name a local prompt");
  assert.ok(fs.existsSync(path.join(root, promptPath[1])), "Named prompt must exist");
}
assert.match(source, /## Before you send/);
assert.match(source, /policy, not a technical guarantee/);
assert.match(source, /noteContext: hosting/);
assert.match(source, /not proof of authentication/);

// Prompts, rules and guides have to agree with each other and with the tools that exist.
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const problems = [];
const expect = (ok, message) => { if (!ok) problems.push(message); };
const TOOLS = ["active_file_get_path", "command_execute", "command_list", "open_file", "search_query", "search_simple", "tag_list",
  "vault_append", "vault_copy", "vault_delete", "vault_get_document_map", "vault_list", "vault_move", "vault_patch", "vault_read", "vault_write"];
const quickAddIds = JSON.parse(read(".obsidian/plugins/quickadd/data.json")).choices.map((choice) => choice.id);
const agents = read("AGENTS.md"), library = read("Guide/20 Prompt Library.md");
const groundRules = new Set();
// QuickAdd creates notes. A bare empty file relies on a Templater trigger that release 1.0.2 found unreliable.
const EMPTY_NOTE = /(create|creates) (an |them )?empty( note| file)?|let Templater fill|wait (two seconds|for Templater)/i;
for (const name of fs.readdirSync(path.join(root, "Prompts")).filter((file) => file.endsWith(".md"))) {
  const note = read(`Prompts/${name}`);
  const listed = [...note.split("\nagents:")[0].matchAll(/^  - "([a-z_]+)"$/gm)].map((match) => match[1]);
  const field = (key) => note.match(new RegExp(`^${key}: "(.*)"$`, "m"))?.[1] || "";
  const lines = note.split("## Prompt\n")[1].split("\n");
  groundRules.add(lines.find((line) => line.startsWith("Ground rules:")));
  const job = lines.filter((line) => !line.startsWith("Ground rules:")).join("\n");
  const used = TOOLS.filter((tool) => new RegExp(`\\b${tool}\\b`).test(job));
  for (const tool of used) expect(listed.includes(tool), `${name}: uses ${tool} but does not list it under tools`);
  expect(!used.includes("vault_write"), `${name}: uses vault_write, which its ground rules forbid`);
  expect(!EMPTY_NOTE.test(job), `${name}: creates an empty note and hopes Templater fills it`);
  const writes = used.some((tool) => /^vault_(append|patch|write|move|copy|delete)$/.test(tool));
  expect(!(field("risk") === "read-only" && (writes || field("writes") !== "none")), `${name}: marked read-only but can write`);
  const row = library.split("\n").find((line) => line.includes(`[[${name.slice(0, -3)}]]`)) || "";
  expect(row.split("|").at(-2)?.trim().startsWith(field("risk")), `${name}: Guide/20 gives another risk than the prompt (${field("risk")})`);
}
expect(groundRules.size === 1, "Prompts do not share one ground rules line");
for (const id of quickAddIds) expect(agents.includes(`\`${id}\``) || agents.includes(`:${id}\``), `AGENTS.md does not name the command ${id}`);
expect(!EMPTY_NOTE.test(agents), "AGENTS.md: creates an empty note and hopes Templater fills it");
expect(!agents.includes("One approval covers one change"), "AGENTS.md: one approval per change, but prompts 02, 06 and 16 ask once for a list");
const health = read("Prompts/15 Vault Health Check.md");
expect(/ask me[^.]*\.mcp\.json/i.test(health), "Prompts/15: vault_list never returns names that start with a dot, so the person has to look for .mcp.json");
expect(!/plugin is configured to read meta_description/.test(read("Prompts/11 SEO Pre-publish Audit.md")) ||
  JSON.parse(read(".obsidian/plugins/seo/data.json")).descriptionProperty === "meta_description", "Prompts/11: the SEO plugin is not configured to read meta_description");
const config = read("Meta/Compass Config.md").split("\n---")[0];
for (const rel of fs.readdirSync(path.join(root, "Guide")).filter((file) => file.endsWith(".md"))) {
  const names = new Set([...read(`Guide/${rel}`).matchAll(/`((?:habit|wheel)_[a-z]+)`/g)].map((match) => match[1]));
  for (const key of names) expect(key === "wheel_areas" || config.includes(`- ${key}\n`) || config.endsWith(`- ${key}`), `Guide/${rel}: ${key} is not a shipped property`);
}
expect(/Compass Config/.test(read("Guide/06 Workflow - Habit Tracking.md").split("## Change the habits")[1].split("\n## ")[0]), "Guide/06: habits are changed in Compass Config, not in the template");
expect(/`\.raw\/`[^.]*doctor|doctor[^.]*`\.raw\/`/.test(read("Guide/15 claude-obsidian.md")), "Guide/15: does not say why doctor reports a missing .raw/ folder");
assert.deepEqual(problems, [], `\n${problems.map((problem) => `FAIL ${problem}`).join("\n")}\n`);
console.log("Assistant contracts passed: 16 explicit non-auto-send workflows, local prompt paths, context and authority disclosure. Native client behavior not tested.");
