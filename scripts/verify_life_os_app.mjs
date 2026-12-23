#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(process.argv[2] || ".");
const pluginDir = path.join(root, ".obsidian/plugins/life-os-app");
const mainPath = path.join(pluginDir, "main.js");
const cssPath = path.join(pluginDir, "styles.css");
const manifestPath = path.join(pluginDir, "manifest.json");
const communityPath = path.join(root, ".obsidian/community-plugins.json");
const quickAddPath = path.join(root, ".obsidian/plugins/quickadd/data.json");
const noticesPath = path.join(root, "THIRD_PARTY_NOTICES.md");
const setupViewPath = path.join(root, "Meta/views/setup.js");
const hotkeysPath = path.join(root, ".obsidian/hotkeys.json");

const results = [];
const check = (name, condition, detail = "") => {
  results.push({ name, ok: Boolean(condition), detail });
};
const read = (file) => fs.readFileSync(file, "utf8");
const readJson = (file) => JSON.parse(read(file));

for (const file of [mainPath, cssPath, manifestPath, communityPath, quickAddPath, noticesPath, setupViewPath, hotkeysPath]) {
  check(`present: ${path.relative(root, file)}`, fs.existsSync(file));
}

if (results.some((result) => !result.ok)) {
  finish();
}

const source = read(mainPath);
const css = read(cssPath);
const manifest = readJson(manifestPath);
const community = readJson(communityPath);
const quickAdd = readJson(quickAddPath);
const notices = read(noticesPath);
const setupView = read(setupViewPath);
const hotkeys = readJson(hotkeysPath);

check("manifest id", manifest.id === "life-os-app", String(manifest.id));
check("manifest is mobile-capable", manifest.isDesktopOnly === false);
check("plugin enabled", community.includes("life-os-app"));
check(
  "notice version matches manifest",
  notices.includes(`| life-os-app | ${manifest.version} |`),
  manifest.version
);
check(
  "Setup verifies the Life OS application",
  setupView.includes('["life-os-app", "Life OS"]') &&
    setupView.includes('findCommand("life-os-app:open-home")')
);
check(
  "canonical Projects folder restored",
  fs.existsSync(path.join(root, "04 Projects/Projects Board.md")) &&
    !fs.existsSync(path.join(root, "05 People/04 Projects/Projects Board.md"))
);
check(
  "primary Life OS hotkeys configured",
  Array.isArray(hotkeys["life-os-app:open-home"]) &&
    Array.isArray(hotkeys["life-os-app:open-capture"])
);

try {
  new vm.Script(source, { filename: mainPath });
  check("JavaScript parses", true);
} catch (error) {
  check("JavaScript parses", false, error.message);
}

const configuredCommands = new Set(
  (quickAdd.choices || []).map((choice) => `quickadd:choice:${choice.id}`)
);
const referencedCommands = new Set(
  [...source.matchAll(/quickadd:choice:[a-z0-9-]+/g)].map((match) => match[0])
);
const missingCommands = [...referencedCommands].filter(
  (command) => !configuredCommands.has(command)
);
const quickAddById = new Map(
  (quickAdd.choices || []).map((choice) => [choice.id, choice])
);
const recordChoiceContracts = [
  ["lifeos-new-project", "Templates/Project.md", "04 Projects"],
  ["lifeos-new-person", "Templates/Person.md", "05 People"],
  ["lifeos-new-newsletter", "Templates/Newsletter.md", "06 Writing/Newsletters"],
  ["lifeos-new-video", "Templates/YouTube Script.md", "06 Writing/YouTube Scripts"],
  ["lifeos-new-article", "Templates/Article.md", "06 Writing/Articles"],
  ["lifeos-new-course-lesson", "Templates/Course Lesson.md", "06 Writing/Course Content"],
  ["lifeos-new-book", "Templates/Book Note.md", "07 Library/Book Notes"],
  ["lifeos-new-study-note", "Templates/Study Note.md", "09 Reading/Study Notes"],
];
const invalidRecordChoices = recordChoiceContracts.filter(
  ([id, templatePath, folder]) => {
    const choice = quickAddById.get(id);
    return !(
      choice?.type === "Template" &&
      choice.command === true &&
      choice.templatePath === templatePath &&
      choice.folder?.folders?.includes(folder) &&
      choice.fileNameFormat?.format?.includes("{{VALUE:") &&
      choice.fileExistsBehavior?.kind === "apply" &&
      choice.fileExistsBehavior?.mode === "doNothing"
    );
  }
);
check(
  "record creation input contracts",
  invalidRecordChoices.length === 0,
  invalidRecordChoices.map(([id]) => id).join(", ")
);
check(
  "QuickAdd commands resolve",
  missingCommands.length === 0,
  missingCommands.join(", ")
);

const referencedPaths = new Set(
  [...source.matchAll(/(?:path:\s*|openPath\()"([^"]+\.md)"/g)].map(
    (match) => match[1]
  )
);
const missingPaths = [...referencedPaths].filter(
  (file) => !fs.existsSync(path.join(root, file))
);
check("dashboard paths resolve", missingPaths.length === 0, missingPaths.join(", "));

const classNames = new Set(
  [...source.matchAll(/life-os-[a-z0-9-]+/g)].map((match) => match[0])
);
const missingStyles = [...classNames].filter(
  (className) => !css.includes(`.${className}`)
);
check("application classes are styled", missingStyles.length === 0, missingStyles.join(", "));

const prohibitedCapabilities = [
  "fetch",
  "requestUrl",
  "XMLHttpRequest",
  "WebSocket",
  "child_process",
  "vault.create",
  "vault.modify",
  "vault.process",
  "vault.delete",
  "vault.trash",
  "adapter.write",
  "adapter.remove",
];
const capabilityHits = prohibitedCapabilities.filter((term) => source.includes(term));
check(
  "no network, process, or direct vault-write capability",
  capabilityHits.length === 0,
  capabilityHits.join(", ")
);

const fakeDocument = { activeElement: null };
class FakeElement {
  constructor(tag = "div", options = {}) {
    this.tag = tag;
    this.options = options;
    this.children = [];
    this.handlers = {};
    this.scrollTop = 0;
    this.ownerDocument = fakeDocument;
  }

  // As in a browser: emptying loses the scroll position and the focus inside.
  empty() {
    if (this.contains(fakeDocument.activeElement)) fakeDocument.activeElement = null;
    this.children = [];
    this.scrollTop = 0;
  }

  get tagName() { return this.tag.toUpperCase(); }
  get className() { return this.options.cls || ""; }
  get textContent() { return (this.ownText ?? this.options.text ?? "") + this.children.map((child) => child.textContent).join(""); }
  set textContent(text) { this.ownText = text; }
  getAttribute(name) { return this.options.attr?.[name] ?? null; }
  contains(other) { return other === this || this.children.some((child) => child.contains(other)); }
  focus() { fakeDocument.activeElement = this; }
  // Tag names, [attribute] and details[open], which is all the app asks for.
  querySelectorAll(selector) {
    const wanted = selector.split(",").map((part) => part.trim().match(/^([a-z]*)(?:\[([a-z-]+)\])?$/i));
    return this.children.flatMap((child) => [
      ...(wanted.some(([, tag, name]) => (!tag || child.tag === tag.toLowerCase()) &&
        (!name || (name === "open" ? child.open === true : child.getAttribute(name) !== null))) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }

  addClass(name) { this.options.cls = `${this.options.cls || ""} ${name}`.trim(); }
  setAttribute(name, value) { this.options.attr = { ...this.options.attr, [name]: value }; }

  toHTML() {
    const escape = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const attrs = { ...this.options.attr, ...(this.options.cls ? { class: this.options.cls } : {}) };
    return `<${this.tag} ${Object.entries(attrs).map(([key, value]) => `${key}="${escape(value)}"`).join(" ")}>${escape(this.options.text || "")}${this.children.map((child) => child.toHTML()).join("")}</${this.tag}>`;
  }

  createDiv(options = {}) {
    return this.createEl("div", options);
  }

  createSpan(options = {}) {
    return this.createEl("span", options);
  }

  createEl(tag, options = {}) {
    const child = new FakeElement(tag, options);
    this.children.push(child);
    return child;
  }

  addEventListener(name, handler) {
    this.handlers[name] = handler;
  }
}

class Component {
  // Child rendering is exercised in the real-browser fixture, not this DOM stub.
  addChild(child) { (this.children ||= new Set()).add(child); }
  removeChild(child) { this.children?.delete(child); }
  registerDomEvent(element, name, handler) {
    this.registered = (this.registered || 0) + 1;
    element.addEventListener(name, handler);
  }

  registerEvent(event) {
    return event;
  }

  registerInterval(id) {
    return id;
  }
}

class ItemView extends Component {
  constructor(leaf) {
    super();
    this.leaf = leaf;
    this.app = leaf.app;
    this.contentEl = new FakeElement();
  }
}

// As in Obsidian's API: a Modal is not a Component and has no registerDomEvent.
class Modal {
  constructor(app) {
    this.app = app;
    this.contentEl = new FakeElement();
    Modal.lastOpened = this;
  }

  open() {
    this.onOpen();
  }

  close() {
    this.onClose();
  }
}

class Plugin extends Component {
  registerView(type, factory) {
    this.views = this.views || new Map();
    this.views.set(type, factory);
    this.viewType = type;
    this.viewFactory = factory;
  }

  addRibbonIcon(icon, name, callback) {
    this.ribbon = { icon, name, callback };
  }

  addCommand(command) {
    this.commands = this.commands || [];
    this.commands.push(command);
  }
}

class TFile {
  constructor(filePath = "") {
    this.path = filePath;
  }
}

class Notice {}

// Obsidian sets moment to the app language. In Arabic and others, dates then come out in local digits.
const clock = {
  today: "2026-09-09",
  arabic: false,
  ticks: [],
  timers: [],
  show: (text) => clock.arabic ? text.replace(/[0-9]/g, (digit) => String.fromCharCode(0x660 + Number(digit))) : text,
  plain: (text) => text.replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x660)),
};

try {
  const moduleBox = { exports: {} };
  vm.runInNewContext(
    source,
    {
      module: moduleBox,
      exports: moduleBox.exports,
      setInterval: (callback) => clock.ticks.push(callback),
      setTimeout: (callback) => clock.timers.push(callback),
      clearTimeout: (id) => { if (id) clock.timers[id - 1] = () => {}; },
      require(id) {
        if (id !== "obsidian") {
          throw new Error(`Unexpected dependency: ${id}`);
        }
        return {
          ItemView,
          Component,
          Modal,
          Notice,
          Plugin,
          TFile,
          moment: Object.assign(() => {
            const date = new Date(`${clock.today}T12:00:00Z`);
            const api = {
              clone: () => {
                const cloned = new Date(date.getTime());
                return {
                  subtract(amount, unit) {
                    if (unit === "days") {
                      cloned.setUTCDate(cloned.getUTCDate() - amount);
                    }
                    return this;
                  },
                  format(format) {
                    if (format === "YYYY-MM-DD") {
                      return clock.show(cloned.toISOString().slice(0, 10));
                    }
                    if (format === "ddd") {
                      return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][cloned.getUTCDay()];
                    }
                    return "2026-09-09";
                  },
                };
              },
              format(format) {
                const values = {
                  "YYYY-MM-DD": clock.today,
                  "gggg-[W]ww": "2026-W37",
                  "YYYY-[Q]Q": "2026-Q3",
                  "[Week] ww": "Week 37",
                  "D MMM": "9 Sep",
                };
                return clock.show(values[format] || clock.today);
              },
            };
            return api;
          }, { localeData: () => ({ firstDayOfWeek: () => 1, preparse: clock.plain, postformat: clock.show }) }),
          setIcon: () => {},
        };
      },
    },
    { filename: mainPath }
  );

  const fakeFiles = [
    new TFile("04 Projects/Example.md"),
    new TFile("04 Projects/Metadata Pending.md"),
    new TFile("05 People/Person.md"),
    new TFile("06 Writing/Articles/Article.md"),
    new TFile("06 Writing/Articles/Sample.md"),
    new TFile("07 Library/Task Example.md"),
    new TFile("08 Tasks/Tasks.md"),
    new TFile("08 Tasks/Archive.md"),
  ];
  const metadata = new Map([
    ["04 Projects/Example.md", { type: "project", status: "active" }],
    ["05 People/Person.md", { type: "person" }],
    ["06 Writing/Articles/Article.md", { type: "article" }],
    ["06 Writing/Articles/Sample.md", { type: "article", tags: ["example"] }],
    ["07 Library/Task Example.md", { type: "book" }],
    [
      "Meta/Compass Config.md",
      {
        questions: [{ key: "dq_goals", text: "Did I set clear goals?" }],
        habits: ["habit_journal"],
      },
    ],
    ["01 Journal/Daily/2026-09-09.md", { dq_goals: 8, habit_journal: true }],
    ["00 Dashboards/Setup.md", { status: "open" }],
  ]);
  const taskItem = (task, line) => ({
    task,
    position: { start: { line } },
  });
  const listItems = new Map([
    [
      "04 Projects/Example.md",
      [
        taskItem(" ", 0),
        taskItem("x", 4),
        taskItem("/", 5),
        taskItem("?", 6),
        taskItem("-", 7),
      ],
    ],
    ["05 People/Person.md", [taskItem(" ", 0)]],
    ["06 Writing/Articles/Article.md", [taskItem(" ", 0)]],
    ["06 Writing/Articles/Sample.md", [taskItem(" ", 0)]],
    ["07 Library/Task Example.md", [taskItem(" ", 0)]],
    ["08 Tasks/Tasks.md", [taskItem(" ", 0)]],
    ["08 Tasks/Archive.md", [taskItem(" ", 0)]],
  ]);
  const fileContents = new Map([
    [
      "04 Projects/Example.md",
      [
        "- [ ] Ship the Life OS slice 📅 2026-09-09 ⏫",
        "```tasks",
        "- [ ] Fenced sample must stay out",
        "```",
        "- [x] Finished task ✅ 2026-09-08",
        "- [/] Continue the data pass ⏳ 2026-09-09",
        "- [?] Unknown custom status",
        "- [-] Cancelled task ❌ 2026-09-08",
      ].join("\n"),
    ],
    ["05 People/Person.md", "- [ ] Discuss a decision #discuss"],
    ["06 Writing/Articles/Article.md", "- [ ] Draft the article 🔺"],
    ["06 Writing/Articles/Sample.md", "- [ ] Demonstration task"],
    ["07 Library/Task Example.md", "- [ ] Out-of-scope library task"],
    ["08 Tasks/Tasks.md", "- [ ] Triage the inbox ➕ 2026-09-08"],
    ["08 Tasks/Archive.md", "- [ ] Out-of-scope task archive"],
  ]);
  const metadataUnavailable = new Set(["04 Projects/Metadata Pending.md"]);
  const pluginInstances = new Map([
    ["agent-client", { settings: { defaultAgentId: "synthetic-agent", autoAllowPermissions: false } }],
    ["obsidian-local-rest-api", { settings: {} }],
  ]);
  const requestedPaths = [], workspaceEvents = {};
  const fakeLeaf = {
    app: null,
    async setViewState(state) {
      this.state = state;
    },
    async openFile(file) { this.openedFile = file; },
  };
  const fakeApp = {
    commands: { executeCommandById: () => true },
    plugins: { getPlugin: (id) => pluginInstances.get(id) || null },
    metadataCache: {
      on: () => ({ off: () => {} }),
      getFileCache: (file) =>
        metadataUnavailable.has(file.path)
          ? null
          : {
              frontmatter: metadata.get(file.path) || {},
              listItems: listItems.get(file.path) || [],
            },
    },
    vault: {
      on: () => ({ off: () => {} }),
      getMarkdownFiles: () => fakeFiles,
      cachedRead: async (file) => {
        if (file.path.startsWith("05 People/")) {
          throw new Error("simulated unreadable note");
        }
        return fileContents.get(file.path) || "";
      },
      getAbstractFileByPath: (filePath) => {
        requestedPaths.push(filePath);
        return filePath.endsWith(".md") ? new TFile(filePath) : null;
      },
    },
    workspace: {
      on: (name, handler) => { (workspaceEvents[name] ||= []).push(handler); },
      getLeavesOfType: () => [],
      getLeaf: () => fakeLeaf,
      onLayoutReady: (callback) => callback(),
      revealLeaf: async () => {},
      detachLeavesOfType: () => {},
    },
  };
  fakeLeaf.app = fakeApp;

  const LifeOSPlugin = moduleBox.exports;
  const plugin = new LifeOSPlugin();
  plugin.app = fakeApp;
  await plugin.onload();
  check("view registered", plugin.viewType === "life-os-home", plugin.viewType);
  check("Brain view registered", plugin.views.has("life-os-brain"));
  const commandIds = new Set((plugin.commands || []).map((command) => command.id));
  const requiredCommandIds = [
    "open-home",
    "open-capture",
    "open-configuration",
    "open-brain",
    ...[
      "today",
      "plan",
      "focus",
      "review",
      "projects",
      "people",
      "create",
      "library",
      "ai",
    ].map((screen) => `open-${screen}`),
  ];
  const missingAppCommands = requiredCommandIds.filter((id) => !commandIds.has(id));
  check(
    "application commands registered",
    missingAppCommands.length === 0,
    missingAppCommands.join(", ")
  );
  check("ribbon registered", plugin.ribbon?.icon === "compass", plugin.ribbon?.icon);

  const view = plugin.viewFactory(fakeLeaf);
  await view.onOpen();
  const screens = [
    "home",
    "today",
    "plan",
    "focus",
    "review",
    "projects",
    "people",
    "create",
    "library",
    "ai",
  ];
  const emptyScreens = [];
  const requiredPanels = {
    today: "life-os-today-live",
    plan: "life-os-plan-live",
    focus: "life-os-collection-live",
    review: "life-os-review-live",
    projects: "life-os-collection-live",
    people: "life-os-collection-live",
    create: "life-os-pipeline-live",
    library: "life-os-collection-live",
    ai: "life-os-ai-live",
  };
  const renderedPanels = new Set();
  const taskFeedsWithRows = new Set();
  let homeHasSystemSummary = false;
  let homeHasSetupBanner = false;
  let todayHasPropertyValues = false;
  const treeHasClass = (element, className) =>
    String(element.options?.cls || "")
      .split(/\s+/)
      .includes(className) ||
    element.children.some((child) => treeHasClass(child, className));
  const treeHasText = (element, value) =>
    element.options?.text === value ||
    element.children.some((child) => treeHasText(child, value));
  for (const screen of screens) {
    view.activeScreen = screen;
    view.render();
    if (!view.contentEl.children.length) {
      emptyScreens.push(screen);
    }
    if (requiredPanels[screen] && treeHasClass(view.contentEl, requiredPanels[screen])) {
      renderedPanels.add(screen);
    }
    if (["today", "focus"].includes(screen) && treeHasClass(view.contentEl, "life-os-task-row")) {
      taskFeedsWithRows.add(screen);
    }
    if (screen === "home") {
      homeHasSystemSummary = treeHasClass(view.contentEl, "life-os-summary");
      homeHasSetupBanner = treeHasClass(view.contentEl, "life-os-setup-banner");
    }
    if (screen === "today") {
      todayHasPropertyValues =
        treeHasText(view.contentEl, "8/10") && treeHasText(view.contentEl, "Done");
    }
  }
  check("all application screens render", emptyScreens.length === 0, emptyScreens.join(", "));
  const missingPanels = Object.keys(requiredPanels).filter(
    (screen) => !renderedPanels.has(screen)
  );
  check("native live panels render", missingPanels.length === 0, missingPanels.join(", "));
  check(
    "task feed renders indexed commitments",
    taskFeedsWithRows.size === 2,
    [...taskFeedsWithRows].join(", ")
  );
  check("Home avoids duplicate system summary", !homeHasSystemSummary);
  check("Home onboarding state renders", homeHasSetupBanner);
  check("Today renders configured property values", todayHasPropertyValues);
  metadata.set("00 Dashboards/Setup.md", { status: "done" });
  view.activeScreen = "home";
  view.render();
  check(
    "completed onboarding banner hides",
    !treeHasClass(view.contentEl, "life-os-setup-banner")
  );
  metadata.set("00 Dashboards/Setup.md", { status: "open" });
  check(
    "task index degrades per file",
    view.taskSnapshot?.tasks.length === 4 &&
      view.taskSnapshot?.state === "partial" &&
      view.taskSnapshot?.skipped === 2,
    JSON.stringify({
      tasks: view.taskSnapshot?.tasks.length,
      state: view.taskSnapshot?.state,
      skipped: view.taskSnapshot?.skipped,
    })
  );
  const indexedTaskTexts = new Set(
    (view.taskSnapshot?.tasks || []).map((task) => task.text)
  );
  check(
    "task index uses structural metadata and includes Writing",
    indexedTaskTexts.has("Ship the Life OS slice") &&
      indexedTaskTexts.has("Continue the data pass") &&
      indexedTaskTexts.has("Draft the article") &&
      indexedTaskTexts.has("Triage the inbox")
  );
  check(
    "task index excludes fences, closed tasks, and non-source files",
    !indexedTaskTexts.has("Fenced sample must stay out") &&
      !indexedTaskTexts.has("Finished task") &&
      !indexedTaskTexts.has("Cancelled task") &&
      !indexedTaskTexts.has("Out-of-scope library task") &&
      !indexedTaskTexts.has("Out-of-scope task archive")
  );
  check(
    "task index reports unknown statuses without guessing",
    view.taskSnapshot?.unresolvedStatuses === 1 &&
      !indexedTaskTexts.has("Unknown custom status"),
    String(view.taskSnapshot?.unresolvedStatuses)
  );
  check(
    "task index reports metadata coverage and sample exclusions",
    view.taskSnapshot?.missingMetadata === 1 &&
      view.taskSnapshot?.examplesExcluded === 1 &&
      view.taskSnapshot?.candidateFiles === 6,
    JSON.stringify({
      missingMetadata: view.taskSnapshot?.missingMetadata,
      examplesExcluded: view.taskSnapshot?.examplesExcluded,
      candidateFiles: view.taskSnapshot?.candidateFiles,
    })
  );
  view.activeScreen = "home";
  view.render();
  check(
    "task feed exposes partial index coverage",
    treeHasText(
      view.contentEl,
      "4 open, 1 unreadable, 1 metadata pending, 1 unresolved status, 1 sample excluded"
    )
  );
  check(
    "task display strips supported Tasks metadata",
    [...indexedTaskTexts].every(
      (text) => !/[📅⏳➕🔺⏫🔼🔽⏬]/u.test(text)
    )
  );

  view.activeScreen = "ai";
  view.render();
  check(
    "permission status reports observable policy without enforcement claim",
    treeHasText(view.contentEl, "Manual prompts") &&
      treeHasText(view.contentEl, "Client setting is off. This reports policy, not enforcement.") &&
      !treeHasText(view.contentEl, "Required for every write")
  );
  pluginInstances.get("agent-client").settings.autoAllowPermissions = true;
  view.render();
  check(
    "permission status warns when auto-allow is enabled",
    treeHasText(view.contentEl, "Auto-allow on") &&
      treeHasText(view.contentEl, "Client may auto-approve requests. This reports policy, not enforcement.")
  );
  delete pluginInstances.get("agent-client").settings.autoAllowPermissions;
  view.render();
  check(
    "permission status remains unknown when setting is unobservable",
    treeHasText(view.contentEl, "Unknown") &&
      treeHasText(view.contentEl, "Permission setting was not observable. No enforcement claim.")
  );
  pluginInstances.get("agent-client").settings.autoAllowPermissions = false;

  metadata.set("Meta/Compass Config.md", {
    questions: [{ key: "dq_goals", text: "Did I set clear goals?" }],
    habits: ["habit_journal", "habit_exercise", "habit_reading"],
  });
  metadata.set("01 Journal/Daily/2026-09-09.md", {
    dq_goals: true,
    habit_journal: false,
    habit_reading: "yes",
  });
  const strictToday = view.getTodayData();
  check(
    "Today rejects boolean effort scores",
    strictToday.questionRecorded === 0 &&
      strictToday.questions[0]?.state === "invalid" &&
      strictToday.questions[0]?.display === "Invalid value"
  );
  check(
    "Today distinguishes unchecked, missing, and invalid habits",
    strictToday.habitRecorded === 1 &&
      strictToday.habitDone === 0 &&
      strictToday.habits.map((habit) => habit.state).join(",") ===
        "unchecked,missing,invalid" &&
      strictToday.habits.map((habit) => habit.display).join(",") ===
        "Unchecked,Not recorded,Invalid value"
  );
  const coverage = view.summarizeDailyProperties(
    {
      dq_one: 8,
      dq_two: "8",
      habit_one: false,
      habit_two: true,
      habit_three: "false",
    },
    ["dq_one", "dq_two"],
    ["habit_one", "habit_two", "habit_three"]
  );
  check(
    "daily property coverage counts recorded false separately from habits done",
    coverage.questionsRecorded === 1 &&
      coverage.habitsRecorded === 2 &&
      coverage.habitsDone === 1 &&
      coverage.recorded === 3,
    JSON.stringify(coverage)
  );
  metadata.set("Meta/Compass Config.md", {
    daily_folder: "/Custom/Daily/",
    weekly_folder: "Custom/Weekly/",
    quarterly_folder: "Custom/Quarterly",
    retreat_folder: "Custom/Retreats",
    projects_folder: "Custom/Projects/",
    questions: [{ key: "dq_goals", text: "Did I set clear goals?" }],
    habits: ["habit_journal"],
  });
  requestedPaths.length = 0;
  view.getTodayData();
  view.renderPlanLive(new FakeElement());
  view.renderReviewLive(new FakeElement());
  view.getSystemStats();
  await view.openPath("04 Projects/Projects Board.md");
  const configuredFolders = view.getConfiguredFolders();
  check(
    "configured folders normalize without leading or trailing slashes",
    JSON.stringify(configuredFolders) === JSON.stringify({
      daily: "Custom/Daily",
      weekly: "Custom/Weekly",
      quarterly: "Custom/Quarterly",
      retreats: "Custom/Retreats",
      projects: "Custom/Projects",
    }),
    JSON.stringify(configuredFolders)
  );
  check(
    "Today, Plan, Review, and system stats use configured period paths",
    [
      "Custom/Daily/2026-09-09.md",
      "Custom/Weekly/2026-W37.md",
      "Custom/Quarterly/2026-Q3.md",
      "Custom/Retreats/2026-Q3 Personal Retreat.md",
      "Custom/Projects/Projects Board.md",
    ].every((path) => requestedPaths.includes(path)),
    requestedPaths.filter((path) => path.startsWith("Custom/")).join(", ")
  );
  check(
    "domain records use the configured projects folder",
    view.isDomainRecord(new TFile("Custom/Projects/Project.md")) &&
      !view.isDomainRecord(new TFile("04 Projects/Project.md"))
  );
  metadata.set("Meta/Compass Config.md", {
    questions: [{ key: "dq_goals", text: "Did I set clear goals?" }],
    habits: ["habit_journal"],
  });
  metadata.set("01 Journal/Daily/2026-09-09.md", {
    dq_goals: 8,
    habit_journal: true,
  });

  const editorCalls = [];
  const taskLeaf = {
    view: {
      editor: {
        setCursor: (position) => editorCalls.push(["cursor", position]),
        scrollIntoView: (range) => editorCalls.push(["scroll", range]),
      },
    },
    async openFile(file) { this.openedFile = file; },
  };
  const getLeaf = fakeApp.workspace.getLeaf;
  fakeApp.workspace.getLeaf = () => taskLeaf;
  await view.openPath("08 Tasks/Tasks.md", 7);
  fakeApp.workspace.getLeaf = getLeaf;
  check(
    "task navigation targets the indexed source line",
    taskLeaf.openedFile?.path === "08 Tasks/Tasks.md" &&
      editorCalls[0]?.[0] === "cursor" &&
      editorCalls[0]?.[1]?.line === 6
  );

  const attempt = async (action) => {
    try { return await action(); } catch (error) { return error; }
  };
  const captureError = await attempt(() => plugin.openCapture());
  check(
    "capture modal renders three action groups",
    (Modal.lastOpened?.contentEl.children || []).filter((child) =>
      treeHasClass(child, "life-os-capture-section")
    ).length === 3,
    captureError?.message
  );
  const everyElement = (element) => [element, ...element.children.flatMap(everyElement)];
  const labelOf = (button) => everyElement(button).find((element) => element.options.cls === "life-os-action-label")?.options.text;
  const captureButtons = () => everyElement(Modal.lastOpened.contentEl).filter((element) => element.tag === "button");
  // Expected routes come from QuickAdd's own settings, not from the menu under test.
  const expectedRoutes = quickAdd.choices
    .filter((choice) => choice.type === "Capture" || choice.id.startsWith("lifeos-new-"))
    .map((choice) => `quickadd:choice:${choice.id}`).sort();
  const ranRoutes = [], stillOpen = [];
  const executeCommand = fakeApp.commands.executeCommandById;
  for (let index = 0; index < expectedRoutes.length; index += 1) {
    await attempt(() => plugin.openCapture());
    const button = captureButtons()[index];
    fakeApp.commands.executeCommandById = (id) => {
      ranRoutes.push(id);
      if (Modal.lastOpened.contentEl.children.length) stillOpen.push(id);
      return true;
    };
    await attempt(() => button.handlers.click());
  }
  fakeApp.commands.executeCommandById = executeCommand;
  check(
    "every capture button closes the window, then runs its own command",
    expectedRoutes.length === 16 && ranRoutes.slice().sort().join() === expectedRoutes.join() && !stillOpen.length,
    `${ranRoutes.length} of ${expectedRoutes.length} ran`
  );

  // Templater refuses the prompt without an open note, so today's note has to come first.
  const pressDailyQuestions = async (screenView) => {
    const events = [];
    const { openPath, runCommand } = screenView;
    const leaf = { view: {}, openFile: async (file) => { await null; events.push(`open ${file.path}`); } };
    const normalLeaf = fakeApp.workspace.getLeaf;
    fakeApp.workspace.getLeaf = () => leaf;
    screenView.runCommand = (id) => { events.push(id); return true; };
    const holder = new FakeElement();
    screenView.renderTodayLive(holder);
    const button = everyElement(holder).find((element) => element.tag === "button" && labelOf(element) === "Daily questions");
    await attempt(() => button?.handlers.click());
    await new Promise((resolve) => setImmediate(resolve));
    Object.assign(screenView, { openPath, runCommand });
    fakeApp.workspace.getLeaf = normalLeaf;
    return { button, events };
  };
  const todayPath = "01 Journal/Daily/2026-09-09.md";
  fakeFiles.push(new TFile(todayPath));
  const evening = await pressDailyQuestions(view);
  check(
    "Daily questions opens today's note before the prompt",
    evening.events.join(" > ") === `open ${todayPath} > templater-obsidian:Templates/Daily Questions Prompt.md`,
    evening.button ? evening.events.join(" > ") : "button not found"
  );
  fakeFiles.pop();
  // The note was there when the screen was drawn and is gone when the button is pressed.
  const lookup = fakeApp.vault.getAbstractFileByPath, getTodayData = view.getTodayData;
  view.getTodayData = () => {
    const today = getTodayData.call(view);
    fakeApp.vault.getAbstractFileByPath = (path) => path === todayPath ? null : lookup(path);
    return { ...today, exists: true };
  };
  const vanished = await pressDailyQuestions(view);
  Object.assign(view, { getTodayData });
  fakeApp.vault.getAbstractFileByPath = lookup;
  check(
    "Daily questions does not run when today's note cannot be opened",
    Boolean(vanished.button) && vanished.events.length === 0,
    vanished.button ? vanished.events.join(" > ") : "button not found"
  );
  fakeLeaf.view = view;
  fakeApp.workspace.getLeavesOfType = () => [fakeLeaf];
  await plugin.activateView("today");
  check("view activation state", fakeLeaf.state?.type === "life-os-home", fakeLeaf.state?.type);
  check("direct module activation", view.activeScreen === "today", view.activeScreen);

  fakeFiles.push(new TFile("01 Journal/Daily/2026-09-09.md"), new TFile("01 Journal/Daily/2026-09-08.md"));
  metadata.set("01 Journal/Daily/2026-09-08.md", { tags: ["example"], dq_goals: 2, habit_journal: false });
  const real = view.getAnalytics();
  check("analytics excludes sample scores and preserves missing days", real.average === 8 && real.scored === 1 && real.days.filter((day) => day.score === null).length === 29);
  view.includeExamples = true;
  check("analytics sample inclusion is explicit", view.getAnalytics().average === 5);
  metadata.set("01 Journal/Daily/2026-09-08.md", { dq_goals: true, habit_journal: false });
  check("boolean question values are not numeric scores", view.getAnalytics().scored === 1);
  view.includeExamples = false;
  check("record counters exclude templates and build copies",
    !view.isDomainRecord(new TFile("Templates/Project.md")) &&
    !view.isDomainRecord(new TFile("build/04 Projects/Project.md")));
  const savedConfig = metadata.get("Meta/Compass Config.md"), savedNote = metadata.get(todayPath);
  const cardTask = (heading, due) => `## ${heading}\n- [ ] ${heading} card 📅 ${due}`;
  const boardPath = "06 Writing/Articles/Board.md";
  fakeFiles.push(new TFile(boardPath));
  metadata.set(boardPath, { "kanban-plugin": "board" });
  fileContents.set(boardPath, [cardTask("Drafting", "2026-09-01"), cardTask("Published", "2026-09-01"), cardTask("Shipped", "2026-09-01")].join("\n"));
  listItems.set(boardPath, [taskItem(" ", 1), taskItem(" ", 3), taskItem(" ", 5)]);
  const boardTasks = async (lanes) => {
    metadata.set("Meta/Compass Config.md", { ...savedConfig, ...(lanes ? { board_done_lanes: lanes } : {}) });
    return (await view.loadTaskSnapshot()).tasks.filter((task) => task.path === boardPath).map((task) => task.text).join();
  };
  metadata.set(boardPath, {});
  check("a Done heading in an ordinary note hides nothing", await boardTasks() === "Drafting card,Published card,Shipped card", await boardTasks());
  metadata.set(boardPath, { "kanban-plugin": "board" });
  check("cards in finished lanes are not open tasks", await boardTasks() === "Drafting card,Shipped card", await boardTasks());
  check("finished lanes follow board_done_lanes", await boardTasks("Shipped, done") === "Drafting card,Published card", await boardTasks("Shipped, done"));
  fakeFiles.pop();

  metadata.set("Meta/Compass Config.md", { dq_prefix: "q_", habit_prefix: "h_", wheel_prefix: "w_" });
  check("labels drop the prefixes set in Compass Config",
    ["q_focus", "h_long_walk", "w_health"].map((key) => view.formatPropertyLabel(key)).join() === "Focus,Long Walk,Health",
    view.formatPropertyLabel("q_focus"));
  metadata.set("Meta/Compass Config.md", { questions: [{ key: "dq_goals", text: "Goals?" }], habits: ["habit_a", "habit_b"] });
  metadata.set(todayPath, { dq_goals: null, habit_a: false, habit_b: false });
  check("a new note does not count its default habits as recorded",
    view.getTodayData().habitRecorded === 0 && view.summarizeDailyProperties(metadata.get(todayPath), ["dq_goals"], ["habit_a", "habit_b"]).recorded === 0);
  metadata.set(todayPath, { dq_goals: null, habit_a: true, habit_b: false });
  check("an unchecked habit counts once the note is in use",
    view.getTodayData().habitRecorded === 2 && view.summarizeDailyProperties(metadata.get(todayPath), ["dq_goals"], ["habit_a", "habit_b"]).recorded === 2);

  metadata.set("Meta/Compass Config.md", savedConfig);
  metadata.set(todayPath, { dq_goals: 8, habit_a: true });
  clock.arabic = true;
  const arabicScreens = [];
  for (const screenName of ["home", "today", "plan", "review", "focus"]) {
    view.activeScreen = screenName;
    const error = await attempt(() => view.render());
    if (error) arabicScreens.push(`${screenName}: ${error}`);
  }
  check("screens draw when Obsidian shows dates in Arabic digits", !arabicScreens.length, arabicScreens.join(", "));
  const arabicName = `01 Journal/Daily/${clock.show("2026-09-09")}.md`;
  const seen = [];
  for (const name of [todayPath, arabicName]) {
    const lookupAll = fakeApp.vault.getAbstractFileByPath;
    fakeApp.vault.getAbstractFileByPath = (wanted) => /Daily/.test(wanted) ? (wanted === name ? new TFile(name) : null) : lookupAll(wanted);
    const listAll = fakeApp.vault.getMarkdownFiles;
    fakeApp.vault.getMarkdownFiles = () => [new TFile(name)];
    metadata.set(name, { dq_goals: 8, habit_a: true });
    const data = await attempt(() => view.getTodayData()), analytics = await attempt(() => view.getAnalytics());
    seen.push(data.path === name && data.exists, analytics?.scored === 1);
    fakeApp.vault.getMarkdownFiles = listAll;
    fakeApp.vault.getAbstractFileByPath = lookupAll;
  }
  check("today's note is found with plain and with Arabic digits in its name", seen.every(Boolean), seen.join());
  check("tasks are dated correctly in Arabic", (await view.loadTaskSnapshot()).tasks.filter((task) => task.overdue).length === 0);
  clock.arabic = false;

  let refreshes = 0;
  const { queueRefresh } = view;
  view.queueRefresh = () => { refreshes += 1; };
  view.render();
  clock.ticks.forEach((tick) => tick());
  const beforeMidnight = refreshes;
  clock.today = "2026-09-10";
  clock.ticks.forEach((tick) => tick());
  check("the app moves to the new day after midnight", clock.ticks.length > 0 && beforeMidnight === 0 && refreshes === 1, `${clock.ticks.length} timers, ${refreshes} refreshes`);
  clock.today = "2026-09-09";
  Object.assign(view, { queueRefresh });
  metadata.set("Meta/Compass Config.md", savedConfig);
  metadata.set(todayPath, savedNote);

  const drawn = [];
  const { render: drawScreen } = view;
  view.render = function (...args) { drawn.push(this.activeScreen); return drawScreen.apply(this, args); };
  const settle = async () => {
    for (const timer of clock.timers.splice(0)) timer();
    await new Promise((resolve) => setImmediate(resolve));
  };
  view.activeScreen = "review";
  view.render();
  const registeredBefore = view.registered || 0;
  drawn.length = 0;
  for (let index = 0; index < 5; index += 1) { view.queueRefresh(); await settle(); }
  check("a vault change redraws the screen once", drawn.length === 5, `${drawn.length} redraws for 5 changes`);
  check("redrawing does not pile up listeners", (view.registered || 0) === registeredBefore, `${(view.registered || 0) - registeredBefore} more`);
  drawn.length = 0;
  view.contentEl.isShown = () => false;
  view.queueRefresh();
  await settle();
  check("a hidden view waits", drawn.length === 0, `${drawn.length} redraws`);
  // Clicking its tab fires the first event; opening a closed sidebar or closing a split fires the second.
  for (const event of ["active-leaf-change", "layout-change"]) {
    view.contentEl.isShown = () => false;
    view.queueRefresh();
    await settle();
    drawn.length = 0;
    view.contentEl.isShown = () => true;
    (workspaceEvents[event] || []).forEach((handler) => handler());
    await settle();
    check(`a hidden view catches up on ${event}`, drawn.length === 1, `${drawn.length} redraws`);
  }
  delete view.contentEl.isShown;

  // Where the reader was: scroll, focus and open details, on a redraw caused by something else.
  const realSnapshot = view.taskSnapshot;
  const task = (text, path = "08 Tasks/Tasks.md", more = {}) => ({ text, path, line: 1, due: "", scheduled: "", overdue: true, ...more });
  const showTasks = (...tasks) => { view.taskSnapshot = { ...realSnapshot, tasks, state: "ready", error: "" }; };
  const focusOn = (text) => everyElement(view.contentEl).find((element) => element.tag === "button" && element.textContent.includes(text)).focus();
  const focusedText = () => fakeDocument.activeElement?.textContent || "nothing";
  const seven = ["One", "Two", "Three", "Four", "Five", "Six", "Seven"].map((name) => task(name));
  view.activeScreen = "home";
  view.render();
  view.contentEl.scrollTop = 300;
  view.render();
  check("scroll survives a redraw of the same screen", view.contentEl.scrollTop === 300, String(view.contentEl.scrollTop));
  view.activeScreen = "focus";
  view.render();
  check("another screen starts at the top", view.contentEl.scrollTop === 0, String(view.contentEl.scrollTop));
  showTasks(...seven);
  view.render();
  focusOn("Two");
  view.render();
  check("focus stays on the same task", focusedText().includes("Two"), focusedText());
  showTasks(...seven.filter((item) => item.text !== "One"));
  view.render();
  check("focus follows a task that moved up", focusedText().includes("Two"), focusedText());
  showTasks(...seven.filter((item) => !["One", "Two"].includes(item.text)), task("Eight"));
  view.render();
  check("focus never moves to another task", focusedText() === "nothing", focusedText());
  showTasks(task("Call Bob", "04 Projects/A.md"));
  view.render();
  focusOn("Call Bob");
  showTasks(task("Call Bob", "04 Projects/B.md"));
  view.render();
  check("focus never moves to a task with the same words in another note", focusedText() === "nothing", focusedText());
  // The same words twice in one note: nothing tells them apart, so neither gets the focus.
  const twins = [task("Twin"), task("Twin", "08 Tasks/Tasks.md", { line: 9 })];
  const twinRows = () => everyElement(view.contentEl).filter((element) => element.tag === "button" && element.textContent.includes("Twin"));
  showTasks(...twins);
  view.render();
  twinRows()[1].focus();
  view.render();
  const amongTwins = focusedText();
  twinRows()[0].focus();
  showTasks(twins[1]);
  view.render();
  check("focus is dropped when two tasks cannot be told apart", amongTwins === "nothing" && focusedText() === "nothing", `${amongTwins}, ${focusedText()}`);

  view.activeScreen = "people";
  const discussed = (path) => task("Ask about Friday #p/person", path, { discuss: true });
  showTasks(discussed("04 Projects/A.md"));
  view.render();
  focusOn("Ask about Friday");
  showTasks(discussed("04 Projects/B.md"));
  view.render();
  check("focus never moves to a conversation from another note", focusedText() === "nothing", focusedText());
  focusOn("tagged open");
  const cardText = focusedText();
  showTasks(discussed("04 Projects/B.md"), task("Second #p/person"));
  view.render();
  check("a note card keeps focus when its counts change", focusedText() !== cardText && focusedText().includes("2 tagged open"), focusedText());

  view.activeScreen = "focus";
  view.render();
  focusOn("Overdue · 2");
  showTasks(task("Only one"));
  view.render();
  check("a filter keeps focus when its count changes", focusedText() === "Overdue · 1", focusedText());
  view.activeScreen = "review";
  view.render();
  focusOn("Include samples");
  fakeDocument.activeElement.handlers.click();
  check("the samples switch keeps focus when its label changes", focusedText() === "Samples on", focusedText());
  view.includeExamples = false;
  const details = () => everyElement(view.contentEl).find((element) => element.className === "life-os-chart-details");
  view.render();
  details().open = true;
  view.render();
  check("open details stay open", details().open === true);
  const viewOptions = () => everyElement(view.contentEl).find((element) => element.className === "life-os-display-options");
  viewOptions().open = true;
  view.activeScreen = "library";
  view.render();
  check("open details do not follow to another screen", Boolean(viewOptions()) && !viewOptions().open);

  view.taskSnapshot = realSnapshot;
  let reads = 0;
  view.loadTaskSnapshot = async () => { reads += 1; return realSnapshot; };
  view.activeScreen = "brain";
  view.render();
  clock.today = "2026-09-10";
  for (let minute = 0; minute < 5; minute += 1) { clock.ticks.forEach((tick) => tick()); await settle(); }
  check("after midnight the Brain screen reads the tasks once", reads === 1, `${reads} reads in 5 minutes`);
  clock.today = "2026-09-09";
  delete view.loadTaskSnapshot;
  view.activeScreen = "home";
  delete view.render;
  view.render();

  // One tag rule in five places: both templates, the Projects dashboard, the app and the guide text.
  const tagCases = {
    "Compass 2.0: Launch!": "compass-2-0-launch", "Café Müller": "café-müller", "雨瑶": "雨瑶", "Иван Петров": "иван-петров",
    "مشروع جديد": "مشروع-جديد", "हिन्दी नोट": "हिन्दी-नोट", "Cafe\u0301": "café", "A计划": "a计划",
  };
  const templateTags = (name, title) => [...read(path.join(root, name)).matchAll(/<% (tp\.file\.title\S.*?) %>/g)]
    .map((match) => vm.runInNewContext(match[1], { tp: { file: { title } } }));
  const wrongTags = [];
  for (const [title, slug] of Object.entries(tagCases)) {
    for (const [name, count] of [["Templates/Project.md", 4], ["Templates/Person.md", 4]]) {
      const made = templateTags(name, title);
      if (made.length !== count || made.some((tag) => tag !== slug)) wrongTags.push(`${name} ${title}: ${made[0]}`);
    }
  }
  check("templates keep letters of every script in tags", !wrongTags.length, wrongTags.join(", "));

  const list = (items) => Object.assign([...items], { where: (test) => list(items.filter(test)), sort: () => list(items), map: (change) => items.map(change) });
  const dashboardRows = (titles, tasks) => {
    const rows = [];
    const code = read(path.join(root, "00 Dashboards/Projects Dashboard.md")).match(/```dataviewjs\n([\s\S]*?)```/)[1];
    const projects = titles.map((name) => ({ type: "project", status: "active", file: { name, path: `04 Projects/${name}.md`, link: name } }));
    vm.runInNewContext(code, { dv: {
      page: () => ({}),
      pages: (source) => source ? list(projects) : { where: () => ({ file: { tasks: list(tasks) } }) },
      table: (_, made) => rows.push(...made),
    } });
    return Object.fromEntries(rows.map((row) => [row[0], row[5]]));
  };
  const appRows = (titles, tasks) => {
    const before = view.taskSnapshot, files = titles.map((name) => new TFile(`04 Projects/${name}.md`));
    fakeFiles.push(...files);
    view.taskSnapshot = { tasks: tasks.map((task) => ({ text: `Task ${task.tags.join(" ")}` })), state: "ready", error: "" };
    const counts = Object.fromEntries(titles.map((name, index) => [name, view.tasksForRecord(files[index], "project").length]));
    view.taskSnapshot = before;
    fakeFiles.splice(-files.length);
    return counts;
  };
  const tagged = (...tags) => tags.map((tag) => ({ completed: false, tags: [`#project/${tag}`] }));
  for (const [place, count] of [["dashboard", dashboardRows], ["app", appRows]]) {
    const titles = Object.keys(tagCases);
    const counts = count(titles, tagged(...Object.values(tagCases)));
    check(`${place} finds tasks tagged in every script`, titles.every((title) => counts[title] === 1), JSON.stringify(counts));
    check(`${place} still finds tags made before this change`, count(["Café Müller"], tagged("caf-m-ller"))["Café Müller"] === 1);
    const shared = count(["A计划", "A"], tagged("a", "a计划"));
    check(`${place} does not give one project's tasks to another`, shared["A计划"] === 1 && shared.A === 1, JSON.stringify(shared));
    check(`${place} gives no tasks to a title without letters`, count(["!!!"], [{ completed: false, tags: ["#project/"] }])["!!!"] === 0);
  }

  view.activeScreen = "home";
  view.render();
  const findText = (element, text) => element.options?.text === text ? element :
    element.children.map((child) => findText(child, text)).find(Boolean);
  check("Home keeps full analytics in Review", !findText(view.contentEl, "7 days") && !!findText(view.contentEl, "Explore Review"));
  view.activeScreen = "review";
  view.render();
  findText(view.contentEl, "7 days").handlers.click();
  check("chart range control changes aggregation window", view.getAnalytics().days.length === 7);
  findText(view.contentEl, "Include samples").handlers.click();
  check("sample control changes state", view.includeExamples === true);
  view.analyticsDays = 30;
  view.includeExamples = false;

  if (process.env.LIFE_OS_PREVIEW) {
    // Generated visual-test artifact uses synthetic fixtures only.
    for (let i = 0; i < 30; i += 1) {
      const date = new Date("2026-09-09T12:00:00Z"); date.setUTCDate(date.getUTCDate() - i);
      const filePath = `01 Journal/Daily/${date.toISOString().slice(0, 10)}.md`;
      if (!fakeFiles.some((file) => file.path === filePath)) fakeFiles.push(new TFile(filePath));
      metadata.set(filePath, { dq_goals: 4 + i % 7, habit_journal: i % 3 !== 0, habit_reading: i % 4 !== 0, habit_exercise: i % 2 === 0 });
    }
    fakeFiles.push(new TFile("02 Retreats/2026-Q3 Personal Retreat.md"));
    metadata.set("02 Retreats/2026-Q3 Personal Retreat.md", { wheel_health: 7, wheel_relationships: 8, wheel_growth: 6, wheel_career: 7, wheel_fun: 5, wheel_meaning: 8 });
    view.activeScreen = "home"; view.render();
    fs.writeFileSync(process.env.LIFE_OS_PREVIEW, `<!doctype html><html><head><meta charset="utf-8"><title>Life OS visual test, synthetic data</title><style>
      :root { --background-primary:#202020; --background-secondary:#292929; --text-normal:#ddd; --text-muted:#aaa; --text-faint:#888; --color-green:#7aa995; --color-red:#df7777; }
      body { margin:0; background:#202020; color:#ddd; font-family:Arial,sans-serif; } button { height:30px; border-radius:18px; white-space:nowrap; padding:4px 10px; } .fixture-pane { width:100%; }
      ${css}</style></head><body><div class="fixture-pane">${view.contentEl.toHTML()}</div></body></html>`);
  }
} catch (error) {
  check("runtime smoke", false, error.stack || error.message);
}

finish();

function finish() {
  const failed = results.filter((result) => !result.ok);
  for (const result of failed) {
    console.error(`FAIL ${result.name}${result.detail ? ` (${result.detail})` : ""}`);
  }
  console.log(`${results.length - failed.length} passed, ${failed.length} failed`);
  process.exit(failed.length ? 1 : 0);
}
