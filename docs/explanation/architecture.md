---
id: "architecture"
title: "How the server and browser workers fit together"
type: "explanation"
summary: "Understand backend selection, shared browser profiles, per-client state, and the path from an MCP request to local files."
audience: ["maintainers", "agent authors", "operators"]
status: "verified"
sources: ["src/index.ts", "src/config.ts", "src/output.ts", "src/backends/types.ts", "src/backends/resolve.ts", "src/backends/api.ts", "src/backends/chatgptClient.ts", "src/backends/chatgptWorker.ts", "src/backends/chatgptWeb.ts", "src/backends/geminiClient.ts", "src/backends/geminiWorker.ts", "src/backends/geminiWeb.ts"]
related: ["choose-backend", "mcp-tools", "configuration", "output-files", "chatgpt-workflow", "gemini-workflow", "continue-and-collect", "development"]
---

# How the server and browser workers fit together

QRGS presents one MCP interface over three execution routes. The server validates requests and returns a common result shape, while each backend handles the provider-specific work. This account describes the version 1.0.4 source structure. It does not establish live provider compatibility or claim an undocumented reason for a design choice.

## The request and result boundaries

`src/index.ts` registers five tools on a stdio MCP server. Zod schemas define their public arguments. Generation validates any reference-file paths, selects a backend, passes cancellation to that backend, and formats the result for the MCP client.

| Component | Responsibility |
| --- | --- |
| `src/index.ts` | MCP registration, argument validation, progress notifications, output response formatting, and shutdown |
| `src/config.ts` | Environment settings, platform app-data locations, legacy-directory selection, and configuration warnings |
| `src/backends/resolve.ts` | Construct backends and choose the requested route |
| `src/backends/api.ts` | Call the image generation or edit API and save returned images |
| ChatGPT client, worker, and browser modules | Coordinate a dedicated profile and interact with ChatGPT pages |
| Gemini client, worker, and page module | Coordinate a dedicated headless Chrome profile and download Gemini results |
| `src/output.ts` | Name output directories, write numbered images, and write JSON metadata |

The client receives a text summary and structured content. With `return_images: "inline"`, the server also reads the saved files and adds MCP image content. The files are saved in either return mode; suppressing inline images changes the response size, not whether an artifact exists.

## Backend selection is explicit and limited

A per-call backend takes precedence over the configured default. `api`, `chatgpt-web`, and `gemini-web` each choose one route. `auto` first calls the API route and catches only `BackendUnavailableError` before selecting ChatGPT. In the current API implementation, the missing-key condition raises that error. A rejected provider request or a request timeout does not trigger this fallback. Gemini is selected explicitly.

This distinction matters because readiness means something different for each route:

| Backend | Meaning of reported readiness |
| --- | --- |
| API | A nonempty API key value is configured. No provider request verifies it during `status`. |
| ChatGPT | This client's browser session has an open page with a signed-in session and a usable composer. |
| Gemini | A previous call in this client succeeded, and this client is not currently busy. Profile existence is reported separately. |

The status tools help diagnose local setup, but their fields are not interchangeable evidence of current provider access.

## A shared profile does not mean shared client state

Both web routes use a local worker associated with a dedicated profile. Separate MCP server processes can reach that worker. A profile holds the website sign-in, while the client retains the output settings and its selected or remembered conversation.

ChatGPT uses a persistent connection to its worker. The worker creates a browser-session controller per connected client. Controllers sharing a profile can share an active browser and use extra tabs for overlapping calls from different clients. Each controller queues its own generation and collection operations. The deadline starts before that queue wait, so a queued call has less time left for page work.

Gemini permits one active operation per client object and rejects another as busy. The worker can process jobs from separate clients in separate tabs. It reserves selected conversation URLs so two jobs cannot act on the same conversation simultaneously. Its Chrome context closes when the last active job completes.

The practical consequence is that concurrency across clients should use separate conversations. An explicit URL makes the target conversation clear. `conversation_mode: "continue"` without a URL depends on the state remembered by that particular client, and that state is not a durable cross-client registry.

## Browser lifetime and visibility differ

ChatGPT uses a visible browser for sign-in and can hide it after the page is ready. Verification can make it visible again. Its idle timer defaults to 600 seconds, and active tabs or startup postpone closing. A requested exclusive handoff waits until the current QRGS owner can release the profile. The profile remains on disk after the browser closes.

Gemini's normal worker runs headless and expects sign-in to have been completed beforehand in a separate window using its dedicated profile. `browser_visibility` does not control that worker. Its browser closes after active work, while the profile preserves the sign-in for a later launch.

These browser policies are separate from the MCP server process. Closing a client aborts its running operations and releases its worker connection. Other active clients can finish their own work. The worker coordinates browser ownership so a browser needed by active work is not closed merely because another client exits.

## Image selection and persistence

The API route sends `n` to the provider. The website routes use `n` as the maximum number of images to save from page results. Their page adapters determine when a reply has completed and which displayed images belong to it.

ChatGPT distinguishes fresh image sources from those visible before a prompt. It normally waits for the reply to finish, but may save a visible image at the deadline with a preview warning. Collection can select an older generated image when the latest reply has none and includes a warning about that choice.

Gemini waits for the latest response and downloads its images through the interface. A completed text-only latest response is an error. This difference is why a recovery agent must inspect the backend and warnings instead of assuming collection has identical semantics everywhere.

Successful operations save numbered images and a `metadata.json` file in a timestamped, prompt-derived directory. The common tool result exposes paths and selected metadata; the on-disk record contains additional backend-specific details. `list_generations` reads those local records, so it can retrieve earlier artifact information without asking a provider to generate again.

## Cancellation and verification limits

An MCP cancellation is passed through the local transport and backend controllers. It interrupts local waiting, page work, or the API request where supported. The implementation does not promise that cancelling local automation reverses a prompt already accepted by a remote website.

The repository's offline suites use a mock API and fixture pages to exercise contracts and page behavior. Those fixtures can establish expected local behavior but cannot prove that today's live sign-in flow, account entitlements, provider limits, or website selectors still match. See [Development checks](../how-to/development.md) for the available test routes and their scope.
