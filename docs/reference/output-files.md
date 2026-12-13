---
id: "output-files"
title: "Output files and metadata"
type: "reference"
summary: "Generation directory naming, image records, metadata files, and the differences between saved and returned data."
audience: ["MCP client users", "agent authors", "maintainers"]
status: "verified"
sources: ["src/output.ts", "src/config.ts", "src/index.ts", "src/backends/api.ts", "src/backends/chatgptWeb.ts", "src/backends/geminiWeb.ts", "src/backends/types.ts", "scripts/smoke-test.mjs"]
related: ["mcp-tools", "configuration", "continue-and-collect"]
---

# Output files and metadata

A saved generation or collection produces an output directory with numbered image files and a `metadata.json` record. `return_images: "none"` changes the MCP response size; it does not disable file saving.

## Directory and image names

The configured output root is reported by `backend_status` and `list_generations`. Platform defaults and overrides are listed in [Configuration](configuration.md).

Generation directory names have the form `YYYYMMDD-HHMMSS-<prompt-slug>`. The timestamp uses the server's local time. The slug replaces runs of non-ASCII-alphanumeric characters with hyphens, removes leading and trailing hyphens, lowercases the result, and limits it to 42 characters. An empty result becomes `image`.

If that directory already exists, QRGS tries suffixes `-2`, `-3`, and so on. It creates a new directory rather than replacing a previous generation. ChatGPT collection uses the slug `collected`; Gemini collection derives its slug from `Collected Gemini images`.

| Image media type | File extension | First image name |
| --- | --- | --- |
| PNG | `.png` | `image-01.png` |
| JPEG | `.jpg` | `image-01.jpg` |
| WebP | `.webp` | `image-01.webp` |

Numbering starts at one and is padded to at least two digits. The API branch chooses the MIME type from `output_format`; web branches save the fetched or downloaded format. Gemini checks that its download has a recognized JPEG, PNG, or WebP signature. The shared file writer selects `.png` for any MIME type it does not map explicitly.

Each image record contains `path` and `mimeType`. ChatGPT also records the browser image's natural `width` and `height`. API and Gemini output records currently contain no dimensions. Paths identify files on the machine running QRGS; a remote MCP client does not gain direct filesystem access from a returned path.

## Common metadata

All successful backends write these fields to `metadata.json`:

| Field | Stored value |
| --- | --- |
| `backend` | `api`, `chatgpt-web`, or `gemini-web` |
| `prompt` | Original generation prompt or a description of a collection operation |
| `created_at` | UTC ISO timestamp written when the metadata is prepared |
| `images` | Saved image records |

The UTC `created_at` timestamp and the local-time directory name serve different purposes. Use `created_at` when a consumer needs a recorded UTC time. `list_generations` orders directory names; it does not sort this field.

## API metadata

The saved API record additionally contains:

| Field | Meaning |
| --- | --- |
| `model` | Configured API model string |
| `request.n` | Requested image count |
| `request.size` | Size sent to the provider, including `auto` when defaulted |
| `request.quality` | Quality sent to the provider, including `auto` when defaulted |
| `request.output_format` | Requested `png`, `jpeg`, or `webp` format |
| `request.reference_images` | Array of resolved reference-image paths |
| `revised_prompts` | Nonempty revised prompts supplied by response items |
| `openai_created` | Provider response timestamp when present |
| `usage` | Provider usage data when present |

The tool response's `metadata` object contains only `model`, `openai_created`, and `usage`. Other saved API fields remain in the disk record. Fields whose values are undefined are omitted by JSON serialization.

The implementation writes provider bytes to the selected output format's file extension. It does not perform an additional image conversion step.

## ChatGPT metadata

The saved ChatGPT record additionally contains:

| Field | Meaning |
| --- | --- |
| `mode` | `direct-typescript-browser` |
| `conversation_mode` | Effective `new`, `continue`, or `collect` mode |
| `conversation_url` | Conversation containing the saved image |
| `reference_images` | Reference-image paths, or an empty array for collection |
| `warnings` | Warnings produced by the web backend while selecting or collecting the result |

The tool response's `metadata` contains `mode`, `conversation_mode`, and `conversation_url`. The prompt and image records are available in the response's top-level summary.

When ChatGPT collection saves an earlier image because the latest reply has none, its saved warning records that distinction. A generation's ignored API-only parameter warnings are added by the MCP handler after the backend writes `metadata.json`; read the response's top-level `warnings` array for those messages.

## Gemini metadata

The saved Gemini record additionally contains `conversation_url`, effective `conversation_mode`, and `reference_images`. The returned `metadata` object is that same Gemini record.

Gemini's warnings are returned separately. For example, continuing without a remembered conversation produces a warning that a new chat was started. That warning and the MCP handler's ignored-parameter warnings are not added to the saved Gemini metadata record.

## Collection and repeated calls

`collect_images` writes a new directory even when it collects an image that was saved previously. ChatGPT's stored prompt identifies the source conversation, while Gemini uses `Collected Gemini images`. Both record `conversation_mode: "collect"` and an empty reference-image array.

`generate_image` and `collect_images` return `image_path` for the first image and an `images` array for the whole saved set. With inline return enabled, the MCP handler rereads those local files and adds image content blocks to the response.

The tool response and a disk record can therefore differ without being inconsistent: the response contains call-level fields such as `requested_backend` and `fallback_from`, while the disk record holds backend-specific persisted details. The current disk schema does not store the original `auto` selection or its fallback field.

## Failures and incomplete output

Successful results have `status: "saved"`. An API image-download/write failure inside its image loop removes that attempt's output directory. A later API metadata-write failure can leave image files without a usable metadata record. Gemini removes its output directory if saving or metadata creation fails. ChatGPT removes the directory when exporting its images fails; a later metadata-write failure can leave files behind.

The ChatGPT image-wait timeout path attempts to save `diagnostic-timeout.png` in a new directory and returns its path in the error. That attempt does not create normal generation metadata, and screenshot capture itself can fail. Other timeout paths do not necessarily create a screenshot.

`list_generations` skips directories without readable, parseable `metadata.json`, including a diagnostic-only directory. It returns saved image paths from the metadata without checking that the files still exist. Inspect the returned error and the actual files when recovering from an interrupted call.

## Related tasks

See [Continue a conversation and collect results](../how-to/continue-and-collect.md) for recovering an image after a timeout and [MCP tool reference](mcp-tools.md) for return fields and argument limits.
