---
id: "development"
title: "Build and test a project change"
type: "how-to"
summary: "Choose the checks for a QRGS change and distinguish local mock tests, browser fixtures, and live provider tests."
audience: ["contributors", "maintainers"]
status: "verified"
sources: ["package.json", "package-lock.json", "tsconfig.json", "scripts/smoke-test.mjs", "scripts/web-fixture-test.mjs", "scripts/web-session-test.mjs", "scripts/gemini-fixture-test.mjs", "scripts/fixture/chatgpt-fixture.mjs", "scripts/fixture/preload.mjs", "scripts/fixture/gemini.mjs", "scripts/live-web-test.mjs", "src/index.ts"]
related: ["local-walkthrough", "architecture", "mcp-tools", "configuration", "docs-maintenance"]
---

# Build and test a project change

Use this guide after changing QRGS code or while checking a contribution. Run commands from the repository root. The project declares Node.js 20 or newer and uses the dependency versions resolved in `package-lock.json`.

## Install and compile

For a fresh checkout:

```sh
npm ci --ignore-scripts
npm run typecheck
npm run build
```

`typecheck` runs TypeScript with `--noEmit`. `build` compiles `src/**/*.ts` into `dist/` and emits JavaScript, declarations, and source maps. The explicit build is sufficient after the installation above.

`npm run start` runs `node dist/index.js`. It starts the stdio MCP server and waits for protocol messages; it does not provide an interactive image prompt. Use an MCP client to call its tools.

## Run the checks available without Chrome

After building, run:

```sh
node scripts/smoke-test.mjs
```

The smoke suite connects to the actual server over MCP stdio. Its image endpoint is a local HTTP mock, and its images, reference file, and metadata live in a temporary directory. It supplies empty or dummy keys and does not require a provider account.

The suite covers tool discovery, readiness, schema rejection, file saving, output-folder uniqueness, API request fields, editing with references, inline versus metadata-only results, unavailable backends, ignored conversation settings, API error behavior, timeouts, cancellation, progress notifications, generation history, and configuration warnings.

Let it finish rather than treating the deliberate timeout check as a hung test. Require every check to pass and the process to exit with status zero. Test results are printed at the end.

Run tests in a terminal without unrelated QRGS settings or Node preload hooks. The smoke clients inherit the test process environment before applying their test overrides. In particular, a custom model or eager browser startup setting can change an expected default. Do not use a production service process as the test runner.

## Run browser fixtures when Chrome is available

The complete offline test command is:

```sh
npm test
```

It builds first, then runs the following suites in order:

| Suite | What it checks | Additional requirement |
| --- | --- | --- |
| `scripts/smoke-test.mjs` | MCP contract and local mock API behavior | Loopback networking and temporary file access |
| `scripts/web-fixture-test.mjs` | ChatGPT page readiness, response selection, uploads, collection, cancellation, and deadlines | Google Chrome |
| `scripts/web-session-test.mjs` | ChatGPT session lifecycle, queues, idle close, multiple clients, handoff, and visibility | Google Chrome |
| `scripts/gemini-fixture-test.mjs` | Gemini generation, collection, reference use, shared workers, and conversation conflicts | Google Chrome |

The browser suites use test profiles and local fixtures. The ChatGPT fixtures route the browser's ChatGPT requests to test pages. The Gemini fixture injects a test browser environment. A passing fixture run checks the assumptions represented by those fixtures; it does not establish that a live website still matches them.

For a focused rerun after building, invoke the relevant script directly:

```sh
node scripts/web-fixture-test.mjs
node scripts/web-session-test.mjs
node scripts/gemini-fixture-test.mjs
```

These scripts use the Chrome channel. A shell wrapper named `chromium` is insufficient when its browser binary is missing. The application's `CHROME_PATH` setting does not replace the explicit Chrome-channel launch in every fixture script.

## Select live checks deliberately

The package also provides:

```sh
npm run test:live
```

This command builds the server, then uses a signed-in ChatGPT profile to send four real image prompts. It creates conversations and output files and consumes the signed-in account's service usage. Close other QRGS sessions using that profile before running it. Its checks also cover collection, history, and idle browser closure.

Run it when live ChatGPT behavior is the intended subject of the check and the account owner has authorized those actions. A successful mock or fixture test does not imply a successful live run. This script is not a live Gemini or live OpenAI API test.

## Review the documentation impact

For a public behavior change, check the relevant input schema, default, returned field, error, or lifecycle description in the docs. Update canonical Markdown and rebuild the exports and site using [Maintain the documentation](docs-maintenance.md).

Use the [tool reference](../reference/mcp-tools.md) for the public MCP surface and the [configuration reference](../reference/configuration.md) for environment-driven behavior. The [architecture explanation](../explanation/architecture.md) identifies the source modules responsible for each layer.

## Verification recorded for these docs

Checks ran on Linux with Node.js 24.24.0 and npm 11.21.3:

| Check | Observed result |
| --- | --- |
| `npm ci --ignore-scripts` | Passed |
| `npm run typecheck` | Passed |
| `npm run build` | Passed |
| Exact client example in the [local tutorial](../tutorials/local-walkthrough.md) | Passed: five tools, API unavailable without a key, expected tool error, empty history |
| `node scripts/smoke-test.mjs` | 26 of 30 checks passed; four worker-related checks failed because of a local socket restriction |

The four failed smoke checks cover automatic-backend status, browser visibility without an open browser, automatic-backend model configuration, and web-setting warnings. Their underlying MCP error was `connect EPERM` on the ChatGPT worker's Unix-domain socket. The execution environment refused that local connection before browser startup; the error does not establish a live-provider failure. Local mock API generation, editing, persistence, timeouts, cancellation, and progress checks passed. The complete smoke suite did not pass.

The three browser fixture suites and `npm test` as a whole were not run because no usable Chrome binary was available. No live provider calls were made. The Node.js 20 minimum and Windows/macOS workflows were not separately exercised during this documentation pass.
