# Application audit

## Coverage

The starting revision b41125f had 95 registered entries. The current registry has 101, including four desktop folders, 62 applications and widgets, and 35 games. All registered icons resolve. The old smoke list reached standalone aliases for 37 of the original entries. Desktop and standalone screens can use different implementations.

Four folders meet the verification criteria for navigation. Of the remaining 97 entries, 80 are PARTIALLY FIXED and 17 have NO DEFECT FOUND within the checks performed. The [QA record](qa-progress.md) identifies which revisions were tested on each host.

The dependency upgrade was tested on a local candidate before publication. The first version triggered script policy violations in Contact, Input Lab, Visual Studio Code, X and HTML Rewriter. The shared schema configuration now uses the interpreter. See [the release checks](qa-progress.md) for the before and after results. The issue was introduced and fixed during the upgrade, so the table keeps the original baseline for each app.

The desktop launches with `/?app=<URL-encoded ID>`. Catalog and launcher tests cover numeric IDs and nested IDs. Folder membership now includes Camera and Nikto. Six restored launch targets are Notepad, Clipboard Manager, Color Picker, Password Generator, Timer & Stopwatch and Physics Lab. Original direct-page omissions included Firefox, Mimikatz Offline, Subnet Calculator, Frogger and Gomoku. The 45 direct pages all map to registered entries, with aliases for Word Search, Weather Widget and Metasploit Post.

At the static checkpoint 9b1e871 the smoke runner passed 441 of 441 browser cases. Each browser opened the catalog, 45 standalone pages and 101 desktop targets. The separate Chromium test opened every target through the catalog, then exercised maximize where offered, minimize, restore, close and reopen. A second suite checks a distinct interaction for each target and fails if its scenario list diverges from the registry. See [QA progress](qa-progress.md) for later retests, layout evidence and pending checks.

## Inventory and outstanding work

| Application | Launch ID | Implementation | Purpose | Original smoke | Priority | Remaining checks |
| --- | --- | --- | --- | --- | --- | --- |
| Workspace & Media | `desktop-folder-workspace` | `components/apps/desktop-folder.js` | Browse workspace apps | Missing | P2 | No outstanding folder defect in the tested desktop and mobile browser matrix |
| Utilities & Widgets | `desktop-folder-utilities` | `components/apps/desktop-folder.js` | Find tools and widgets | Missing | P2 | No outstanding folder defect in the tested desktop and mobile browser matrix |
| Security Simulations | `desktop-folder-security` | `components/apps/desktop-folder.js` | Open safe lessons | Missing | P2 | No outstanding folder defect in the tested desktop and mobile browser matrix |
| Games Arcade | `desktop-folder-games` | `components/apps/desktop-folder.js` | Launch games | Missing | P2 | No outstanding folder defect in the tested desktop and mobile browser matrix |
| Notepad | `notepad` | `components/apps/notepad/index.tsx` | Edit and save notes | Unregistered | P0 | Truly simultaneous saves, browser-level eviction and edits on multiple devices |
| Firefox | `firefox` | `components/apps/firefox/index.tsx` | Browse local bookmarks | Missing | P2 | Third-party loading subject to network settings |
| Calculator | `calculator` | `components/apps/calculator.js` | Evaluate expressions | Direct page | P1 | Large formulas, memory and every precise mode combination |
| Terminal | `terminal` | `components/apps/terminal.tsx` | Use a simulated shell | Missing | P2 | Full simulated command set, history and persistence |
| Visual Studio Code | `vscode` | `components/apps/vscode.jsx` | Browse repository files | Direct page | P2 | All editor shortcuts and very long files |
| X | `x` | `components/apps/x.js` | Explore saved posts | Direct page | P2 | Authorized provider data and outbound links |
| Spotify | `spotify` | `components/apps/spotify.jsx` | View a playlist or provider link | Direct page | P2 | Authenticated provider availability and physical audio devices |
| YouTube | `youtube` | `components/apps/youtube/index.tsx` | Browse video collections | Missing | P2 | Configured external channel playback |
| BeEF | `beef` | `components/apps/beef/index.js` | Walk through a local tutorial | Direct page | — | Remaining lesson steps |
| About Alex | `about` | `components/apps/alex.js` | Explore the portfolio | Missing | — | Every resume action and outbound link |
| Settings | `settings` | `components/apps/settings.js` | Set desktop preferences | Direct page | P2 | Every preference across multiple tabs and device settings |
| Files | `files` | `components/apps/file-explorer.js` | Browse and edit local files | Missing | P2 | Native folder chooser and quota limits |
| Resource Monitor | `resource-monitor` | `components/apps/resource_monitor.js` | Read passive performance data | Missing | P0 | Compare with physical network hardware |
| Screen Recorder | `screen-recorder` | `components/apps/screen-recorder.tsx` | Capture a local screen recording | Missing | P1 | Real native capture permissions |
| Ettercap | `ettercap` | `components/apps/ettercap/index.js` | Explore a network storyboard | Missing | P2 | Complete the offline lesson |
| BLE Sensor | `ble-sensor` | `components/apps/ble-sensor.tsx` | Inspect permitted sensor readings | Missing | — | Bluetooth hardware and permission paths |
| Metasploit | `metasploit` | `components/apps/metasploit/index.js` | Explore a simulated console | Direct page | P1 | All saved histories, scenario sequences and reduced-motion combinations |
| Wireshark | `wireshark` | `components/apps/wireshark/index.js` | Read bundled packet captures | Direct page | — | All bundled trace filters |
| Todoist | `todoist` | `components/apps/todoist.js` | Organize and schedule tasks | Missing | P0 | Very large imports and simultaneous edits in multiple tabs |
| Sticky Notes | `sticky_notes` | `components/apps/sticky_notes/index.tsx` | Manage sticky notes | Direct page | P0 | Concurrent edits to the same note, persistent quota exhaustion and cleanup after browser eviction |
| Trash | `trash` | `components/apps/trash/index.tsx` | Sort and restore discarded items | Missing | P1 | Multi-tab conflicts, quota exhaustion across many large previews |
| Converter | `converter` | `components/apps/converter/index.js` | Convert units and text | Direct page | P1 | All currencies require separate feed tests |
| Kismet | `kismet` | `components/apps/kismet.jsx` | Explore a fixture map | Direct page | — | Every fixture and offline reload |
| Nikto | `nikto` | `components/apps/nikto/index.js` | Read a sample report | Missing | P2 | Alternate report options |
| Autopsy | `autopsy` | `components/apps/autopsy/index.js` | Review evidence in a case | Direct page | P2 | Large local artifacts and timeline zoom |
| Plugin Manager | `plugin-manager` | `components/apps/plugin-manager/index.tsx` | Install and run a bundled plugin | Missing | P1 | Additional trusted manifests and denied storage |
| Reaver | `reaver` | `components/apps/reaver/index.js` | Step through a diagram | Missing | — | Complete lesson replay |
| Nessus | `nessus` | `components/apps/nessus/index.js` | Review offline reports | Missing | P1 | Large XML and simultaneous browser edits |
| Ghidra | `ghidra` | `components/apps/ghidra/index.js` | Explore a sample program | Missing | P2 | Optional offline module and upload controls |
| Mimikatz | `mimikatz` | `components/apps/mimikatz/index.js` | Browse mock artifacts | Missing | — | All sample tabs and export |
| Mimikatz Offline | `mimikatz/offline` | `components/apps/mimikatz/offline/index.js` | Explore a sanitized timeline | Missing | — | Local import and reset |
| SSH Builder | `ssh` | `apps/ssh/index.tsx` | Build a connection example | Direct page | — | No connections or command execution |
| HTTP Builder | `http` | `apps/http/index.tsx` | Build a request example | Direct page | — | No network requests initiated |
| HTML Rewriter | `html-rewriter` | `apps/html-rewriter/index.tsx` | Transform markup | Missing | — | Complex malformed inputs |
| Contact | `contact` | `components/apps/contact/index.tsx` | Prepare a message | Direct page | P0 | Actual email and storage delivery not exercised |
| Hydra | `hydra` | `components/apps/hydra/index.js` | Review a local training form | Missing | — | Other controls in the demonstration |
| Nmap NSE | `nmap-nse` | `components/apps/nmap-nse/index.js` | Browse a guided scenario | Direct page | — | Remaining fixture controls |
| Weather Dashboard | `weather` | `components/apps/weather.js` | Read city forecasts | Direct page | P1 | Opt-in live provider and physical location permissions |
| Weather Widget | `weather-widget` | `components/apps/weather_widget.js` | View hourly conditions | Direct page | P2 | Real geolocation and provider failures |
| Serial Terminal | `serial-terminal` | `components/apps/serial-terminal.tsx` | Read a permitted serial stream | Missing | P2 | No physical device tested |
| Radare2 | `radare2` | `components/apps/radare2.jsx` | Navigate a reverse engineering tutorial | Missing | P2 | Remaining lesson panels |
| Volatility | `volatility` | `components/apps/volatility/index.js` | Explore sample memory views | Direct page | — | All fixture filters |
| Hashcat | `hashcat` | `components/apps/hashcat/index.js` | Read the simulation guide | Missing | P2 | Remaining UI controls |
| Metasploit Post | `msf-post` | `components/apps/msf-post/index.js` | View a lesson checklist | Direct page | P2 | All local playback transitions |
| Evidence Vault | `evidence-vault` | `components/apps/evidence-vault/index.js` | Store local evidence notes | Missing | — | Larger attachments and storage failures |
| dsniff | `dsniff` | `components/apps/dsniff/index.js` | Review local trace summaries | Missing | P2 | Additional filters and clipboard permission variants |
| John the Ripper | `john` | `components/apps/john/index.js` | Explore lesson presets | Direct page | — | Remaining UI controls |
| OpenVAS | `openvas` | `components/apps/openvas/index.js` | Parse a training report | Missing | P1 | Large file imports and unavailable notifications |
| Recon-ng | `recon-ng` | `components/apps/reconng/index.js` | Organize demo workspaces | Missing | P2 | Remaining sample report templates |
| Security Tools | `security-tools` | `components/apps/security-tools/index.js` | Explore sample logs | Missing | P1 | All alternative fixture formats and remaining search filter combinations |
| Clipboard Manager | `clipboard-manager` | `components/apps/clipboard-manager.tsx` | Manage clipboard items for this session | Unregistered | P1 | No access to actual personal clipboard data |
| Color Picker | `color-picker` | `apps/color_picker/index.tsx` | Choose and copy colors | Unregistered | P1 | Clipboard support varies with permissions |
| Password Generator | `password_generator` | `apps/password_generator/index.tsx` | Generate a password locally | Direct page | P1 | Multi-browser clipboard permissions |
| Timer & Stopwatch | `timer_stopwatch` | `apps/timer_stopwatch/index.tsx` | Time tasks and laps | Direct page | P1 | Audio completion and long background behavior |
| QR Tool | `qr` | `components/apps/qr/index.tsx` | Generate and read QR symbols | Direct page | P1 | Physical cameras, torch, focus and dense symbols |
| ASCII Art | `ascii-art` | `components/apps/ascii_art/index.js` | Render text and images as characters | Direct page | P1 | Very large files |
| Figlet | `figlet` | `components/apps/figlet/index.js` | Render banner text | Direct page | P2 | Uploaded fonts and OPFS restoration |
| Quote | `quote` | `components/apps/quote/index.tsx` | Browse and favorite quotes | Missing | — | Export, tweets and remote quote integration |
| Project Gallery | `project-gallery` | `components/apps/project-gallery.tsx` | Explore and compare projects | Direct page | P2 | External project repositories excluded |
| Input Lab | `input-lab` | `components/apps/input-lab/index.tsx` | Inspect local input events | Direct page | P1 | Hardware keyboards and IME variations |
| Subnet Calculator | `subnet-calculator` | `components/apps/subnet-calculator.tsx` | Compute IPv4 ranges | Missing | P2 | /31 and /32 follow repository conventions |
| Camera | `camera` | `components/apps/camera.tsx` | Preview and capture a camera | Missing | P2 | Physical device variety |
| Physics Lab | `phaser_matter` | `apps/phaser_matter/index.tsx` | Explore platform physics | Direct page | P0 | Full two-coin win and physical pad binding |
| 2048 | `2048` | `components/apps/2048.js` | Merge tiles once per move | Direct page | P1 | High-tile hard mode, physical touch and pad input, smallest landscape windows |
| Asteroids | `asteroids` | `components/apps/asteroids.js` | Fly, evade and break rocks | Missing | P1 | Long runs, all upgrades and gamepad hardware |
| Battleship | `battleship` | `components/apps/battleship.js` | Find an opposing fleet | Missing | P1 | Multi-device matches |
| Blackjack | `blackjack` | `components/apps/blackjack/index.js` | Play a hand against the dealer | Direct page | P1 | Split and insurance paths on real touch hardware |
| Breakout | `breakout` | `components/apps/breakout.js` | Clear bricks with a ball | Missing | P0 | Long custom levels, replay fidelity across all power-ups |
| Car Racer | `car-racer` | `components/apps/car-racer.js` | Drive and avoid obstacles | Missing | P0 | Long boosts, full audio-device matrix |
| Lane Runner | `lane-runner` | `components/apps/lane-runner.js` | Switch lanes and survive | Missing | P1 | Physical device orientation, extended pickup and obstacle balance |
| Checkers | `checkers` | `components/apps/checkers.js` | Capture pieces and promote | Direct page | P1 | Multi-jump promotion and draw via real board |
| Chess | `chess` | `components/apps/chess.js` | Play legal moves and solve puzzles | Missing | P1 | Timed games, imports, bot difficulty and complete puzzles in each engine |
| Connect Four | `connect-four` | `components/apps/connect-four.tsx` | Align four pieces | Direct page | P1 | Physical touchscreens and full series against every CPU difficulty |
| Frogger | `frogger` | `components/apps/frogger/index.tsx` | Cross moving lanes and platforms | Missing | P1 | Full level progression, all skin and audio settings |
| Hangman | `hangman` | `components/apps/hangman.js` | Guess a word by letter | Missing | P1 | Physical keyboards, daily seed rollover and sharing on native devices |
| Memory | `memory` | `components/apps/memory.js` | Match hidden pairs | Missing | P1 | Two-player, countdown finish and downloaded themes |
| Minesweeper | `minesweeper` | `components/apps/minesweeper.js` | Reveal safe squares | Direct page | P1 | Full expert game and import/export round trip |
| Pacman | `pacman` | `components/apps/pacman.tsx` | Collect pellets and evade ghosts | Missing | P1 | Custom maze import, leaderboard network fallback and extended play |
| Platformer | `platformer` | `components/apps/platformer.js` | Jump between platforms | Missing | P1 | Full campaign speedrun, all personal best resets |
| Pong | `pong` | `components/apps/pong.js` | Return a rally | Missing | P1 | Browser-to-browser Internet play, packet loss and hardware devices |
| Reversi | `reversi` | `components/apps/reversi.js` | Surround and flip pieces | Missing | P1 | Long series at each difficulty, real touchscreen and hardware audio behavior |
| Simon | `simon` | `components/apps/simon.js` | Repeat a growing sequence | Direct page | P1 | Entire sequence in each mode, physical sound cues |
| Snake | `snake` | `components/apps/snake.js` | Grow by collecting food | Missing | P1 | Full board win and replay persistence across storage failures |
| Sokoban | `sokoban` | `components/apps/sokoban.js` | Push boxes onto goals | Direct page | P1 | Complete all stages |
| Solitaire | `solitaire` | `components/apps/solitaire/index.tsx` | Order a shuffled deck | Direct page | P1 | Full deal and variant coverage |
| Tic Tac Toe | `tictactoe` | `components/apps/tictactoe.js` | Align three marks | Missing | P1 | Complete four-by-four tournament |
| Tetris | `tetris` | `components/apps/tetris.js` | Rotate and clear lines | Missing | P1 | T-spin combinations, full 40-line sprint, hardware controller and prolonged lock-delay play |
| Tower Defense | `tower-defense` | `components/apps/tower-defense.tsx` | Build towers and stop waves | Direct page | P1 | Complete all presets with several build strategies and long-run balance |
| Word Search | `word-search` | `components/apps/word-search.js` | Find hidden words | Direct page | P0 | Drag in all directions on touch devices |
| Wordle | `wordle` | `components/apps/wordle.js` | Solve a daily word | Missing | P1 | Daily rollover and long-term streaks |
| Nonogram | `nonogram` | `components/apps/nonogram.js` | Solve picture clues | Missing | P0 | Imported and large puzzles, touch, all difficulty presets |
| Space Invaders | `space-invaders` | `components/apps/space-invaders.tsx` | Defend against waves | Missing | P1 | Full wave progression, high score service and physical pad |
| Sudoku | `sudoku` | `components/apps/sudoku.js` | Fill a valid number grid | Missing | P1 | Complete difficult daily puzzle at phone size |
| Flappy Bird | `flappy-bird` | `components/apps/flappy-bird.js` | Fly through gaps | Missing | P1 | Long ghost runs, every skin, 120 Hz hardware |
| Candy Crush | `candy-crush` | `components/apps/candy-crush.js` | Match tiles and score cascades | Missing | P1 | Full multi-level session, touch and narrow tooltips |
| Gomoku | `gomoku` | `components/apps/gomoku.js` | Align five stones | Missing | P1 | Full AI match, pause across mode changes |
| Pinball | `pinball` | `components/apps/pinball.js` | Use flippers to score | Direct page | P1 | Complete multiball run using pointer and physical pad |

## Per-application findings and results

Each title has a separate evidence row. VERIFIED is limited to the four folders and covers their own controls and navigation. Each destination has a separate result. NO DEFECT FOUND applies only to the stated workflow. PARTIALLY FIXED means one or more repairs landed and broader checks remain. No row carries VERIFIED based on startup alone. Desktop and portrait review means a visual check of paired Chromium thumbnails at 1366 × 768 and 390 × 844. Some first visits show the in-game help dialog. Geometry measurements and screenshots do not establish usability of every internal control.

| Application | Original Issue | Fix Implemented | Tests Passed | Visual Verification | Final Status |
| --- | --- | --- | --- | --- | --- |
| Workspace & Media | Icon alt text doubled each label and columns followed viewport width | Decorative icons and auto-fill grid sized to folder | All 17 shortcuts by click, Enter and emulated tap. Last item by Space. Full window lifecycle and three-engine reachability checks | Desktop, portrait and landscape. Seven sizes and drag resize | VERIFIED |
| Utilities & Widgets | Icon alt text doubled each label and columns followed viewport width | Decorative icons and auto-fill grid sized to folder | All 16 shortcuts by click, Enter and emulated tap. Last item by Space. Full window lifecycle and three-engine reachability checks | Desktop, portrait and landscape. Seven sizes and drag resize | VERIFIED |
| Security Simulations | Icon alt text doubled each label and columns followed viewport width | Decorative icons and auto-fill grid sized to folder | All 29 shortcuts by click, Enter and emulated tap. Last item by Space. Full window lifecycle and three-engine reachability checks | Desktop, portrait and landscape. Seven sizes and drag resize | VERIFIED |
| Games Arcade | Icon alt text doubled each label and columns followed viewport width | Decorative icons and auto-fill grid sized to folder | All 35 shortcuts by click, Enter and emulated tap. Last item by Space. Full window lifecycle and three-engine reachability checks | Desktop, portrait and landscape. Seven sizes and drag resize | VERIFIED |
| Notepad | Reopening or writing from a stale tab could overwrite notes. Controls overflowed by 126 px | Safe hydration, window-relative layout, merge changes to different notes and keep both versions of competing drafts | 13 Jest tests. Create, switch, edit and reload. Concurrent drafts survived reload in Chromium, Firefox and WebKit | Desktop and portrait review | PARTIALLY FIXED |
| Firefox | external bookmark favicons and global shortcut | Local bookmark marks and scoped keys | Chromium selected Kali NetHunter, filled OffSec address, targeted Jest | Desktop inspected | PARTIALLY FIXED |
| Calculator | Expression, cursor and base errors. The keypad opened out of view in a fixed window | Fixed parsing, selection, base conversion and shortcut ownership. Made the window resizable and moved the keys next to the result | 61 Jest cases. Decimal, bitwise and visible keypad multiplication at 390 and 1366 px | Desktop and portrait review | PARTIALLY FIXED |
| Terminal | Help physically covered New Tab | Reserved tab bar space for Help | Chromium new tab, switch session, open and close help at 1366 and 390 | Mobile inspected | PARTIALLY FIXED |
| Visual Studio Code | Low contrast in explorer and footer. A nested main landmark in desktop windows | Increased contrast and used a labeled workspace region inside the desktop | Quick Open, editor Jest checks, desktop landmark and standalone axe test | Desktop and portrait review | PARTIALLY FIXED |
| X | A second main landmark inside desktop windows | Used a labeled region when embedded, retained main on the direct page | Profile Jest checks, Media filter, empty search and window landmarks | Desktop and portrait review | PARTIALLY FIXED |
| Spotify | The player connected at startup with optional requests disabled. Its external link overlapped the provider controls | Local playlist picker and saved selection, explicit network consent, separate external link, close and mini player controls | Desktop and standalone playlist changes, missing storage, network opt-in, mini player, disconnect and reconnect with a local frame in Chromium, Firefox and WebKit | Desktop and portrait review | PARTIALLY FIXED |
| YouTube | An absent integration showed a retry that could never work, small windows hid the channel link and landmarks were duplicated | Separate server and static provider requests, distinguish missing configuration from outages, keep the phone channel link visible and let people play or remove saved videos | 35 Jest tests. Server and static client fixtures covered navigation, search, pagination, player, saving, reload and fallback across three engines | Desktop and phone review, including a 390-pixel channel link regression | PARTIALLY FIXED |
| BeEF | No issue in the sampled path | No app-specific change required in this path | Advance and return in the local tutorial | Desktop and portrait review | NO DEFECT FOUND |
| About Alex | No issue in the sampled path | No app-specific change required in this path | Education tab and profile content | Desktop and portrait review | NO DEFECT FOUND |
| Settings | Cancel could leave focus on a previous control after a pointer click in WebKit | Return focus to the button that opened each dialog, including profile and backup controls | Jest reproduction with unrelated focus. Profile, backup, reset and dismissal tested in WebKit | Desktop and portrait review | PARTIALLY FIXED |
| Files | Mouse-only directory and file navigation | Native buttons and focus indication | Open local folder and go back | Desktop and portrait review | PARTIALLY FIXED |
| Resource Monitor | A hook read an uninitialized value at startup and measured speed via background requests | Fixed initialization and use passive resource observations | Pause and resume | Desktop and portrait review | PARTIALLY FIXED |
| Screen Recorder | Duplicate prompts and leaked media tracks | Guard requests, stop late grants, clean up URLs | Chromium settings only · Five mocked permission, failure, pause and close tests | Desktop and portrait review | PARTIALLY FIXED |
| Ettercap | Inputs clipped in a narrow window | Wrapped inputs, scrollable panels and constrained tables | Advance and restart storyboard | Desktop and portrait review | PARTIALLY FIXED |
| BLE Sensor | No issue in the sampled path | No app-specific change required in this path | Filter empty service list | Desktop and portrait review | NO DEFECT FOUND |
| Metasploit | The demo expected a missing category. Uncancelled timers, silent copy failures and narrow columns | Show one bundled transcript. Make playback cancellable with step progress, report denied copies and wrap controls | Re-enabled demo suite. Recorded output, sidebar, replay, reset on cancel and denied copy. Desktop transcript and cancel | Desktop and portrait review | PARTIALLY FIXED |
| Wireshark | No issue in the sampled path | No app-specific change required in this path | Open and close help | Desktop and portrait review | NO DEFECT FOUND |
| Todoist | Launch error, stale scheduling, CSV lost completion, project and multiline titles, duplicate IDs opened two editors, project selection ignored on add | Fixed initialization, recurrence and scoped keyboard controls. Preserve quoted fields and group state. Reject incomplete files, cancel pending imports and separate colliding IDs. Honor project filters, improve contrast and add delete with undo | 17 Jest tests. Project filters, delete and undo, quick-add, move, recurring completion, CSV and JSON downloads restored in Chromium, Firefox and WebKit, malformed CSV rejected | Desktop and portrait review | PARTIALLY FIXED |
| Sticky Notes | Failed migration erased the only saved copy and showed success. An edit rewrote unrelated notes from stale tabs | Remove legacy data only after a committed transaction. Retry unsaved changes, write only changed records and report failures | Two lifecycle tests. Create, edit, delete, undo and reopen. Simulated full storage, retry and independent two-tab edits in Chromium, Firefox and WebKit | Desktop and portrait review | PARTIALLY FIXED |
| Trash | Narrow windows overflowed. Search keys triggered destructive actions. Unreadable storage could block closing | Wrapped controls, scoped shortcuts, guarded history and synchronized open windows | Restore after closing About, failed writes, malformed records and inactive shortcuts | Desktop and portrait review | PARTIALLY FIXED |
| Converter | scaling and locale failures | Correct unit conversion, swaps and Unicode Base64 | 40 Jest tests, Chromium and WebKit desktop square-mile conversion and favorite, Chromium standalone 1000 m to 1 km | Desktop inspected | PARTIALLY FIXED |
| Kismet | No issue in the sampled path | No app-specific change required in this path | Enable local lab view | Desktop and portrait review | NO DEFECT FOUND |
| Nikto | Absent from desktop folder | Included in security folder | Export a static HTML report | Desktop and portrait review | PARTIALLY FIXED |
| Autopsy | Missing accessible form names | Named case, timeline and analysis controls | Create a local case | Desktop and portrait review | PARTIALLY FIXED |
| Plugin Manager | Offline catalog missing and worker could be blocked by CSP or a 10 ms timeout | Bundled catalog, reviewed local worker and cancellation | Install, run and uninstall with confirmation | Desktop and portrait review | PARTIALLY FIXED |
| Reaver | No issue in the sampled path | No app-specific change required in this path | Next and previous in the diagram | Desktop and portrait review | NO DEFECT FOUND |
| Nessus | Annotations crossed hosts, malformed schedules could crash and imports could race | Isolated host annotations. Validate records, cancel stale reads and allow a local parser fallback | Two-host XML, unmark, invalid and valid scheduling, 15 report and storage unit checks | Desktop and portrait review | PARTIALLY FIXED |
| Ghidra | Startup required an absent Wasm resource and the JSON import generated warnings | Local example first, optional Wasm and keyboard highlighting | Filter symbols and select sample helper | Desktop and portrait review | PARTIALLY FIXED |
| Mimikatz | No issue in the sampled path | No app-specific change required in this path | Navigate to the canned Tickets tab | Desktop and portrait review | NO DEFECT FOUND |
| Mimikatz Offline | No issue in the sampled path | No app-specific change required in this path | Load sanitized workstation example | Desktop and portrait review | NO DEFECT FOUND |
| SSH Builder | No issue in the sampled path | Second tab isolated host entry | Chromium created tab, entered demo.example and switched back | Desktop and portrait review | NO DEFECT FOUND |
| HTTP Builder | No issue in the sampled path | POST form accepted URL and kept separate tab | Chromium changed method and URL, switched tab | Desktop and portrait review | NO DEFECT FOUND |
| HTML Rewriter | No issue in the sampled path | Rewrote heading, preserved test paragraph and showed Diff | Chromium edit and Diff | Desktop and portrait review | NO DEFECT FOUND |
| Contact | Unavailable API and rejected inserts could lose drafts or appear sent | Keep drafts, gate delivery, check SDK errors, require an explicit admin key | Form edit and mocked server outcomes | Desktop and portrait review | PARTIALLY FIXED |
| Hydra | No issue in the sampled path | No app-specific change required in this path | Edit and clear a local label only | Desktop and portrait review | NO DEFECT FOUND |
| Nmap NSE | No issue in the sampled path | No app-specific change required in this path | Open and close help | Desktop and portrait review | NO DEFECT FOUND |
| Weather Dashboard | Persisted cities could loop during refresh. Cache revalidation was discarded. Direct page hydration differed | Refresh on coordinate or policy changes. Await cache revalidation and abort replaced requests. Use deterministic initial rendering | Re-enabled weather suite. Network disabled, one offline cache read, manual city, dashboard and widget examples | Desktop and portrait review | PARTIALLY FIXED |
| Weather Widget | hourly timezone and clipped controls | Timezone correction, request cancellation and scrolling | Chromium imperial demo 59°F then pin and unpin control, targeted Jest | Desktop inspected | PARTIALLY FIXED |
| Serial Terminal | incorrect byte count and unreleased streams | Raw UTF-8 stream decoding, lock release, stale grant prevention | 5 Jest tests, Chromium 115200 baud, auto-scroll and Clear | Desktop and portrait review | PARTIALLY FIXED |
| Radare2 | Redundant main landmark. First-launch tutorial blocked a smoke click | Named workspace region and explicit tutorial dismissal | Tutorial navigation and Help | Desktop and portrait review | PARTIALLY FIXED |
| Volatility | No issue in the sampled path | No app-specific change required in this path | Change memory heatmap view | Desktop and portrait review | NO DEFECT FOUND |
| Hashcat | Centered overflow made the first control unreachable | Start-aligned scrolling content and bounded input widths | Open and close help only | Desktop and portrait review | PARTIALLY FIXED |
| Metasploit Post | Read-only progress appeared clickable and callbacks could outlive selection | Disabled labeled indicators, single playback, timer cleanup | Expand and collapse the sample tree | Desktop and portrait review | PARTIALLY FIXED |
| Evidence Vault | No issue in the sampled path | No app-specific change required in this path | Add a local sample note | Desktop and portrait review | NO DEFECT FOUND |
| dsniff | Denied clipboard caused an unhandled exception | Explicit JSON download and separate clipboard feedback | Download summary, Jest denied clipboard | Desktop and portrait review | PARTIALLY FIXED |
| John the Ripper | No issue in the sampled path | No app-specific change required in this path | Open and close help only | Desktop and portrait review | NO DEFECT FOUND |
| OpenVAS | Missing route, orphaned session, stale profile and uncancellable reads | Bundled report, optional fixture-only API, parser fallback, cancellation and status | Four findings, summary link and profile switch. Jest denied API and canceled request | Desktop and portrait review | PARTIALLY FIXED |
| Recon-ng | Toolbar overflowed by 78 px on portrait | Wrapped controls and responsive report editor | Open Reports, inspect narrow toolbars | Desktop and portrait review | PARTIALLY FIXED |
| Security Tools | Uncaught fixture failures and edits ignored by the sample exercise | Bundled the read-only samples. Validate changes to the single literal in the exercise | Lab opt-in, events, positive and negative matches, invalid exercise | Desktop and portrait review | PARTIALLY FIXED |
| Clipboard Manager | session clipboard | Copy to history and clear worked | Chromium copy with test clipboard and clear | Desktop and portrait review | PARTIALLY FIXED |
| Color Picker | color parsing and recent colors | RGB conversion and recent selection worked | Chromium #dc5c69 gave rgb(220, 92, 105), restored #38bdf8 | Desktop and portrait review | PARTIALLY FIXED |
| Password Generator | optional APIs and biased generation | Web Crypto sampling and copy failure handling | Targeted Jest, Chromium high security preset and generation on desktop and standalone | Desktop and portrait review | PARTIALLY FIXED |
| Timer & Stopwatch | timer drift and state transitions | Deadline-based timer, lap handling, controls and cleanup | Targeted Jest, Chromium standalone and desktop finish two seconds, reset, stopwatch start, lap, stop | Desktop and portrait review | PARTIALLY FIXED |
| QR Tool | Worker tried to use a DOM canvas. Camera prompted on launch, scanned after minimize and lacked local image handling. Decoded results covered the image picker | Added a canvas fallback, explicit camera start, track cleanup, keyboard image selection, local decoding, separate result sizing, full image reset and clipboard feedback | Nine unit cases. Unicode pixels on both paths, local PNG, bad image, denied clipboard, simulated track release, portrait layout and reuse after Clear | Desktop and portrait review | PARTIALLY FIXED |
| ASCII Art | PNG output contained undefined pixels and navigation looped | Bounded palette access and synchronized history | 5 Jest tests, Chromium converted a synthetic PNG to binary characters, Firefox standalone input and reload · PNG conversion and navigation | Firefox standalone inspected | PARTIALLY FIXED |
| Figlet | invisible defaults and static font requests | Fixed supported options, worker and font fallback, preserves desktop links | 4 Jest tests, Chromium standalone and desktop render, smush, padding, permalink | Desktop inspected | PARTIALLY FIXED |
| Quote | No issue in the sampled path | Navigation, Favorite and category selection available | Chromium next, favorite, select favorites | Desktop and portrait review | NO DEFECT FOUND |
| Project Gallery | missing tags crash | Normalized project records | Chromium desktop search and project open, standalone project comparison, targeted Jest | Standalone inspected | PARTIALLY FIXED |
| Input Lab | Denied storage interrupted use, fast close lost edits and export included hidden events | Guard storage, flush pending text on close, add saved text removal, export visible events and clarify validation | Typing, pause, debounce, blocked storage, quota recovery, reload, explicit clearing and JSON compared with the filtered preview on three engines | Desktop and portrait review | PARTIALLY FIXED |
| Subnet Calculator | accepted malformed IPv4 octets | Strict decimal octet validation | 13 Jest tests, Chromium 192.0.2.141/27 produced 192.0.2.128 to 192.0.2.159 | Desktop and portrait review | PARTIALLY FIXED |
| Camera | Missing folder entry, stale streams and unreachable controls | Folder membership, capture controls and cleanup | 11 Jest tests, Chromium simulated camera, photo and video capture and stop · Mocked permissions and cleanup | Desktop inspected, preview cleanup added after inspection | PARTIALLY FIXED |
| Physics Lab | P0 Firefox/WebKit startup failure and incorrect asset base. P1 velocity forcibly zeroed, oversized player and unreachable coin | Correct initialization and absolute asset paths, fixed-step Matter, reachable level geometry, remap, pause, restart and collection outcome | phaserMatter and tests/phaser-matter.spec.ts pass. Remap D, reload, collect first coin, reset. Desktop motion tested in Chromium, Firefox and WebKit. | Both board and key bindings inspected, no null.scene errors in retest | PARTIALLY FIXED |
| 2048 | Keyboard events swallowed, tests used different rules, victory stranded the player, daily RNG reset during best-score saves, disconnected settings and clipped board | Shared input gating, production slide and spawn rules in tests, bounded undo, restored seed and move count, Continue, read-only snapshot replay, board-scoped effects, window-sized grid and validated settings | Jest merge, score, no-op, undo, continue, skin, replay, share and daily seed. Desktop left/right, undo and reset. Three engines checked preferences, invalid import, merge feedback, pause and board visibility | Chromium screenshot and four viewport checks in three engines | PARTIALLY FIXED |
| Asteroids | P1 shared input, audio and pause lifetime | Active input ownership, audio release, game-over stop and window resize tracking | asteroids-engine and asteroids-utils pass for seeds, lives and spawn distance. Selected Novice, applied thrust and fired during Wave 1. | Ship, wave, radar and inventory on desktop. Difficulty picker on portrait. | PARTIALLY FIXED |
| Battleship | Both grids crowded at the desktop window width · Window edges clipped the board | Inspection and regression coverage for deployment and mode changes · Fitted board. Restored the local WebSocket integration test | Desktop enable salvo, toggle heatmap, begin battle · Ordered local turns, invalid moves and disconnect | Chromium interaction review | PARTIALLY FIXED |
| Blackjack | Absolutely positioned chips overlapped, React reducer mutated cards twice, no betting after a round, incorrect split and natural payouts · Dark card faces | Separate chip buttons and stacks, single-action engine updates, repeat betting, bankroll, legal actions and cut-card guards · Restored readable card faces | 38 Jest cases. Chromium smoke on /apps/blackjack for Help, bet, hit, settlement and repeat. Desktop add 1 and 5, stand and repeat 6 · Post-fix screenshot | Chromium interaction review | PARTIALLY FIXED |
| Breakout | P0 paddle width referenced before initialization blocked launch. P1 double speed factor and keyboard overlap | Reordered callback, corrected speed and editor behavior, scoped chooser Escape, connected recorder | breakoutApp, breakoutLogic and breakoutSeed pass. Selected Default layout, served and moved paddle in Chromium, Firefox and WebKit. | Bricks and moving ball in desktop canvas, ready layout in portrait | PARTIALLY FIXED |
| Car Racer | P0 browser InvalidStateError from transferring a claimed canvas. P1 crash had no stable restart | Separate rendering owner for worker or local fallback. Freeze crash, preserve score, expose restart and focus-aware controls | carRacer, carRacerApp and arcadeTiming pass. Selected Blue, started and steered in Chromium and Firefox. WebKit P pause, Resume and Reset showed prior high score. | Road, lane marks, movement and buttons in both sizes | PARTIALLY FIXED |
| Lane Runner | P1 unlimited acceleration eventually skipped collisions and fatal hits could show stale lives. P2 malformed settings import and repeated file reads | Fixed 60 Hz simulation, speed limit per lane, final HUD update, settings validation and touch pad below road | laneRunner passes including all four simulated rates, tilt denial, invalid settings and collision. Chromium and WebKit rejected null JSON, accepted hard plus touch mode and moved left. | Checked original and corrected touch layout, road clear of buttons | PARTIALLY FIXED |
| Checkers | Desktop rules diverged from tested engine, incomplete AI jumps, invalid chained moves, draw and undo errors | Reuse legal move and step engine, retain forced turns, negamax correction, whole-turn undo, draw handling and event-based rendering | Jest logic and desktop guidance. Desktop keyboard move, computer reply, undo and hint | Chromium default window | PARTIALLY FIXED |
| Chess | Valid PGN rejected on void return, training data cleared session, malformed shipped puzzle, stale worker and overflowing window | Handle PGN success and invalid files, preserve restored moves on asset/hint changes, correct supplied puzzle position, guard worker callbacks and fit board to window | Jest PGN, session, legal moves, perft, engine and no-worker fallback. Desktop local opponent disables AI difficulty | Chromium 683 × 461 board and controls screenshot | PARTIALLY FIXED |
| Connect Four | Reload doubled a win, Undo left the score, Play again could lock the board, storage denial could crash startup and touch confirmation defaulted off. Grid cells lacked row parents | Score a committed move once, restore totals on undo, unlock a new series, handle denied storage, respect touch defaults and group cells by row | 19 Jest cases across the app and solver. Completed best of three, reload, undo, next series and two-tap confirmation at phone width on both builds in three engines | Desktop and phone review of restored score, final result and playable rematch | PARTIALLY FIXED |
| Frogger | P1 rounding each tick broke moving logs, score farming and automatic post-loss reset | Preserve fractional position on logs. Reward newly reached rows. Cancel holds, keep explicit game over and reset difficulty correctly | frogger and frogger.config pass. Five regression failures reproduced then repaired. Up/down/up earned 10 points once. 60, 120, 144 and 240 Hz drift tests pass. | Playfield and HUD fit desktop and portrait, auxiliary data scrolls | PARTIALLY FIXED |
| Hangman | Blank canvas, intercepted letters, empty saved-list editor and entries without guessable letters | Mount the renderer, preserve letter keys, validate imports, keep stored words editable and update the score immutably | Start, guess, hint, win and lose custom games. Reject invalid lists, remove duplicates, restore scores, reload and clear. Four Jest suites with 18 cases | Desktop and portrait results | PARTIALLY FIXED |
| Memory | Background boards could accept card flips, idle timer continued while paused | Focus and help gating, stop paused frame loop and close audio resources | Jest matched pairs, combo and inactive board. Desktop reveal two cards, wait for resolution, start a new round | Chromium preview and restart | PARTIALLY FIXED |
| Minesweeper | Flagged mines exploded, paused saves resumed with negative time, malformed codes overwrote play, idle canvas repaint and stale worker results | Guard flags and chording, validate codes and saves, elapsed-time resume, bounded cancellable worker fallback, atomic flood animation and demand-based drawing | 9 Jest checks including cancellation, malformed saves, flood and win. Chromium first reveal, pause/resume and reset | Chromium default window | PARTIALLY FIXED |
| Pacman | P1 stale queued direction and simulation debt while waiting. P2 blank touchscreen pad | Consume the buffered turn on the simulation tick, suspend waiting time and inactive controls, label on-screen directions | pacman-engine and virtualPad pass for walls, pellets, power-ups, collisions and inputs. Started and moved right. Touch emulation showed 260 points and frightened mode. | Maze, pellet HUD and directional controls inspected | PARTIALLY FIXED |
| Platformer | P1 stuck controls and focus debt. P2 header overflow and camera size mismatch | Release keys, stop inactive frames, preserve fixed-step clock, align camera and canvas sizes, wrap controls and restart campaign after final level | platformerApp, platformer-logic, platformer and platformerBestTimes pass. Real component made 60 simulation steps per second at each simulated refresh rate. Moved right and jumped. | Header and player visible on desktop and portrait | PARTIALLY FIXED |
| Pong | P1 behind-paddle saves, mute reset, broken peer offer path and divergent scoring | Reject late saves, preserve state on mute, 60 Hz simulation, scale touch positions. Manual local WebRTC exchange now feeds a single host simulation and cleans up on exit | pong.engine and tests/pong.spec.ts pass. Practice rewind, sound, reset, local controls, AI selection and invalid offer. Two local Chromium pages exchanged descriptions, agreed on P1 1 and P2 0, and disconnected cleanly. | Board and controls visible in both sizes | PARTIALLY FIXED |
| Reversi | A finished board could earn a second or third win after settings changes. Invalid saved wins broke launch. Idle redraw and audio lifetime issues | Award once per final board, reverse credit on Undo, roll back through passes, validate saves, close audio and draw only on change or animation | Seven rules tests. Complete match replay, legal turns, terminal score, settings, Undo and reset in Chromium, Firefox and WebKit on both builds. Phone tap, audio and reload checks | Desktop, portrait and endgame review | PARTIALLY FIXED |
| Simon | Background shortcut keys could alter a different window | Gate keys and layout on focus, label options | Jest engine sequence, strict loss, deterministic timeout and audio. Desktop start and press green pad | Chromium playback screenshot | PARTIALLY FIXED |
| Snake | P1 zero-delay risk from invalid saved speed. P2 queued duplicates, polling and fixed 152 px playfield | Validate speeds, gate duplicate directions, suspend polling, size board from available area | apps/snake/__tests__/engine and snake.config pass for self, walls, tail, food and growth. Keyboard turn, pause/resume and restart in desktop. | Board 370 px in default window and 1205 px at 4K after resize, 364 px portrait | PARTIALLY FIXED |
| Sokoban | Player and box hard to distinguish visually · Player and crate were hard to distinguish | Tested level controls, hint and solver preview · Revised piece styles | Desktop next level, previous level, hint and preview · Hint and preview | Chromium interaction review | PARTIALLY FIXED |
| Solitaire | First stock draw had no undo outside Strict Mode, credits duplicated on redo, pending animation could overwrite a new game · Missing card face styles | Direct move snapshots and history traversal, signed foundation credits, cancel animation work and resize with window · Restored visible card faces | 15 Jest tests including Strict Mode and ordinary renders. Desktop 24→23→24→23 cards with draw, undo and redo · Post-fix screenshot and Jest | Chromium interaction review | PARTIALLY FIXED |
| Tic Tac Toe | Terminal AI response, timer cleanup and search ordering | Cancel stale replies, terminal guard, depth-aware search, alpha-beta cache bounds and accessible squares | Jest engine and UI. Desktop choose O, verify AI center opening, respond at upper left and wait for next turn | Chromium default window | PARTIALLY FIXED |
| Tetris | P1 top-out crash, rotation-center drift, hold collision and active timers while paused | Fixed-size pivots and wall-kick orientation, reject illegal locks, one landing timer, check incoming hold, retain first bag, account for pause, compact touch controls | tetrisRules and tests/tetris.spec.ts pass. Seven failing rules reproduced. Tested hold once per piece, rotation, hard drop, sprint freeze/resume and reset. Touch hard drop scored 34. | Complete playfield and two rows of touch controls in mobile retest | PARTIALLY FIXED |
| Tower Defense | P1 duplicated gold, inconsistent movement and shots, invalid edits during waves, DPR mismatch, disappearing drafts | Snapshot pre-wave plan, fixed 120 Hz combat, avoid dead targets, validate routes/imports, retain drafts, map CSS coordinates to grid cells, pause in one place | 19 Jest in towerDefenseEngine, towerDefenseRegression and tower-defense plus three Chromium tests in tests/tower-defense.spec.ts pass. Placed a DPR 2 tower, cycled targeting, upgraded damage, launched, froze and reset while retaining 15 gold. | All grid rows unobstructed with status below map, responsive side panel | PARTIALLY FIXED |
| Word Search | Out-of-bounds backward placement caused launch error and duplicate or impossible word targets | Bound all placements and normalize targets, language and seed fallback, deterministic shared puzzles and timing | Jest generator, links, UI and rules. Desktop French, medium difficulty, 8 targets, hint | Chromium letter grid | PARTIALLY FIXED |
| Wordle | Unfocused global keyboard and malformed activity grid · The Common list contained only A words | Focus-aware shortcuts, calendar rows and responsive controls · 510 common answers plus legacy and themed guesses. Prior daily seeds retained | Jest solve, hard mode, pack, solver, share and inactive typing. Desktop letter buttons and invalid guess feedback · Guess APPLE and 90 dates | Chromium interaction review | PARTIALLY FIXED |
| Nonogram | Reset callback referenced before initialization prevented launch, solver and timer transitions unreliable | Initialize safely, manual play alongside hints, pause excludes elapsed time | Jest regression for hints and pause. Desktop pause, resume and hints through victory | Chromium solved state | PARTIALLY FIXED |
| Space Invaders | P1 space normalization, blur and pause handling. P2 inactive touch actions and gamepad polling | Keep space binding, scoped restart/pause, fixed 60 Hz actions, accessible independent touch move and fire | spaceInvaders and spaceInvadersGame pass. Started, skipped countdown, moved and fired. Touch settings enabled, Start now and Fire exercised. | Formation, shields and labeled inputs visible on touch viewport | PARTIALLY FIXED |
| Sudoku | Missing grid rows and fixed cells overlapped digits when window width differed from viewport | Semantic 9 × 9 grid, cells scale to window, responsive sidebar and stronger box divisions | Jest generator, solver, hints, completion, reset and accessibility structure. Desktop enter a legal digit then Ctrl+Z | Compared before and after, overlapping digits corrected | PARTIALLY FIXED |
| Flappy Bird | P1 optional 120 Hz mode advanced physics too quickly and ready overlay caught taps | Account for render vs simulation time, clamp debt, expose pointer action and pause controls | flappyBird and flappyBirdEngine pass for collision, seeded pipes and scoring. Start, Space, game over and restart exercised. | Ready and game-over states inspected | PARTIALLY FIXED |
| Candy Crush | Last-move target lost, effect cascades re-entered, scoring and boosters raced, HUD covered title and window overflowed | Atomic move resolution, settled boards, labeled controls, wrapping HUD and board | Jest UI and mechanics for level win, cascades, shuffle, color bomb and session state. Desktop shuffle and bomb | Before and after at 683 × 461, window overflow changed from 53 px to 0 | PARTIALLY FIXED |
| Gomoku | Thinking state cancelled its own timeout, freezing AI turns | Derived thinking state, cancellable timer, responsive 15 × 15 board | Jest rules and UI. Desktop opening stone, AI response, local-mode switch and five-in-a-row victory | Chromium default window | PARTIALLY FIXED |
| Pinball | P2 stacked controls reduced default playfield to 102 px wide | Short-window grid places controls beside full-height cabinet | 36 pinball tests pass covering launches, contacts, multiball rules, tilt and focus. Matter state and ball position equal at 30, 60, 120, 144 and 240 Hz. Launched, nudged to 1/3, paused, resumed and changed cabinet. | Desktop width 228 px after change. Portrait cabinet and short desktop window inspected. | PARTIALLY FIXED |

## Next.js page and API inventory

107 file-backed paths or patterns. Dynamic brackets identify parameterized endpoints. Server API routes are unavailable on a static host. The project detail pattern expands from project data at build time. Internal framework wrappers and generated assets are excluded.

| Path or pattern | Source | Desktop ID |
| --- | --- | --- |
| `/` | `pages/index.tsx` | — |
| `/about` | `pages/about.tsx` | — |
| `/admin/messages` | `pages/admin/messages.tsx` | — |
| `/api/admin/messages` | `pages/api/admin/messages.js` | — |
| `/api/contact` | `pages/api/contact.js` | — |
| `/api/dummy` | `pages/api/dummy.js` | — |
| `/api/figlet/fonts` | `pages/api/figlet/fonts.js` | — |
| `/api/hydra` | `pages/api/hydra.js` | — |
| `/api/john` | `pages/api/john.js` | — |
| `/api/leaderboard/submit` | `pages/api/leaderboard/submit.js` | — |
| `/api/leaderboard/top` | `pages/api/leaderboard/top.js` | — |
| `/api/log-client-error` | `app/api/log-client-error/route.ts` | — |
| `/api/metasploit` | `pages/api/metasploit.js` | — |
| `/api/mimikatz` | `pages/api/mimikatz.js` | — |
| `/api/modules` | `pages/api/modules/index.ts` | — |
| `/api/modules/update` | `pages/api/modules/update.js` | — |
| `/api/nse/update` | `pages/api/nse/update.js` | — |
| `/api/openvas` | `pages/api/openvas.js` | — |
| `/api/pacman/leaderboard` | `pages/api/pacman/leaderboard.js` | — |
| `/api/plugins` | `pages/api/plugins/index.js` | — |
| `/api/plugins/[name]` | `pages/api/plugins/[name].js` | — |
| `/api/quote` | `pages/api/quote.ts` | — |
| `/api/radare2` | `pages/api/radare2.js` | — |
| `/api/share` | `pages/api/share.js` | — |
| `/api/track` | `pages/api/track.js` | — |
| `/api/wallpapers` | `pages/api/wallpapers.js` | — |
| `/api/x/profile` | `pages/api/x/profile.ts` | — |
| `/api/youtube/directory` | `pages/api/youtube/directory.ts` | — |
| `/api/youtube/playlist-items` | `pages/api/youtube/playlist-items.ts` | — |
| `/apps` | `pages/apps/index.jsx` | — |
| `/apps/2048` | `pages/apps/2048.jsx` | 2048 |
| `/apps/ascii-art` | `pages/apps/ascii-art.jsx` | ascii-art |
| `/apps/autopsy` | `pages/apps/autopsy.jsx` | autopsy |
| `/apps/beef` | `pages/apps/beef.jsx` | beef |
| `/apps/blackjack` | `pages/apps/blackjack.jsx` | blackjack |
| `/apps/calculator` | `pages/apps/calculator.jsx` | calculator |
| `/apps/checkers` | `pages/apps/checkers.jsx` | checkers |
| `/apps/connect-four` | `pages/apps/connect-four.jsx` | connect-four |
| `/apps/contact` | `pages/apps/contact.jsx` | contact |
| `/apps/converter` | `pages/apps/converter.jsx` | converter |
| `/apps/figlet` | `pages/apps/figlet.jsx` | figlet |
| `/apps/firefox` | `pages/apps/firefox.jsx` | firefox |
| `/apps/frogger` | `pages/apps/frogger.jsx` | frogger |
| `/apps/gomoku` | `pages/apps/gomoku.jsx` | gomoku |
| `/apps/http` | `pages/apps/http.jsx` | http |
| `/apps/input-lab` | `pages/apps/input-lab.jsx` | input-lab |
| `/apps/john` | `pages/apps/john.jsx` | john |
| `/apps/kismet` | `pages/apps/kismet.jsx` | kismet |
| `/apps/metasploit` | `pages/apps/metasploit.jsx` | metasploit |
| `/apps/metasploit-post` | `pages/apps/metasploit-post.jsx` | msf-post |
| `/apps/mimikatz/offline` | `pages/apps/mimikatz/offline.jsx` | mimikatz/offline |
| `/apps/minesweeper` | `pages/apps/minesweeper.jsx` | minesweeper |
| `/apps/nmap-nse` | `pages/apps/nmap-nse.jsx` | nmap-nse |
| `/apps/password_generator` | `pages/apps/password_generator.jsx` | password_generator |
| `/apps/phaser_matter` | `pages/apps/phaser_matter.jsx` | phaser_matter |
| `/apps/pinball` | `pages/apps/pinball.jsx` | pinball |
| `/apps/project-gallery` | `pages/apps/project-gallery.jsx` | project-gallery |
| `/apps/qr` | `pages/apps/qr.jsx` | qr |
| `/apps/settings` | `pages/apps/settings.jsx` | settings |
| `/apps/simon` | `pages/apps/simon.jsx` | simon |
| `/apps/sokoban` | `pages/apps/sokoban.jsx` | sokoban |
| `/apps/solitaire` | `pages/apps/solitaire.jsx` | solitaire |
| `/apps/spotify` | `pages/apps/spotify.jsx` | spotify |
| `/apps/ssh` | `pages/apps/ssh.jsx` | ssh |
| `/apps/sticky_notes` | `pages/apps/sticky_notes.jsx` | sticky_notes |
| `/apps/subnet-calculator` | `pages/apps/subnet-calculator.jsx` | subnet-calculator |
| `/apps/timer_stopwatch` | `pages/apps/timer_stopwatch.jsx` | timer_stopwatch |
| `/apps/tower-defense` | `pages/apps/tower-defense.jsx` | tower-defense |
| `/apps/volatility` | `pages/apps/volatility.jsx` | volatility |
| `/apps/vscode` | `pages/apps/vscode.jsx` | vscode |
| `/apps/weather` | `pages/apps/weather.jsx` | weather |
| `/apps/weather_widget` | `pages/apps/weather_widget.jsx` | weather-widget |
| `/apps/wireshark` | `pages/apps/wireshark.jsx` | wireshark |
| `/apps/word_search` | `pages/apps/word_search.jsx` | word-search |
| `/apps/x` | `pages/apps/x.jsx` | x |
| `/contact` | `pages/contact.tsx` | — |
| `/daily-quote` | `pages/daily-quote.tsx` | — |
| `/dummy-form` | `pages/dummy-form.tsx` | — |
| `/gamepad-calibration` | `pages/gamepad-calibration.tsx` | — |
| `/games/blackjack` | `pages/games/blackjack/index.tsx` | — |
| `/games/blackjack/trainer` | `pages/games/blackjack/trainer.tsx` | — |
| `/games/breakout/editor` | `pages/games/breakout/editor.tsx` | — |
| `/hook-flow` | `pages/hook-flow.tsx` | — |
| `/hydra-preview` | `pages/hydra-preview.tsx` | — |
| `/input-hub` | `pages/input-hub.tsx` | — |
| `/keyboard-reference` | `pages/keyboard-reference.tsx` | — |
| `/module-workspace` | `pages/module-workspace.tsx` | — |
| `/nessus-dashboard` | `pages/nessus-dashboard.tsx` | — |
| `/nessus-report` | `pages/nessus-report.tsx` | — |
| `/network-topology` | `pages/network-topology.tsx` | — |
| `/nikto-report` | `pages/nikto-report.tsx` | — |
| `/notes` | `pages/notes.tsx` | — |
| `/popular-modules` | `pages/popular-modules.tsx` | — |
| `/post_exploitation` | `pages/post_exploitation.tsx` | — |
| `/profile` | `pages/profile.tsx` | — |
| `/projects` | `pages/projects/index.tsx` | — |
| `/projects/[slug]` | `pages/projects/[slug].tsx` | — |
| `/qr` | `pages/qr/index.tsx` | — |
| `/qr/vcard` | `pages/qr/vcard.tsx` | — |
| `/recon/graph` | `pages/recon/graph.tsx` | — |
| `/security-education` | `pages/security-education.tsx` | — |
| `/sekurlsa_logonpasswords` | `pages/sekurlsa_logonpasswords.tsx` | — |
| `/share-target` | `pages/share-target.tsx` | — |
| `/spoofing` | `pages/spoofing.tsx` | — |
| `/ui/settings/theme` | `pages/ui/settings/theme.tsx` | — |
| `/video-gallery` | `pages/video-gallery.tsx` | — |
| `/wps-attack` | `pages/wps-attack.tsx` | — |

## Additional entry points and integration boundaries

Applications with direct pages can also have separate desktop wrappers. The table above records both paths. Some folders contain libraries, components or alternate screens. For example, the desktop opens components/apps/trash/index.tsx, while apps/trash/state.ts includes a separate history hook. The calculator entry imports components/apps/calculator.js. The archived calc.js wrapper is a separate file. The settings window is rendered by the desktop shell. No missing active registry import was found after the repairs.

- components/apps/webusb.tsx is an unregistered hardware interface. It was left disconnected. A real device transfer is outside the demo tests.
- The unregistered fps-game.js, game.js, phaser-template.js and space-invaders.legacy.js files are separate examples or legacy implementations. They are outside the 101 launched targets. They have no independent public route.
- Shared shell surfaces include four workspaces, launcher, taskbar, window previews, desktop tips, context menus, session restore, notifications, recent and minimized window lists, wallpaper, audio controls, clock, mobile taskbar and settings. The launcher, shelf, focus, resizing, settings, task switching and mobile layout have browser coverage. No exhaustive peripheral or OS integration matrix was run.

## Architecture review

- The desktop uses apps.config.js, lib/appRegistry.ts and data/desktopFolders.js. Folder equality and icon tests protect discovery. A boundary at each window contains render errors and waits for explicit retry.
- Game storage and file storage had overlapping import names. Distinct hooks keep game JSON writes serialized and preserve files after read failures. The desktop passes focus metadata into games. See [gameplay evidence](gameplay-audit.md).
- Utilities share OPFS, local storage, camera, media capture, Web Serial and optional gamepad APIs. Permission and unavailable-device paths have a mix of mocks and browser coverage. Network preference and demo flags remain in effect.
- Security lessons use canned examples. UI checks cover tutorials, filters, reports, cancellation and local data. The OpenVAS API only serves packaged text when explicitly enabled. Static hosts use the same local fixture.
- Contact, notes, event logging and leaderboard data use optional Supabase settings. YouTube, X snapshots, Spotify, weather, reCAPTCHA and analytics depend on separate provider settings. The checks here did not send a contact message or access private records.
- Browser smoke discovers the registry from the rendered catalog and separately enumerates page files. Isolated browser contexts prevent repeat visits from reusing cached page responses. The separate catalog projection test detects a missing or duplicated shortcut. Generated Workbox revisions stay out of Git. [Performance measurements](performance-report.md) distinguish event counts from user-visible timings.
