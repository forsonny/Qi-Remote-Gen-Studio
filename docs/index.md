---
id: home
title: Qi Remote Gen Studio documentation
type: index
summary: Learn QRGS, complete image workflows, look up its MCP contract, and understand its backend design.
audience: [users, agent authors, maintainers]
status: verified
sources: [package.json, src/index.ts, src/config.ts, src/importChromeCookies.ts, src/backends/resolve.ts]
related: [local-walkthrough, connect-client, choose-backend, mcp-tools, configuration, output-files, architecture, docs-maintenance]
---

# Qi Remote Gen Studio documentation

Qi Remote Gen Studio (QRGS) is a local TypeScript MCP server for generating, editing, collecting, and listing images. It connects to the OpenAI API, ChatGPT website, or Gemini website, saves results on the server's filesystem, and returns image paths and metadata to its MCP client.

These pages describe QRGS **1.0.4**, with application source matching revision `54e96995bd23cbb5ef4841c73e574ac069da3319`. The declared Node requirement is version 20 or newer. The optional Chrome sign-in import command requires Node 22 or newer.

## Start with your goal

| Your goal | Read |
| --- | --- |
| Learn the server and MCP result shape without a provider account | [Exercise QRGS locally](tutorials/local-walkthrough.md) |
| Connect your MCP client | [Connect an MCP client](how-to/connect-client.md) |
| Select an execution path | [Choose a backend](how-to/choose-backend.md) |
| Use ChatGPT with its dedicated browser profile | [Use the ChatGPT backend](how-to/chatgpt-workflow.md) |
| Use Gemini through its dedicated Chrome profile | [Use the Gemini backend](how-to/gemini-workflow.md) |
| Continue an existing image conversation or recover a completed result | [Continue and collect images](how-to/continue-and-collect.md) |
| Diagnose setup or generation problems | [Troubleshoot QRGS](how-to/troubleshooting.md) |

## Look up the contract

- [MCP tools](reference/mcp-tools.md): arguments, defaults, bounds, results, warnings, and failure behavior.
- [Configuration](reference/configuration.md): environment settings, legacy aliases, output roots, and profiles.
- [Saved files](reference/output-files.md): filenames, metadata, listing behavior, and returned image records.
- [Command line](reference/command-line.md): entry points and development commands.

The tool names are `generate_image`, `backend_status`, `browser_visibility`, `collect_images`, and `list_generations`. They are MCP tools, not standalone shell subcommands.

## Understand and maintain QRGS

Read [Architecture and backend lifecycle](explanation/architecture.md) for the relationship between MCP clients, backend selection, shared browser workers, conversation state, and saved files.

For changes, follow [Local development and testing](how-to/development.md) and [Update and rebuild the documentation](how-to/docs-maintenance.md).

## Review and execution status

The live checks use Codex with the local stdio server and existing signed-in ChatGPT and Gemini profiles. They cover discovery of all five tools, status, generation, follow-ups and collection. For each provider, the collected image matches the SHA-256 digest of the follow-up image. First-time sign-in, account challenges and third-party client setup remain outside these checks.

A successful local mock test does not establish current compatibility with the live ChatGPT or Gemini website. Similarly, API `ready` means a key is configured, not that the provider accepted it. Model names and request options described here are the repository's configuration and request behavior; account access and service availability remain separate checks.

## Read as an agent

Start with `docs/manifest.json` or `docs/manifest.yaml`. Select a stable page ID using its type, summary, and audience, then read that page's complete `body_markdown` in `docs/content.json` or `docs/content.yaml`. You can also read the canonical Markdown directly.

Records include review status, repository evidence paths, related page IDs, headings, and the SHA-256 of the Markdown source. JSON and YAML pairs describe the same values. A source hash identifies a documentation revision; it does not certify a claim or automatically detect changed application behavior.

## Read in a browser

Open `docs/site/index.html` and keep the complete `docs/site/` folder together. It contains HTML pages, local CSS and search scripts, copies of the exports, schemas, and Markdown source downloads. Reading and navigation are available before scripts run; search requires JavaScript.

The generated site is a local artifact. Hosting it is a separate project action.
