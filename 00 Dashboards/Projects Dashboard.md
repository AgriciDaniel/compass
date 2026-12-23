Projects are notes in `04 Projects/` with a `status`, `area`, `quarter`, and `due` property. Tasks belong to a project via `#project/<slug>`.

## Active
```dataviewjs
const cfg = dv.page("Meta/Compass Config") || {};
const folder = cfg.projects_folder || "04 Projects";
const projects = dv.pages(`"${folder}"`).where(p => p.type === "project" && p.status !== "done").sort(p => p.due ?? "9999", "asc");
const slug = n => n.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/(^-|-$)/g, "");
// Notes made before the letters of every script were kept have a tag with only a-z and 0-9.
const oldSlug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const current = new Set(projects.map(p => slug(p.file.name)));
const allTasks = dv.pages().where(p => !p.file.path.startsWith("wiki/")).file.tasks;
const rows = projects.map(p => {
  const now = slug(p.file.name), old = oldSlug(p.file.name);
  const tags = [now, current.has(old) ? "" : old].filter(s => s).map(s => "#project/" + s);
  const mine = allTasks.where(t => (t.tags || []).some(x => tags.some(tag => x.normalize("NFC") === tag || x.normalize("NFC").startsWith(tag + "/"))));
  const open = mine.where(t => !t.completed).length;
  const done = mine.where(t => t.completed).length;
  const pct = open + done ? Math.round(100 * done / (open + done)) : 0;
  return [p.file.link, p.status, p.area ?? "", p.quarter ?? "", p.due ?? "", open, `${pct}%`];
});
dv.table(["Project", "Status", "Area", "Quarter", "Due", "Open tasks", "Progress"], rows);
```

## By quarter
```dataview
TABLE rows.file.link AS Project, rows.status AS Status, rows.area AS Area, rows.due AS Due
FROM "04 Projects"
WHERE type = "project"
GROUP BY quarter
SORT quarter DESC
```

## Done
```dataview
LIST
FROM "04 Projects"
WHERE type = "project" AND status = "done"
SORT file.mtime DESC
```
