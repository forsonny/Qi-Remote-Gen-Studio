# Changelog

## [Unreleased]

### Added

- The `gemini-web` backend supports Gemini Images generation, reference uploads, conversation continuation and collection of the latest reply.
- Gemini uses a dedicated persistent Chrome profile and saves full-size downloads automatically in the MCP output directory.
- Multiple MCP clients can run Gemini requests concurrently in separate tabs. Each client retains its own conversation and output settings.
- ChatGPT clients can generate images in parallel using separate tabs in the dedicated browser profile. Concurrent calls targeting the same reserved conversation return a busy error.

### Changed

- Qi Remote Gen Studio (QRGS) uses `qrgs` as its npm package name, executable and MCP server ID.
- `QRGS_BACKEND`, `QRGS_MODEL` and `QRGS_OUTPUT_DIR` take precedence over their `GPT_IMAGE_*` counterparts.
- New installations store profiles under `qrgs` and images under `qrgs/output/images`. An existing `gpt-image-2-mcp` data directory remains active when the `qrgs` directory is absent.

### Fixed

- The repository omits demo recordings with local Windows account paths and unused graphics with contributor details.

- Package links point to the Qi Remote Gen Studio repository. Gemini setup uses the profile directory reported by `backend_status`. The `collect_images` description treats timeout recovery URLs as optional.

- ChatGPT locates a replacement prompt field when the page removes the selected field before typing.
