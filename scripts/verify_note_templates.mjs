#!/usr/bin/env node
// Runs the code inside the note templates and one dashboard with synthetic input. No Obsidian, no real notes.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(process.argv[2] || ".");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
let failed = 0, passed = 0;
const check = (name, ok, detail = "") => {
  if (ok) passed += 1; else { failed += 1; console.error(`FAIL ${name}${detail ? ` (${detail})` : ""}`); }
};

// Empty lists in Compass Config mean "none"; only a missing list brings the shipped ones back.
const appWith = (config) => ({
  vault: { getAbstractFileByPath: () => ({}) }, metadataCache: { getFileCache: () => ({ frontmatter: config }) },
});
const properties = (rel, config) => new Function("app", "tR", `${read(rel).match(/<%\*([\s\S]*?)%>/)[1]}; return tR;`)(appWith(config), "");
const daily = "Templates/Daily Note.md", retreat = "Templates/Personal Retreat.md";
check("habits: [] adds no habits", properties(daily, { questions: ["dq_a"], habits: [] }).trim() === "dq_a:", properties(daily, { questions: ["dq_a"], habits: [] }));
check("questions: [] adds no questions", properties(daily, { questions: [], habits: ["habit_a"] }).trim() === "habit_a: false", properties(daily, { questions: [], habits: ["habit_a"] }));
check("both lists empty adds nothing", properties(daily, { questions: [], habits: [] }).trim() === "");
check("wheel_areas: [] adds no areas", properties(retreat, { wheel_areas: [] }).trim() === "", properties(retreat, { wheel_areas: [] }));
check("missing lists bring the shipped ones", (properties(daily, {}).match(/^(dq|habit)_/gm) || []).length === 9 && (properties(retreat, {}).match(/^wheel_/gm) || []).length === 8);
const asked = [];
await new Function("tp", "app", "Notice", `return (async () => { ${read("Templates/Daily Questions Prompt.md").match(/<%\*([\s\S]*?)-?%>/)[1]} })();`)(
  { config: { target_file: {} }, system: { prompt: async (text) => { asked.push(text); return "5"; }, suggester: async () => true } },
  { ...appWith({ questions: [] }), fileManager: { processFrontMatter: async () => {} } }, class {});
check("the evening prompt asks nothing when questions: []", asked.length === 0, `${asked.length} asked`);

// A week belongs to the quarter that holds most of its days. A small calendar stands in for moment.
const DAY = 86400000;
const calendar = (firstWeekday, firstWeekDay) => {
  const startOfWeek = (time) => time - ((new Date(time).getUTCDay() - firstWeekday + 7) % 7) * DAY;
  const wrap = (time) => ({
    clone: () => wrap(time),
    add: (n, unit) => wrap(time + n * (unit.startsWith("week") ? 7 : 1) * DAY), subtract: (n, unit) => wrap(time - n * (unit.startsWith("week") ? 7 : 1) * DAY),
    startOf: () => wrap(startOfWeek(time)), endOf: () => wrap(startOfWeek(time) + 6 * DAY),
    format: (format) => format === "YYYY-[Q]Q" ? `${new Date(time).getUTCFullYear()}-Q${Math.floor(new Date(time).getUTCMonth() / 3) + 1}` : new Date(time).toISOString().slice(0, 10),
  });
  return (name) => {
    const [, year, week] = name.match(/^(\d{4})-W(\d\d)$/).map(Number);
    return wrap(startOfWeek(Date.UTC(year, 0, firstWeekDay)) + (week - 1) * 7 * DAY);
  };
};
const us = calendar(0, 1), iso = calendar(1, 4);
const weekly = [...read("Templates/Weekly Note.md").matchAll(/<% (.*?) %>/g)].map((match) => match[1]).filter((code) => code.includes('"YYYY-[Q]Q"'));
check("the weekly note names its quarter three times", weekly.length === 3, String(weekly.length));
for (const [moment, week, quarter] of [[us, "2026-W14", "2026-Q2"], [us, "2026-W27", "2026-Q3"], [us, "2027-W01", "2026-Q4"], [us, "2026-W20", "2026-Q2"], [iso, "2026-W14", "2026-Q2"], [iso, "2026-W01", "2026-Q1"], [iso, "2026-W53", "2026-Q4"]]) {
  const made = weekly.map((code) => vm.runInNewContext(code, { moment, tp: { file: { title: week } } }));
  check(`${moment === us ? "US" : "ISO"} week ${week} belongs to ${quarter}`, made.every((value) => value === quarter), made.join());
}

// "On this day" looks back, never forward.
const headers = [];
const onThisDay = read(daily).split("## On this day")[1].match(/```dataviewjs\n([\s\S]*?)```/)[1];
const notes = ["2024-05-01", "2025-05-01", "2026-05-01", "2027-05-01"].map((name) => ({ file: { name, link: name } }));
const pages = (items) => Object.assign([...items], { where: (test) => pages(items.filter(test)), sort: () => pages(items) });
vm.runInNewContext(onThisDay, { dv: { current: () => notes[2], page: () => ({}), pages: () => pages(notes), paragraph() {}, header: (_, text) => headers.push(text) } });
check("On this day shows past years only", headers.join("; ") === "2 years ago: 2024-05-01; 1 year ago: 2025-05-01", headers.join("; "));

// After GROUP BY, Dataview keeps the notes under "rows". Checks the query text, not Dataview itself.
for (const rel of fs.readdirSync(path.join(root, "00 Dashboards")).filter((name) => name.endsWith(".md"))) {
  for (const [, query] of read(`00 Dashboards/${rel}`).matchAll(/```dataview\n([\s\S]*?)```/g)) {
    if (!/^GROUP BY/m.test(query)) continue;
    const columns = query.match(/^TABLE (?:WITHOUT ID )?(.*)$/m)?.[1].split(",").map((column) => column.trim()) || [];
    check(`${rel}: grouped columns read from rows`, columns.length > 0 && columns.every((column) => /\brows\b|^(length\()?key\b/.test(column)), columns.join(" | "));
  }
}
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
