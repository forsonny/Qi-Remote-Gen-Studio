---
id: choose-backend
title: Choose a backend
type: how-to
summary: Select API, ChatGPT, Gemini, or API-first fallback based on the request you need to run.
audience: [users, agent authors]
status: verified
sources: [src/config.ts, src/index.ts, src/backends/resolve.ts, src/backends/api.ts, src/backends/chatgptWeb.ts, src/backends/geminiWeb.ts]
related: [connect-client, configuration, mcp-tools, chatgpt-workflow, gemini-workflow, architecture]
---

# Choose a backend

Select a backend for the operation you want, then inspect its configuration before sending a generation request. The behavior below is verified against the repository implementation. Provider availability, account access, and live image quality were not tested.

## Select the execution path

| Backend | Required setup | Request behavior |
| --- | --- | --- |
| `api` | An API key available to the QRGS process as `OPENAI_API_KEY` | Sends image generation or image-edit requests through the OpenAI SDK. Applies `size`, `quality`, and `output_format`. |
| `chatgpt-web` | Supported browser installation and a signed-in dedicated ChatGPT profile | Uses the ChatGPT website. Saves the returned image format and can continue a web conversation. |
| `gemini-web` | Google Chrome and a dedicated profile signed in to Gemini | Uses Gemini through a headless worker. Saves downloaded images and can continue a Gemini conversation. |
| `auto` | API configuration, or a usable ChatGPT setup for the fallback | Tries the API and switches to ChatGPT only for the backend-unavailable condition described below. |

Set `QRGS_BACKEND` in the MCP server's environment to choose its default. An individual `generate_image` or `backend_status` call can override that default with `backend`.

`collect_images` selects ChatGPT or Gemini from the conversation URL instead of the configured default. `browser_visibility` controls only the ChatGPT browser.

## Use the API for explicit image parameters

Choose `api` when the request depends on API image options or when you want to use the configured API endpoint directly. Configure the key through your client's secret or environment mechanism; do not put a real key in committed documentation or configuration examples.

The repository's default model setting is `gpt-image-2`. `QRGS_MODEL` changes the model string sent to the SDK. This setting does not prove that a particular account or endpoint supports that model or every requested option.

For example, this MCP argument object asks QRGS to pass image parameters to the API:

```json
{
  "prompt": "A blue ceramic cup on a plain cream background",
  "backend": "api",
  "n": 1,
  "size": "1024x1024",
  "quality": "medium",
  "output_format": "png",
  "return_images": "none"
}
```

This is a request example, not a claim that a live generation was executed. A real call uses the configured provider account and its limits.

If you supply `reference_images`, QRGS uses the image edit endpoint. For another edit, pass local image paths again; the API has no QRGS-managed web conversation to continue. It reports a warning when conversation settings are ignored.

## Use a web backend for a website conversation

Choose the website explicitly and use the corresponding setup guide:

- [Use the ChatGPT backend](chatgpt-workflow.md).
- [Use the Gemini backend](gemini-workflow.md).

On both web backends, `n` caps how many generated images QRGS saves. It does not force the website to produce that many images. The web backends ignore API-only `size`, `quality`, and `output_format` arguments and report those ignored arguments in `warnings`.

Keep the returned `conversation_url` when a later request needs the same context. Use the matching backend when continuing the conversation.

## Understand the `auto` boundary

The resolver catches `BackendUnavailableError` from the API backend. In the current implementation, the API throws that error when `OPENAI_API_KEY` is absent. That condition triggers a ChatGPT request and records `fallback_from` in the returned result.

Other errors, including API request failures, propagate instead of triggering the fallback. `auto` never selects Gemini. A configured but invalid or unusable key therefore does not make QRGS switch automatically to a website session.

Use explicit `api` or `chatgpt-web` when you need one predictable path. Inspect `requested_backend`, `backend`, `fallback_from` when present, and `warnings` in the tool result to see what actually ran.

## Interpret readiness in context

`backend_status` has different evidence behind each backend's `ready` value. The API checks whether a nonempty key is configured; it does not validate that key against the provider. Web readiness depends on the backend's current or last checked browser state. Read the backend-specific details and warning text instead of treating every `ready` flag as the same kind of health check.

The [configuration reference](../reference/configuration.md) lists defaults, legacy aliases, and profile locations. The [architecture explanation](../explanation/architecture.md) describes the client and worker boundaries that affect web state.
