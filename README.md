# Qi Remote Gen Studio (QRGS)

[![Latest release](https://img.shields.io/github/v/release/forsonny/Qi-Remote-Gen-Studio)](https://github.com/forsonny/Qi-Remote-Gen-Studio/releases/latest)
[![GitHub Packages](https://img.shields.io/badge/GitHub_Packages-%40forsonny%2Fqrgs-24292f)](https://github.com/forsonny/Qi-Remote-Gen-Studio/packages)
[![Node.js 20 or newer](https://img.shields.io/badge/Node.js-20%2B-417e38)](https://nodejs.org/en/download)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

![Qi Remote Gen Studio (QRGS)](./assets/qrgs.svg)

Generate and edit images from an MCP client using the OpenAI API, ChatGPT web, or Gemini Images. QRGS saves the files locally and returns their paths and metadata.

## Documentation

Start with the [project documentation](docs/index.md) for a local tutorial, task guides, complete tool and configuration references, and an explanation of the backend architecture.

The `docs/` folder includes Markdown sources, equivalent JSON/YAML indexes and full-content exports, and a generated HTML site. Open `docs/site/index.html` locally to browse the site. See [documentation maintenance](docs/how-to/docs-maintenance.md) for rebuild commands and review status.

## Quick Start

Use Node.js 20 or newer. Download the `qrgs-*.tgz` file from the [latest release](https://github.com/forsonny/Qi-Remote-Gen-Studio/releases/latest). From the download directory, run `npm install -g ./qrgs-1.0.4.tgz` with the filename you downloaded. Set your MCP client's command to `qrgs` with no arguments.

For a source installation, clone the repository and build the server.

```sh
git clone https://github.com/forsonny/Qi-Remote-Gen-Studio.git qrgs
cd qrgs
npm ci
npm run build
```

Replace `/path/to/qrgs` with the absolute path to your checkout and add this entry to your MCP client. On Windows, a valid JSON path is `C:/path/to/qrgs/dist/index.js`. Restart the client after changing its configuration.

```json
{
  "mcpServers": {
    "qrgs": {
      "command": "node",
      "args": ["/path/to/qrgs/dist/index.js"],
      "env": {
        "QRGS_BACKEND": "chatgpt-web"
      }
    }
  }
}
```

That is enough for the ChatGPT website mode. The first `generate_image` call opens ChatGPT so you can sign in or complete verification (or import your Chrome sign-in, see below). After that, the local profile is reused across restarts.

For direct API generation, set `OPENAI_API_KEY` and change `QRGS_BACKEND` to `api`.

The default backend is `api`. QRGS reads `QRGS_BACKEND`, `QRGS_MODEL`, and `QRGS_OUTPUT_DIR`. When a setting is absent, its `GPT_IMAGE_BACKEND`, `GPT_IMAGE_MODEL`, or `GPT_IMAGE_OUTPUT_DIR` counterpart applies.

## Client Setup

The package and executable are both named `qrgs`. If you install the built checkout with `npm install -g .`, you can use `qrgs` as the MCP command with no arguments.

ChatGPT website generations can take several minutes, so raise the tool timeout where the client has one (Codex and Grok default to 60 seconds).

**Claude Code**

```sh
claude mcp add -s user qrgs -e QRGS_BACKEND=chatgpt-web -- node /path/to/qrgs/dist/index.js
```

**Codex**

```sh
codex mcp add qrgs --env QRGS_BACKEND=chatgpt-web -- node /path/to/qrgs/dist/index.js
```

Then add `tool_timeout_sec = 600` under `[mcp_servers.qrgs]` in `~/.codex/config.toml`.

**Antigravity CLI (`agy`)**

```sh
agy mcp add --env QRGS_BACKEND=chatgpt-web qrgs node /path/to/qrgs/dist/index.js
```

**Grok CLI**

```sh
grok mcp add -s user -e QRGS_BACKEND=chatgpt-web qrgs -- node /path/to/qrgs/dist/index.js
```

Then add `tool_timeout_sec = 600` under `[mcp_servers.qrgs]` in `~/.grok/config.toml`. `grok mcp doctor` checks the handshake.

MCP clients using the same dedicated ChatGPT profile can generate images simultaneously. A local worker runs overlapping calls in separate tabs. Each client keeps its own output settings, queue and last conversation. Use separate chats for parallel work. A second client targeting an already reserved conversation URL receives a busy error. The browser starts on the first `chatgpt-web` call and closes after `CHATGPT_WEB_IDLE_CLOSE_SECONDS` (default 600) without a call. When a client needs exclusive access to a profile held by another session, it requests a handoff. The owner acknowledges the request and releases the profile once all active tabs finish. A session waiting only for sign-in can release the profile immediately. If nothing acknowledges the request within 10 seconds, the profile is held by some other program and the call fails with a message saying so. `browser_visibility` with `start_browser` waits up to 30 seconds for a hand-off.

### Reuse Your Chrome Sign-In

Instead of signing in inside the MCP browser window, copy the ChatGPT sign-in from your everyday Chrome:

1. Sign in at [chatgpt.com](https://chatgpt.com/) in your normal Chrome (version 144 or newer).
2. Open `chrome://inspect/#remote-debugging` there and turn on "Allow remote debugging for this browser instance".
3. Run `node /path/to/qrgs/dist/index.js import-chrome-cookies` (Node.js 22 or newer) and accept Chrome's prompt. If a QRGS session holds the MCP profile, the command asks it to hand the profile over and waits up to 60 seconds. It reports whether the imported session is signed in.

The command copies only `chatgpt.com` and `openai.com` cookies into the MCP profile (`CHATGPT_WEB_PROFILE_DIR`). Set `CHROME_USER_DATA_DIR` to read from a Chrome install outside the default location. This is a one-time step: the cookies are saved in the MCP profile, every browser the MCP starts reuses them, and ChatGPT renews the session while it is used. Run the command again only if `backend_status` stops reporting a ready, signed-in session. You can turn remote debugging off again afterwards.

## Pick A Mode

| Mode | What you need | Best when | Notes |
| --- | --- | --- | --- |
| `chatgpt-web` | A ChatGPT account and sign-in at `chatgpt.com` | You want a simple setup without a ChatGPT API key | Good beginner default |
| `gemini-web` | Google Chrome signed in to Gemini in the dedicated profile | Gemini Images generation and editing | Headless with automatic downloads |
| `api` | `OPENAI_API_KEY` | You want the direct API path | Uses `gpt-image-2` |
| `auto` | Preferably an API key; otherwise a usable ChatGPT website session | You want API first with fallback behavior | Tries API first, then falls back only when the API backend is unavailable |

## MCP tools

- `generate_image(prompt, backend?, n?, size?, quality?, output_format?, reference_images?, conversation_mode?, conversation_url?, return_images?, timeout_seconds?)`
- `backend_status(backend?)`
- `browser_visibility(action?, start_browser?)`
- `list_generations(limit?)`
- `collect_images(conversation_url, n?, return_images?, timeout_seconds?)`

Backend values are `api`, `chatgpt-web`, `gemini-web`, or `auto`.

- `reference_images`: absolute paths of local PNG, JPEG, or WebP files (up to 10, 50 MiB each). The API backend sends them to the image edit endpoint; the website backends upload them to the chat.
- To continue a conversation, pass the returned `conversation_url` to the matching backend. ChatGPT uses `https://chatgpt.com/c/...` and Gemini uses `https://gemini.google.com/app/...`. An empty URL counts as omitted.
- With no URL, `conversation_mode="continue"` uses the current or last conversation for that web backend in this client. If none is available, QRGS starts a new chat and returns a warning. The API ignores conversation settings and reports a warning.
- `return_images`: `inline` (default) returns the image data as MCP image content; `none` returns only paths and metadata.
- `timeout_seconds`: the overall limit, including browser start and sign-in waits. Cancelling the call from the client stops the work.
- `n` is the number of images on the API backend and the maximum number saved on each website backend. `size`, `quality`, and `output_format` apply to the API backend; the website backends list them in `warnings` when ignored.
- `list_generations` returns earlier outputs (newest first) with prompt, backend, image paths, and `conversation_url`.
- `collect_images` selects the website from the conversation URL and saves images without sending a prompt. ChatGPT can return an earlier image with a warning if the latest reply has none. Gemini requires an image in the latest reply. If a generation times out, use the conversation URL when available.

During `generate_image` and `collect_images` calls the server sends MCP progress notifications every 5 seconds when the client requests progress.

## Technical Reference

The section below is the implementation-oriented view.

### Figure 1. System Model

```mermaid
flowchart LR
    A["MCP client"] --> B["QRGS<br/>stdio server"]
    B --> C["Input validation<br/>Zod schemas"]
    C --> D{"Backend selection"}
    D --> E["OpenAI API mode"]
    D --> F["ChatGPT website mode"]
    E --> G["Saved image files<br/>metadata.json"]
    F --> G
    D --> H["Gemini website mode"]
    H --> G
```

### Abstract

`qrgs` is a small TypeScript MCP server that exposes image generation through a narrow tool contract. The server validates MCP tool input, resolves the requested backend, persists generated artifacts to disk, and returns structured metadata plus image content to the caller.

### Method

The implementation follows a five-stage pipeline:

1. parse and validate MCP tool input
2. resolve the backend from `api`, `chatgpt-web`, `gemini-web`, or `auto`
3. execute the selected image-generation path
4. write generated images and `metadata.json` to a prompt-derived output directory
5. return `output_dir`, `image_path`, `images`, and backend metadata

The `auto` mode attempts the API backend first and falls back to `chatgpt-web` only when the API backend is unavailable.

### Artifact Model

Each generation creates one output directory. Images are written as numbered files such as `image-01.png`, and metadata is written beside them.

Default output roots for new installations:

```text
Windows: %LOCALAPPDATA%\qrgs\output\images
macOS:   ~/Library/Application Support/qrgs/output/images
Linux:   ${XDG_DATA_HOME:-~/.local/share}/qrgs/output/images
```

If the app data directory contains `gpt-image-2-mcp` and no `qrgs` folder, QRGS uses the existing profiles and `gpt-image-2-mcp/output/chatgpt-images`. Check `backend_status` for the effective paths before starting Chrome.

Operational notes:

- `backend_status` returns the effective `output_root`
- `generate_image` returns `output_dir`, `image_path`, and the full `images` array
- image filenames are numbered within one output directory: `image-01`, `image-02`, and so on
- output directory names are `<timestamp>-<prompt slug>`, with `-2`, `-3`, ... added when that name already exists
- metadata is written as JSON alongside the image files, including the request parameters (API) or the conversation URL (website backends)
- `QRGS_OUTPUT_DIR` replaces the default output root

### ChatGPT Website Mode

Run the server in ChatGPT website mode:

```powershell
$env:QRGS_BACKEND = "chatgpt-web"
node dist/index.js
```

The first `generate_image` call (or `browser_visibility` with `start_browser`) opens ChatGPT in Chrome or Edge. If the profile is not signed in, the window stays visible so you can sign in or complete verification; the call waits up to its `timeout_seconds`. The session counts as ready only when `chatgpt.com/api/auth/session` reports a signed-in user. If ChatGPT shows a verification check during a generation, the window is shown again. No ChatGPT API key is required for this mode.

The local ChatGPT sign-in profile is stored under the same per-user app data directory by default. Override it with:

```powershell
$env:CHATGPT_WEB_PROFILE_DIR = "C:\path\to\profile"
```

Optional settings:

```powershell
$env:CHATGPT_WEB_LOGIN_TIMEOUT_SECONDS = "900"
$env:CHATGPT_HIDE_WINDOW = "0"
$env:CHATGPT_WEB_IDLE_CLOSE_SECONDS = "600"
$env:CHATGPT_WEB_EAGER_START = "1"
$env:CHROME_PATH = "C:\path\to\chrome.exe"
```

- `CHATGPT_HIDE_WINDOW` defaults to enabled. The ChatGPT window stays visible for sign-in or verification, then hides once a signed-in page is ready. Use `0` to keep it visible. `browser_visibility` `show` or `hide` applies until the browser closes; the next browser start uses this setting again.
- `CHATGPT_WEB_LOGIN_TIMEOUT_SECONDS` limits how long a started browser waits for sign-in (default 900). A `generate_image` call itself stops waiting at its own `timeout_seconds`; `browser_visibility` with `start_browser` returns once the window is open.
- `CHATGPT_WEB_IDLE_CLOSE_SECONDS` closes the browser after that many seconds without a call (default 600, `0` keeps it open, at most 2147483).
- `CHATGPT_WEB_EAGER_START=1` starts the browser when the server starts instead of on the first call.
- `CHROME_PATH` points at the browser executable when Chrome is not found through its standard install.

The ChatGPT website backend returns one image per call, typically in 20 seconds to a few minutes. A reply without an image (for example a refusal, a usage-limit message, or a clarifying question) ends the call with ChatGPT's reply text instead of waiting for the timeout. New conversations appear in the signed-in account's chat history. Follow-up prompts use the selected conversation. Output folders are created only for saved images; when a call reaches its timeout, a folder with a `diagnostic-timeout.png` screenshot is created instead. Calls in one server session run one at a time, and time spent waiting for an earlier call counts against `timeout_seconds`.

### Gemini Images

Select `backend: "gemini-web"` in a generation call or set `QRGS_BACKEND=gemini-web`. The `auto` mode excludes Gemini.

Call `backend_status` with `{"backend":"gemini-web"}` and copy `statuses[0].details.profile_dir`. Use that exact path for Chrome so the sign-in and the server share a profile. On Windows with a standard Chrome installation, run the following in PowerShell and paste the path when prompted.

```powershell
$profileDir = Read-Host "Gemini profile directory from backend_status"
& "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" "--user-data-dir=$profileDir" --no-first-run --no-default-browser-check https://gemini.google.com/image
```

Close that window after signing in. On other platforms, launch Chrome with `--user-data-dir` set to the `profile_dir` returned by `backend_status` for `gemini-web`. Chrome stores the session in this profile. Repeat sign-in if Google expires it. Status reports the last sign-in check in this server process. A profile on disk alone does not confirm readiness.

Multiple MCP clients on the same computer can use this profile simultaneously. A local worker opens a separate headless tab for each call and closes Chrome after the last active call. Each client keeps its own output settings and last conversation. Use one active Gemini call per client and separate conversations for concurrent requests. A second call targeting the same conversation URL returns a busy error. The backend uses the English Gemini interface and downloads the full image into the MCP output folder without a Save dialog. It preserves the downloaded JPEG, PNG or WebP format.

Pass the returned `https://gemini.google.com/app/...` URL as `conversation_url` for a follow-up, or use `conversation_mode="continue"` for the last conversation in this server process. `collect_images` accepts a Gemini URL and downloads images from the latest reply without sending another prompt. A text-only latest reply returns an error.

### API Mode

Run the server in direct API mode:

```powershell
$env:OPENAI_API_KEY = "sk-..."
$env:QRGS_BACKEND = "api"
node dist/index.js
```

This mode uses the configured OpenAI image model directly. By default the model is `gpt-image-2` (override with `QRGS_MODEL`), and the selected output format can be `png`, `jpeg`, or `webp`. `OPENAI_BASE_URL` points the client at a compatible endpoint. Requests are not retried and are limited by `timeout_seconds`.

### Tool Contract

`generate_image` returns a structured result with these important fields:

- `status`
- `requested_backend`
- `backend`
- `fallback_from`
- `prompt`
- `output_dir`
- `image_path`
- `images`
- `conversation_url` (website backends)
- `warnings`
- `metadata`

`backend_status` returns readiness and configuration information for the selected backend or for the API and ChatGPT when `auto` is requested, plus `server_version` and configuration `warnings` (for example an unrecognized `QRGS_BACKEND` value or a setting that is not a valid number or on/off value).

`browser_visibility` controls the visibility of the ChatGPT window and can also start the ChatGPT session when requested.

### Local Development

The TypeScript MCP server is the only supported entry point.

Install and build:

```powershell
npm install
npm run build
```

Useful local commands:

```powershell
npm run typecheck
npm run build
npm run start
npm test
npm run test:live
```

`npm test` builds the server and runs four offline suites:

- `scripts/gemini-fixture-test.mjs` checks the isolated Chrome profile, persistent fixture sign-in, automatic downloads, references, latest reply selection, collection, signed-out errors, simultaneous clients, same-chat conflicts and client shutdown during generation.

- `scripts/smoke-test.mjs` drives the server over MCP stdio against a local mock of the OpenAI image endpoint: tool list and annotations, backend status, browser visibility, API generation, reference-image edits, output-folder uniqueness, `return_images`, timeouts, cancellation, retries, progress notifications, `list_generations`, and configuration warnings.
- `scripts/web-fixture-test.mjs` runs the ChatGPT website page logic in headless Chrome against a local fixture page (`scripts/fixture/`) served at `https://chatgpt.com/`: signed-in detection, preview versus final image, text-only and refusal replies, reference uploads, dialogs, late-rendering chat history, `continue` into a reply that is still being generated, the send-button fallback, verification interstitials and chat titles, cancellation, the deadline, and collecting images from a conversation (including a latest reply without an image or one still being generated).
- `scripts/web-session-test.mjs` runs the built server over MCP stdio with `scripts/fixture/preload.mjs`, which makes its browser headless and routes it to the fixture: warnings, queued calls and cancellation, idle close, `continue` after idle close, `collect_images`, `browser_visibility` during sign-in, and parallel generation, client disconnects, same-chat conflicts and the profile hand-off between server processes (including stale requests, a waiter that gives up, a profile held by another program, and a hand-off requested by `browser_visibility`), and `import-chrome-cookies` reading cookies from a separate headless Chrome and taking the profile over.

The ChatGPT and Gemini fixture suites require Google Chrome. They use local test pages and do not establish live website compatibility.

`npm run test:live` sends four real prompts through a signed-in ChatGPT profile (new chat, a second chat, `conversation_url` back to the first chat, `reference_images`), then checks `collect_images`, `list_generations`, and the idle browser close. Close other MCP sessions that use the profile first.

### Repository Notes

- `src/index.ts` registers the MCP tools
- `src/config.ts` resolves environment-driven configuration
- `src/backends/` contains backend implementations and selection logic
- `src/output.ts` is responsible for output-directory naming and file writes
- `src/importChromeCookies.ts` implements the `import-chrome-cookies` command

The public MCP surface stays intentionally small while backend-specific behavior remains isolated in the backend layer.

## Contributors

Qi Remote Gen Studio is a fork of [gpt-image-2-mcp](https://github.com/lownamlee/gpt-image-2-mcp) by [Low Nam Lee (@lownamlee)](https://github.com/lownamlee). Thank you, Low Nam Lee, for creating the original MCP server and sharing it under the MIT license.

Maintained by [@forsonny](https://github.com/forsonny). See the [contribution history](https://github.com/forsonny/Qi-Remote-Gen-Studio/graphs/contributors) and [MIT license](./LICENSE).
