---
id: "troubleshooting"
title: "Troubleshoot a call"
type: "how-to"
summary: "Use backend status, returned warnings, and specific error messages to choose a recovery step."
audience: ["MCP users", "operators", "maintainers"]
status: "verified"
sources: ["src/index.ts", "src/config.ts", "src/backends/api.ts", "src/backends/resolve.ts", "src/backends/chatgptWeb.ts", "src/backends/chatgptClient.ts", "src/backends/geminiWeb.ts", "src/backends/geminiWorker.ts"]
related: ["configuration", "mcp-tools", "output-files", "chatgpt-workflow", "gemini-workflow", "continue-and-collect", "development"]
---

# Troubleshoot a call

Start with the selected backend, its status, and the exact returned error. Live checks cover startup with signed-in profiles, ChatGPT window visibility, readiness and recovery of completed images on both websites. Signed-out states and verification interruptions are covered by local fixtures. A fresh account login remains a manual step.

## Establish which backend handled the request

Call `backend_status` with the backend you intended to use. Inspect `selected_backend`, `default_backend`, `server_version`, top-level configuration `warnings`, and the individual `statuses` entries. A successful generation also reports `requested_backend` and the actual `backend`.

| Observation | Check and action |
| --- | --- |
| An unexpected backend is selected | A per-call `backend` overrides the configured default. Check `QRGS_BACKEND`, its legacy fallback, and any configuration warning. Restart the MCP server after changing its environment. |
| `auto` returns an API error instead of using ChatGPT | Fallback happens only for `BackendUnavailableError`. The implemented API route raises that error when no API key is configured. Provider errors, timeouts, and rejected requests propagate without automatic fallback. |
| API status is ready but a request fails | API readiness only checks that a key value is configured. It does not authenticate the key, check model access, or perform a generation. Review the returned provider error. |
| Gemini status says the profile is present but is not ready | An existing profile can show `ready: false` until the first successful call. If you have already signed in, close the manual window and try the intended call. Follow [Gemini setup](gemini-workflow.md) if Gemini requests sign-in. |

Do not share API keys, profile contents, or browser session data when reporting a problem. Supply the version, backend, non-secret settings, and the relevant error text.

## Resolve browser startup and sign-in failures

| Symptom | Recovery |
| --- | --- |
| ChatGPT reports that Chrome or Edge was not found | Install a browser the code can locate, or set `CHROME_PATH` to its executable. Restart the MCP server. ChatGPT first tries the Chrome channel, then its executable fallback. |
| Gemini reports that it cannot start | Install Google Chrome and close other windows using the dedicated Gemini profile. Gemini uses the Chrome channel; the ChatGPT `CHROME_PATH` fallback does not apply. |
| ChatGPT is not signed in or requests verification | Call `browser_visibility` with `"action": "show"` and `"start_browser": true`, complete the required step manually, then inspect `backend_status` again. |
| ChatGPT reports no usable composer | Inspect the visible page for sign-in, verification, or a changed page state. A signed-in page can still lack the composer required for readiness. |
| Gemini says sign-in is required | Use the exact `profile_dir` reported for Gemini to open a separate Chrome window, sign in, then close that window before retrying. |
| `browser_visibility` does not affect Gemini | That tool controls only the ChatGPT browser. Use the dedicated-profile sign-in procedure for Gemini. |
| ChatGPT visibility action reports an error | Inspect `hide_error`, `show_error`, and the returned visibility fields. A requested change is not proof the window changed state. |

For complete setup instructions, follow the [ChatGPT](chatgpt-workflow.md) or [Gemini](gemini-workflow.md) guide.

## Resolve busy profiles and conversations

| Error or situation | Recovery |
| --- | --- |
| A conversation is already in use | Wait for the other call targeting that URL to finish, or choose a separate conversation for concurrent work. Both website workers protect selected active conversations. |
| This Gemini client is busy | Let the current call finish. This client rejects overlapping operations instead of queuing them. |
| Timed out waiting for another image generation in this session | ChatGPT queues work within a client, and queue time consumes the operation deadline. Submit the next call after the earlier one finishes or adjust the permitted timeout. |
| A ChatGPT profile handoff is waiting | An active QRGS owner releases the profile after its active tabs finish. Allow those calls to finish; a session waiting only for sign-in can release sooner. |
| The program holding the profile did not answer the QRGS handoff request | Close the other program using the dedicated profile. If an older QRGS server is holding it, restart that client. The handoff code reports this when it has no acknowledgement after about 10 seconds. |

Use ordinary client shutdown or close the identified browser window. Do not remove an active profile or its lock files as a shortcut. `browser_visibility` with `start_browser` has its own opening/handoff deadline of 30 seconds.

## Resolve timeouts and image-free replies

`generate_image` defaults to 420 seconds and `collect_images` to 180 seconds; both accept 30 through 1800. The MCP client's own timeout must also allow the operation to finish. A shorter client timeout can cancel the QRGS call first. Progress notifications are sent every five seconds only when the client requests progress.

If a website received the prompt, save the conversation URL from the response, error, or available backend status. Use [Continue a conversation or collect its images](continue-and-collect.md) before sending the same prompt again.

ChatGPT reports the provider's completed text-only reply, including detected refusal or usage-limit wording, instead of treating it as an image. Gemini reports an error when the latest completed reply contains text without an image. Read that reply and address its stated requirement or limit. Increasing the timeout does not change a completed text-only response into an image.

When ChatGPT saves an image at the deadline while the response is still generating, its warning says the saved image may be a preview. Collect after completion if you need the final result. When no image is available at that deadline, QRGS attempts a diagnostic screenshot and includes its location in the error.

## Resolve input and output problems

| Observation | Check and action |
| --- | --- |
| A reference image is rejected | Use a real PNG, JPG, JPEG, or WebP file accessible to the QRGS process. The per-file limit is 50 MiB and the list limit is 10. Use absolute paths to avoid ambiguity about the server working directory. |
| A conversation URL is rejected | Reuse the exact returned URL and select the matching web backend. Gemini's accepted URL has an HTTPS Gemini app path with no appended query or fragment. `collect_images` selects its backend from the URL. |
| Requested size, quality, or format did not apply | Those settings are API options. The website routes return warnings for them and preserve the saved image's actual format. |
| Image files are not on the MCP client's computer | Returned paths belong to the machine running QRGS. Check the effective `output_root` and [output-file reference](../reference/output-files.md). |
| `list_generations` omits a directory | The tool reads directories with parseable `metadata.json` under the current output root. A timeout diagnostic directory is not a successful generation record. |
| No inline image appears in the tool response | Check `return_images`. The value `none` deliberately returns paths and metadata without image content. |

If the issue remains, preserve a sanitized error and the affected version, then use the repository's [development checks](development.md) to separate an application regression from a live website change.
