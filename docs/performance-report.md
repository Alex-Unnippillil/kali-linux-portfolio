# Performance report

## Desktop folders and in-game controls

The Next.js build report for [cdca6a1](https://github.com/Alex-Unnippillil/kali-linux-portfolio/commit/cdca6a1) lists 271 kB first-load JavaScript for the root route in both the server build and the static export. The earlier arcade release also reported 271 kB. The 688b16f export retains the same estimate. The Pages Router shared line increased from 314 to 315 kB and its CSS from 49.1 to 49.2 kB. These rounded build estimates are independent of page load time.

The new artwork is generated offline. Sizes below are byte counts from the production files. They describe complete asset sets, not per-visit transfer sizes. Only opened windows request their artwork. A missing cover falls back to the original icon and a missing vehicle frame falls back to canvas drawing.

| Asset set | WebPs | Encoded bytes |
| --- | ---: | ---: |
| Workspace and Media | 17 | 141,300 |
| Utilities and Widgets | 16 | 160,264 |
| Security Simulations | 29 | 259,786 |
| New glider angles and interceptor | 6 | 54,066 |
| Existing Games Arcade covers | 35 | 564,510 |

The same Chromium capture script opened each target at 1366 × 768 and 390 × 844. The first run recorded 36 automatic game Help dialogs, covering 18 titles at both sizes. After the controls update it recorded zero. This removes one required dismissal in each of those fresh game sessions. The Lane Runner test compares elapsed-time behavior at simulated 60, 120, 144 and 240 Hz. It does not measure physical display frame rates.

The wallpaper contrast check previously made one 64 × 64 pixel read on each fresh launch of Calculator and Tic Tac Toe. Blocking that read on Tic Tac Toe produced one uncaught exception in each of Chromium, Firefox and WebKit. Repeating all six launches on 77ef280 produced zero such reads and zero exceptions. Eight bundled backgrounds use precomputed contrast decisions. A denied read for a custom wallpaper uses a safe fallback. This measures the eliminated operation, not a page speed change.

The separate 3D preview now schedules a redraw on interaction and disposes its frame, listeners, renderer, geometry and materials when closed. Its lifecycle regression uses a mock WebGL renderer. Hardware performance is unmeasured. The service worker excludes a 2,881,698-byte Monaco editor chunk from precaching, so a cold offline visit cannot assume the full editor is cached. Lighthouse and bundle-budget checks are unconfigured in this repository.

## Arcade measurements

[Games Arcade review](arcade-review.md) covers 35 games. The comparisons below are targeted samples on Windows in local Playwright Chromium. Each comparison used the same instrumentation for both versions. Counts describe work scheduled in a specific scene. The results do not quantify CPU usage, battery life, frame rate or load time for users.

| Scenario | Before | After | What changed |
| --- | ---: | ---: | --- |
| Pacman preview, three seconds idle | 181 canvas clears, 24,254 strokes, 22,625 fills | 0 of each | Draw on changes and resume the loop when play starts. Cache connected wall paths. |
| Hangman round, three seconds idle | 181 canvas clears | 0 | Redraw during a guess, animation or size change. |
| Candy Crush idle board, three seconds | 23,616 DOM attribute mutations | 0 | Replace 256 constantly active tile effects with static faceted gems and animate interactions. |
| Tower Defense, 120 repaints at 4/3 device scale | 120 width writes and 120 height writes | 0 of each | Compare the rounded pixel dimensions before resizing the canvas. The buffer remained 533 × 533. |
| Tower Defense countdown, 20 simulated frames at 100 ms each | 127 clears of the visible map | 20 | Advance the existing 120 Hz physics loop, then draw once per frame. Both runs reached the active first wave. |
| Car Racer, Firefox with a simulated 1,700 ms worker delay | Blank track for 1,735 ms from canvas observation | Track visible at the first sampled frame | Draw the road before starting the worker and handle initialization failures. |

### Reproduction notes

- Use a 1366 × 768 browser viewport. Instrument the game canvas methods before navigation, then count calls only for the corresponding labelled playfield. For Pacman, enable reduced motion, dismiss help, wait 1.7 seconds, reset counters, and sample for three seconds. Start and steer right to confirm the game resumes. For Hangman, press Start, wait 1.5 seconds and sample for three seconds. Guess E and check for another paint.
- For Candy Crush, wait 1.8 seconds for the grid and watch attributes in the subtree of the Kali Crush grid with a MutationObserver. Sample to the next animation frame at three seconds. The recorded intervals were 3,007 ms and 3,002 ms. The puzzle comparisons were local development checks. A second run of the production build also recorded zero idle clears for Pacman and Hangman and zero idle tile mutations for Candy Crush. All three games remained interactive.
- For Tower Defense use a 400 × 400 CSS pixel field and instrument the canvas dimension setters while moving the cursor. At device scales 1 and 2 both versions produced zero extra writes. The regression concerns fractional scaling. For the slow frame test, deliver requestAnimationFrame callbacks in 100 ms increments after starting the wave. Count clearRect calls on the visible map over the next 20 frames after warm-up. The [browser regression](../tests/tower-defense.spec.ts) checks the paint count and wave transition. For Car Racer the worker delay was deliberately injected. This result describes when the preview appears, independent of when the worker is ready.
- Test simulated rates separately from display hardware. Automated movement checks cover selected fixed steps. Physical 60, 120, 144 and 240 Hz monitors, sustained GPU workloads and touch latency were outside the lab measurements.

### Release costs

The 35 cover files total 564,510 bytes (about 551 KiB). Ten transparent bird and frog frames add 47,628 bytes. The 3D scenes were rendered ahead of time. The launcher displays local WebPs and does not construct 35 WebGL scenes. Totals are file sizes, not network transfers.

Next reported 271 kB first load for the server home page and 270 kB for the static build. Its pages summary reported 314 kB shared across pages. The production service worker leaves the optional 2.88 MB Monaco editor chunk outside its precache limit. Both worker policies passed offline and recovery checks. The site does not guarantee a first-ever offline load of the optional editor. The verification script has no configured bundle budget or Lighthouse audit. No pass is claimed for either.

## Earlier desktop performance work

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
