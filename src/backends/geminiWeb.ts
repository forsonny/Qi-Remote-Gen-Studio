import { existsSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import type { Page } from "patchright";
import { requestGemini } from "./geminiClient.js";

import type { AppConfig } from "../config.js";
import { createOutputDir, writeBase64Image, writeMetadata } from "../output.js";
import { BackendUnavailableError, type BackendStatus, type GenerateImageArgs, type GenerateImageResult, type ImageBackend } from "./types.js";

const IMAGES = "https://gemini.google.com/image";

export function isGeminiConversationUrl(value: string): boolean {
  return /^https:\/\/gemini\.google\.com\/app\/[a-zA-Z0-9_-]+$/.test(value);
}

type CollectArgs = { conversationUrl: string; maxImages: number; timeoutSeconds: number; signal?: AbortSignal };

export class GeminiWebBackend implements ImageBackend {
  readonly name = "gemini-web";
  private controller?: AbortController;
  private busy = false;
  private lastUrl?: string;
  private signedIn?: boolean;

  constructor(private readonly config: AppConfig) {}

  private get loginMessage(): string {
    return `Sign in at ${IMAGES} in a separate Chrome window launched with --user-data-dir="${this.config.geminiProfileDir}", then close that window and retry.`;
  }

  async status(): Promise<BackendStatus> {
    const configured = existsSync(this.config.geminiProfileDir);
    return {
      backend: this.name,
      configured,
      ready: this.signedIn === true && !this.busy,
      message: this.busy ? "This Gemini client is busy." : this.signedIn ? "Signed in on the last call."
        : configured && this.signedIn === undefined ? "Gemini profile present. Sign-in is checked on use." : this.loginMessage,
      details: { output_root: this.config.outputRoot, profile_dir: this.config.geminiProfileDir, last_conversation_url: this.lastUrl },
    };
  }

  async close(): Promise<void> {
    this.controller?.abort();
  }

  generateImage(args: GenerateImageArgs): Promise<GenerateImageResult> {
    return this.run(args);
  }

  collect(args: CollectArgs): Promise<GenerateImageResult> {
    return this.run(args);
  }

  private async run(args: GenerateImageArgs | CollectArgs): Promise<GenerateImageResult> {
    const generate = "prompt" in args;
    const url = args.conversationUrl || (generate && args.conversationMode === "continue" ? this.lastUrl : undefined);
    if (url && !isGeminiConversationUrl(url)) throw new Error("Invalid Gemini conversation URL.");
    if (this.busy) throw new Error("This Gemini client is busy. Retry after the current call finishes.");
    this.busy = true;
    const controller = new AbortController();
    this.controller = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(args.timeoutSeconds * 1000 + 1000), ...(args.signal ? [args.signal] : [])]);
    try {
      const reply = await requestGemini(this.config.geminiProfileDir, {
        args: generate ? { ...args, conversationUrl: url, signal: undefined } : { ...args, signal: undefined },
        outputRoot: this.config.outputRoot,
      }, signal);
      if (reply.url && isGeminiConversationUrl(reply.url)) this.lastUrl = reply.url;
      if (reply.error === "Sign-in required.") {
        this.signedIn = false;
        throw new BackendUnavailableError(this.loginMessage, this.name);
      }
      if (!reply.result) throw new Error((reply.error || "Gemini call failed.") + (reply.url ? ` Conversation: ${reply.url}` : ""));
      this.signedIn = true;
      return reply.result;
    } catch (error) {
      if (signal.aborted) throw new Error(args.signal?.aborted || controller.signal.aborted ? "Gemini call cancelled." : "Gemini call timed out.");
      throw error;
    } finally {
      this.controller = undefined;
      this.busy = false;
    }
  }
}

export type GeminiJob = { args: GenerateImageArgs | CollectArgs; outputRoot: string };
export type GeminiReply = { result?: GenerateImageResult; error?: string; url?: string };

export async function runGeminiPage(page: Page, { args, outputRoot }: GeminiJob, signal: AbortSignal): Promise<GenerateImageResult> {
  const generate = "prompt" in args;
  const url = args.conversationUrl;
  const timeout = args.timeoutSeconds * 1000;
  page.setDefaultTimeout(timeout);
  await page.goto(url ?? IMAGES, { waitUntil: "domcontentloaded" });
  const composer = page.getByRole("textbox", { name: "Enter a prompt for Gemini" });
  const login = page.getByRole("button", { name: "Sign in", exact: true });
  await composer.or(login).first().waitFor({ state: "visible" });
  if (!await composer.isVisible() || await login.isVisible()) throw new Error("Sign-in required.");

  const replies = page.locator("model-response");
  const stop = page.getByRole("button", { name: "Stop response" });
  if (url) {
    await replies.first().waitFor({ state: "attached" });
    if (page.url() !== url) throw new Error("Gemini did not open the requested conversation.");
    await stop.waitFor({ state: "hidden" });
  }
  if (generate) {
    const before = await replies.count();
    if (args.referenceImages?.length) {
      await page.getByRole("button", { name: "Upload & tools" }).click();
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"),
        page.getByRole("menuitem", { name: /^Upload files/ }).click(),
      ]);
      await chooser.setFiles(args.referenceImages);
      await page.getByRole("button", { name: "Remove attachment" }).nth(args.referenceImages.length - 1).waitFor();
    }
    await composer.fill(args.prompt);
    signal.throwIfAborted();
    await page.getByRole("button", { name: "Send message" }).click();
    await replies.nth(before).waitFor({ state: "attached" });
  }
  const latest = replies.nth((await replies.count()) - 1);
  const images = latest.locator("single-image");
  await latest.getByRole("button", { name: "Good response" }).waitFor({ state: "attached" });
  await stop.waitFor({ state: "hidden" });
  if (!await images.count() && (await latest.locator("message-content").allTextContents()).join("").trim()) {
    throw new Error("Gemini replied without an image.");
  }
  await images.first().waitFor({ state: "visible" });
  const conversationUrl = page.url();
  if (!isGeminiConversationUrl(conversationUrl)) throw new Error("Gemini did not return a conversation URL.");
  const prompt = generate ? args.prompt : "Collected Gemini images";
  const outputDir = await createOutputDir(outputRoot, prompt);
  const saved = [];
  try {
    const count = Math.min(generate ? args.n : args.maxImages, await images.count());
    for (let i = 0; i < count; i++) {
      await images.nth(i).hover();
      await images.nth(i).getByRole("button", { name: "More options", exact: true }).click();
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("menuitem", { name: /^Download( full size)?$/i }).click(),
      ]);
      const data = await readFile(await download.path());
      const mimeType = data.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ? "image/jpeg"
        : data.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ? "image/png"
        : data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP" ? "image/webp" : undefined;
      if (!mimeType) throw new Error("Gemini download was not a JPEG, PNG or WebP image.");
      signal.throwIfAborted();
      const path = await writeBase64Image({ base64: data.toString("base64"), outputDir, index: i + 1, mimeType });
      saved.push({ path, mimeType });
    }
    const metadata = {
      backend: "gemini-web", prompt, created_at: new Date().toISOString(), images: saved,
      conversation_url: conversationUrl, conversation_mode: generate ? (url ? "continue" : "new") : "collect",
      reference_images: generate ? args.referenceImages ?? [] : [],
    };
    signal.throwIfAborted();
    await writeMetadata(outputDir, metadata);
    const warnings = generate && args.conversationMode === "continue" && !url ? ["No previous Gemini conversation. Started a new chat."] : [];
    return { status: "saved", backend: "gemini-web", prompt, outputDir, images: saved, primaryImage: saved[0], metadata, warnings };
  } catch (error) {
    await rm(outputDir, { recursive: true, force: true });
    throw error;
  }
}
