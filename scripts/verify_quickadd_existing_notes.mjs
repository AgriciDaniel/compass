#!/usr/bin/env node
// Runs the bundled QuickAdd's own template engine on every shipped Template choice,
// with a note already at the target path. The note must stay byte for byte the same
// and no chooser may appear. Synthetic vault in memory; no Obsidian app, no real notes.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";

const root = path.resolve(process.argv[2] || ".");
const pluginDir = path.join(root, ".obsidian/plugins/quickadd");
const settings = JSON.parse(fs.readFileSync(path.join(pluginDir, "data.json"), "utf8"));
let source = fs.readFileSync(path.join(pluginDir, "main.js"), "utf8");

// The bundle does not export its engine. Find the class that owns the existing-file
// decision and hand out a reference; no plugin code is changed.
const marker = source.indexOf("async getSelectedFileExistsMode()");
const classStart = source.lastIndexOf("class extends ", marker);
const engineName = marker > 0 && source.slice(0, classStart).match(/([\w$]+)=$/)?.[1];
if (!engineName) {
  console.error("FAIL QuickAdd's template engine was not found. The plugin changed: review this test.");
  process.exit(1);
}
source += `;module.exports.__engine=${engineName};`;

class TAbstractFile {}
class TFile extends TAbstractFile {
  constructor(filePath) {
    super();
    this.path = filePath;
    this.name = filePath.split("/").pop();
    this.extension = this.name.split(".").pop();
    this.basename = this.name.replace(/\.[^.]+$/, "");
  }
}
class TFolder extends TAbstractFile {
  constructor(folderPath) { super(); this.path = folderPath; this.name = folderPath.split("/").pop(); this.children = []; }
}
const problemsLog = [];
const moment = Object.assign(() => ({
  isValid: () => true, locale() { return this; }, clone() { return this; }, add() { return this; },
  format: (format) => ({ "YYYY-MM-DD": "2026-12-23", "gggg-[W]ww": "2026-W52", "YYYY-[Q]Q": "2026-Q4" })[format] || "2026-12-23",
}), { locale: () => "en", localeData: () => ({}), duration: () => ({ asMilliseconds: () => 0 }) });
const placeholder = () => new Proxy(class {}, { get: (target, key) => target[key] });
const known = {
  TAbstractFile, TFile, TFolder, moment,
  Notice: class {},
  normalizePath: (value) => value, Platform: {}, apiVersion: "1.13.1", requireApiVersion: () => true,
};
const obsidian = new Proxy(known, {
  get: (target, key) => {
    if (key in target || typeof key !== "string" || key === "__esModule") return target[key];
    return (target[key] = /^[A-Z]/.test(key) ? placeholder() : () => {});
  },
});
const editorModule = new Proxy({}, { get: (_, key) => (key === "__esModule" ? false : placeholder()) });
const nodeRequire = createRequire(import.meta.url);
const moduleBox = { exports: {} };
const sandbox = {
  module: moduleBox, exports: moduleBox.exports,
  require: (id) => id === "obsidian" ? obsidian : /^(@codemirror|@lezer)|^electron$/.test(id) ? editorModule : nodeRequire(id),
  console: { log() {}, debug() {}, info() {}, warn: (...args) => problemsLog.push(args), error: (...args) => problemsLog.push(args) },
  setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, URL, TextEncoder, TextDecoder,
  structuredClone, AbortController, performance, process, Buffer, navigator: { userAgent: "test", platform: "test" },
  Element: class {}, HTMLElement: class {}, Node: class {}, Event: class {}, HTMLMediaElement: class {},
};
sandbox.moment = moment;
sandbox.globalThis = sandbox.window = sandbox.self = sandbox;
vm.runInNewContext(source, sandbox, { filename: "quickadd/main.js" });
const Engine = moduleBox.exports.__engine;

const failures = [];
const choices = settings.choices.filter((choice) => choice.type === "Template");
for (const choice of choices) {
  const before = "SYNTHETIC ENTRY THAT MUST SURVIVE";
  const files = new Map([[choice.templatePath, "BLANK TEMPLATE"]]);
  const folders = new Set(choice.folder.folders);
  const opened = [], prompts = [], writes = [];
  const lookup = (filePath) => files.has(filePath) ? fileFor(filePath) : folders.has(filePath) ? new TFolder(filePath) : null;
  const cache = new Map();
  const fileFor = (filePath) => { if (!cache.has(filePath)) cache.set(filePath, new TFile(filePath)); return cache.get(filePath); };
  const write = async (file, text) => { writes.push(file.path ?? file); files.set(file.path ?? file, text); return fileFor(file.path ?? file); };
  const leaf = { openFile: async (file) => { opened.push(file.path); }, view: {}, getViewState: () => ({ type: "empty", state: {} }), setViewState: async () => {} };
  const app = {
    vault: {
      configDir: ".obsidian", getRoot: () => new TFolder(""),
      getAbstractFileByPath: lookup, getFileByPath: (p) => files.has(p) ? fileFor(p) : null,
      getFiles: () => [...files.keys()].map(fileFor), getMarkdownFiles: () => [...files.keys()].map(fileFor),
      getAllLoadedFiles: () => [...[...files.keys()].map(fileFor), ...[...folders].map((f) => new TFolder(f))],
      read: async (file) => files.get(file.path), cachedRead: async (file) => files.get(file.path),
      create: write, modify: write, createFolder: async (p) => folders.add(p),
      process: async (file, change) => write(file, change(files.get(file.path))), append: async (file, text) => write(file, files.get(file.path) + text),
      adapter: { exists: async (p) => files.has(p) || folders.has(p), read: async (p) => files.get(p), write, getResourcePath: (p) => p },
    },
    workspace: {
      getActiveFile: () => null, getActiveViewOfType: () => null, activeEditor: null, getLeaf: () => leaf,
      getMostRecentLeaf: () => leaf, iterateAllLeaves: () => {}, iterateRootLeaves: () => {}, getLeavesOfType: () => [], setActiveLeaf: () => {}, revealLeaf: async () => {}, on: () => ({}), trigger: () => {},
    },
    metadataCache: { getFileCache: () => ({}), getFirstLinkpathDest: () => null, on: () => ({}), offref: () => {} },
    fileManager: { getNewFileParent: () => new TFolder("") }, plugins: { plugins: {}, getPlugin: () => null }, commands: {},
  };
  const executor = {
    variables: new Map([["value", "Existing"], ["title", "Existing"]]), consumeAbortSignal: () => null, signalAbort: () => {}, execute: async () => {},
  };
  const plugin = { app, settings: { ...settings }, getTemplateFiles: () => [], saveSettings: async () => {} };
  const engine = new Engine(app, plugin, structuredClone(choice), executor, null);
  // The title typed by a person is not what this test is about.
  const title = choice.fileNameFormat.format.includes("{{DATE") ? null : "Existing";
  if (title) engine.formatter.formatFileName = async () => title;
  let target = null;
  const exists = app.vault.adapter.exists;
  app.vault.adapter.exists = async (p) => {
    if (!target && p.endsWith(".md") && p !== choice.templatePath) { target = p; files.set(p, before); }
    return exists(p);
  };
  // Observe QuickAdd's own decision, without replacing it.
  let mode = null;
  const decide = engine.getSelectedFileExistsMode;
  engine.getSelectedFileExistsMode = async function (...args) {
    if (this.choice.fileExistsBehavior?.kind !== "apply") { prompts.push("If the target file already exists"); throw new Error("QuickAdd would ask"); }
    return (mode = await decide.apply(this, args));
  };
  try { await engine.run(); } catch (error) { if (!prompts.length) prompts.push(error.stack || String(error)); }
  const problems = [];
  if (!target) problems.push("the engine never looked for the target note");
  if (prompts.length) problems.push(`asked: ${prompts[0]}`);
  if (target && files.get(target) !== before) problems.push("existing note changed");
  if (writes.length) problems.push(`wrote ${writes.join(", ")}`);
  if (mode !== "doNothing") problems.push(`mode ${mode}`);
  if (!opened.includes(target)) problems.push("existing note was not opened");
  if (problems.length) failures.push(`${choice.id} (${target}): ${problems.join("; ")}`);
  if (process.env.DEBUG_QUICKADD) console.log(choice.id, target, mode, opened, String(problemsLog.splice(0).flat()).slice(0, 400));
}
for (const failure of failures) console.error("FAIL", failure);
console.log(`${choices.length - failures.length} of ${choices.length} template choices keep an existing note`);
process.exit(failures.length || !choices.length ? 1 : 0);
