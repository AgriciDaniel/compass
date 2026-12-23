# Native acceptance record

This separates reproducible development evidence from native acceptance. A local candidate has passed automated packaging and disposable extraction checks, but native acceptance is not complete. Run the remaining checks against a fresh, sanitized candidate in an isolated Obsidian profile. Do not use real personal notes or provider credentials for the basic acceptance pass.

## Identify the candidate

- Template version: 1.1.0 candidate
- Life OS plugin version: 0.20.0
- Archive SHA256: use the exact candidate's external `.sha256` sidecar; not embedded here to avoid self-referential hashes
- Operating system and Obsidian version: not recorded
- Test date and reviewer: not recorded
- Result: automated development checks passed; native acceptance incomplete

## Required checks

| Check | Expected behavior | Result |
| --- | --- | --- |
| Extraction | No unsafe paths, symlinks, or unexpected files; manifest matches | Automated candidate restore passed; rerun for the exact delivered ZIP |
| Cold start | Restricted-mode decision is explicit; Home opens after plugins load | Not tested |
| Reload twice | No duplicate views or stale listeners | Not tested |
| Home and Today | Accurate empty states; samples do not enter live commitments | Not tested |
| Capture | Existing QuickAdd routes work; same-name notes are not overwritten | Not tested |
| Task navigation | Clicking a task opens its exact source line without changing it | Not tested |
| Calendar | Existing notes open; missing non-today dates are not created | Not tested |
| Review | Chart values reconcile with fixture properties and source-day links | Not tested |
| Brain | 3D rotation, pan, zoom, labels, search, filters, hover, and note opening work | Not tested |
| Keyboard | Navigation and chart details work without a mouse | Not tested |
| Layout | Narrow panes, 200 percent zoom, light and dark themes remain usable | Not tested |
| Privacy | No shipped keys or sessions; prompt buttons do not auto-send | Not tested |
| Bridge | Listener and loopback configuration are checked locally without exposing keys | Not tested |
| Backup restore | Restore a fixture vault and verify notes and settings | Not tested |

## Separate optional checks

Provider authentication, an actual AI request, external calendar integration, and mobile-specific functionality require separate authorization and evidence. Leave them not tested if they were not exercised. A desktop browser fixture does not prove mobile or native behavior.

## Evidence rules

Bind screenshots and results to the exact candidate checksum. Label synthetic fixtures visibly. Record failures and skipped checks. A passing static, mock-runtime, or browser test does not mark this record complete.

## Development checks, 2026-09-09

Life OS application 0.20.0 passed 59 static and mock-runtime checks. The Assistant contract verifier passed 16 explicit non-auto-send workflows and context disclosure checks. Eleven synthetic temporary-directory release-safety tests passed. The dashboard browser fixture passed all ten dashboard modules, Home spacing, task-source navigation, month navigation, charts, library filters, workload and discussion summaries, per-module visual controls, narrow document widths, and a light-theme smoke check.

The Brain browser regression fixture passed graph filtering, search, hover, selection, note opening, keyboard controls, zoom, reset, and cleanup. Its latest synthetic rotation CPU timing was median 5.4 ms and p95 6.2 ms. This measures neither native Obsidian frame latency nor mobile performance.

A sanitized local candidate passed 165 template checks. Its ZIP sidecar and embedded file hashes were checked after extraction into a disposable directory. No personal vault was overwritten or restored. The archive remains a development candidate, not an accepted public release. No provider request or publication was performed. Screenshots use synthetic records, with a visible fixture label and stubbed icons.

## Development checks, 2026-12-23

On a build made from this repository: Life OS application 0.20.0 passed 100 static and mock-runtime checks, the template verifier passed 174, and 22 release-safety tests passed. The bundled QuickAdd's own code kept an existing note for all 12 template choices. The dashboard and Brain browser fixtures passed, now including scroll, focus and redraw behavior. All of this used synthetic notes and stand-ins for Obsidian's API. Nothing was clicked in Obsidian itself, so the checklist above is unchanged.

## User-reported testing

The owner reports having tested and checked the system. That is useful user-reported evidence, but the exact platform, tested artifact, workflow coverage, and results were not specified. Do not infer that every native checklist item passed. Record those details during the next native acceptance run.
