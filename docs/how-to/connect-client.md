---
id: connect-client
title: Connect an MCP client
type: how-to
summary: Install or build QRGS and register its stdio entry point with an MCP client.
audience: [users, maintainers]
status: verified
sources: [README.md, package.json, package-lock.json, mcp_config.example.json, src/index.ts, src/config.ts]
related: [local-walkthrough, choose-backend, chatgpt-workflow, gemini-workflow, configuration, troubleshooting]
---

# Connect an MCP client

Install the release or build the server, register its command, and check that your client discovers QRGS's tools. The verified Codex configuration uses Node.js with an absolute path to `dist/index.js` and a 600-second tool timeout. Other clients can use different configuration formats.

## Before you begin

Use Node.js 20 or newer, npm, and an MCP client that supports local stdio servers. Confirm the runtime with `node --version`. Browser-backed generation also needs the browser and account setup described in the relevant backend guide.

## Install the release

To install the compiled server globally, run this command from any directory with write access to npm's global installation location.

```sh
npm install -g https://github.com/forsonny/Qi-Remote-Gen-Studio/releases/download/v1.0.3/qrgs-1.0.3.tgz
```

For a manual checksum check, download the archive and its `.sha256` file from the [release page](https://github.com/forsonny/Qi-Remote-Gen-Studio/releases/tag/v1.0.3) first. Compare the archive's SHA-256 digest with the file. If they match, run `npm install -g ./qrgs-1.0.3.tgz` in the download directory instead of using the URL.

Skip the checkout step and continue with step 2. The MCP client needs npm's global executable directory on its search path.

## 1. Build the checkout

For a source installation, use Git to clone the repository and build QRGS.

```sh
git clone https://github.com/forsonny/Qi-Remote-Gen-Studio.git qrgs
cd qrgs
npm ci
npm run build
```

Run subsequent project commands from this directory. A successful build creates `dist/index.js`. The package's `qrgs` executable points to that same entry point.

The server communicates over standard input and standard output. It does not launch an application window or serve an HTTP dashboard when you run `node dist/index.js`. Your MCP client starts the process and exchanges MCP messages with it. Startup messages and configuration warnings go to standard error.

## 2. Register the server

For a global installation, set `"command": "qrgs"` and `"args": []` in the example below. Keep the same environment settings.

For a source installation, replace the example path with the absolute path to your checkout.

```json
{
  "mcpServers": {
    "qrgs": {
      "command": "node",
      "args": ["/absolute/path/to/qrgs/dist/index.js"],
      "env": {
        "QRGS_BACKEND": "chatgpt-web"
      }
    }
  }
}
```

On Windows, forward slashes keep the JSON path readable, for example `C:/projects/qrgs/dist/index.js`. Use your client's current instructions to locate its configuration and reload or restart the connection. Clients with a different configuration format need the same command, argument, and environment values mapped into that format.

This example selects ChatGPT website generation. The application default, when no backend is configured, is `api`. Choose deliberately using [Choose a backend](choose-backend.md).

For a source installation, the `node` command must be visible in the environment used by the MCP client. If it is not, use the absolute path to the intended Node executable in `command`.

## 3. Check discovery before generating

Confirm that the client lists these five tools:

- `generate_image`
- `backend_status`
- `browser_visibility`
- `collect_images`
- `list_generations`

Call `backend_status` with the backend you intend to use. For the configuration above:

```json
{
  "backend": "chatgpt-web"
}
```

Inspect `server_version`, configuration `warnings`, and the backend's reported paths and readiness. A profile directory's existence alone does not establish a signed-in web session. Follow [Use the ChatGPT backend](chatgpt-workflow.md) or [Use the Gemini backend](gemini-workflow.md) to complete the appropriate setup.

For an offline check of the server and MCP tool contract, follow [Exercise QRGS locally](../tutorials/local-walkthrough.md).

## 4. Set the client's tool deadline

QRGS accepts `timeout_seconds` on generation and collection calls. Generation defaults to 420 seconds and collection to 180 seconds. Your client's own tool deadline can end a request earlier. Configure it to accommodate the request you intend to run; the exact setting belongs to the client.

For web backends, startup, sign-in waits, and time waiting behind another call can consume the request budget. Sending a larger server timeout does not automatically change a shorter client timeout. See [Tool reference](../reference/mcp-tools.md) for bounds and backend-specific limitations.

## Optional: use the package executable

After building, `npm install -g .` installs the checkout's package and exposes `qrgs` through npm's global executable directory. This changes your global npm installation and requires that directory on the client's executable search path. You can then register `qrgs` as the command with no entry-point argument.

Using `node` with an absolute `dist/index.js` path avoids a global installation and ties the client to the checkout you built. Rebuild after changing TypeScript source and restart the affected MCP connection.
