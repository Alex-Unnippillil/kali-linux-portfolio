# Performance report

## How to interpret these measurements

The baseline is b41125f. Measurements were taken locally on Windows with Node 24.18.0 and Playwright Chromium. These are development and release checks of particular code paths. They do not establish real-user load times, CPU percentages, battery savings or physical-device frame rates. Workload, cache and machine load matter. Repeat both sides under the same conditions before setting budgets.

## Desktop and catalog

| Measurement | Earlier | After | Scope |
| --- | ---: | ---: | --- |
| Hidden catalog tooltip elements | 95 | 0 | Chromium, 1.3 seconds after loading the app grid, before focus |
| Catalog body descendants | 487 | 423 | Same check. The new grid has 101 entries |
| Hidden application-list rows | 99 | 0 | Production desktop with Firefox open and the list closed |
| Desktop body descendants | 1,276 | 482 | Same screen at 1366 × 768, 650 ms after the frame appeared, e1e2fb1 to 9b1e871 |
| Desktop windows whose southeast handle lost a drag to the shelf | 10 | 0 | At 1366 × 768. Calculator was also fixed-size in the earlier build |
| Home page first-load JS | 269 kB | 270 kB | Next.js build estimate, b41125f to 9b1e871 |
| Shared pages-router JS | 311 kB | 314 kB | Next.js build estimate, same builds |

One catalog tooltip now mounts on hover or focus. The desktop mounts shelf entries only while the user has the list open. The list and help button share the reserved bottom area, which kept real resize targets reachable. For a repeatable check, open Firefox, measure the number of descendants of the body and of list items in the closed shelf, then run the shelf Playwright test. This counts nodes, not render duration. **The build grew slightly.** No bundle-size reduction is claimed.

At 75e56b5, the Next.js production build reported 270 kB for the home page and 315 kB shared by the pages router. The static build reported 270 kB and 314 kB respectively. Each reported 109 kB shared by the app router. After the provider change in 48b20e8, the production build reported 314 kB shared by the pages router and 270 kB on the home page. These rounded build outputs describe different bundles. They should not be added together or treated as measured navigation latency.

Both production and static builds at 2f6ab24 reported 270 kB on the home page, 315 kB shared by the pages router and 109 kB shared by the app router. The Connect Four and Hangman rebuilds reported the same rounded totals. The interpreter change to preserve browser policy was checked for compatibility. No change in validation latency was measured.

## Paused games

For each game, open a fresh desktop page at 1366 × 768 in a production build with the first-visit tutorial acknowledged. Count calls to Worker.prototype.postMessage, navigator.getGamepads and navigator.storage.getDirectory over two seconds beginning 200 ms after Pause. Instrument the page before navigation. Counts include the desktop, with one window under test. A directory lookup is a call to the origin-private file system API, not proof of physical disk access.

| Game | Worker messages before → after | Gamepad reads before → after | Directory lookups before → after |
| --- | ---: | ---: | ---: |
| Snake | 65 → 0 | 131 → 1 | 0 → 0 |
| Lane Runner | 58 → 0 | 0 → 0 | 2,515 → 0 |
| 2048 | 50 → 0 | 50 → 26 | 2,104 → 0 |
| Frogger | 61 → 0 | 0 → 0 | 0 → 0 |
| Tower Defense | 52 → 0 | 0 → 0 | 0 → 0 |

These before and after samples cover the input, storage and pause fixes. The earlier Flappy Bird measurement timed out, so it is excluded. The first 2048 retest still reported 26 gamepad reads. Repeating the same two-second probe after the later input fixes reported zero reads, zero worker messages and zero directory lookups. The shared fixed-step tests deliver synthetic 60, 120, 144 and 240 Hz callbacks and check the simulated step count. They also bound catch-up after a long suspension. This protects timing without measuring the display or GPU.

## Targeted measurements

| Workflow | Earlier | After | Method and interpretation |
| --- | --- | --- | --- |
| Todoist monthly preview | 95,688 occurrences in 317.94 ms | Five occurrences in 0.145 ms | One Node 24 sample starting 2026-01-01. Generate only the requested count instead of expanding the series before slicing it |
| Tic Tac Toe 3 × 3 move choice | 51.32 ms | 10.93 ms | Median of seven Node 24 cold-module samples |
| Tic Tac Toe 4 × 4 move choice | 114.17 ms | 25.17 ms | Same method |
| Minesweeper idle canvas clears | 44 | 0 | Two seconds after dismissing Help in development Chromium, counting calls on the game canvas |
| QR camera requests on launch | 1 | 0 | Desktop scanner with a synthetic capture stream. Camera starts only after an explicit click |
| QR detections while minimized | 44 | 0 | Two seconds starting 200 ms after minimizing, instrumented detector in Chromium. The revised scanner stopped the track once. The static export confirmed zero detections and one stopped track |

For the scanner, active attempts are capped at ten per second. The cap is independent of the display refresh rate. Real camera focus, low lighting and device-specific torch behavior still require device testing.

## Reversi canvas

In a production Chromium window at 1366 × 768 with reduced motion, disable sound and pause from the opening position. Count calls to the Reversi canvas clearRect method for two seconds after a 400 ms settling interval. Two earlier samples measured 93 and 112 clears. After 245e9f6 the same probe measured zero. The board now schedules frames for state changes, active flips and computer analysis. The follow-up match played through to its final score. The counts describe redundant paint requests under this workload, without estimating a CPU percentage.

## Sticky Notes writes

In Chromium with service workers blocked, seed 40 synthetic notes in the legacy store, open Sticky Notes and let the initial migration finish. Reset a counter on the notes store's IndexedDB put method, edit the last note with one input event, then open a read transaction and verify the saved text. Repeat three times with distinct text. The earlier local export issued **40, 40, 40** put requests. The 21f6c0c export issued **1, 1, 1**. All six reads returned the new text. This measures API calls per isolated edit. It does not measure disk latency or write amplification within the browser.

Commit c34258d retained failed writes for retry and excluded unchanged records from later transactions. Earlier writes replaced unrelated records from other tabs as well as doing extra work. A separate two-tab regression edits two different records and reloads both.

## Rendering and offline startup

In Playwright WebKit on Windows, Calculator at 1440 × 900 left four continuous animations running. The invisible boot spinner and three wallpaper effects remained active behind the window. Sampling thirteen successive animation frame intervals after a 1.8 second warm-up gave a median of 281 ms before the change and 30 ms after pausing the effects. A second sample gave 223 ms and 30 ms respectively. These are small local samples of callback intervals, with other tests running. They do not measure hardware frame rates. In the same session, four Calculator button clicks took 638, 616, 489 and 682 ms with the original decoration. Suppressing the still-rendered blur, texture and grid layers in a CSS comparison gave 319, 394, 395 and 462 ms. The shell now omits those layers while a window is visible. The effects return on Show Desktop, subject to reduced-motion preferences.

Before the offline fix the browser made two service worker registration calls per load. The worker reported active with an empty cache. Its generated manifest listed 444 entries including conflicting revisions for the home page. After the repair, a fresh browser made one registration call. There were 148 distinct precache entries in the static release check, including the shell, catalog dependencies, icons, fonts and offline page. Other application code is fetched on first use. Manifest counts measure planned requests only. An empty cache in the broken version makes a before/after bandwidth comparison invalid.

## Outstanding measurements

- Next.js reports a 2.88 MB optional editor chunk above the Workbox precache limit. First-use offline editing remains a limitation. The cache threshold was left unchanged.
- The project has no configured Lighthouse or bundle-budget script. The verifier records those stages as skipped. No Lighthouse score is claimed.
- Establish browser memory, GPU utilization, input latency and sustained frame-time distributions on representative hardware, including high-refresh and touch devices. The local call counts above do not establish these metrics.
- Repeat taskbar and storage profiling after future game changes. Compare foreground, paused, background and closed windows separately.
