---
id: "local-walkthrough"
title: "Explore QRGS through a local MCP client"
type: "tutorial"
summary: "Build QRGS, discover its tools, observe readiness and errors, and verify image saving with the local mock."
audience: ["first-time users", "contributors"]
status: "verified"
sources: ["package.json", "package-lock.json", "tsconfig.json", "src/index.ts", "src/config.ts", "src/backends/api.ts", "scripts/smoke-test.mjs"]
related: ["connect-client", "choose-backend", "mcp-tools", "output-files", "development"]
---

# Explore QRGS through a local MCP client

In this exercise you will build the server, connect a small MCP client, discover the five tools, and distinguish a working connection from a backend that is ready to generate. You will then exercise image saving against the repository's local mock.

The exercise needs no provider account, API key, or browser. Dependency installation uses your npm registry. The MCP calls in the exercise use local processes and temporary files.

## Before you begin

Start with a local checkout of QRGS and a terminal in its root directory, where `package.json` and `src/` are located. The project declares Node.js 20 or newer. The commands and client example below were exercised on Linux with Node.js 24.24.0 and npm 11.21.3.

## 1. Build the server

Install the locked dependencies and compile the TypeScript source:

```sh
npm ci --ignore-scripts
npm run build
```

The build should finish with exit status zero and create `dist/index.js`. The `--ignore-scripts` installation was sufficient for this exercise; the build runs explicitly in the second command.

QRGS communicates over standard input and output. Starting `node dist/index.js` alone leaves it waiting for an MCP client, so the next step provides one.

## 2. Create a small client

Save the following as a new file named `qrgs-intro.mjs` in the checkout root. Choose a different unused filename if that name already belongs to your work.

```js
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const scratch = await mkdtemp(path.join(os.tmpdir(), "qrgs-intro-"));
const client = new Client({ name: "qrgs-intro", version: "1.0.0" });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.resolve("dist/index.js")],
  env: {
    QRGS_BACKEND: "api",
    OPENAI_API_KEY: "",
    QRGS_OUTPUT_DIR: path.join(scratch, "images"),
    CHATGPT_WEB_PROFILE_DIR: path.join(scratch, "profile"),
    CHATGPT_WEB_EAGER_START: "0"
  },
  stderr: "pipe"
});

try {
  await client.connect(transport);
  const { tools } = await client.listTools();
  console.log("Tools:", tools.map(tool => tool.name).sort().join(", "));

  const status = await client.callTool({ name: "backend_status", arguments: {} });
  console.log("API ready:", status.structuredContent.statuses[0].ready);

  const attempt = await client.callTool({
    name: "generate_image",
    arguments: { prompt: "A red cube", backend: "api", return_images: "none" }
  });
  console.log("Tool error:", attempt.isError === true);
  console.log(attempt.content.find(item => item.type === "text").text);

  const history = await client.callTool({ name: "list_generations", arguments: {} });
  console.log("Saved generations:", history.structuredContent.generations.length);
} finally {
  await client.close();
  await rm(scratch, { recursive: true, force: true });
}
```

This client explicitly selects `api` and supplies an empty key. The server rejects generation before making an API request. Its output root and ChatGPT profile path point into a temporary directory created for this exercise.

## 3. Observe the tool boundary

Run the new client from the checkout root:

```sh
node qrgs-intro.mjs
```

The expected output is:

```text
Tools: backend_status, browser_visibility, collect_images, generate_image, list_generations
API ready: false
Tool error: true
OPENAI_API_KEY is not set.
Saved generations: 0
```

The connection and tool discovery succeeded. The selected backend then reported that it lacked a required setting, and `generate_image` returned an MCP tool error. No generation was saved. The client closes the connection and removes only the temporary directory it created.

## 4. Exercise successful image saving locally

Run the repository's smoke suite:

```sh
node scripts/smoke-test.mjs
```

It starts a loopback image endpoint, supplies a dummy key to its test clients, and returns fixture image data. It drives the real QRGS server through MCP and checks generated files, metadata, inline image responses, reference uploads, timeouts, cancellation, and history.

The suite deliberately waits for timeout and cancellation checks, so allow roughly a minute. A successful run prints `PASS` for each check and a final count with every check passed. Its temporary outputs are removed after the run.

One of those checks requests two images and confirms that QRGS creates `image-01.png`, `image-02.png`, and `metadata.json` in a generation directory. These are fixture images. This exercise establishes the local request and persistence path; live image quality and provider compatibility require separate checks.

During the documentation check, the suite passed 26 of 30 checks. All local mock API generation and file checks passed. Four ChatGPT worker status or visibility checks failed because the execution environment returned `connect EPERM` on the worker's Unix-domain socket. This was a partial suite result. See [Build and test a project change](../how-to/development.md#verification-recorded-for-these-docs) for the exact boundary.

## Check the result

You have now observed tool discovery, backend readiness, a controlled tool error, and the local image-saving path. Remove the `qrgs-intro.mjs` file you created when you no longer need it. Keep `dist/` and `node_modules/` if you plan to continue working with this checkout.

To connect your normal MCP client, follow [Connect an MCP client](../how-to/connect-client.md). Then [choose a backend](../how-to/choose-backend.md) for an actual generation workflow. Consult the [tool reference](../reference/mcp-tools.md) for exact parameters and the [output reference](../reference/output-files.md) for saved-file details.
