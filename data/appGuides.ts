import { desktopLabs, type DesktopLab } from './desktopLabs';
import { toolkit } from './toolkit';

export type AppGuide = { start: string; tip: string };

const guide = (start: string, tip: string): AppGuide => ({ start, tip });

// Keep this text independent of the registry and lazy app implementations.
const guides = new Map(Object.entries({
  'desktop-folder-workspace': guide(
    'Choose Work for notes and files, or Media for the browser and players.',
    'Search by app name, then choose Clear filters to see the whole collection again.',
  ),
  'desktop-folder-utilities': guide(
    'Choose Tools for calculators and timers, or Creative for images and text.',
    'Look in Widgets for the project gallery, quotes and weather.',
  ),
  'desktop-folder-security': guide(
    'Open Practice to choose an offline activity with sample data.',
    'Use Reports for training findings or Analysis to explore sample evidence.',
  ),
  'desktop-folder-games': guide(
    'Choose Action, Puzzles or Tabletop, then select a game to open it.',
    'Use Clear filters before searching across all three genres.',
  ),
  notepad: guide(
    'Choose New, give the note a title and write in the editor.',
    'Use Save to Files for a separate copy. Search notes to find the original.',
  ),
  firefox: guide(
    'Choose a pinned site to explore its local preview, or enter an address and select Go.',
    'Press Ctrl+L inside the window to select the address. Some live sites block embedded previews.',
  ),
  calculator: guide(
    'Enter an expression on the keypad and press equals to see the result.',
    'Open History to check earlier calculations or Formulas for saved expressions.',
  ),
  terminal: guide(
    'Type help and press Enter to explore the simulated shell.',
    'Press Tab to complete a command or Ctrl+F to search the terminal output.',
  ),
  vscode: guide(
    'Open a repository file from the explorer and edit the in-memory copy.',
    'Use Ctrl+P to find a file by name. Your edits stay separate from the repository.',
  ),
  x: guide(
    'Open Browse all posts to explore Alex’s profile archive.',
    'Copy a post link to share it, or use Open on X to view the original.',
  ),
  spotify: guide(
    'Use the embedded player to choose a track from the playlist.',
    'If the player is offline, reconnect and choose Retry player or Open on Spotify.',
  ),
  youtube: guide(
    'Choose a playlist from the library and select a video to play it.',
    'Search matches playlists and loaded videos. Clear search to return to the collection.',
  ),
  about: guide(
    'Use the section list to explore Alex’s education, skills and projects.',
    'Open Skills and filter a category to find a technology. Select its badge for a description.',
  ),
  settings: guide(
    'Search for a preference such as wallpaper, then open its matching control.',
    'Try reduced motion or larger text to make the desktop more comfortable.',
  ),
  files: guide(
    'Choose a directory and select a file to preview its contents.',
    'Use Find in files to search inside documents. Demo files are separate from your local folders.',
  ),
  'resource-monitor': guide(
    'Compare Frame rate and Page traffic as you use the desktop.',
    'Pause to inspect the last 60 samples. Loss vs 60 Hz measures missed frames.',
  ),
  'screen-recorder': guide(
    'Start a recording and choose the tab, window or screen to share in the browser prompt.',
    'Stop the recording, then preview or download it from Recent Recordings.',
  ),
  'ble-sensor': guide(
    'Load a saved Bluetooth profile or select a device you own in the browser prompt.',
    'Filter services and characteristics to narrow the list before exporting a profile.',
  ),
  todoist: guide(
    'Type a task in Quick add and choose Add. Use Task details to set its priority or due date.',
    'Try every Monday in Recurring and check the next date before saving.',
  ),
  sticky_notes: guide(
    'Choose Add Note to put a new sticky note on the board, then type your reminder.',
    'If you remove the wrong note, choose Undo delete.',
  ),
  trash: guide(
    'Search for a recently closed window, select it and choose Restore.',
    'Sort by Newest first to find a window you just closed. Restore All reopens every window in Trash.',
  ),
  converter: guide(
    'Search by tool name or description, then choose a matching converter.',
    'If there are no matches, choose Show all tools to return to the full list.',
  ),
  'plugin-manager': guide(
    'Browse the local plugin catalog and inspect the sandbox and package size.',
    'Switch Show to Installed only to review what you have already added.',
  ),
  ssh: guide(
    'Review the example in Command preview and read the explanation of each option in Breakdown.',
    'Check the Safety notes before copying the preview. This window does not open a remote session.',
  ),
  http: guide(
    'Choose a request preset to inspect its method and simulated request.',
    'Compare the command preview before and after changing a field. The builder sends no live traffic.',
  ),
  'html-rewriter': guide(
    'Choose a preset to load sample HTML and matching rewrite rules.',
    'Compare Original HTML with Rewritten HTML after changing one rule at a time.',
  ),
  contact: guide(
    'Fill in your name, email and message, then choose Open email app to review the draft.',
    'Attach files in your email app. This window only previews them locally.',
  ),
  weather: guide(
    'Choose a city and use Refresh to update its current conditions and five-day forecast.',
    'Use Up and Down to reorder cities without dragging.',
  ),
  'weather-widget': guide(
    'Enter a city, choose the units and select Update to view the forecast.',
    'Use Refresh to check the same city again. Look below the temperature for wind and humidity.',
  ),
  'serial-terminal': guide(
    'Choose Load sample to preview sensor readings without connecting a device.',
    'Turn off Auto-scroll to inspect earlier lines while output arrives.',
  ),
  'clipboard-manager': guide(
    'Paste text into the editor or choose Read clipboard, then use Copy text.',
    'Recent text belongs to this window. Clear history or close the window to remove it.',
  ),
  'color-picker': guide(
    'Choose a color visually or enter a three- or six-digit hex code and select Apply.',
    'Select a recent color to reuse it, then choose Copy hex or Copy RGB.',
  ),
  password_generator: guide(
    'Choose a length and character types, then select Generate.',
    'Use Manual entry to set an exact length between 4 and 64 characters.',
  ),
  timer_stopwatch: guide(
    'Set minutes and seconds in Timer or choose a quick timer, then start the countdown.',
    'Switch to Stopwatch and use Lap to record intervals without stopping the clock.',
  ),
  qr: guide(
    'Select Generate and enter text in Content to preview a QR code.',
    'Download SVG for scaling or PNG for a fixed-size image. Scan mode leaves decoded links unopened.',
  ),
  'ascii-art': guide(
    'Type in the Text editor and choose a font, or open Image to convert a picture.',
    'Adjust brightness and contrast for image detail. Download Text preserves the characters.',
  ),
  figlet: guide(
    'Enter a message to preview a text banner and try different fonts.',
    'Adjust Width and Layout if the banner wraps, or narrow the font list with Monospace only.',
  ),
  quote: guide(
    'Browse quotes with Previous and Next, or search by author and category.',
    'Choose Copy quote for text or Share as Card for an image.',
  ),
  'project-gallery': guide(
    'Search for a project by name and open its card to read the engineering notes.',
    'Use Back to projects to return to your filtered results.',
  ),
  'input-lab': guide(
    'Type sample text, move the caret and watch the event log update.',
    'Highlight a few letters and compare caret.start with caret.end to see the selection bounds.',
  ),
  'subnet-calculator': guide(
    'Paste an example such as 192.0.2.141/27 to see its network, broadcast and usable range.',
    'Change the CIDR prefix by one and compare the total and usable address counts.',
  ),
  camera: guide(
    'Choose Start Camera, allow access in the browser and use Shoot to capture a photo.',
    'Open Options for the grid or timer. Check Recent shots before choosing Save.',
  ),

  // Security windows use local examples, training reports and sample playback.
  beef: guide(
    'Read the walkthrough beside the sandboxed sample page, then review the simulated execution log.',
    'Use the status and graph to match each recorded action to the example page.',
  ),
  ettercap: guide(
    'Use Next Step in Lab Storyboard to follow the illustrated network example.',
    'Compare the Before and After panels, then use Restart Lab to revisit the first frame.',
  ),
  metasploit: guide(
    'Choose a scenario in Scenario lab and load the training example.',
    'Read the demo guidance and compare the scripted transcript with the sample session list.',
  ),
  wireshark: guide(
    'Choose a packet, expand a protocol and select a field to locate its bytes. File opens another sample or a local Ethernet capture.',
    'Press Ctrl+/ to filter. Try http or frame.len > 100. Clear filters before leaving a shared device.',
  ),
  kismet: guide(
    'Open the offline summary and compare the sample access points by channel.',
    'Filter by device vendor, then use All channels to widen the view.',
  ),
  nikto: guide(
    'Open a finding in the offline report preview to inspect its severity and references.',
    'Compare the findings list with HTML Report Preview before exporting a copy.',
  ),
  autopsy: guide(
    'Name a case and choose Create Case to open the sample artifacts.',
    'Zoom the file event timeline and use its scrub bar to inspect a shorter period.',
  ),
  reaver: guide(
    'Use Next in the offline walkthrough to follow the illustrated handshake lesson.',
    'Compare Risks and Defenses at each stage. Previous takes you back one stage.',
  ),
  nessus: guide(
    'Choose Start offline demo to review the training report.',
    'Filter by severity, then search by plugin name or ID to isolate a finding.',
  ),
  ghidra: guide(
    'Select a function in the offline example to view its code and references.',
    'Use Search symbols to narrow the list and record observations in the function notes.',
  ),
  mimikatz: guide(
    'Select a module to review its simulated output with sensitive values masked.',
    'Leave Show tokens off while presenting the sample. No real credentials are involved.',
  ),
  'mimikatz/offline': guide(
    'Load one of the packaged datasets to explore the sample investigation.',
    'Compare the artifact list with its risk rating and read the safety note for that dataset.',
  ),
  hydra: guide(
    'Read the simulation notice and inspect the training console with its default example.',
    'Use the session report for classroom review. Keep real account information out of the demo.',
  ),
  'nmap-nse': guide(
    'Choose a guided scenario and read the educational walkthrough for the local example.',
    'Compare the example’s findings with the discovery map. The lesson uses simulated data.',
  ),
  radare2: guide(
    'Select a line in the sample disassembly and inspect the selected address in the sidebar.',
    'Bookmark a line or add a note to the current address before switching to the graph.',
  ),
  volatility: guide(
    'Choose Analyze to review the simulated process results.',
    'Select a process to inspect its modules and choose Explain this finding for context.',
  ),
  hashcat: guide(
    'Read Learning notes and explore the sample descriptions in the simulator.',
    'The activity and timing figures are illustrative. They do not measure your computer’s GPU.',
  ),
  'msf-post': guide(
    'Choose a lesson to read its description and inspect the offline playback checklist.',
    'Follow the checklist as the example plays. It records progress automatically.',
  ),
  'evidence-vault': guide(
    'Choose Add Note, enter a title and description, then add tags for retrieval.',
    'Use Filter by tag to narrow the list. Notes and files disappear when this window closes.',
  ),
  dsniff: guide(
    'Review the simulated traffic summary and open a log entry with View details.',
    'Apply a field filter to compare matching sample entries. Remove its filter chip to reset.',
  ),
  john: guide(
    'Open Learning notes and read the guided scenario for a classroom example.',
    'Treat the displayed results as mock data. Keep personal credentials out of the lesson.',
  ),
  openvas: guide(
    'Choose Load demo report to inspect the fixed training findings.',
    'Filter alerts by severity, then open an issue to read its remediation notes.',
  ),
  'recon-ng': guide(
    'Open Reports to inspect the offline workspace and its sample data.',
    'Use the graph to compare relationships, then export a CSV or JSON copy of the report.',
  ),
  'security-tools': guide(
    'Choose Enter Lab to explore sample alerts, logs and reports.',
    'Use Search all tools to compare matching entries across the bundled examples.',
  ),

  // Game guides describe the objective and one useful control or setting.
  phaser_matter: guide(
    'Move with Left and Right and use Jump to explore the physics playfield.',
    'Adjust Jump Buffer to change how early the game accepts a jump before landing.',
  ),
  '2048': guide(
    'Move all tiles in one direction. Equal numbers merge when they meet.',
    'Keep a large tile near one corner. Use Undo last move to try a different direction.',
  ),
  asteroids: guide(
    'Turn the ship, use short bursts of thrust and fire at approaching rocks.',
    'Hold Fire for a continuous volley. Save Warp for a crowded escape.',
  ),
  battleship: guide(
    'Arrange ships on the deployment grid or choose Randomize Fleet, then Begin Battle.',
    'Tap a ship and then its new position to move it without dragging.',
  ),
  blackjack: guide(
    'Choose a chip and deal a hand. Draw another card or stand to stay at or below 21.',
    'Open Table rules and enable Show hints to see suggestions during a hand.',
  ),
  breakout: guide(
    'Drag the paddle to line up a shot, then tap to launch the ball into the bricks.',
    'Try a slower ball speed while learning how the paddle angle changes a bounce.',
  ),
  'car-racer': guide(
    'Choose a ride, press Start and tap either side of the road to steer.',
    'Use the up arrow to boost on a clear stretch. Steer with the left and right arrows.',
  ),
  'lane-runner': guide(
    'Swipe sideways or use the left and right arrows to change lanes and dodge obstacles.',
    'Switch Controls to Touch Buttons if you prefer tapping to swiping.',
  ),
  checkers: guide(
    'Choose a piece and a legal destination. Jump over an opposing piece to capture it.',
    'If a move is unavailable, check Require capture and the count of available captures.',
  ),
  chess: guide(
    'Choose a mode, select a piece and pick its destination on the board.',
    'Use Undo to revisit a position. When a pawn reaches the far rank, select its promotion piece.',
  ),
  'connect-four': guide(
    'Choose a column to drop a disc. Connect four horizontally, vertically or diagonally.',
    'Enable Assists to see column hints or select Best of 3 for a longer match.',
  ),
  frogger: guide(
    'Swipe to hop across traffic, then ride the moving logs across the water.',
    'Turn on Hitboxes in Accessibility to see how much room each crossing gives you.',
  ),
  hangman: guide(
    'Choose a category and difficulty, start a new game and guess letters to reveal the word.',
    'Use a hint if you get stuck. Daily gives everyone the same puzzle for the UTC day.',
  ),
  memory: guide(
    'Turn over two cards at a time and remember their positions to uncover matching pairs.',
    'Try the Pattern deck for distinct shapes or reduce motion in the Motion menu.',
  ),
  minesweeper: guide(
    'Reveal a square and use its number to count mines in the surrounding eight squares.',
    'Switch on Flag mode to mark a suspected mine on a touchscreen, then switch back to reveal.',
  ),
  pacman: guide(
    'Swipe or use the arrow keys to turn at junctions and collect dots while avoiding ghosts.',
    'Choose Classic only for a familiar layout or use Search levels to find another maze.',
  ),
  platformer: guide(
    'Move across the level, use Jump to clear gaps and collect coins along the way.',
    'Compare the completed run with your personal best, then choose Replay Level to try again.',
  ),
  pong: guide(
    'Move the paddle up and down to return the ball. Choose Practice to work on rallies.',
    'Adjust the speed multiplier to slow the ball while you learn the timing.',
  ),
  reversi: guide(
    'Place a disc so an unbroken line of opposing discs lies between two of yours.',
    'Aim for corners. Check Mobility as well as your score to keep legal moves available.',
  ),
  simon: guide(
    'Press Start, watch the flashing sequence and repeat it in the same order.',
    'Choose Relaxed timing or Stripes before the next round to make the pattern easier to follow.',
  ),
  snake: guide(
    'Swipe or use arrow keys to steer toward food without running into your growing tail.',
    'Lower Base speed for more reaction time or turn on the Touch D-pad.',
  ),
  sokoban: guide(
    'Use the arrows to push crates onto the gold docks. You can push, but cannot pull.',
    'Avoid pushing a crate into a corner without a dock. Use Hint to plan the next move.',
  ),
  solitaire: guide(
    'Choose Klondike, Spider or FreeCell and start a New Deal.',
    'Use Hint to highlight a playable move or Undo to try another route.',
  ),
  tictactoe: guide(
    'Choose X or O and take turns marking empty squares to complete a line.',
    'Try the 4×4 board for a larger game or adjust AI Level for your next round.',
  ),
  tetris: guide(
    'Focus the board, move and rotate falling pieces, and fill an entire row to clear it.',
    'Hold saves a piece for later. Use Hard drop when the current piece is lined up.',
  ),
  'tower-defense': guide(
    'Place a tower on grass near the path and choose Start Waves.',
    'Select a tower to check its range, change its targeting or upgrade it.',
  ),
  'word-search': guide(
    'Drag a straight line from the first letter of a listed word to the last.',
    'Use Hint for a clue. Check Allow Diagonals before looking for angled words.',
  ),
  wordle: guide(
    'Enter a word and submit it. Use the tile feedback to refine the next guess.',
    'Open Help for the feedback legend or turn on Color Blind for an alternate palette.',
  ),
  nonogram: guide(
    'Use the row and column clues to fill consecutive runs of squares, leaving gaps between runs.',
    'Move with the arrows, press Space to paint and X to mark a known empty square.',
  ),
  'space-invaders': guide(
    'Move sideways and fire at the descending formation while dodging incoming shots.',
    'Enable Touch controls for on-screen input or turn off Screen shake for a steadier view.',
  ),
  sudoku: guide(
    'Choose a difficulty and fill each row, column and box with the digits 1 through 9.',
    'Turn on Pencil Mode for candidates. Use Hint for a logical next step.',
  ),
  'flappy-bird': guide(
    'Tap the playfield to flap through the gaps. Use short taps to control your height.',
    'Try Practice mode for wider gaps and more forgiving collisions.',
  ),
  'candy-crush': guide(
    'Swap neighboring gems to form a line of at least three of the same kind.',
    'Use Hint to find a move and watch Move Usage while working toward the score target.',
  ),
  gomoku: guide(
    'Choose a side and place stones on intersections to form an unbroken line of five.',
    'Watch both ends of each line. Change Mode to play locally or against the computer.',
  ),
  pinball: guide(
    'Tap Launch or the table to send the ball into play, then use the flippers to keep it moving.',
    'Hold and release Launch to charge the plunger. Check Table objectives for the next target.',
  ),
}));

const labTips: Record<DesktopLab['id'], string> = {
  'exposure-review': 'Compare the approved fields with the exported file. Accept a match or flag extra information.',
  'lab-planner': 'Choose Laptop, then reduce Memory per VM and see which resource limits the machine count.',
  'inbox-triage': 'Select a message, compare its sender details with the authentication results and review your decision.',
  'process-review': 'Select a job and compare its schedule with the change record before choosing Accept or Flag.',
  'startup-audit': 'Match each startup item to the inventory. Flag discrepancies and read the follow-up note.',
  'access-review': 'Compare the proposed role with the stated task, then check the explanation of your decision.',
  'log-coverage': 'Select a source to inspect its event counts. Adjust Review below to see which gaps need attention.',
  'mfa-coverage': 'Select a team to see enrollment counts. Raise the minimum and watch the review list change.',
  'inventory-diff': 'Paste one asset per line. Swap the lists to reverse the comparison or toggle Ignore case.',
  'zone-review': 'Toggle a permission and inspect the changes. Choose Use approved permissions to reset the proposal.',
  'retention-planner': 'Choose Pilot, then change the number of copies and compare the estimate with available capacity.',
  'traffic-baseline': 'Choose an hour and read the context for its activity. Adjust Review above to test another threshold.',
  'transfer-watch': 'Select a team to compare its volume with the daily limit. Use arrow keys to move between teams.',
  'restore-planner': 'Choose Archive and vary the restore rate. The estimated recovery time includes verification.',
  'evidence-log': 'Select a handoff, check the recorded custody details and flag any gap for follow-up.',
  'service-budget': 'Try Monthly and change the planned outage. The remaining time already accounts for earlier downtime.',
};

for (const lab of desktopLabs) guides.set(lab.id, guide(lab.description, labTips[lab.id]));
for (const tool of toolkit) guides.set(tool.id, guide(tool.description, tool.tip));

const folderGuide = guide(
  'Select a shortcut to open its app. For an empty folder, drag in an app from the desktop.',
  'Search within the folder to find a shortcut by name.',
);

export function getAppGuide(id: string): AppGuide | undefined {
  if (id.startsWith('new-folder-') || id.startsWith('desktop-folder-')) {
    return guides.get(id) ?? folderGuide;
  }
  return guides.get(id);
}
