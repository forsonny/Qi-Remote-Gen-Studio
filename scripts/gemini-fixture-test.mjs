import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../dist/config.js";
import { createBackends, generateWithSelectedBackend } from "../dist/backends/resolve.js";
import { pngWidth } from "./fixture/chatgpt-fixture.mjs";

const tmp = await mkdtemp(path.join(os.tmpdir(), "gemini-web-"));
if (process.platform === "darwin") process.env.HOME = tmp;
const config = loadConfig({ QRGS_BACKEND: "gemini-web", LOCALAPPDATA: tmp, XDG_DATA_HOME: tmp, QRGS_OUTPUT_DIR: path.join(tmp, "out") });
assert.ok(config.geminiProfileDir.startsWith(tmp + path.sep));
const backends = createBackends(config);
const gemini = backends["gemini-web"];
process.env.GEMINI_FIXTURE = tmp;
process.env.GEMINI_FIXTURE_PROFILE = config.geminiProfileDir;
process.env.NODE_OPTIONS = "--import=" + new URL("./fixture/gemini.mjs", import.meta.url).href;
const starts = async () => (await readFile(path.join(tmp, "starts"), "utf8").catch(() => "")).length;

const generate = (prompt, extra = {}) => generateWithSelectedBackend({
  backends, selection: config.defaultBackend,
  args: { prompt, n: 1, conversationMode: "new", outputFormat: "png", timeoutSeconds: 15, ...extra },
});
try {
  assert.equal((await gemini.status()).ready, false);
  await assert.rejects(generate("wrong site", { conversationUrl: "https://chatgpt.com/c/test" }), /Invalid Gemini/);
  assert.equal(await starts(), 0);
  const first = await generate("first");
  assert.equal(first.backend, "gemini-web");
  assert.equal(first.metadata.conversation_url, "https://gemini.google.com/app/test");
  assert.equal(pngWidth(await readFile(first.primaryImage.path)), 640);
  const edit = await generate("edit", { conversationMode: "continue", referenceImages: [first.primaryImage.path] });
  assert.equal(await starts(), 2);
  assert.equal(edit.metadata.conversation_url, first.metadata.conversation_url);
  assert.equal(pngWidth(await readFile(edit.primaryImage.path)), 1024);
  await assert.rejects(generate("text", { conversationUrl: first.metadata.conversation_url }), /without an image/);
  assert.equal((await readdir(config.outputRoot)).length, 2);
  const saved = await gemini.collect({ conversationUrl: first.metadata.conversation_url, maxImages: 1, timeoutSeconds: 15 });
  assert.equal(saved.metadata.conversation_mode, "collect");
  assert.equal(pngWidth(await readFile(saved.primaryImage.path)), 640);
  const clients = ["a", "b"].map(name => new Client({ name, version: "1.0.0" }));
  try {
    await Promise.all(clients.map((client, i) => client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../dist/index.js", import.meta.url))],
      env: { ...process.env, QRGS_BACKEND: "gemini-web", LOCALAPPDATA: tmp, XDG_DATA_HOME: tmp, QRGS_OUTPUT_DIR: path.join(tmp, "client" + i) },
    }))));
    const before = await starts();
    const results = await Promise.all(clients.map((client, i) => client.callTool({
      name: "generate_image", arguments: { prompt: i ? "pair-b" : "pair-a", return_images: "none", timeout_seconds: 30 },
    })));
    assert.equal(await starts(), before + 1);
    for (const [i, result] of results.entries()) {
      assert.ok(!result.isError, result.content[0].text);
      const data = result.structuredContent;
      assert.equal(path.dirname(data.output_dir), path.join(tmp, "client" + i));
      assert.equal(pngWidth(await readFile(data.image_path)), i ? 800 : 700);
      assert.equal(data.conversation_url, "https://gemini.google.com/app/" + (i ? "b" : "a"));
      const status = await clients[i].callTool({ name: "backend_status", arguments: {} });
      assert.equal(status.structuredContent.statuses[0].details.last_conversation_url, data.conversation_url);
    }
    console.log("PASS simultaneous MCP clients in separate tabs with isolated output and conversation state");

    const waitForPrompt = async name => {
      for (let i = 0; i < 100; i++) {
        if (await readFile(path.join(tmp, name), "utf8").catch(() => "")) return;
        await delay(100);
      }
      assert.fail("Prompt did not arrive: " + name);
    };
    const conversation_url = results[0].structuredContent.conversation_url;
    const held = clients[0].callTool({ name: "generate_image", arguments: { prompt: "hold", conversation_url } }).catch(() => undefined);
    await waitForPrompt("hold");
    const conflict = await clients[1].callTool({ name: "generate_image", arguments: { prompt: "conflict", conversation_url } });
    assert.equal(conflict.isError, true);
    assert.match(conflict.content[0].text, /conversation is already in use/);
    const survivor = clients[1].callTool({ name: "generate_image", arguments: { prompt: "survive", conversation_mode: "continue" } });
    await waitForPrompt("survive");
    await clients[0].close();
    await held;
    const continued = await survivor;
    assert.ok(!continued.isError, continued.content[0].text);
    assert.equal(continued.structuredContent.conversation_url, results[1].structuredContent.conversation_url);
    assert.equal((await readdir(path.join(tmp, "client0"))).length, 1);
    console.log("PASS same-chat conflict and independent continuation after the first client exits");
  } finally {
    await Promise.all(clients.map(client => client.close()));
  }
  await writeFile(path.join(tmp, "signed-out"), "yes");
  await assert.rejects(generate("signed out"), /Sign in at https:\/\/gemini/);
  assert.equal((await gemini.status()).ready, false);
  console.log("PASS Gemini isolated profile, restart, download, reference edit, latest response, collection and URL validation");
} finally {
  await gemini.close();
  await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
