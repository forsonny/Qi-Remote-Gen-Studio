---
id: "continue-and-collect"
title: "Continue a conversation or collect its images"
type: "how-to"
summary: "Refine an earlier image, recover a completed web result, and locate saved generations without unnecessary new prompts."
audience: ["MCP users", "agent authors"]
status: "verified"
sources: ["src/index.ts", "src/backends/chatgptWeb.ts", "src/backends/geminiWeb.ts", "src/backends/geminiWorker.ts", "src/backends/resolve.ts", "scripts/web-fixture-test.mjs", "scripts/gemini-fixture-test.mjs"]
related: ["mcp-tools", "output-files", "chatgpt-workflow", "gemini-workflow", "troubleshooting", "architecture"]
---

# Continue a conversation or collect its images

Use a returned conversation URL to select an existing web conversation. Use `collect_images` when the provider has already received the prompt and you only need to save its image. For a completed reply, compare the collected file with the follow-up image using a SHA-256 checksum. This check covers ChatGPT continuation in the same client and Gemini continuation by explicit URL.

## Find the previous result

Call `list_generations` with:

```json
{
  "limit": 10
}
```

The result lists saved outputs in the current `output_root`, including their image paths and any recorded `conversation_url`. It reads local metadata and does not ask a provider to generate another image. The list is limited to the configured output directory, which can differ between clients.

An unsuccessful generation might not have a saved metadata record. For a timed-out ChatGPT call, check the error for a conversation URL and inspect `statuses[0].details.session.last_conversation_url` from `backend_status` with `"backend": "chatgpt-web"`. Gemini status uses `statuses[0].details.last_conversation_url`, when one has been recorded. Preserve a returned URL with the work that uses it.

## Send a follow-up in a chosen conversation

Call `generate_image` with the original web backend, the new prompt, and `conversation_url` set to the exact URL returned earlier. An explicit URL selects that conversation even when `conversation_mode` is omitted or is `new`.

For example, after a successful ChatGPT call in the same client, the following argument object requests a refinement of its current or last conversation:

```json
{
  "prompt": "Keep the composition and make the cup green.",
  "backend": "chatgpt-web",
  "conversation_mode": "continue",
  "return_images": "none",
  "timeout_seconds": 420
}
```

Use `"backend": "gemini-web"` for the equivalent Gemini call. To select a particular earlier conversation rather than the client's remembered one, add its actual `conversation_url` to the argument object. Use a URL from the matching provider. Do not pass a Gemini URL to `auto`, which validates web conversation URLs for ChatGPT.

Without an explicit URL, `continue` uses the current or last conversation known to this web client. If none is available, the backend starts a new conversation and returns a warning. This remembered state is separate for each MCP client and backend. Do not rely on it surviving a client process restart.

ChatGPT waits for an earlier reply to finish before sending a follow-up. If that reply is still generating when the call's deadline expires, QRGS returns an error stating that the new prompt was not sent. Collect the earlier result before trying another follow-up.

## Edit a saved image through the API

The API backend does not continue website conversations. Pass the saved local image path in `reference_images`, together with a new prompt and `"backend": "api"`. The implementation then uses the API image-edit route. Conversation settings on an API call are ignored with a warning.

The same `reference_images` option can provide local files to either website backend. The paths must be accessible on the server's computer. See [MCP tool reference](../reference/mcp-tools.md) for accepted formats and limits.

## Save images without sending another prompt

Call `collect_images` with the following fields:

| Argument | Value for this task |
| --- | --- |
| `conversation_url` | The exact URL returned by the earlier web call or included in its error |
| `n` | Maximum number of images to save, from 1 to 4; default 1 |
| `return_images` | `none` for paths and metadata, or `inline` for those fields plus image content |
| `timeout_seconds` | Time allowed for this operation, from 30 to 1800 seconds; default 180 |

There is no `backend` argument for collection. The URL selects Gemini or ChatGPT. Collection opens the chosen conversation and saves images to a new output directory without submitting a prompt.

| Conversation state | ChatGPT collection | Gemini collection |
| --- | --- | --- |
| Latest reply has images | Saves the most recent available generated images, up to `n` | Downloads up to `n` images from the latest reply |
| Latest reply is still generating | Waits; if it remains unfinished at the deadline, returns an error asking you to collect later | Waits for the latest reply to finish within the operation deadline |
| Latest completed reply has no image | May save the most recent earlier generated image and returns a warning | Returns an error when the latest reply contains text without an image |
| No generated image is available | Returns an error | Cannot produce a saved result |

Always inspect `warnings` to determine whether ChatGPT collected an older image. Repeating collection can create another local copy; it is not a request for a new generation.

## Recover after a timeout or cancellation

Keep any available conversation URL and inspect the existing conversation before sending the prompt again. Cancelling a QRGS call stops its local work; the code does not establish that a provider has stopped a prompt already submitted to the website.

If ChatGPT saved an image with a preview warning, collect again after the reply finishes to obtain the later result. A ChatGPT timeout without an available image can create a diagnostic directory containing `diagnostic-timeout.png`; that directory is not a successful saved generation. For access, profile conflicts, and client timeout settings, use [Troubleshoot a call](troubleshooting.md).
