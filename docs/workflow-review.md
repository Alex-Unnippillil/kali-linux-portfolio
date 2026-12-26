# Desktop workflow review

[Open the packet viewer](https://unnippillil.com/?app=wireshark) · [Check a specific roadmap entry](workflow-checks.csv) · [Before](kali-desktop-review/wireshark-before.png) · [After](kali-desktop-review/wireshark-after.png) · [Phone](kali-desktop-review/wireshark-phone.png)

## Follow a request through the packet viewer

1. Open Wireshark. The 48-frame example starts with a request selected. The packet list, protocol fields and bytes share the same selection.
2. Enter `tcp.port == 80 && frame.len > 80`. Eight rows remain. Select a request and expand Transmission Control Protocol. Choose the acknowledgment number. Four bytes highlight in both hex and text.
3. Select a byte in a different field. The protocol pane identifies that field. Export the displayed rows to CSV, or use File to save the entire original capture.
4. Try `udp.port == 9999` and clear all filters. Switch to the DNS sample. Open Statistics to narrow the view by host, or replay the filtered list from Capture.

The viewer works on fictional examples and locally opened files. It accepts Ethernet PCAP and PCAPNG enhanced packet blocks up to 16 MiB and 20,000 packets. The detailed decoding focuses on IPv4 and common TCP, UDP, HTTP and DNS fields. Filtering supports the expressions listed in the interface. The viewer does not capture live traffic, decrypt sessions, or cover the full native protocol library. Captures and CSV exports can contain private data. Use the included [examples](../public/samples/wireshark/) for training.

## Reading the checks

The CSV maps 138 launcher entries to concrete actions and their test files. The ten desktop recommendations are tracked separately in the same file. A workflow check covers the stated behavior only. Tests use a mixture of browser sessions, component interactions and engine tests. Hardware, permission failures, external players and concurrent writes use controlled fixtures where indicated. Security exercises use bundled examples or local file analysis and do not contact targets. No feature flags changed.

Use `yarn test` for the component and logic checks. For browser checks, run `yarn build` then `yarn playwright test -c playwright.portfolio.config.ts`. Set `BASE_URL` to test an existing production preview or a local server serving the output of `yarn export`. Use a fresh browser profile. Run the full test suite locally, since some scenarios change browser storage or simulate a lost network connection.

## Remaining verification

- Walk through the launcher, task preview, workspace switch and calendar with NVDA and VoiceOver. Automated keyboard and accessibility checks cannot confirm spoken output.
- Continue testing device-specific permission recovery and low-storage behavior. The editor retry check simulates a failed bundle and verifies the recovered draft and cursor. Retain the pinned browser runner until a separate upgrade trial passes.
- Retest custom captures for any new link layer, protocol or filter before adding it to the viewer’s supported list.

The interface follows the supplied reference and the [Wireshark main window guide](https://www.wireshark.org/docs/wsug_html_chunked/ChUseMainWindowSection.html). The [PCAPNG format description](https://www.ietf.org/archive/id/draft-tuexen-opsawg-pcapng-05.html) describes the file blocks used for the reader.
