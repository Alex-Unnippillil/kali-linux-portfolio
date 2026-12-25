# Dependency security verification

Run `yarn test:dependency-security` and `yarn audit:security` after an immutable
install. CI runs both commands and uploads the raw registry output and decision
in the `dependency-audit` artifact. The threshold remains **high and critical**.
Network failures, malformed responses, changed mitigation evidence, or other
high/critical findings fail the gate.

## Release dependency review

The [Actions run on 48b20e8](https://github.com/Alex-Unnippillil/kali-linux-portfolio/actions/runs/51847078332) blocked 42 high or critical registry findings across 12 package names. The table compares the lockfiles, including transitive dependencies. Each row counts registry findings for that package. A finding alone does not establish reachability in the application.

| Package | Earlier resolution | Updated resolution | Findings before |
| --- | --- | --- | ---: |
| axios | 1.20.0 | 1.23.0 | 1 |
| cross-spawn | 7.0.6 | 7.1.2 | 3 |
| decode-uri-component | 0.2.2 | 0.5.1 | 1 |
| dompurify | 3.4.15 | 3.5.2 | 1 |
| follow-redirects | 1.16.0 | 1.16.3 | 3 |
| joi | 18.2.9 | 18.3.2 | 1 |
| next | 15.5.25 | 15.5.31 | 2 |
| parse5 | 7.3.0 | 8.1.1 | 1 |
| tar | 7.5.22 | 8.2.1 | 22 |
| undici | 7.29.1 | 7.30.5, 8.14.1 | 4 |
| ws | 7.5.13, 8.21.3 | 7.5.16, 8.23.4 | 2 |
| zod | 3.25.76 | 4.6.7 | 1 |

On Node 24.18.0, the updated lockfile passed immutable installation, deduplication and all 20 dependency tests. The high and critical audit returned zero blocked findings and zero mitigations. No threshold, exception or advisory identifier was changed. Repeat the checks against the registry for each release.

The [Next.js image optimizer](https://github.com/advisories/GHSA-2464-fhr4-w9xw) and [server actions](https://github.com/advisories/GHSA-p3m5-59mp-jv5r) advisories both list a patched 15.5 release. Next, its ESLint configuration and the bundle analyzer stay together on 15.5.31. Updating Puppeteer brings in a compatible browser protocol client for [Zod 4](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Updating node-gyp moves its archive handling to tar 8.

Three compatibility changes preserve existing consumers and browser policy.

- The browser schemas import Zod through `lib/schema.js`, which sets `jitless` before any object schema is constructed. The default compiler probes dynamic JavaScript generation even if it subsequently falls back. Contact and Input Lab browser checks type into a local field and require zero blocked evaluation events. Both the compiler probe and the resulting policy violation must stay absent under the production policy. No policy directive changed.
- The query-string 5 consumer expects a CommonJS function. Its Yarn patch selects the default export of [decode-uri-component 0.5.1](https://github.com/advisories/GHSA-qr28-fpjm-wq7f). Remove the patch and decoder resolution when the xhr-request dependency chain accepts that module format. The Node test loads the consumer's own copy and round-trips spaces, Unicode and reserved characters.
- The jsdom runtime and typings resolve [parse5 8.1.1](https://github.com/advisories/GHSA-wp8c-jm64-5g84). The calculator parser tests reuse the suite's jsdom window and storage. The Node regression checks both full-document and fragment parsing through the test environment. Drop these two resolutions when the direct consumers support a patched range.

Yarn patch files use LF on every platform. This preserves the reviewed braces bytes on Windows. Only the relative paths printed by the verifier use forward slashes. Source hashes, real-path checks and the installed-copy comparison are unchanged.

## Earlier dependency updates

The 2026-10-18 update resolves the audited tree to:

- `figlet` 1.12.0, after its 1.11.3 security fix and 1.11.4 ESM correction.
- `sharp` 0.35.5, including prebuilt librsvg 2.63.2.
- `source-map-js` 1.2.2.
- `http-cache-semantics` 4.3.0, outside the advisory's `<=4.2.0` affected range.
  The maintainer disputes this advisory; 4.3.0 is not identified as a patched
  release in its advisory metadata. This dependency is used by `node-gyp` through
  `make-fetch-happen`, not as this application's shared HTTP cache.

References: [figlet advisory](https://github.com/advisories/GHSA-62ch-8vmq-8xm7),
[sharp advisory](https://github.com/advisories/GHSA-wq5f-xc86-pv6w),
[source-map-js advisory](https://github.com/advisories/GHSA-68fv-2mgg-jv7q),
[http-cache-semantics advisory](https://github.com/advisories/GHSA-ch52-4w7c-c8xp),
and [the maintainer's response](https://github.com/kornelski/http-cache-semantics/issues/56).

## Temporary braces 3.0.3 backport

There is no published fixed `braces` release for
[GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm)
as of 2026-10-18. The package retains its real version, 3.0.3. Its registry
advisory remains open and is **not** reported as a clean npm audit.

The checked-in Yarn patch adapts the depth-guard approach in
[upstream PR #87](https://github.com/micromatch/braces/pull/87), with additional
parent-chain, queue-array, and malformed leaf-value checks. It is a local,
reviewed mitigation, not an upstream release or maintainer-approved fix.
The existing MIT license remains in the installed package.

The patch caps combined brace/parenthesis nesting and recursive AST/array
processing at 100, detects expansion parent cycles, and rejects non-string
leaf values before compile/stringify coercion. Both installed consumers,
`micromatch` and `chokidar`, must resolve the verified copy.

This deliberately rejects extremely nested patterns with controlled
`SyntaxError`/`RangeError`, and malformed leaf values with `TypeError`.
Callers must handle validation errors. It does not promise protection from
Cartesian expansion, generated regular-expression backtracking, huge flat
inputs, arbitrary getters/proxies, or all malformed JavaScript objects.
Normal patterns, ranges, escaping, and micromatch integration are covered by
regressions. Initial validation also compared 1,083 results/errors against the
unmodified package and confirmed the original stack-exhaustion negative control.
CI runs the bounded-depth and integration groups in isolated, time-limited Node
processes with a reduced stack.

### Exact, fail-closed audit treatment

Yarn 4.9.2 omits `patch:` locators from the npm audit inventory. The gate therefore
also submits **every npm source behind a locked patch**, including Yarn's built-in
compatibility patches, to the official npm bulk-advisory endpoint. Unknown patch
source formats fail rather than silently disappear from the inventory.

Only this exact braces advisory can produce `PASS_WITH_VERIFIED_BACKPORT`:

- npm advisory ID `1240992`, exact GHSA URL and issue title
- source version `3.0.3`, severity `high`, affected range `<=3.0.3`
- exact reviewed patch artifact, locator, package identity and source-file hashes
- both manifest overrides and all locked descriptors still protected
- every installed braces copy matches Yarn's install-state inventory
- every installed consumer resolves a verified copy
- focused regression tests pass

Any other high/critical advisory blocks, including a new advisory for braces or
another Yarn-patched package. Package/advisory exclusions are rejected. Raw Yarn
and supplemental npm responses remain visible in `dependency-audit.log`; the
summary explicitly names the remaining registry advisory. Unit tests exercise
changed advisory identity, missing/altered code, unexpected copies, changed
resolutions, new findings, malformed responses, and audit failures.

### Removal

When an official fixed release is available, review and update the consumers,
remove both resolutions and the patch, and replace the temporary verifier/gate
with an audit that still covers all installed packages. Run the regression,
application, build, and audit checks before removing the exception. Do not update
hashes or broaden the advisory match merely to make a failing check pass.
