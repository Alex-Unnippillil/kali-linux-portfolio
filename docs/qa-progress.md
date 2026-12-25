# Desktop QA progress

## Scope and evidence

The baseline is [b41125f](https://github.com/Alex-Unnippillil/kali-linux-portfolio/commit/b41125f). The [application audit](application-audit.md) lists each of the 101 targets, its source, intended behavior, defects, changes, remaining checks and status, plus 107 file-backed page and API paths or patterns. The [gameplay audit](gameplay-audit.md) isolates all 35 games. The [performance report](performance-report.md) states what was measured and where comparisons remain incomplete.

A green launch check establishes that an application appeared without the startup errors checked by the test. A workflow check exercises a particular interaction. Neither establishes that all secondary controls or long-running sessions work. The inventory records the scope of the checks for each entry. No entry has been promoted to VERIFIED on a load, a snapshot or a single interaction.

## Baseline and release checks

The local review used Windows, Node 24.18.0, Yarn 4.9.2 via Corepack, Next.js 15.5.25 and Playwright Chromium, Firefox and WebKit. Live credentials were not required. Security demonstrations used local examples.

| Checkpoint | Result | Follow-up |
| --- | --- | --- |
| Original catalog | 95 registered windows, 34 games. The manual list reached standalone aliases for 37 registered targets | The catalog, folder data and interaction cases must now agree with the registry. Smoke also enumerates the standalone pages. |
| Original build and tests | Immutable installation, scoped lint, TypeScript and build succeeded. Jest had 1,230 passes, 144 skips and a Windows symlink failure. Verification could not start Yarn reliably on Windows | Use Git metadata for the source catalog and run Yarn portably. Retain symlink exclusion. |
| Original Chromium desktop | Resource Monitor, Todoist, Nonogram, Word Search, Breakout and Car Racer had launch or render failures. Several other windows made failing resource requests | Correct startup imports, invalid initial state, board placement, canvas ownership, optional providers and packaged assets. |
| Expanded smoke before repairs | 428/441 on the production server and 438/441 on the static host | Correct optional API fallbacks, local assets, history loops and exported links that attempted to load absent Next data. |
| 9b1e871 | Production verification passed, including immutable install, deduplication, scoped lint, type check, 330 passing Jest suites, 1,448 passed tests, two snapshots, 89 generated pages, 441 browser checks, 12 Pa11y checks and four route checks | Lighthouse and bundle-budget scripts are unconfigured. The verifier explicitly skips those measurements. |
| 9b1e871 browser tests | All 281 default Chromium tests passed. Static export also passed 441 smoke cases and 208 catalog, lifecycle and workflow tests | The additional three-browser portfolio suite found WebKit focus and timing problems and unreliable fixture interception. |
| 9f9cf8d | A fresh checkout passed immutable installation, export and production build. Four QR browser cases passed against the export | Explicit camera activation, local image reading and stream release verified with simulation. |
| 820c0f6 through e825f40 | WebKit focus reproduction and rollback checks passed. Chromium verified animation suspension and restoration as well as reduced motion. WebKit passed the desktop taskbar scenario with the lighter background | Retest browser-specific dialogs and focus on real touch devices. |

## Release verification

The changes through 3930c7c passed `yarn verify:all`. The run included 330 passing Jest suites, 1,449 passing tests and two passing snapshots. The production build generated 89 pages. It passed 441 launch checks across three engines, both worker policies, 12 Pa11y checks and four route checks. The default Playwright run passed all 284 Chromium cases. The portfolio configuration passed all 114 selected Chromium, Firefox and WebKit cases. Some tests are shared between those runs. Their counts should not be added together as unique cases.

The repository's existing skipped raw-file smoke suite, `__tests__/apps.smoke.test.tsx`, includes non-component modules such as hooks and workers. Its 132 cases remain skipped. Active browser checks follow actual registered windows and include a separate interaction for each entry.

The initial WebKit run found that an unfocused pointer action could leave the wrong control focused after a dialog closed. It also exposed expensive desktop repaints and a race in which the offline worker answered a request before a mocked provider could. Provider fixtures now own their responses. Separate tests exercise the production worker with live cache storage.

The offline regression first reproduced two worker registrations and an empty cache. Conflicting root revisions, a build-time variable in the serialized worker and an unconditional navigation fallback made recovery unreliable. The repair registers once, includes the shell and shared registry dependencies, leaves private endpoints out of cache storage and presents the offline document only after requests fail. The test intercepts worker requests as well as taking the page offline. Restoring the connection must preserve the visitor's search.

An immutable install exposed two tracked files inside the dependency directory. Commit 45894dd removed those generated Next.js loaders from the index. Yarn still installs both. Commit dfa7c47 addressed a failing provider request on Spotify launch. The local picker, persisted selection, unavailable storage, explicit player loading, mini player and disconnect behavior passed nine desktop and standalone cases in the three browser engines using a local player fixture.

At dfa7c47 a second clean checkout passed immutable installation and static export with 89 generated pages. Static smoke passed all 441 cases. The production build generated 89 pages and passed all 287 default Chromium tests. The nine Spotify checks passed on both builds across Chromium, Firefox and WebKit with a local player fixture. Both builds passed cold offline and blocked worker checks.

The public site served revision dfa7c47. Playwright opened the 101-entry catalog, calculated 6 x 7 = 42, minimized Calculator and launched 2048 through the menu. It moved tiles, paused and closed the game. The phone check opened Education, chose a local Spotify playlist with network access disabled in the app, and decoded a Unicode QR image without a camera. It observed 155 distinct successful first-party paths and no HTTP failures or browser errors in this sample.

A screenshot after decoding revealed a 31-pixel overlap between the result thumbnail and the end of the image-selection area at 390 x 844. The regression test failed before f6804fb. Both rebuilt targets then passed five Chromium QR checks, six cross-browser QR checks including overlapping cases, and both offline checks. Nine QR unit tests also passed. The browser test checks the position of the result, the ability to click Choose image, and that Clear removes the preview and allows the same file to be selected again.

![QR scanner on a phone before and after separating the image picker and result](qa-qr.webp)

## Storage and workflow regressions

| Revision | Reproduction and change | Evidence |
| --- | --- | --- |
| c34258d | A failed IndexedDB migration cleared the original Sticky Notes data and reported success. Editing another note could overwrite a newer record. Wait for transaction completion, keep the original on failure and retry pending records. | Simulated quota failure, edited retry, reopen and independent two-tab changes passed in Chromium, Firefox and WebKit. [Write counts](performance-report.md) cover three single edits per build. |
| 106f1f3 | A stale Notepad tab could replace a newer draft or delete an unrelated note. Compare with the last saved version, merge independent edits and show an alert when both versions must be kept. | Three new unit regressions failed before the fix. All 13 Notepad tests passed afterward. Two-tab editing and reload passed on three engines. This handles changes visible at save time. Local storage offers no atomic multi-tab transaction. |
| dc4f4ec | Todoist lost group and completion when importing a CSV export. Splitting quoted lines corrupted titles. A broken final quote imported a partial list. A shared numeric ID opened two editors. | Downloaded CSV and JSON restored a completed task with a quoted multiline title. An incomplete file left the original task in place. The static build passed 441 browser launches and 27 focused persistence and media tests. |
| 56fa79a | Both add forms ignored the selected project. The date and calendar controls ignored that selection too. Added project-aware views, stronger contrast, clearer filters and an undoable delete. | 17 unit tests passed. All three browsers checked project choice, delete, undo and project restoration in a phone viewport plus file round trips. |
| 21f6c0c | The prior production run passed 440 of 441 launches. Firefox returned HTTP 304 on Weather. A repeated navigation reproduced it with workers allowed and blocked. Three fresh contexts returned HTTP 200. | Each smoke case now opens its own browser context. The original HTTP success, render and error assertions remain in force. |
| aace680 | Check the inner folder scroller after each viewport change. | All 97 shortcuts had reachable centers at seven sizes in each of three browser engines. All four folders also loaded every icon at the last size. |

The static-folder review at dc4f4ec opened 97 destinations by mouse, keyboard Enter and emulated touch in separate Chromium contexts. All 291 opened their expected windows, split between Workspace & Media (51), Utilities & Widgets (48), Security Simulations (87) and Games Arcade (105). At 844 × 390 the focused last tile in each folder also opened with Space. The tests check folder navigation independently of workflows inside each destination.

At 21f6c0c the full production gate passed immutable installation, deduplication, scoped lint, type checking, 331 Jest suites (1,465 tests passed, 132 previously skipped, two snapshots), a production build with 89 generated pages, all 441 startup checks, both offline policies, twelve accessibility scans and four route checks. The clean static checkout at the same revision passed export, both offline policies and all 441 cold launches. The production server passed the 299-case Chromium suite including the new folder tests from aace680. The exported site also passed the 24-case cross-browser folder and task-file suite. These are overlapping checks. The bundle budget and Lighthouse stages remain unconfigured.

The four folders reached VERIFIED for their own navigation and controls after every shortcut launched by three input methods, the scroller checks passed, the landscape focus target was inspected and the window lifecycle and registry checks passed. A folder result conveys no assurance about the internal controls of the programs it opens.

Commit 245e9f6 repaired Reversi after a complete hint-assisted game exposed duplicate awards. Before the fix, changing difficulty and the opening book after a single match increased AI wins from one to three. A null saved record also broke launch. The regression replays the displayed history against the rules, verifies the final score and changes both settings before checking the saved counter and undoing the result. Both rebuilt targets passed all six match and invalid-storage cases across the three engines and both offline policies. Seven Jest rules tests passed. Chromium also repeated the lifecycle, touch input, preferences and audio cleanup checks. The 59-move sample ended 47 to 16 for the computer, credited once.

The rebuilt production server with the 245e9f6 changes passed all 301 default Playwright tests in Chromium, including the 101 desktop workflows and 101 lifecycle cases. The earlier full verification gate predates the Reversi change. The two new Reversi tests and all of the existing browser assertions were active.

The public site served 245e9f6 and passed both Reversi browser tests in isolated Chromium sessions. The public catalog, calculator, launcher, 2048, Education, Spotify picker and camera-free QR walkthrough saw 155 successful first-party paths, no HTTP errors and no page or console errors. No external delivery test or privileged service call was included.

## Visual and interaction review

![Calculator at 1366 by 768 before and after making the keypad visible at launch](qa-comparison.webp)

- Captured the desktop and portrait first views of all 101 entries. Reviewed paired images at 1366 × 768 and 390 × 844 in Chromium with reduced motion and a capture scale of 0.75. A first visit to a game may show its instructions.
- Also measured 844 × 390, 768 × 1024, 1920 × 1080, 2560 × 1440 and 3840 × 2160. All 707 window measurements had positive dimensions and no outer overflow or main content horizontal overflow above the two-pixel tolerance. This check cannot detect clipped panes deeper inside an app.
- At 1366 × 768 the southeast resize handle accepted a real mouse drag of 80 pixels left and 60 pixels up on every window. Earlier checks identified ten obstructed drag handles plus a fixed-size Calculator.
- The lifecycle test starts at the catalog, verifies content, toggles maximize where offered, minimizes, restores through the launcher, closes and launches again. Desktop tests also cover cross-window typing, task switching, sticky notes, saved settings, Trash, file previews, recording, camera permissions and game controls.
- The source snapshot test compares downloaded files byte for byte against the checkout that built the site. Keep browser tests in that same checkout. Mixing an LF checkout with a separate CRLF build caused three expected byte differences during the clean-build comparison.

## Significant changes by area

| Area | Example commits | What to retest |
| --- | --- | --- |
| Discovery and desktop | c4c4f10, 7d3e3a4, e1e2fb1, e81554f, e7067af, 4c023c2 | Registry equality, nested and numeric IDs, isolated errors, focus, recent windows, resize and restoration |
| Applications | c5c33d0, dca2415, df79241, 0f0947c, c9544cd, 7fffcb8 | Recurrence limits, conversion direction, calculator input and layout, city refresh and offline state |
| Local data and devices | 1b4e98d, 443acbe, 6362bef, f1dc1ba, 92ac06c, 9f9cf8d | Draft protection, failed saves, permission denial, disposal, cancellation and late results |
| Board, card and puzzle games | 14016d8, 4b4ad45, d565541, 84f731b, f50ae43, 0f6bdf7, 210ae54 | Turns, captures, scoring, action legality, undo, restart and daily rollover |
| Arcade and simulation | 7e5c8e0, abf78b9, 8a4bba3, 2532838, 31deada, 89642e1, 888052f | Repeated inputs, collision timing, worker ownership, focus and pause |
| Offline teaching tools | 1e47567, 65f0d0d, 81d9d8f, 8a1b237, 9b1e871 | Bundled examples, canceled jobs, local parsing, stale data and accessible controls |

## Reproduce the checks

Use a clean Node 24 checkout. Enable Corepack and install the Playwright browser binaries. On a host that skips Puppeteer's own browser download, set `PUPPETEER_EXECUTABLE_PATH` to an installed Chromium executable before Pa11y. On Windows, `corepack yarn` can replace `yarn` throughout.

```sh
yarn install --immutable
yarn lint
yarn typecheck
yarn test --maxWorkers=4
yarn verify:all
yarn build
yarn start -H 127.0.0.1 -p 3300
```

In another terminal set `BASE_URL` to `http://127.0.0.1:3300`. Use the same tree and avoid editing tests during a run.

```sh
yarn smoke
yarn smoke:offline
yarn a11y
yarn playwright test --workers=4
yarn playwright test --config=playwright.portfolio.config.ts --workers=1
```

Stop the production server before running `yarn export` in the same checkout. Serve `out` at the domain root on a different local port with extensionless HTML and directory indexes, set `BASE_URL` to that origin, then repeat smoke, offline recovery and desktop tests. A local server must serve the actual exported files. An unconditional rewrite to the desktop conceals missing pages. Static export has no Next server APIs or middleware.

## Further validation

1. Use the remaining-checks columns in both audits to choose secondary controls. Prioritize real-device keyboard, gamepad and touch input, camera and microphone permission changes, long campaigns and multi-tab writes.
2. Recheck sustained frame times, device thermal load, memory and network budgets on representative hardware. Synthetic timing tests cover logic at several callback rates.
3. Run opt-in provider checks with dedicated test accounts and review delivery through the receiving system. No real contact submission or private record access was part of the browser checks. Public launch checks do not certify production secrets or database connectivity.
4. Before promoting a row to VERIFIED, reproduce its full workflow, inspect the resized content, validate edge states and record close/reopen, error and regression evidence. Retain missing checks explicitly.
