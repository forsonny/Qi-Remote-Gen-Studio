import { createServer } from "node:http";
import { chromium, type BrowserContext, type Page } from "patchright";
import { geminiEndpoint } from "./geminiClient.js";
import { isGeminiConversationUrl, runGeminiPage, type GeminiJob, type GeminiReply } from "./geminiWeb.js";

const profile = process.argv[2];
const { socketPath, key } = await geminiEndpoint(profile);
let browser: Promise<BrowserContext> | undefined;
let closing = Promise.resolve();
let active = 0;
const conversations = new Set<string>();
let idle: NodeJS.Timeout;

const server = createServer(async (req, res) => {
  if (req.method !== "POST" || req.headers.authorization !== key) {
    res.writeHead(403).end();
    return;
  }
  clearTimeout(idle);
  active++;
  const cancelled = new AbortController();
  res.on("close", () => cancelled.abort());
  let page: Page | undefined;
  let reserved: string | undefined;
  let signal: AbortSignal | undefined;
  const abort = () => void page?.close().catch(() => undefined);
  const reply: GeminiReply = {};
  try {
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) body += chunk;
    const job: GeminiJob & { deadline: number } = JSON.parse(body);
    const url = job.args.conversationUrl;
    if (url) {
      if (!isGeminiConversationUrl(url)) throw new Error("Invalid Gemini conversation URL.");
      if (conversations.has(url)) throw new Error("This Gemini conversation is already in use. Retry after the other call finishes.");
      conversations.add(url);
      reserved = url;
    }
    const remaining = Math.max(0, job.deadline - Date.now());
    signal = AbortSignal.any([cancelled.signal, AbortSignal.timeout(remaining)]);
    await closing;
    signal.throwIfAborted();
    browser ??= chromium.launchPersistentContext(profile, {
      channel: "chrome", headless: true, chromiumSandbox: true, acceptDownloads: true, timeout: remaining,
    }).catch(() => {
      throw new Error("Cannot start Gemini. Install Google Chrome and close other windows using the dedicated Gemini profile.");
    });
    const context = await browser;
    signal.throwIfAborted();
    page = await context.newPage();
    signal.addEventListener("abort", abort, { once: true });
    signal.throwIfAborted();
    reply.result = await runGeminiPage(page, job, signal);
  } catch (error) {
    reply.error = signal?.aborted ? "Gemini call timed out." : error instanceof Error ? error.message : String(error);
  } finally {
    if (page && isGeminiConversationUrl(page.url())) reply.url = page.url();
    signal?.removeEventListener("abort", abort);
    await page?.close().catch(() => undefined);
    if (reserved) conversations.delete(reserved);
    if (--active === 0) {
      if (browser) {
        closing = browser.then(context => context.close()).catch(() => undefined);
        browser = undefined;
      }
      idle = setTimeout(() => server.close(), 2000);
    }
    res.end(JSON.stringify(reply));
  }
});

server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EADDRINUSE") throw error;
});
server.listen(socketPath, () => {
  idle = setTimeout(() => server.close(), 10000);
});
