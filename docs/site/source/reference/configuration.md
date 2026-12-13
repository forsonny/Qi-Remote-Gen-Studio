---
id: "configuration"
title: "Configuration reference"
type: "reference"
summary: "Environment variables, precedence, profile locations, and configuration validation in QRGS."
audience: ["MCP client users", "maintainers"]
status: "verified"
sources: ["src/config.ts", "src/index.ts", "src/backends/api.ts", "src/backends/chatgptWeb.ts", "src/backends/geminiWorker.ts", "src/importChromeCookies.ts", "package.json", "scripts/smoke-test.mjs"]
related: ["mcp-tools", "output-files", "command-line", "connect-client", "choose-backend"]
---

# Configuration reference

QRGS reads environment variables when the server starts. Configure them in the MCP client's server entry or the environment that launches the process. Restart the server after changing a setting. The current implementation has no separate QRGS configuration-file loader.

## Core settings

| Variable | Accepted value | Default | Behavior |
| --- | --- | --- | --- |
| `QRGS_BACKEND` | `api`, `chatgpt-web`, `gemini-web`, or `auto` | `api` | Selection used when a tool omits `backend` |
| `QRGS_MODEL` | Model-name string | `gpt-image-2` | Passed to the API backend only |
| `QRGS_OUTPUT_DIR` | Directory path | Platform-specific output root below | Root for saved generations and `list_generations` |
| `OPENAI_API_KEY` | API credential in the server environment | Unset | Required for API generation; never include an actual credential in documentation or committed client configuration |
| `OPENAI_BASE_URL` | Endpoint base URL understood by the OpenAI SDK | SDK default | Consumed by the OpenAI SDK; the offline smoke suite sets it to a local mock endpoint |

`gpt-image-2` is the repository's configured default string. The source does not establish current provider availability, account eligibility, or which sizes a provider accepts. `backend_status` reports the configured model and whether a key is present without validating them against a provider.

`auto` tries the API backend and falls back to ChatGPT only for an unavailable API backend. In this version, the API raises that specific condition for a missing key. Gemini is selected explicitly.

### Legacy aliases and empty values

| Primary variable | Legacy fallback |
| --- | --- |
| `QRGS_BACKEND` | `GPT_IMAGE_BACKEND` |
| `QRGS_MODEL` | `GPT_IMAGE_MODEL` |
| `QRGS_OUTPUT_DIR` | `GPT_IMAGE_OUTPUT_DIR` |

A legacy value applies only when the corresponding primary variable is absent. An explicitly empty primary value suppresses its legacy alias, then uses the built-in default for that setting. Model names and output paths are not trimmed; provide the intended value without incidental spaces.

Backend names are case-sensitive. An unsupported nonempty name produces a configuration warning and selects `api`. A tool-level backend override is validated separately and rejects unsupported values.

## ChatGPT browser settings

| Variable | Default | Accepted values and effect |
| --- | --- | --- |
| `CHATGPT_WEB_PROFILE_DIR` | `<app-data-root>/profile` | Directory for the dedicated ChatGPT browser profile |
| `CHATGPT_WEB_LOGIN_TIMEOUT_SECONDS` | `900` | Whole seconds from `1` through `2147483`; maximum wait for a started browser to reach sign-in readiness |
| `CHATGPT_HIDE_WINDOW` | `true` | Boolean; hide the ready ChatGPT window after sign-in or verification has finished |
| `CHATGPT_WEB_EAGER_START` | `false` | Boolean; start the browser at server startup when the configured default backend is exactly `chatgpt-web` |
| `CHATGPT_WEB_IDLE_CLOSE_SECONDS` | `600` | Whole seconds from `0` through `2147483`; `0` disables idle closing |
| `CHROME_PATH` | Unset | Executable path considered by the ChatGPT fallback browser launcher |

Accepted true values are `1`, `true`, `yes`, and `on`. Accepted false values are `0`, `false`, `no`, and `off`. Boolean parsing trims whitespace and ignores letter case. Blank numeric or boolean values use their defaults. Invalid values produce warnings and use defaults. Integer values must contain whole decimal digits after trimming; fractions, signs, units such as `10m`, and values outside the bounds are invalid.

The per-call `timeout_seconds` can expire before the browser's login limit. An eager-start setting does not launch a browser when the default is `api`, `auto`, or `gemini-web`.

ChatGPT first attempts the normal installed Chrome channel. If that launch fails for a reason other than an already-owned profile, its fallback considers `CHROME_PATH`, standard Windows Chrome locations, and standard Windows Edge locations. `CHROME_PATH` does not unconditionally override a successful Chrome-channel launch.

The `browser_visibility` tool can temporarily change the show/hide preference. The next browser start restores `CHATGPT_HIDE_WINDOW`. Sign-in and verification pages remain visible when interaction is required.

## Gemini profile and browser

Gemini uses `<app-data-root>/gemini-profile`. This version provides no separate environment variable for overriding that profile path. It is independent of `CHATGPT_WEB_PROFILE_DIR`.

The Gemini worker launches the installed Google Chrome channel in headless mode. It does not use `CHROME_PATH` or the ChatGPT browser settings. Its browser closes when the final active job finishes; `CHATGPT_WEB_IDLE_CLOSE_SECONDS` applies only to ChatGPT.

Use `backend_status` with `backend: "gemini-web"` to obtain the effective `profile_dir`. A profile directory on disk does not prove that its session is signed in.

## Default data locations

The application-data root depends on the operating system and its environment:

| Platform | Root for a new installation |
| --- | --- |
| Windows | `%LOCALAPPDATA%/qrgs`, falling back to `%APPDATA%/qrgs`, then the current user's `AppData/Local/qrgs` |
| macOS | `~/Library/Application Support/qrgs` |
| Linux and other platforms | `$XDG_DATA_HOME/qrgs`, falling back to `~/.local/share/qrgs` |

Under a new root, output files use `output/images`, the ChatGPT profile uses `profile`, and the Gemini profile uses `gemini-profile`. Here `~` means the home directory returned by Node's operating-system API.

If a sibling `gpt-image-2-mcp` directory exists and the `qrgs` directory does not, QRGS reuses that legacy application-data root. Its output path is then `output/chatgpt-images`; profiles remain below the reused root. This selection happens independently in each new server process.

`QRGS_OUTPUT_DIR` and `CHATGPT_WEB_PROFILE_DIR` are resolved to absolute paths. Relative values are interpreted from the server's working directory. Use absolute paths in client configuration for predictable results. Set `XDG_DATA_HOME` to an absolute location when using it for a custom Linux data root.

Changing `QRGS_OUTPUT_DIR` changes the directory read by `list_generations`. It does not move earlier files into the new location.

## Optional Chrome sign-in import setting

`CHROME_USER_DATA_DIR` selects the source Chrome user-data directory for the optional `import-chrome-cookies` command. It does not select the QRGS destination profile. When omitted, the command uses the standard Google Chrome user-data location for the platform.

The command is intended for importing the user's own approved browser sign-in into the dedicated ChatGPT profile. It requires Chrome's consent flow and Node.js 22 or newer. See the [Command line reference](command-line.md) for its scope. Regular browser sign-in remains available through the ChatGPT workflow.

## Inspect effective configuration

Call `backend_status` for the backend in question. Its top-level `warnings` array reports invalid configuration values; the server also writes those warnings to standard error at startup.

Status details contain the effective model or profile and output paths. No status result returns the API credential. API `ready: true` indicates a configured key, ChatGPT readiness reflects its browser page, and Gemini readiness reflects the most recent sign-in check in that process. Their meanings are described in the [MCP tool reference](mcp-tools.md).
