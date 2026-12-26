# Application audit

## Application and arcade release

The follow-up covers all 62 workspace, media, utility and simulation windows. [Check the results by application](#per-application-findings-and-results) or [compare the previous checkpoint](https://github.com/Alex-Unnippillil/kali-linux-portfolio/blob/8cc8965/docs/application-audit.md). The priority column records the original audit. Later findings include a high-priority draft collision in Files, an update loop in an empty Radare2 workspace and short-window overflow in multiple apps.

The earlier [35-game review](arcade-review.md) records the previous per-game checks, remaining scope and main-branch release evidence. The inventory below covers all targets. The original smoke coverage and initial severity columns describe the baseline. The current game rows describe the latest repairs, and the detailed review records untested conditions. See the [previous review](https://github.com/Alex-Unnippillil/kali-linux-portfolio/blob/ca41f37/docs/application-audit.md) for earlier repairs.

## Coverage

The starting revision b41125f had 95 registered entries. The current registry has 101, including four desktop folders, 62 applications and widgets, and 35 games. All registered icons resolve. The old smoke list reached standalone aliases for 37 of the original entries. Desktop and standalone screens can use different implementations.

Four folders meet the navigation verification criteria. The other 97 targets have 32 PARTIALLY FIXED results and 65 FIXED – VERIFICATION PENDING results. The remaining work for each title appears in the inventory below.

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
| Spotify | `spotify` | `components/apps/spotify.jsx` | Open the embedded Discover Weekly playlist | Direct page | P2 | Recent Firefox checks pass with a mock player. Live provider frames and physical audio remain unverified |
| YouTube | `youtube` | `components/apps/youtube/index.tsx` | Browse video collections | Missing | P2 | Configured external channel playback |
| BeEF | `beef` | `components/apps/beef/index.js` | Walk through a local tutorial | Direct page | — | Remaining lesson steps |
| About Alex | `about` | `components/apps/alex.js` | Explore the portfolio | Missing | — | Every resume action and outbound link |
| Settings | `settings` | `components/apps/settings.js` | Set desktop preferences | Direct page | P2 | Every preference across multiple tabs and device settings |
| Files | `files` | `components/apps/file-explorer.js` | Browse and edit local files | Missing | P2 | Native folder chooser, old unverified drafts in the unsaved folder, storage eviction and quota limits |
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
| Physics Lab | `phaser_matter` | `apps/phaser_matter/index.tsx` | Explore platform physics | Direct page | P0 | Optional settings scroll on short phones. Hardware controller untested |
| 2048 | `2048` | `components/apps/2048.js` | Merge tiles once per move | Direct page | P1 | Physical controllers, sustained play above 2048 |
| Asteroids | `asteroids` | `components/apps/asteroids.js` | Fly, evade and break rocks | Missing | P1 | Extended upgrade combinations and physical controllers |
| Battleship | `battleship` | `components/apps/battleship.js` | Find an opposing fleet | Missing | P1 | Full remote multiplayer match |
| Blackjack | `blackjack` | `components/apps/blackjack/index.js` | Play a hand against the dealer | Direct page | P1 | Extended shoe and betting sequences |
| Breakout | `breakout` | `components/apps/breakout.js` | Clear bricks with a ball | Missing | P0 | Long custom levels with multiple effects |
| Car Racer | `car-racer` | `components/apps/car-racer.js` | Drive and avoid obstacles | Missing | P0 | Long sessions on physical mobile GPUs |
| Lane Runner | `lane-runner` | `components/apps/lane-runner.js` | Switch lanes and survive | Missing | P1 | Physical tilt sensors |
| Checkers | `checkers` | `components/apps/checkers.js` | Capture pieces and promote | Direct page | P1 | Complete drawn matches on touch |
| Chess | `chess` | `components/apps/chess.js` | Play legal moves and solve puzzles | Missing | P1 | Long timed and imported games |
| Connect Four | `connect-four` | `components/apps/connect-four.tsx` | Align four pieces | Direct page | P1 | Extended series with every computer difficulty |
| Frogger | `frogger` | `components/apps/frogger/index.tsx` | Cross moving lanes and platforms | Missing | P1 | Full high-level crossings under every palette |
| Hangman | `hangman` | `components/apps/hangman.js` | Guess a word by letter | Missing | P1 | Very long custom phrases across browsers |
| Memory | `memory` | `components/apps/memory.js` | Match hidden pairs | Missing | P1 | Very large custom packs |
| Minesweeper | `minesweeper` | `components/apps/minesweeper.js` | Reveal safe squares | Direct page | P1 | Long high-density rounds |
| Pacman | `pacman` | `components/apps/pacman.tsx` | Collect pellets and evade ghosts | Missing | P1 | Long runs, custom levels and remote leaderboard writes |
| Platformer | `platformer` | `components/apps/platformer.js` | Jump between platforms | Missing | P1 | Full manual speedruns with physical controllers |
| Pong | `pong` | `components/apps/pong.js` | Return a rally | Missing | P1 | Live two-peer network play |
| Reversi | `reversi` | `components/apps/reversi.js` | Surround and flip pieces | Missing | P1 | Extended AI matches |
| Simon | `simon` | `components/apps/simon.js` | Repeat a growing sequence | Direct page | P1 | Long audio sequences on physical devices |
| Snake | `snake` | `components/apps/snake.js` | Grow by collecting food | Missing | P1 | Long high-speed runs |
| Sokoban | `sokoban` | `components/apps/sokoban.js` | Push boxes onto goals | Direct page | P1 | Custom solving stops at 25,000 visited positions |
| Solitaire | `solitaire` | `components/apps/solitaire/index.tsx` | Order a shuffled deck | Direct page | P1 | FreeCell and Spider retain progress while their window stays open. One full browser deal per variant |
| Tic Tac Toe | `tictactoe` | `components/apps/tictactoe.js` | Align three marks | Missing | P1 | Every AI setting on touch |
| Tetris | `tetris` | `components/apps/tetris.js` | Rotate and clear lines | Missing | P1 | Sustained high-level play on physical displays |
| Tower Defense | `tower-defense` | `components/apps/tower-defense.tsx` | Build towers and stop waves | Direct page | P1 | Long custom waves and late-game balance |
| Word Search | `word-search` | `components/apps/word-search.js` | Find hidden words | Direct page | P0 | Very large custom word lists |
| Wordle | `wordle` | `components/apps/wordle.js` | Solve a daily word | Missing | P1 | Long-term history across time zones |
| Nonogram | `nonogram` | `components/apps/nonogram.js` | Solve picture clues | Missing | P0 | Long drags on physical touchscreens |
| Space Invaders | `space-invaders` | `components/apps/space-invaders.tsx` | Defend against waves | Missing | P1 | Extended high-wave performance |
| Sudoku | `sudoku` | `components/apps/sudoku.js` | Fill a valid number grid | Missing | P1 | Multiple-day real-time rollover |
| Flappy Bird | `flappy-bird` | `components/apps/flappy-bird.js` | Fly through gaps | Missing | P1 | Physical gamepads and long practice sessions |
| Candy Crush | `candy-crush` | `components/apps/candy-crush.js` | Match tiles and score cascades | Missing | P1 | Extended chain reactions |
| Gomoku | `gomoku` | `components/apps/gomoku.js` | Align five stones | Missing | P1 | Extended computer games on touch |
| Pinball | `pinball` | `components/apps/pinball.js` | Use flippers to score | Direct page | P1 | Physical multitouch and long multiball runs |

## Per-application findings and results

Each row records a focused workflow. Desktop and portrait mean visual review of matched Chromium captures at 1366 × 768 and 390 × 844. The geometry sweep also checked 844 × 390, 768 × 1024, 1920 × 1080, 2560 × 1440 and 3840 × 2160. These launch states do not cover every setting or input. VERIFIED applies to folder navigation only. PARTIALLY FIXED indicates remaining workflow, integration or environmental checks. FIXED – VERIFICATION PENDING indicates a specific repair with broader verification outstanding. See the [QA evidence](qa-progress.md) for revisions, repeats and test boundaries.

| Application | Original Issue | Fix Implemented | Tests Passed | Visual Verification | Final Status |
| --- | --- | --- | --- | --- | --- |
| Workspace & Media | Flat icon grid had no search or category navigation | Give each shortcut an original cover, searchable name and keyboard navigation | Search, filter, arrow focus, and lifecycle checks for 17 destinations¹ | Desktop and portrait, seven viewport checks | VERIFIED |
| Utilities & Widgets | Flat icon grid had no search or category navigation | Give each shortcut an original cover, searchable name and keyboard navigation | Search, filter, arrow focus, and lifecycle checks for 16 destinations¹ | Desktop and portrait, seven viewport checks | VERIFIED |
| Security Simulations | Flat icon grid had no search or category navigation | Give each shortcut an original cover, searchable name and keyboard navigation | Search, filter, arrow focus, and lifecycle checks for 29 destinations¹ | Desktop and portrait, seven viewport checks | VERIFIED |
| Games Arcade | Bare icons were hard to distinguish and there was no search or category filter | Rendered 35 covers and added categories, search, keyboard traversal and icon fallback | All 105 click, key and tap launches, maximize, minimize, reopen, filter reset, no matches, seven sizes and three browsers | Desktop, touch and landscape, 35 live covers | VERIFIED |
| Notepad | Edits in filtered notes could move to a different note | Keep selection stable and add session undo for deletion | Jest filtered editing, Chromium delete, undo and reload | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Firefox | Repeat navigation could stall and short windows clipped articles | Remount repeated previews, bound history and scroll the article as one page | Back, forward, reload, history branches and landscape links | Desktop, portrait and short-window checks | PARTIALLY FIXED |
| Calculator | Store could throw or save incorrect hex values | Recover invalid expressions and normalize stored values | Invalid Store, assignment and reuse | Desktop and portrait | PARTIALLY FIXED |
| Terminal | Rerenders skipped session numbers and tab IDs could collide | Allocate IDs locally and clear delayed copy feedback | Chromium tab numbering and settings, Jest rerender and shortcuts | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Visual Studio Code | No quick recovery from an empty file search | Add Escape, clear and refocus, announce results | Chromium search and editor Jest | Desktop and portrait | FIXED – VERIFICATION PENDING |
| X | Empty post filters left users stranded | Add Escape, result counts and a return to posts | Chromium filtering and profile Jest | Desktop and portrait | PARTIALLY FIXED |
| Spotify | An embedded error left the player stuck | Add retry and a direct player link to the desktop window and standalone page | Mocked retry and rotation in three browsers, offline states and reconnection | Desktop and portrait with a mock player | PARTIALLY FIXED |
| YouTube | Offline Watch later suggested unavailable controls | Explain offline saves and restore search focus | Search, rotation, saved items and mocked playback with and without a server | Desktop and portrait | PARTIALLY FIXED |
| BeEF | Guide controls could be clipped or lose focus | Add a scrollable dialog and keyboard navigation | Guide Jest and Chromium keyboard flow plus WebKit focus restoration | Desktop, portrait and short-window checks | PARTIALLY FIXED |
| About Alex | Invalid saved sections or unavailable storage broke navigation | Validate section IDs, guard storage and restore focus. Keep About reachable from Workspace & Media after clean startup | Chromium invalid key and denied writes, navigation Jest, desktop startup and responsive navigation | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Settings | Search clearing depended on the browser and the desktop menu opened the wrong panel | Add a clear button that restores focus Forward the destination and focus its control after the menu closes.. Contain hidden labels within the scroller. | Chromium search and Settings Jest, wallpaper and display navigation in three browsers, cancelled reset | Desktop, portrait and short-window checks | FIXED – VERIFICATION PENDING |
| Files | Two folders with identical names could share a draft. Failed saves could lose changes | Use verified folder identity, preserve recoverable edits and guard navigation | Mocked folder collision, same-folder restore, failed writes and empty draft recovery | Desktop and portrait | PARTIALLY FIXED |
| Resource Monitor | Charts did not show exact readings | Show values, unavailable states and scaled graphs | Chromium pause and monitor Jest | Desktop and portrait | PARTIALLY FIXED |
| Screen Recorder | Short windows hid controls and failed saves lacked guidance | Bound the preview, allow scrolling and report failures | Chromium narrow controls and mocked recorder Jest | Desktop and portrait | PARTIALLY FIXED |
| Ettercap | Diagram labels touched narrow borders | Separate nodes and highlight keyboard focus | Related status chip tests | Desktop, portrait and short-window checks | PARTIALLY FIXED |
| BLE Sensor | Device selection lacked a waiting state | Announce progress and explain local profiles | BLE suite without hardware | Desktop and portrait | PARTIALLY FIXED |
| Metasploit | The notice could overflow and Help was hard to reach | Wrap the notice and enlarge the Help control | Mock replay cancellation and denied clipboard | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Wireshark | The packet list collapsed in short windows | Reserve table height and expose the active view | Packet display UI | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Todoist | Filters hid tasks, and priority labels and short windows needed attention | Clear filters together, show progress, raise input contrast and contain labels | Quick add, priority, filters, undo and landscape scroll | Desktop, portrait and short-window checks | PARTIALLY FIXED |
| Sticky Notes | Notes overlapped and needed a second click to edit | Find an open spot and focus the editor | Chromium two-note placement at 1366 px and lifecycle Jest | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Trash | Clearing a failed search lost focus | Restore focus and explain the empty state | Chromium search after desktop closure and Trash Jest | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Converter | Filter changes lost values and unavailable workers broke file conversion | Keep drafts, defer worker creation and expose errors and cancel | Unavailable worker and draft retention | Desktop and portrait | PARTIALLY FIXED |
| Kismet | Muted text was hard to read | Increase contrast and wrap controls | Fixture UI and reviewed snapshot | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Nikto | Unlabelled controls and a wide side panel impeded access | Label filters, fit the report grid and constrain the panel | Fixture UI | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Autopsy | Case creation was cramped and unlabelled | Label fields, block blank names and accept Enter | Case Jest and Chromium entry | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Plugin Manager | Empty filtered results lacked recovery | Add Show all plugins and wrap the catalog | Manager UI | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Reaver | The lesson lacked a progress indicator | Show progress and respect reduced motion | Chromium step, restart and previous boundary | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Nessus | The report banner omitted the simulator name | Name the offline demo and clarify the entry action | Report Jest and Chromium entry | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Ghidra | The selector crowded the output panes | Wrap columns and scroll without compressing them. Contain hidden labels within the scroller. | Demo runner | Desktop, portrait and short-window checks | FIXED – VERIFICATION PENDING |
| Mimikatz | Low contrast and a collapsing body obscured navigation | Wrap navigation and reserve body height | Related fixture metadata only | Desktop and portrait | PARTIALLY FIXED |
| Mimikatz Offline | Secondary copy was nearly invisible | Use readable muted text and responsive panels | Offline fixture UI | Desktop and portrait | FIXED – VERIFICATION PENDING |
| SSH Builder | Form columns ignored window width | Stack panes and fields in narrow windows | Builder UI | Desktop and portrait | FIXED – VERIFICATION PENDING |
| HTTP Builder | Form and preview crowded small windows | Use responsive panes and padding | Preview UI | Desktop and portrait | FIXED – VERIFICATION PENDING |
| HTML Rewriter | Editor columns followed browser width | Fit columns and spacing to the window | Help, Escape, local preview and invalid selectors | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Contact | Draft length and copy failures lacked feedback | Add a counter, accessible labels and mail fallback. Contain hidden labels within the scroller. | Chromium count and mail link, Contact Jest | Desktop, portrait and short-window checks | PARTIALLY FIXED |
| Hydra | Default fields clashed with the dark background | Use theme colors, consistent padding and scrolling. Contain hidden labels within the scroller. | Workbench snapshot and UI tests | Desktop, portrait and short-window checks | FIXED – VERIFICATION PENDING |
| Nmap NSE | Narrow panes crowded the example output | Stack panels and preserve scroll height | Example output UI | Desktop, portrait and short-window checks | FIXED – VERIFICATION PENDING |
| Weather Dashboard | Out-of-range coordinates passed and Enter launched a search | Validate coordinates and submit the active form | Reject 91° and retry corrected latitude | Desktop and portrait | PARTIALLY FIXED |
| Weather Widget | Recent searches displaced the pinned city | Prefer the pin and preserve edits | Reload with conflicting saved cities | Desktop and portrait | PARTIALLY FIXED |
| Serial Terminal | Reading required attached hardware | Provide a local UTF-8 sample and reset | Chromium Unicode and byte reset, serial Jest | Desktop and portrait | PARTIALLY FIXED |
| Radare2 | Tutorial focus and scrolling were inconsistent and an empty lesson could loop | Stabilize empty state and restore focus after the lesson | Guide Jest and Chromium keyboard flow plus WebKit focus restoration and a render-count regression | Desktop, portrait and short-window checks | PARTIALLY FIXED |
| Volatility | Report columns collapsed at narrow widths | Stack reports and reserve control height. Contain hidden labels within the scroller. | Fixture UI | Desktop, portrait and short-window checks | FIXED – VERIFICATION PENDING |
| Hashcat | Uneven field widths made the form hard to follow | Align labelled fields and constrain reading width | Fixture UI | Desktop, portrait and short-window checks | FIXED – VERIFICATION PENDING |
| Metasploit Post | Fixed panes crowded playback | Stack panes and label empty output. Contain hidden labels within the scroller. | Related status and filter tests | Desktop, portrait and short-window checks | PARTIALLY FIXED |
| Evidence Vault | Prompts interrupted edits and some tag names collided | Add inline editing, safe tag grouping and named downloads | Jest and Chromium cancel, tags and download | Desktop and portrait | FIXED – VERIFICATION PENDING |
| dsniff | Filters were squeezed on narrow windows | Fit summary and filter cards to available width. Contain hidden labels within the scroller. | Fixture filters, clear and export fallback | Desktop, portrait and short-window checks | FIXED – VERIFICATION PENDING |
| John the Ripper | The toolbar ignored window width | Wrap controls and allow vertical scrolling | Guided scenario UI | Desktop and portrait | FIXED – VERIFICATION PENDING |
| OpenVAS | Small windows squeezed tabs and filters | Wrap tabs and stack filter fields. Contain hidden labels within the scroller. | Fixture UI | Desktop, portrait and short-window checks | FIXED – VERIFICATION PENDING |
| Recon-ng | Only color identified the active view | Expose pressed states and improve contrast | Workspace UI | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Security Tools | Permission reset retained an old storage preference | Clear both keys and honor the opt-out choice | LabMode Jest and Chromium entry | Desktop and portrait | FIXED – VERIFICATION PENDING |
| Clipboard Manager | Empty clipboard reads erased drafts | Keep the draft, explain empty reads and add history deletion | Mock empty clipboard read | Desktop and portrait | PARTIALLY FIXED |
| Color Picker | No validated manual color entry | Accept short and full hex and show invalid input | Mobile shorthand, invalid input and swatch | Desktop and portrait | PARTIALLY FIXED |
| Password Generator | Length clamped during edits | Keep partial input and block invalid generation | Length replacement and stale output invalidation | Desktop and portrait | PARTIALLY FIXED |
| Timer & Stopwatch | Tab switching hid countdown completion | Preserve completion and show progress and lap splits | Preset, stopwatch switch and lap | Desktop and portrait | PARTIALLY FIXED |
| QR Tool | Blank content generated a downloadable space | Require content and clear stale feedback | Generate, clear and check disabled downloads | Desktop and portrait | PARTIALLY FIXED |
| ASCII Art | Preset and saved character set could diverge | Derive preset from characters and guard incomplete exports | Preset, custom characters, undo and redo | Desktop and portrait | PARTIALLY FIXED |
| Figlet | Stale banners could still be exported | Track render requests and disable invalid exports | Reject stale export and recover after width edit | Desktop and portrait | PARTIALLY FIXED |
| Quote | Favorites moved selection and imports overwrote entries | Preserve selection, append valid imports and scope shortcuts. Contain hidden labels within the scroller. | Favorites, duplicate import, reload and invalid JSON | Desktop, portrait and short-window checks | PARTIALLY FIXED |
| Project Gallery | Card focus and list scroll were lost on return | Reset detail scroll and restore the opening card | Back restores focus and search | Desktop and portrait | PARTIALLY FIXED |
| Input Lab | The summary ignored log filters | Summarize visible events and add reset | Filter key presses and restore caret events | Desktop and portrait | PARTIALLY FIXED |
| Subnet Calculator | Pasted CIDR notation failed | Parse combined input and show prefix and host split | Paste /27, reject /33 and accept /0 | Desktop and portrait | PARTIALLY FIXED |
| Camera | A disconnected camera could leave active controls | Watch the video track and clear disconnected previews | Options and persistence, mocked recorder support and native WebKit fallback | Desktop and portrait | PARTIALLY FIXED |
| Physics Lab | Touch controls, bindings and the scene competed for space. The standalone page could collapse. | Updated the character and scenery, separated touch controls, and fixed the standalone height. Size the playfield to the parent. | Rebind and reload, hazard jump, both coins, restart, touch and completion, portrait and landscape rotation | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| 2048 | Double-speed demos froze or skipped valid turns. Saved games and demonstrations interfered. The first tap could be lost while the daily record loaded. | Fixed demo timing, undo, win continuation and the standalone board. Brought moves and Undo above statistics on phones. Help now opens on request. Respect custom controls. Start after the local board loads and merge the late record. | Four directions, 2× demo, settings import and export, win, replay and touch merge with undo at 320 and 390 pixels, delayed storage and early undo | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Asteroids | Collision processing could take multiple lives on one impact. The playfield was crowded on phones. | Ended the collision pass on death and renewed the random sequence each run. Added shaded rocks, a ship and hold-to-fire controls. Help now opens on request. Respect custom controls. Added a rendered interceptor. | Last-life collision, spawn distance, Novice launch, thrust, fire and wave start | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Battleship | Friendly ships were invisible and the setup panels competed with the grids. | Rendered visible friendly hulls, preserved hidden opponents, stabilized targeting and brought Begin Battle forward. | Salvo fire, heatmap, hidden fleet, placement, resume and local network tests | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Blackjack | Stacks obscured play. The running count included the burn card and hidden card. Practice could advance twice. | Restyled the table, separated chips and grouped the touch pad. Counted exposed ranks only, validated guesses and canceled delayed draws on reset. Help now opens on request. | Bet, deal, hit, stand, repeat, split, payout, history, hidden ranks, phone training, single submissions and reset | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Breakout | Right-wall bounces could send balls out of play. The editor could start an empty round. | Corrected bounce direction, disabled empty layouts and repaired editor play. Added detailed bricks and paddle feedback. Help now opens on request. Respect custom controls. | Bounce, empty canvas, multiball layout, save, shared URL and launch | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Car Racer | Steering was difficult on touch and the track could appear late. Collision and pause feedback needed work. | Added original vehicle renders, lane detail, direct touch steering and guarded crash scoring. Painted the track before starting the rendering worker. | Start, steering, boost, crash, restart, focus, cleanup and delayed worker rendering | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Lane Runner | The ship accelerated before the player steered. Touch input and barriers were difficult to distinguish. | Added a detailed glider, lane markers and a stationary opening. Start with Play, a lane tap, swipe or arrow. Help now opens on request. Respect custom controls. Added five timed glider poses. | First move, 30-second idle simulation, restart, lane selection, swipe, touch pad, speed and collision | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Checkers | The hint did not select a usable piece, and board controls pushed pieces below the fold. | Selected a legal source, highlighted targets and drew shaded crowned counters at device resolution. Help now opens on request. | Forced captures, promotion, keyboard play, AI reply, hint, undo and draw counter | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Chess | Black orientation inverted the pieces and some square colors. Restoring keyboard control after flipping was awkward. | Created 12 SVG pieces and fixed square parity, orientation, hit mapping and focus. | Black perspective e2–e4, legal move counts, promotion, castling, rules and notation | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Connect Four | The column controls and board competed for space. | Sized board to the space below the header, aligned drops and gave the pieces depth. Help now opens on request. | Local win, series restore, undo win, replay and two-tap confirmation | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Frogger | The opening was empty, the clock ran before the first move and late traffic could appear on grass. | Seeded occupied lanes and spaced spawns. Added a 3D frog, vehicle details and movable-window controls. Preserved themes and difficulty. Help now opens on request. | First hop, Easy clock, save and reload, log riding at four simulated rates, spawn spacing and landing checks | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Hangman | A still board kept repainting every frame. | Drew a moonlit landscape and now repaint on a guess, animation or resize. | Saved phrase, winning and losing rounds, resize and three-second idle measurement | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Memory | Short packs could repeat pairs. Pausing interrupted previews and restarting could reuse the same layout. | Created distinct pairs, reshuffled replays and preserved preview time. Help now opens on request. | Deck integrity, preview pause, keyboard focus, mismatch lock and restart | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Minesweeper | Flags were awkward on touch, flagged cells could open, and delayed workers could overwrite a reset. | Added a flag tool and clearer tiles, protected flags, ignored stale replies and validated saves. Help now opens on request. | First-click reveal, flood, counts, flags, keyboard, victory and worker recovery | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Pacman | The level menu covered the maze, swipe input was missing, and progressing reset the score and lives. | Separated level choices from the field, added swipe and gamepad start, joined the wall rendering and protected progress during level changes. Stopped idle renders. Help now opens on request. | Level search, input by pointer, dots, scoring, power-ups, ghost collisions, pause, bonus life and level transition | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Platformer | Short jump inputs could be missed, and some ledges were difficult to reach. | Improved jump handling, adjusted platforms and introduced an original robot and layered skyline. | Simulated completion of both levels, move, jump, pause and best times | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Pong | Dragging a paddle was unreliable in resized windows. | Reworked pointer movement, resized the field and surfaced touch controls. | Practice, drag, pause, mute, rewind, reset, local two-player and invalid connection data | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Reversi | Corner overlays obscured legal targets and scores. | Drew detailed discs and legal targets at device resolution. Moved scores outside corners. | Completed a match, history navigation, score rollback and restart | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Simon | Consecutive identical cues could run together and cues continued after losing focus. | Added numbered pads, separated repeated signals and stopped cues on blur. Help now opens on request. | Repeated colors, audio timing, keyboard, blur and cleanup | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Snake | A player could lose before choosing an initial direction. | Delayed movement until the first input, made openings safe, preserved seeded replay and improved touch feedback. Help now opens on request. | First direction, swipe, growth, wall loss, replay and restart | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Sokoban | Artwork could intercept pushes and open edges could allow invalid moves. | Repaired bounds, enabled tap-to-push, updated the robot and crates and provided nine solvable stages. | Physical hit targets, one-push win, replay, solution paths, corners and denied storage | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Solitaire | The draw-three order, drag preview and some deals were faulty. Two optional modes showed placeholders. | Corrected dealing and previews. Added playable FreeCell and one-suit Spider with separate undo histories. | 24 seeded Klondike solutions, FreeCell win in 93 moves, Spider win in 108, phone switching, undo, redo, new deal and canceled drag | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Tic Tac Toe | Marks and turn feedback were hard to read on smaller screens. | Made X and O choices clear, improved contrast and respected reduced motion during wins. Help now opens on request. | Computer opening, focus suspension, turn and win checks, reset | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Tetris | Piece previews were off-center and the field and controls did not fit together. | Centered previews, added beveled rendering and kept move, hold and drop together. | Hold lock, hard drop score, Sprint clock, pause, resume and restart | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Tower Defense | The editor displaced the field. Fractional scaling reset the canvas. Slow frames repainted the field up to seven times. | Put the map and Start Waves first, improved terrain, vehicle models and sell controls, and separated 120 Hz simulation from rendering. Help now opens on request. | Placement at high DPI, range, upgrade, sell, wave import, pause, reset, fractional scaling and delayed frames | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Word Search | Fast drags sometimes selected only one letter in WebKit. Shared puzzles could differ. | Added endpoint taps and keyboard selection on desktop. Captured release position on the standalone page and restored puzzle links, timers and saves. | Timed find, endpoint selection, fast drag, puzzle generation, custom reload, fresh board and restored links | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Wordle | Day changes and desktop shortcuts interfered with play. On a 320 × 568 phone the keyboard extended 120 pixels below the window. | Expanded accepted words, isolated the daily rollover and kept the board, keys and status in view together. | Win, hard mode, packs, UTC rollover, saves, unavailable sharing and touch input at 320, 375 and 390 pixels | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Nonogram | Some pictures were ambiguous, and drag and hint actions were awkward. | Supplied eight logically solvable pictures, continuous painting, hints and smaller controls. | Every built-in picture, keyboard, hints, pause and reset | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Space Invaders | Late waves could overlap and lives could run past the end state. | Improved wave spacing, bounded lives and added immediate start, touch fire and original geometric drones. Help now opens on request. Respect custom controls. | Start, movement, fire, pause, later-wave layout and life bounds | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Sudoku | Random and daily saves could collide. Pencil marks and hint entry were inconsistent. | Separated saves and fixed notes, hint entry and board controls. | Save and restore, hints, clear, undo, redo, completion and solver checks | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Flappy Bird | Settings hid the field. A single Easy flap climbed 118 pixels on a 300-pixel field. Replays missed tick zero. | Separated the settings, tuned flap height and spacing, fixed input timing and made cosmetic assets optional. Added three 3D bird skins with animated wings. Help now opens on request. Respect custom controls. | All three flight arcs, first-tick replay, deterministic gates, collision, score, touch start, game over and replay | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Candy Crush | Swipes could wrap rows. A last-turn cascade could finish after a loss. Idle tiles ran hundreds of looping effects. | Validated adjacency and finished cascades before ending a round. Replaced idle effects with original faceted gems. | Real touch hint and swap, final turn, one-move victory, both boosters, persistence and idle mutation counts | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Gomoku | Move markers and the board were hard to read. Focus changes affected turns. | Drew wooden intersections, glass stones and clear markers. Protected turn processing on focus changes. Help now opens on request. | Computer reply, local five-in-a-row, input, win and reset | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |
| Pinball | The plunger and flippers were cumbersome to use on touch. | Added table charging and release, independent flipper areas and clearer lights. | Pointer hold, release, flippers, pause, scoring, tilt and physics | Desktop and portrait, landscape checks | FIXED – VERIFICATION PENDING |

¹ Folder checks cover category membership and shortcut reachability. Each target also has a separate catalog launch, desktop action and window lifecycle check. Live provider access, physical peripherals, native file pickers and real message delivery are outside this browser evidence.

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
- Shared shell surfaces include four workspaces, launcher, taskbar, window previews, context menus, session restore, notifications, recent and minimized window lists, wallpaper, audio controls, clock, mobile taskbar and settings. The launcher, shelf, focus, resizing, settings, task switching and mobile layout have browser coverage. No exhaustive peripheral or OS integration matrix was run.

## Desktop folders and settings

**High priority, repaired.** On startup a second state update could replace the stored folder layout with defaults. Reloaded personal folders also had an empty screen component. The desktop now reads one layout after registering personal folders. It resolves item metadata from the registry, detects cycles and keeps intentionally empty groups. It does not write over unreadable saves on startup. A shortcut already lost before this repair cannot be reconstructed from the defaults.

The wallpaper now opens the desktop context menu. Previously a transparent icon layer intercepted right clicks, and the hidden menu reported zero width and height. The menu now measures after opening and scrolls inside the work area. New Folder validates duplicate names and save errors. Reset opens the Settings confirmation and preserves unrelated app data. The tests exercise a real reload with Calculator and 2048 moved into a mixed folder, opening and closing a shortcut, keyboard menu navigation, an edge click, a duplicate name and two Settings destinations.

## Architecture review

- The desktop uses apps.config.js, lib/appRegistry.ts and data/desktopFolders.js. Folder equality and icon tests protect discovery. A boundary at each window contains render errors and waits for explicit retry.
- Game storage and file storage had overlapping import names. Distinct hooks keep game JSON writes serialized and preserve files after read failures. The desktop passes focus metadata into games. See [gameplay evidence](gameplay-audit.md).
- Utilities share OPFS, local storage, camera, media capture, Web Serial and optional gamepad APIs. Permission and unavailable-device paths have a mix of mocks and browser coverage. Network preference and demo flags remain in effect.
- Security lessons use canned examples. UI checks cover tutorials, filters, reports, cancellation and local data. The OpenVAS API only serves packaged text when explicitly enabled. Static hosts use the same local fixture.
- Contact, notes, event logging and leaderboard data use optional Supabase settings. YouTube, X snapshots, Spotify, weather, reCAPTCHA and analytics depend on separate provider settings. The checks here did not send a contact message or access private records.
- Browser smoke discovers the registry from the rendered catalog and separately enumerates page files. Isolated browser contexts prevent repeat visits from reusing cached page responses. The separate catalog projection test detects a missing or duplicated shortcut. Generated Workbox revisions stay out of Git. [Performance measurements](performance-report.md) distinguish event counts from user-visible timings.
