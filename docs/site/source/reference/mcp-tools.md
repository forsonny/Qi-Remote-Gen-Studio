---
id: "mcp-tools"
title: "MCP tool reference"
type: "reference"
summary: "Arguments, defaults, results, and limits for the five QRGS MCP tools."
audience: ["MCP client users", "agent authors", "maintainers"]
status: "verified"
sources: ["src/index.ts", "src/config.ts", "src/backends/types.ts", "src/backends/resolve.ts", "src/backends/api.ts", "src/backends/chatgptWeb.ts", "src/backends/chatgptClient.ts", "src/backends/geminiWeb.ts", "scripts/smoke-test.mjs"]
related: ["configuration", "output-files", "connect-client", "choose-backend", "continue-and-collect"]
---

# MCP tool reference

QRGS 1.0.3 exposes five tools through MCP over standard input and output. This reference describes the checked repository implementation. Live provider availability and website compatibility require separate checks.

| Tool | Purpose | Relevant side effects |
| --- | --- | --- |
| `generate_image` | Generate or edit images through the selected backend | Sends a provider request and writes output files |
| `backend_status` | Inspect effective configuration and backend readiness | May contact the existing ChatGPT session to refresh its state |
| `browser_visibility` | Inspect or change the ChatGPT browser window | May open or change a browser window |
| `collect_images` | Save images from a web conversation | Opens the conversation and writes output files; sends no prompt |
| `list_generations` | Read earlier saved-generation metadata | Reads the configured output directory |

Client calls provide the tool name and its JSON arguments. The argument examples below are the tool arguments, rather than a complete MCP protocol envelope.

## generate_image

### Arguments

| Argument | Type and accepted values | Default or requirement |
| --- | --- | --- |
| `prompt` | String with at least one character | Required; the schema does not trim whitespace |
| `backend` | `api`, `chatgpt-web`, `gemini-web`, or `auto` | Effective `QRGS_BACKEND` configuration when omitted |
| `n` | Integer from `1` through `4` | `1` |
| `size` | String | API sends `auto` when omitted or empty; the QRGS schema does not enumerate provider-supported sizes |
| `quality` | `low`, `medium`, `high`, or `auto` | API sends `auto` when omitted |
| `output_format` | `png`, `jpeg`, or `webp` | `png` for API requests |
| `reference_images` | Array of at most 10 nonempty file-path strings | No reference images |
| `conversation_mode` | `new` or `continue` | `new` |
| `conversation_url` | String | No explicit conversation; leading/trailing whitespace is trimmed and an empty value is treated as omitted |
| `return_images` | `inline` or `none` | `inline` |
| `timeout_seconds` | Integer from `30` through `1800` | `420` |

Example arguments for a configured API backend:

```json
{
  "prompt": "A small red cube on a white tabletop",
  "backend": "api",
  "n": 1,
  "output_format": "png",
  "return_images": "none"
}
```

### Backend-specific behavior

| Setting or behavior | API | ChatGPT and Gemini web |
| --- | --- | --- |
| `n` | Number requested from the provider | Maximum number of generated images saved from the reply |
| `size`, `quality`, `output_format` | Sent to the API | Ignored; explicitly supplied values are named in `warnings` |
| Reference images | Uses the image-edit endpoint when any references are present | Uploads the files to the conversation |
| Conversation settings | Ignored, with a warning when a URL or `continue` is supplied | Select the conversation to use |
| Output format | Labels and saves the response according to the requested format | Preserves the downloaded image format |

Use absolute reference-image paths visible to the QRGS process. The implementation also accepts relative paths and resolves them from the server's working directory. Each path must identify an existing file with a case-insensitive `.png`, `.jpg`, `.jpeg`, or `.webp` extension and a size no greater than 52,428,800 bytes (50 MiB). The shared validation checks the extension, file existence, and size; provider acceptance is a separate step. An empty reference array behaves like an omitted array.

An explicit web `conversation_url` takes precedence over `conversation_mode`. Use the URL returned by the matching backend. ChatGPT conversation paths contain `/c/`; Gemini conversation paths use `/app/` followed by an identifier. A Gemini URL requires `backend: "gemini-web"`; `auto` selects between API and ChatGPT only. The API branch discards conversation settings rather than continuing a web chat.

Without a URL, `conversation_mode: "continue"` uses the current or last conversation remembered by that web client. If no previous conversation is available, the backend starts a new one and returns a warning. See [Continue a conversation and collect results](../how-to/continue-and-collect.md) for the task sequence.

`auto` attempts API generation first. It falls back to ChatGPT only when the API throws `BackendUnavailableError`; the API's current implementation uses that error when its API key is absent. Authentication failures, rate limits, provider errors, timeouts, and ordinary network errors do not trigger this fallback.

### Timing and cancellation

Web backends use the call limit while starting, waiting for sign-in, waiting for a queued call, and generating. The client can cancel the MCP call; QRGS propagates its abort signal. Work already submitted to a provider may still produce a result in the provider's conversation.

For the API backend, `timeout_seconds` configures the OpenAI SDK request timeout and retries are disabled. If the provider returns an image URL, the later download uses a separate `fetch` without that request's timeout or abort signal. The implementation therefore does not enforce one deadline across every API download and disk-write step.

During generation, QRGS sends progress notifications every five seconds when the request includes an MCP progress token. `progress` reports elapsed seconds, not a percentage or estimate of completion. A separate client tool timeout can end the call earlier than QRGS's configured limit.

### Successful result

The MCP result includes a JSON summary in both `structuredContent` and its first text content block. With `return_images: "inline"`, additional MCP image content blocks contain the saved images as base64 data with their MIME types. With `none`, files are still saved and the result contains the summary only.

| Summary field | Meaning |
| --- | --- |
| `status` | `saved` |
| `requested_backend` | Explicit selection or effective configured selection, including `auto` |
| `backend` | Backend that produced the result |
| `fallback_from` | `api` after automatic fallback; otherwise absent in serialized JSON |
| `prompt` | Prompt associated with this result |
| `output_dir` | Directory containing saved image files and metadata |
| `image_path` | Path of the first saved image |
| `images` | Records containing `path` and `mimeType`; ChatGPT records also include image dimensions |
| `conversation_url` | Web conversation URL when the backend supplies one; absent for API output |
| `warnings` | Array of backend and ignored-parameter messages; empty when none apply |
| `metadata` | Backend-specific result details |

The tool's `metadata` field is not a uniform copy of the saved `metadata.json`. See [Output files and metadata](output-files.md) for each backend's persisted fields.

### Errors

Invalid argument types or bounds are rejected by the input schema. Operational failures caught by the generation handler return `isError: true` and a text message. The handler appends configuration warnings to that error text when warnings exist.

Failures include missing or unsupported reference files, a missing API key, invalid conversation URLs, a provider reply without images, sign-in requirements, timeouts, cancellation, and a conversation already in use. An error does not promise that no provider request was sent. Some ChatGPT timeouts include a conversation URL and a diagnostic screenshot path; use the collection guide to recover a completed image when possible.

## backend_status

| Argument | Type | Default |
| --- | --- | --- |
| `backend` | `api`, `chatgpt-web`, `gemini-web`, or `auto` | Effective configured backend |

Example arguments:

```json
{"backend": "api"}
```

The result contains `selected_backend`, `default_backend`, `server_version`, configuration `warnings`, and a `statuses` array. Each status has `backend`, `configured`, `ready`, and optional `message` and `details` fields. Selecting `auto` returns API and ChatGPT statuses, in that order. It does not include Gemini.

| Backend | Meaning of `configured` and `ready` | Details |
| --- | --- | --- |
| API | Both are true when a nonempty API key is configured. No request validates the key, account, endpoint, or model. | `model`, `output_root` |
| ChatGPT | `configured` is true. `ready` reflects an open browser with a ready signed-in chat page. An existing idle page may be rechecked. | Effective profile and output paths, window preference, login timeout, and a `session` record |
| Gemini | `configured` reports whether the dedicated profile exists. `ready` requires a successful sign-in result in this process and no active call. | Effective profile/output paths and last conversation URL |

A newly started Gemini process can report a profile as configured while readiness remains false until the session is checked on use. API readiness does not establish that the configured model name is currently available to the account.

## browser_visibility

This tool controls the ChatGPT web window, regardless of the default backend. It does not control Gemini's headless browser.

| Argument | Type and values | Default |
| --- | --- | --- |
| `action` | `show`, `hide`, `toggle`, or `status` | `status` |
| `start_browser` | Boolean | `false` |

`start_browser: true` permits starting the ChatGPT session. The call returns after opening the window; sign-in can still be pending. Starting the window waits up to 30 seconds for profile access. A hide request leaves the window visible while sign-in or verification needs attention. A show/hide preference applies to the current browser session; the next browser start restores the configured default.

The structured response includes `backend`, `mode`, `supported`, `requested_action`, optional `applied_action`, `default_hide_window`, `hide_window`, `browser_open`, `chat_ready`, `hide_ready`, `hidden`, `visible`, `hide_attempted`, and `message`. Window-operation details such as `hide_method`, `hide_error`, `show_method`, `show_error`, and `current_url` appear when available. Inspect the returned state because a requested window action can fail.

## collect_images

| Argument | Type and values | Default or requirement |
| --- | --- | --- |
| `conversation_url` | Conversation URL returned by ChatGPT or Gemini | Required |
| `n` | Integer from `1` through `4` | `1` |
| `return_images` | `inline` or `none` | `inline` |
| `timeout_seconds` | Integer from `30` through `1800` | `180` |

The URL selects the backend; this tool has no `backend` argument. QRGS opens the conversation and saves up to `n` images without sending another prompt.

For ChatGPT, it waits for an active reply to finish, then saves the most recent generated images available. If the latest reply has no image but an earlier reply does, the result contains that earlier image and a warning. Gemini requires images in the latest reply; a text-only latest reply returns an error.

Successful results use the same summary and image-block format as `generate_image`, with the selected web backend as `requested_backend`. The stored conversation mode is `collect`, and the prompt describes the collection operation. Each collection writes a new output directory. Operational failures return `isError: true` with text. Progress notifications use the same five-second interval when requested by the client.

## list_generations

| Argument | Type | Default |
| --- | --- | --- |
| `limit` | Integer from `1` through `100` | `10` |

The response contains `output_root` and `generations`. Each generation includes `output_dir`, `prompt`, `backend`, `created_at`, an `images` array of paths, and `conversation_url` when stored.

Only immediate child directories of the configured output root are inspected. Directories without readable, parseable `metadata.json` are skipped. Entries are ordered by directory name descending, which normally places timestamp-named directories newest first; the implementation does not sort `created_at` values. An unreadable or absent output root produces an empty list. The tool reads saved paths from metadata and does not verify that every image file still exists.

## Related reference

Use [Configuration](configuration.md) for environment defaults, [Output files and metadata](output-files.md) for persisted records, and [Choose a backend](../how-to/choose-backend.md) for a task-oriented decision.
