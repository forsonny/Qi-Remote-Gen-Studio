---
id: "command-line"
title: "Command line and package reference"
type: "reference"
summary: "QRGS executable behavior, package scripts, runtime requirements, and the optional sign-in import command."
audience: ["MCP client users", "maintainers"]
status: "verified"
sources: [".github/workflows/publish.yml", "package.json", "src/index.ts", "src/importChromeCookies.ts", "src/config.ts", "scripts/live-web-test.mjs"]
related: ["configuration", "connect-client", "development", "local-walkthrough"]
---

# Command line and package reference

The checkout and release archive use the package name `qrgs`. The executable is `qrgs` for all distributions. The checked package version is `1.0.4`, and its declared application runtime requirement is Node.js 20 or newer. The optional Chrome sign-in import command requires Node.js 22 or newer.

## Server entry point

After building the checkout, the server entry point is:

```sh
node dist/index.js
```

An MCP client should normally launch that process and manage its standard input and output. The server uses MCP stdio transport. Startup messages, configuration warnings, and diagnostics are written to standard error. Running it in an ordinary terminal starts the MCP server; it does not provide an interactive command prompt or a web server.

The package's executable mapping points `qrgs` to `dist/index.js`. When a built checkout is installed globally, an MCP client can launch `qrgs` with no arguments. Client configuration based on an absolute path to `dist/index.js` avoids depending on a global executable lookup.

The entry point recognizes `import-chrome-cookies` as a special first positional argument. It does not implement a general command parser or standalone `--help` and `--version` modes; other arguments enter the normal MCP-server startup path.

On `SIGINT`, `SIGTERM`, or closure of standard input, the server asks its web clients to close and exits. Startup failure writes a fatal-error message and exits with status `1`.

## Distribution

The [v1.0.4 release](https://github.com/forsonny/Qi-Remote-Gen-Studio/releases/tag/v1.0.4) provides the compiled npm archive `qrgs-1.0.4.tgz` and its SHA-256 checksum. See [Connect an MCP client](../how-to/connect-client.md) for installation and registration.

Publishing a GitHub release triggers the package workflow. It checks that the tag matches `v` followed by the package version, runs `npm ci`, sets the package name to `@forsonny/qrgs` on the runner, publishes to [GitHub Packages](https://github.com/forsonny/Qi-Remote-Gen-Studio/pkgs/npm/qrgs), and queries that version with `npm view`. The registry is `https://npm.pkg.github.com`.

## Package scripts

Run these commands from the repository root:

| Command | Declared behavior |
| --- | --- |
| `npm run build` | Compile TypeScript with `tsc -p tsconfig.json` |
| `npm run typecheck` | Check TypeScript with the same project and `--noEmit` |
| `npm run start` | Run the existing `dist/index.js`; this command does not build first |
| `npm test` | Build, then run smoke, ChatGPT page-fixture, ChatGPT session-fixture, and Gemini fixture suites in sequence |
| `npm run test:live` | Build, then run the live ChatGPT test script |
| `npm run prepack` | Build; npm also invokes this lifecycle script when packing the package |

The fixture suites use local test pages. The browser fixture suites require Google Chrome. The live test script sends real prompts using a signed-in ChatGPT profile, so it is a separate operation from offline verification. See [Development and testing](../how-to/development.md) for commands appropriate to each environment.

The package allowlist includes `dist`, the QRGS SVG asset, `README.md`, and `mcp_config.example.json`. The repository documentation folder is maintained with the checkout and is not included by the current package allowlist.

## Optional sign-in import command

The supported command name is:

```sh
node dist/index.js import-chrome-cookies
```

It imports the user's own approved Chrome sign-in into the dedicated QRGS ChatGPT profile. The operation requires a Chrome session that supports user-approved remote debugging and the user's acceptance of Chrome's connection prompt. Node.js 22 or newer supplies the global WebSocket used by this command.

`CHROME_USER_DATA_DIR` selects the user's source Chrome directory when it differs from the platform default. `CHATGPT_WEB_PROFILE_DIR` selects the QRGS destination through normal configuration. The operation copies only cookies for the ChatGPT and OpenAI domains and then checks whether the imported session is signed in. Its console report distinguishes a verified sign-in from an import whose sign-in could not be verified.

The command exits with status `0` after its import procedure completes, including when it cannot verify the resulting sign-in. An import error is written to standard error and exits with status `1`. A browser window requiring sign-in can also be opened through the normal ChatGPT workflow without using this import command.

This reference describes the command's implemented scope. No personal browser session or credential was used to verify these documentation changes.

## Related reference

Use [Configuration](configuration.md) for environment variables and profile paths, [Connect an MCP client](../how-to/connect-client.md) for client setup, and the [Local walkthrough](../tutorials/local-walkthrough.md) for a guided first check.
