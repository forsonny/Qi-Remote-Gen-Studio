---
id: "gemini-workflow"
title: "Generate an image through Gemini"
type: "how-to"
summary: "Sign in to the dedicated Gemini profile, select the Gemini backend, and verify downloaded images."
audience: ["MCP users", "operators"]
status: "verified"
sources: ["src/index.ts", "src/config.ts", "src/backends/geminiWeb.ts", "src/backends/geminiClient.ts", "src/backends/geminiWorker.ts", "scripts/gemini-fixture-test.mjs", "README.md"]
related: ["connect-client", "configuration", "choose-backend", "mcp-tools", "continue-and-collect", "troubleshooting", "architecture"]
---

# Generate an image through Gemini

Use the dedicated Gemini profile to generate and download images through `gemini-web`. The live check covers an already signed-in profile, a saved JPEG and a follow-up with a local image reference. First-time sign-in requires manual interaction.

## Before you begin

Complete [Connect an MCP client](connect-client.md) and install Google Chrome on the computer running QRGS. The Gemini worker launches the Chrome channel in headless mode. It does not use the ChatGPT window controls or the ChatGPT `CHROME_PATH` fallback.

Select Gemini explicitly with `QRGS_BACKEND=gemini-web`, or pass `"backend": "gemini-web"` to `generate_image`. `auto` selects between the API and ChatGPT routes and does not select Gemini.

## 1. Obtain the correct profile path

Call `backend_status` with:

```json
{
  "backend": "gemini-web"
}
```

Copy `statuses[0].details.profile_dir`. The profile is derived from the QRGS app-data location and is separate from the ChatGPT profile. Changing `CHATGPT_WEB_PROFILE_DIR` does not move it.

The status has limited scope: `configured` reports whether the profile directory exists. Before a successful call in this server process, `ready` can remain false even after you sign in manually. The first operation checks the page; a directory on disk does not establish authentication.

## 2. Sign in manually

Open Google Chrome in a separate window with `--user-data-dir` set to the exact path from the status response. Open the Gemini image page in that window:

https://gemini.google.com/image

On Windows with Chrome installed in the standard `Program Files` location, this PowerShell example prompts for the observed profile directory:

```powershell
$profileDir = Read-Host "Gemini profile directory from backend_status"
& "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" "--user-data-dir=$profileDir" --no-first-run --no-default-browser-check
```

On other systems, use the installed Chrome executable with the same `--user-data-dir` option. Complete sign-in in that window, then close the window before calling QRGS so the worker can open the profile. Repeat this step if a later call reports that sign-in is required.

The automation targets English interface labels such as the composer and download menu. This is a requirement of the current selectors, not a guarantee that every future Gemini interface revision will work.

## 3. Generate and download an image

Call `generate_image` with the following argument object:

```json
{
  "prompt": "Create an image of a yellow teapot on a pale blue table.",
  "backend": "gemini-web",
  "conversation_mode": "new",
  "n": 1,
  "return_images": "none",
  "timeout_seconds": 420
}
```

This sends the prompt to the signed-in Gemini account. The worker opens a headless tab and downloads images from the new response. QRGS preserves a downloaded JPEG, PNG, or WebP file; `size`, `quality`, and `output_format` are ignored with warnings. `n` caps the number of images saved from that response.

For image editing, add `reference_images` containing existing local PNG, JPEG, or WebP paths on the QRGS computer. Each file must be at most 50 MiB, with up to 10 files per call. The server uploads those references to the provider.

## 4. Verify the result

A saved response includes `status: "saved"`, `backend: "gemini-web"`, `image_path`, `images`, `output_dir`, and the conversation URL. Check that the listed local files exist and inspect any warnings.

The conversation URL is an HTTPS Gemini app URL. Reuse the returned value exactly in a later call, or use `conversation_mode: "continue"` in the same MCP server process. An explicit URL is the dependable way to select a conversation after restarting the client. See [Continue a conversation or collect its images](continue-and-collect.md).

After a successful call, `backend_status` records that sign-in succeeded on that call. It is not a fresh network sign-in check. When the client is busy, `ready` is false.

## Concurrency and failures

Use one active Gemini operation per MCP client. A second operation in that client is rejected as busy. Separate clients can share the profile through the worker and run in separate tabs, while retaining their own output directory and last conversation.

Do not target one conversation from overlapping calls. The worker rejects the second active call using the same conversation URL. Its browser closes after the final active call finishes, while the signed-in profile remains on disk.

If the latest reply contains only text, the call fails instead of selecting an image from an older Gemini reply. If Chrome cannot start, check the installed Chrome channel and close any window still holding the dedicated profile. Use [Troubleshoot a call](troubleshooting.md) for the supported recovery steps.
