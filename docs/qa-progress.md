# Desktop QA progress

## Application and arcade update

[Full browser checkpoint cdca6a1](https://github.com/Alex-Unnippillil/kali-linux-portfolio/commit/cdca6a135be1cd224a0d62e56411d89ae1775dc8) follows the [arcade baseline](https://github.com/Alex-Unnippillil/kali-linux-portfolio/compare/8cc8965...cdca6a1). See the [101 per-entry results](application-audit.md#per-application-findings-and-results), [game controls](gameplay-audit.md) and [measured costs](performance-report.md). The four folders cover 17 workspace and media apps, 16 utilities, 29 simulations and 35 games.

### Changes to check first

- Files scopes drafts to verified handles. A shared folder name does not establish identity. Unmatched external drafts remain in the unsaved folder for manual recovery. Stale-tab edits, empty drafts, failed saves and permission failures have focused checks.
- Search, categories, keyboard traversal and rendered covers now work in all four folders. The keyboard editor and optional game Help remain available. A new game can start without reading a guide.
- A camera disconnect releases the preview. Unsupported browsers show the available controls. The recorder keeps its failure feedback and short-window controls. Tests use fake media streams or permission failure paths.
- The simulation changes affect local examples, labels, responsive layouts, lesson focus and evidence management. The existing network policy and sandboxed resources remain in place. The database configuration was left alone.
- The raw-module Jest suite now distinguishes components, workers, hooks and helper modules. Rendering an empty Radare2 workspace exposed an update loop. A stable fallback stops it. The unregistered 3D preview cleans up its rendering resources and handles unavailable WebGL.

### Verification at the browser checkpoint

Node 24.18.0, Yarn 4.9.2, Next.js 15.5.31 and Windows Playwright. Counts overlap between suites and are not additive.

| Check | Result | Scope |
| --- | --- | --- |
| GitHub CI | [6/6 jobs](https://github.com/Alex-Unnippillil/kali-linux-portfolio/actions/runs/51877629486) | Build, typecheck, test, security, lockfile and lint |
| Install and compile | Passed | Immutable install, dedupe, ESLint for 151 changed files, TypeScript, server build and static export |
| Jest | 1,729/1,729, two snapshots | All 345 suites, including 134 raw-module checks, no skips |
| Production release check | Passed, 441/441, 12 Pa11y scans, four route checks | 45 standalone pages, the catalog and 101 desktop targets across three engines, service worker enabled and blocked, Pa11y and route checks |
| Standard Playwright | 427/427 | Chromium against the production server |
| Static export | 438/441 on cdca6a1, both offline modes passed. See retests below. | Catalog, standalone pages, desktop windows and offline recovery |
| Application matrix | 662/663 on cdca6a1, then 6/6 retry-path checks after the fixture repair | Registry workflows, window lifecycle and targeted application tests on the export |
| Game matrix | 452/453 in the initial sweep and 247/249 at the checkpoint. All 96 focused follow-up checks passed. | Gameplay, input, display sizing and selected direct routes |
| Screen sizes | 505 window and size combinations | Chromium initial sweep plus a targeted rerun of 215 launches, including every initial failure |
| Public site | 63/63 Chromium interactions | Live release ID, 101 catalog entries, 97 decoded launcher covers, all four folders, selected workflows and 278 distinct first-party paths in the separate launcher walk-through |

### Follow-up verification

The [menu and folder release](https://github.com/Alex-Unnippillil/kali-linux-portfolio/commit/688b16f643e6ac487c545fe60bc0269f43c2d50b) includes the clean desktop introduced in 97a10f2. Open **Workspace & Media → About Alex** to enter the portfolio. [All six GitHub jobs](https://github.com/Alex-Unnippillil/kali-linux-portfolio/actions/runs/51883923228) passed.

| Check | Updated evidence |
| --- | --- |
| Build | Immutable install, dedupe, ESLint over 180 changed files, TypeScript, 89 generated pages in the export |
| Jest | 1,740/1,740 in 348 suites |
| Production | verify:all passed with 441/441 launches, both offline modes, 12 Pa11y scans and four additional route checks. No Lighthouse or bundle-budget script is configured. |
| Static export | 440/441 in the first run. The full repeat passed 441/441, plus both offline modes. |
| Three-engine interaction checks | 66/66 on Settings, media and folder workflows. Another 15/15 covered arcade search, optional Help, delayed scoring, Frogger and vehicle motion. |
| Live at 688b16f | 101 catalog targets, 97 shortcut covers, four folders, mobile launch, scoring, pause, keyboard move, undo and window close. No errors across 264 distinct first-party paths in this walk-through. |

The desktop no longer replaces a saved folder layout with defaults on startup. The test moves Calculator and 2048 into a personal folder, reloads, searches, launches Calculator, closes both windows and reopens the folder. A second test opens the actual wallpaper menu in a short window, creates a folder, rejects a duplicate and reloads. A third opens Display and then Background in the same Settings window, checking keyboard focus. The original menu was hidden by a transparent layer. Menu positions now account for rendered height, and the Settings window receives the requested section.

The Spotify direct page now uses the same player recovery controls as the desktop. A development overlay intercepted the retry action at the lower left. After centering the controls, both mock player routes passed in all three engines. The menu tests use isolated browser contexts. No personal desktop preferences were reset.

One local static Chromium launch failed to connect while loading a font on Battleship. The font exists in the export. Three fresh launches each on the local export and on the public domain downloaded all five fonts including that file and reported no errors. The full rerun is reported above. The cause of the initial connection error was not established.

A second run against the live domain passed all six Chromium and Firefox folder tests. Vercel Security Checkpoint rejected all three automated WebKit sessions before the desktop appeared. A separate rerun of the same three folder workflows across all engines on the local static build passed 9/9. The live WebKit result remains blocked. No access rules were changed.

The screenshot review uses matched captures from fc2664d and the follow-up builds 334a012 through 688b16f. Each comparison identifies its build. The desktop tour shows the earlier cdca6a1 checkpoint. It predates the homepage change and context-menu repairs. The browser suites below describe specific scopes. A targeted repeat does not replace the original result.

### Reproduction and follow-up

Run `corepack yarn verify:all` with port 3000 free. Set `PUPPETEER_EXECUTABLE_PATH` to a local Chromium executable when Puppeteer has no bundled installation. The verifier starts a production server and closes it after the run. Use one build per checkout and keep its public assets intact through the browser checks. A separate checkout avoids serving an old bundle with new files. Run a separate `corepack yarn start` process for Playwright against a production build. Set `BASE_URL` to that origin, then run `corepack yarn playwright test`.

For the static variant, run `corepack yarn export`, serve `out/` with extensionless HTML routes and set `BASE_URL` to that server. Set `NEXT_PUBLIC_STATIC_EXPORT=true` for the test process and `PLAYWRIGHT_YOUTUBE_CLIENT=1` only when exercising a keyed client build. Run `corepack yarn smoke`, `corepack yarn smoke:offline`, `corepack yarn playwright test --config=playwright.apps.config.ts` and `corepack yarn playwright test --config=playwright.games.config.ts`. Use the same checkout to build and test. The repository editor compares downloaded bytes, including line endings. Both three-engine configurations disable automatic retries. Playwright needs installed Chromium, Firefox and WebKit.

The initial application matrix on 334a012 passed 590 of 609 cases. Nine editor byte comparisons used an LF checkout against a CRLF export. The corrected tests run from the build checkout and keep byte equality. Other failures revealed an offscreen lazy image, tests expecting a playlist service on a keyless export, browser-dependent file storage and camera modes, color input casing and a Firefox startup timeout. The initial game run passed 452 of 453. One Firefox Wordle check timed out before the board mounted. Wordle and the timed-out folder interaction each passed three isolated repeats. An immediate second navigation during YouTube setup interrupted WebKit resource loading. Seeding the saved queue before navigation retained the console and page error assertions. The offline workflow then passed twice in every engine. Firefox timed out on the Frogger clock and dropped a first tap on 2048 under load. Six isolated repeats passed, but a controlled score-file delay reproduced the missed move. A separate browser-clock check now covers idle time and the first hop. The 96-case rerun on 77ef280 covered those fixes and the game launches affected by wallpaper readback errors.

A local run serving the earlier desktop bundle was invalidated when a concurrent update removed its portrait file. The merged build on 77ef280 passed 441/441 production launches. Its exported run recorded one Firefox timeout creating a page for Gomoku. The next full export on 4276869 passed 441/441. Another 39/39 checks covered About, folders and YouTube after the change to an initially empty desktop. See the [performance report](performance-report.md) for the wallpaper failure and reproduction.

In the geometry sweep every window closed. The first run flagged 23 size combinations across ten apps, each corrected and rechecked. All appeared on the second pass without a window bounds failure. Some instruments, charts and history panels require scrolling. The editor and bookmark row retain internal horizontal scrolling. Seventeen games use their own controls and instructions in place of the shared cue element. Those annotations are distinct from clipped controls or an inaccessible window.

Hardware camera recording, serial and Bluetooth access, physical gamepads, real high-refresh displays, external accounts, native file picker permissions and quota exhaustion require separate validation. External messages were not sent. The browser checks use local data, simulated media and mocked providers as applicable. These results cover specified actions and sizes. They do not establish that every setting, multiplayer condition or long-running session works on every device. Keep the remaining checks in the inventory open.

## Arcade checkpoint

Start with the [game results](arcade-review.md) and [measurement notes](performance-report.md). All 35 games now have new artwork, gameplay or control refinements and interaction checks. The [inventory](application-audit.md) retains 101 targets in total. The previous code checkpoint below remains as a record of the wider desktop work.

Production, static export and public checks used the final gameplay revision [fc2664d](https://github.com/Alex-Unnippillil/kali-linux-portfolio/commit/fc2664d). GitHub caught a separate visibility race while opening the screen recorder. [8bed98c](https://github.com/Alex-Unnippillil/kali-linux-portfolio/commit/8bed98c) renders the initial controls immediately and announces denied permission. All six [CI jobs for the recorder change](https://github.com/Alex-Unnippillil/kali-linux-portfolio/actions/runs/51865989021) passed. The [puzzle dialog fix](https://github.com/Alex-Unnippillil/kali-linux-portfolio/commit/ec5b79c) and [cover regression](https://github.com/Alex-Unnippillil/kali-linux-portfolio/commit/6345f76) changed the tests only. All six [CI jobs for the updated tests](https://github.com/Alex-Unnippillil/kali-linux-portfolio/actions/runs/51867147821) passed. Checks used Node 24.18.0, Yarn 4.9.2 and Next.js 15.5.31. Browser suites overlap and should be read separately.

| Surface | Passed | Evidence |
| --- | ---: | --- |
| Local release check | 1,558 Jest cases in 337 suites | Immutable install, deduplication, lint on 135 changed files, repository type check, production build and four route checks passed. The existing skips cover 132 tests and one suite. |
| Production server | 367 Chromium cases | Full Playwright suite including each desktop target’s interaction and window lifecycle. |
| Static export | 444 Playwright cases, plus 3 cover checks | 148 each in Chromium, Firefox and WebKit. A separate regression in all three browsers matches each decoded image to the registered title and checks maximized layouts at 1366, 1920, 2560 and 3840 pixels. Includes all 35 game workflows, all 35 window lifecycles, the launcher and dedicated game tests. |
| Direct launch smoke | 441 on Next.js, 441 on static export | 147 paths in each browser. Service worker enabled and blocked scenarios passed for both builds. |
| Launcher on the static export | 105 Chromium launches | Each of 35 tiles activated by click, Enter and emulated tap. Launch, active window, content, error and close-control checks. |
| Accessibility | 12 Pa11y scenarios | No reported issues on the configured desktop and catalog checks. Existing rule exclusions apply. This does not establish WCAG compliance for all games. |
| Live site | 53 Chromium cases | Every game had a desktop workflow. A separate public walkthrough found 101 catalog entries, loaded all 35 covers and exercised search, Lane Runner, 2048 and a mobile Chess launch. It observed 184 successful first-party paths with no page, console or HTTP errors. |

The first two static runs passed 440 of 441 cases. A third run in isolation passed all 441. Firefox reported an exception inside Spotify’s external frame. A separate inspection also saw a provider error page on the local production server after the initial load. The sandbox and the direct playlist behavior from [#10701](https://github.com/Alex-Unnippillil/kali-linux-portfolio/pull/10701) are unchanged. The reconnection tests use a simulated provider. Neither smoke results nor the fixture establish third-party player availability.

The puzzle checks now wait for first-use dialogs to close and verify that input is available. All 42 portrait and landscape puzzle checks passed on their focused rerun. The full arcade suite includes these checks. The subsequent cover test brings the arcade suite to 149 cases per browser.

Retain the [blocked or untested conditions for each title](arcade-review.md#remaining-scope-by-game) when extending these checks. Physical controls, sustained high-refresh sessions, extended campaigns and remote peers still need coverage. The UI checks use browser emulation. These checks required no personal account actions or database configuration changes.

## Scope and evidence

The baseline is [b41125f](https://github.com/Alex-Unnippillil/kali-linux-portfolio/commit/b41125f). The [application audit](application-audit.md) lists each of the 101 targets, its source, intended behavior, defects, changes, remaining checks and status, plus 107 file-backed page and API paths or patterns. The [gameplay audit](gameplay-audit.md) isolates all 35 games. The [performance report](performance-report.md) states what was measured and where comparisons remain incomplete.

A green launch check establishes that an application appeared without the startup errors checked by the test. A workflow check exercises a particular interaction. Neither establishes that all secondary controls or long-running sessions work. The inventory records the scope of the checks for each entry. No entry has been promoted to VERIFIED on a load, a snapshot or a single interaction.

## Earlier desktop checkpoint

[6075bd1](https://github.com/Alex-Unnippillil/kali-linux-portfolio/commit/6075bd1) was the last application change in the initial desktop review. Its [six CI jobs](https://github.com/Alex-Unnippillil/kali-linux-portfolio/actions/runs/51851976853) passed. The local Next.js server passed all 313 Chromium cases, including 101 individual desktop workflows and 101 window lifecycles. Both the Next.js server and the separate static export passed 441 of 441 launch checks, with 147 paths in each of Chromium, Firefox and WebKit. Pa11y found no issues in the 12 configured scenarios. The Pa11y exclusions and the missing performance budgets still apply.

The public site served the full 6075bd1 revision. Its walkthrough used the catalog, desktop, Calculator, 2048, mobile navigation, local Spotify selection and QR image reading. It recorded 155 successful first-party paths and no page, console or HTTP errors. All 12 selected Chromium cases passed, covering the ten cases listed for ddccd96 and both Hangman round tests. External message delivery, personal accounts and physical devices were outside these checks.

The inventory includes four verified folders, 80 partial repairs and 17 entries with no defect found within the stated tests. The remaining checks in each row take priority over the aggregate results. Browser tests verify specific behavior. The 707 window measurements span multiple revisions.

## Baseline and release checks

The local review used Windows, Node 24.18.0, Yarn 4.9.2 via Corepack, Next.js 15.5.25 at baseline, 15.5.31 for the dependency retest and Playwright Chromium, Firefox and WebKit. Live credentials were not required. Security demonstrations used local examples.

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

### Release checks after the first inventory

At 1cb2748, `yarn verify:all` passed. The gate included 331 passing Jest suites with 1,465 tests and two snapshots, 89 generated pages, 441 cold browser checks, two service worker policies, 12 Pa11y checks and four route checks. The existing raw-file suite still skipped 132 cases. Lighthouse and bundle budgets have no configured scripts. A separate immutable installation and static export generated 89 pages and passed 441 cold checks and both worker policies.

The first full Chromium suite on that credential-free export passed 296 of 301 cases. All five failures were YouTube workflows whose fixtures intercepted a Next.js API route. GitHub Pages has no such route. The ordinary desktop workflow and lifecycle checks still passed for all 101 entries. The tests below exercise each supported transport separately.

In 58fda7a and cce9e4a, 2048 gained validated settings transfer, demo speed, a working vibration control and effects contained in the board. Invalid input leaves the previous preferences and board intact. At 1366 × 768 the initial board had 90.8% visibility in Chromium. A first sizing pass still left a clipped last row in WebKit, where percentage height included the padding. A square grid now uses the available inner width. Both builds passed all nine 2048 browser cases in Chromium, Firefox and WebKit, the Chromium desktop and lifecycle cases, and the two service worker checks. The visibility regression requires at least 99.9% of the grid and last cell at four window sizes. The five targeted Jest suites passed 24 cases.

Commit 75e56b5 separates the unconfigured YouTube library from a temporary provider failure. A 390-pixel screenshot showed that the original fallback hid its only channel link. The browser regression now verifies the link at desktop and phone widths and plays and removes a saved item before reloading. A retry remains available after a transient provider failure. In Chromium, Firefox and WebKit the server fixtures passed 21 of 21 checks. A separate static build with a placeholder public key and intercepted provider responses passed the same 21 checks. The export without a key passed all three saved-video checks, two Chromium desktop cases and both worker policies. No live provider quota or playback entitlement was tested.

The full Jest run with the 75e56b5 changes passed 1,467 tests in 331 suites and both snapshots. The same production build passed 305 of 305 default Chromium cases and the credential-free export passed 441 of 441 launch checks. The 132 pre-existing skips are excluded. The published cce9e4a site also passed all three Chromium 2048 cases in fresh browser contexts.

Commit 1a8f2e5 addressed Input Lab failures discovered while investigating React test warnings. The blocked read prevented the field from mounting. A full store prevented the save, a fast close dropped the last edit and the downloaded log contained events excluded by the filter. The desktop and direct route share the corrected implementation. Both builds passed the six Input Lab cases across three engines, four Chromium lifecycle and workflow checks for Input Lab and Plugin Manager, and both offline policies. The three targeted Jest suites passed 13 tests without the earlier navigation and update warnings. The theme case changes the theme before hydration, waits for it to complete and mounts a second provider. The plugin case checks the CSV link, content type and object URL cleanup.

At 75e56b5 an ordinary public YouTube visit returned 43 successful same-origin API responses. With the directory response replaced by an unconfigured fixture, three direct provider connections violated the deployment’s content security policy. The public check failed twice because the server bundle still tried to use the browser key. In 48b20e8 the hook chooses one supported path for both directory and playlist data. It never retries a Next.js request through a third party. The static client path still works with a restricted public key. No network policy changed.

The 48b20e8 build passed lint, type checking, both offline policies on both outputs, and all 1,469 active Jest tests in 331 suites with two snapshots. The first type check ran while Next.js was replacing generated types and reported a missing generated route. The check passed after generation finished. Missing server credentials are expected in the isolated contact rate-limit test. Cross-browser checks passed for Input Lab and YouTube on the server (27), the export without credentials (9) and YouTube on the static client build (21). The public Input Lab cases also passed on 1a8f2e5.

All 307 default Playwright checks passed in Chromium on 48b20e8, including all 101 workflows and all 101 window lifecycles. All 441 launch checks passed on the credential-free export. Pa11y found no issues in 12 configured scenarios. The existing Pa11y configuration excludes some rules, including color contrast and nested interactive controls. These results do not certify WCAG conformance.

On the published 48b20e8 build, the same missing-integration fixture produced one successful availability response, zero policy violations and no browser errors. The saved-video workflow passed. A separate injected HTTP 503 produced the expected HTTP console error and a retryable message, with zero blocked connections. The real public directory check used an inert player so it could never start playback.

A simultaneous production smoke run recorded one Chromium connection failure on Resource Monitor. Firefox then stalled at browser page creation for the QR case, before the app loaded. The stopped run had 293 completed checks. Ten fresh Chromium sessions each loaded Resource Monitor, observed 54 successful resource paths, paused, resumed and closed the app without an HTTP, request, console or page error. The static build and the default suite had also exercised both applications. There is no evidence that either app caused the stall.

### Browser creation and dependency checks

In 516ee71 the smoke test gives the browser 30 seconds to create a page. A timeout is recorded as a failed check and the runner releases any page that arrives late. The isolated production run passed all 441 checks. The original incomplete run remains in the evidence.

The [dependency review](dependency-security.md) records the 42 findings from the separate GitHub Actions audit at 48b20e8. Its high and critical threshold is unchanged. Windows checkout settings had converted a reviewed patch to CRLF. Patch files now retain LF, with the original checksum. Node tests exercise the decoder required by query-string and the HTML parser used by Jest.

A first local upgrade exposed a browser issue before publication. Nine Firefox launches across Contact, Input Lab, VS Code, X and HTML Rewriter flagged a script policy violation. A new test confirmed the blocked evaluation event in both form routes in Chromium, Firefox and WebKit. The validator now runs in interpreter mode from its first schema. The site's policy was left intact.

The first local candidate passed 432 of 441 production launch cases. The revised 2f6ab24 build passed all 441 on the Next server and all 441 on the static host. All six targeted form checks passed on the server with the original policy. The [six GitHub Actions jobs](https://github.com/Alex-Unnippillil/kali-linux-portfolio/actions/runs/51849996082) passed, including the separate registry audit. The full local verification included an immutable install, deduplication, lint, type checking, 1,469 active Jest cases in 331 suites, two snapshots, 89 generated pages, both service worker policies, 12 Pa11y cases and four route checks. The default Chromium suite passed 309 cases. The static build passed both worker policies and all 232 selected Chromium cases. The selected tests include all desktop lifecycle and workflow checks, saved work, the editor, X, 2048, Reversi and the app polish suite.

### Connect Four release

The phone-width reproduction on 2f6ab24 won one round in two-player mode and reloaded. The board now showed 2–0 and declared the first match over. Two more tests reproduced the blocked rematch and an exception while reading unavailable storage. The earlier code awarded points on display of a winner, kept the last match winner on restart and read storage outside the existing guarded hook. See [the gameplay review](gameplay-audit.md#connect-four-results-and-undo) for the fix and legacy save constraints.

The ddccd96 build passed 1,475 active tests in 331 suites with both snapshots. The same 132 raw-file cases remain skipped. The app and solver have 19 passing Jest cases. Both builds passed the six targeted checks for the match, reload, undo, a new series, touch confirmation and preferences in Chromium, Firefox and WebKit at 390 × 844. Both passed service worker checks with registration allowed and blocked. The exported desktop also passed the two Connect Four workflow and lifecycle cases. The score and next board were inspected in phone screenshots.

All 311 Chromium tests passed on the ddccd96 production build. Both production and static builds passed 441 of 441 cold checks. The [six Actions jobs](https://github.com/Alex-Unnippillil/kali-linux-portfolio/actions/runs/51850936277) passed. The live walkthrough read the exact ddccd96 revision and found 101 launcher entries. It used Calculator, window controls, 2048, the portrait education section, local Spotify selection and a QR image with Unicode text. It recorded 155 successful first-party paths with no HTTP, console or page errors. Ten public Chromium cases passed for 2048, the Contact and Input Lab fields, Input Lab storage and export, Connect Four and a simulated missing YouTube integration. All browser storage used fresh test contexts.

### Hangman release

On the ddccd96 server the input `1234 -- !` was accepted as one word. The importer removed unsupported characters after trimming, leaving a separator surrounded by spaces. Those characters are shown automatically, so no letters were available to guess. The editor also initialized before saved words arrived. Three regression tests failed before the repair.

Commit 6075bd1 checks the actual letters and restores the editor from stored words until the player begins editing. All 18 Hangman cases across four Jest suites passed. The full Jest run passed 1,478 tests in 331 suites with two snapshots. The 132 earlier skips are excluded from the total. Both builds generated 89 pages and passed both worker policies. Each build passed six Hangman cases at 1366 × 768 and 390 × 844 across Chromium, Firefox and WebKit. Each case checks rejection, duplicate words, a custom win and loss, a 50% score after reload, editing and removal. The static shell passed the two Hangman launch and workflow checks.

### Earlier checkpoints

The changes through 3930c7c passed `yarn verify:all`. The run included 330 passing Jest suites, 1,449 passing tests and two passing snapshots. The production build generated 89 pages. It passed 441 launch checks across three engines, both worker policies, 12 Pa11y checks and four route checks. The default Playwright run passed all 284 Chromium cases. The portfolio configuration passed all 114 selected Chromium, Firefox and WebKit cases. Some tests are shared between those runs. Their counts should not be added together as unique cases.

At this earlier checkpoint the raw-file Jest suite was skipped. The [application update](#application-and-arcade-update) restores it and tests non-components by their actual module type.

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
yarn test:dependency-security
yarn audit:security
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

### YouTube fixtures on static hosts

The default production browser suite tests the server API. The export has two additional configurations. Always point `BASE_URL` at the intended build. Keep these checks separate so a failed server request cannot be mistaken for a successful static fallback.

- For an export without credentials, run `yarn playwright test --config=playwright.portfolio.config.ts youtube-responsive.spec.ts -g "local videos"`. It must keep the channel link visible at both widths, load the local list, remove a saved entry and persist the result. Use `yarn smoke` and `yarn smoke:offline` on this export.
- For a separate local fixture build, set `NEXT_PUBLIC_YOUTUBE_API_KEY=playwright-fixture-only` for the export command. Serve that output on a different port. Set `PLAYWRIGHT_YOUTUBE_CLIENT=1` for `yarn playwright test --config=playwright.portfolio.config.ts youtube-responsive.spec.ts`. The spec intercepts the provider endpoints and embeds before navigation. It checks both pages of results, deduplication and the request after reload. Keep this placeholder build local. Remove both variables before creating a release.
- Running the five server-fixture workflows against a credential-free static build will fail because that host cannot supply live playlists. The production suite still requires all five.

## Further validation

1. Use the remaining-checks columns in both audits to choose secondary controls. Prioritize real-device keyboard, gamepad and touch input, camera and microphone permission changes, long campaigns and multi-tab writes.
2. Recheck sustained frame times, device thermal load, memory and network budgets on representative hardware. Synthetic timing tests cover logic at several callback rates.
3. Run opt-in provider checks with dedicated test accounts and review delivery through the receiving system. No real contact submission or private record access was part of the browser checks. Public launch checks do not certify production secrets or database connectivity.
4. Before promoting a row to VERIFIED, reproduce its full workflow, inspect the resized content, validate edge states and record close/reopen, error and regression evidence. Retain missing checks explicitly.
