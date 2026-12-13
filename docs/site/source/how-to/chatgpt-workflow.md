---
id: "chatgpt-workflow"
title: "Generate an image through ChatGPT"
type: "how-to"
summary: "Start the dedicated ChatGPT browser, complete sign-in, generate an image, and inspect the saved result."
audience: ["MCP users", "operators"]
status: "verified"
sources: ["src/index.ts", "src/config.ts", "src/backends/chatgptClient.ts", "src/backends/chatgptWeb.ts", "src/backends/chatgptWorker.ts", "scripts/web-session-test.mjs"]
related: ["connect-client", "configuration", "mcp-tools", "continue-and-collect", "troubleshooting", "architecture"]
---

# Generate an image through ChatGPT

Use a dedicated ChatGPT browser profile to generate an image and save it on the computer running QRGS. The live check covers an already signed-in profile, browser visibility, generation and a saved PNG. First-time sign-in and verification prompts require manual interaction.

## Before you begin

Complete [Connect an MCP client](connect-client.md). The computer running the server needs a browser that QRGS can launch and an interactive desktop for sign-in. The implementation first tries the installed Google Chrome channel. Its fallback supports `CHROME_PATH` and common Windows Chrome or Edge locations.

Configure `QRGS_BACKEND=chatgpt-web` in the MCP server's environment, or pass `"backend": "chatgpt-web"` in each generation call. This route uses the signed-in website account. No API key is required by this backend.

Each JSON block below is the argument object for the named MCP tool, not a shell command.

## 1. Inspect the profile and output location

Call `backend_status` with:

```json
{
  "backend": "chatgpt-web"
}
```

Read `statuses[0].details.profile_dir` and `statuses[0].details.output_root`. Use the reported paths rather than guessing from the operating system. A legacy installation can retain an older app-data directory.

`configured: true` means this backend is available in the server. Before the browser starts, `ready` can be false. A profile directory alone does not establish a signed-in, usable page.

## 2. Open the sign-in window

Call `browser_visibility` with:

```json
{
  "action": "show",
  "start_browser": true
}
```

QRGS opens the dedicated profile. Sign in and complete any verification in that browser window. The call can return after opening the window while sign-in is still pending. Inspect `browser_open` and the returned `message`; opening a window is not a completed readiness check.

Wait for the composer to appear, then call `backend_status` again. The browser can be open while `ready` is still false. `ready: true` requires an open page, a signed-in session, and an available chat composer. If a verification check interrupts later work, use `browser_visibility` with `"action": "show"` and complete the check manually.

The `show` action keeps this browser session visible. To restore automatic hiding after readiness, call `browser_visibility` with `"action": "hide"`. Visibility changes last until the browser closes; the next launch uses `CHATGPT_HIDE_WINDOW` again. The setting defaults to enabled, but sign-in and verification keep the window visible when needed.

## 3. Request the image

Calling `generate_image` sends the prompt to the signed-in account and creates or continues a conversation there. For a new conversation, use:

```json
{
  "prompt": "Create an image of a blue ceramic cup on a plain white table.",
  "backend": "chatgpt-web",
  "conversation_mode": "new",
  "n": 1,
  "return_images": "none",
  "timeout_seconds": 420
}
```

`n` limits how many generated images QRGS saves from the reply. It does not instruct the website to produce that many images. The website route preserves the source image format. `size`, `quality`, and `output_format` apply to the API backend; passing them here produces warnings that they were ignored.

Set the MCP client's own tool timeout longer than the requested operation time, allowing for startup and transport overhead. The QRGS operation deadline includes waiting behind an earlier generation in this client, browser startup, sign-in waits, and page work. `CHATGPT_WEB_LOGIN_TIMEOUT_SECONDS` controls the browser's startup sign-in wait, but it does not extend a shorter generation call.

## 4. Check the saved result

A successful response has `status: "saved"`, `backend: "chatgpt-web"`, `output_dir`, `image_path`, an `images` array, and a `conversation_url` when the page has a conversation URL. The paths refer to the computer running QRGS. `return_images: "none"` omits inline image data while retaining these paths and metadata.

Read `warnings` before treating the image as final. If an image is visible while the reply is still generating at the deadline, QRGS can save it with a warning that it may be a preview. A completed text-only reply, refusal, or usage-limit message produces an error containing the reply text.

For a follow-up or a timeout, use [Continue a conversation or collect its images](continue-and-collect.md). For readiness and profile conflicts, use [Troubleshoot a call](troubleshooting.md).

## After the call

The browser normally closes after 600 idle seconds. `CHATGPT_WEB_IDLE_CLOSE_SECONDS=0` keeps it open; an active call or startup postpones closing. The profile on disk remains available for later sessions.

Multiple MCP clients can share this dedicated profile through the local worker and use separate tabs. Calls within one ChatGPT client are queued. Use separate conversations for concurrent work: another active call using the same selected conversation receives a busy error. See [How the server and browser workers fit together](../explanation/architecture.md) for the state boundaries.
