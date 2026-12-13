import { spawn } from "node:child_process";
import { once } from "node:events";
import { connect, type Socket } from "node:net";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import type { AppConfig } from "../config.js";
import type { BrowserVisibilityOptions, BrowserVisibilityStatus, ChatGptWebBackend } from "./chatgptWeb.js";
import { geminiEndpoint } from "./geminiClient.js";
import type { BackendStatus, GenerateImageArgs, GenerateImageResult, ImageBackend } from "./types.js";

export class ChatGptClient implements ImageBackend {
  readonly name = "chatgpt-web";
  private connection?: Promise<Socket>;
  private sequence = 0;
  private pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();

  constructor(private readonly config: AppConfig) {}

  private async open(): Promise<Socket> {
    const profile = this.config.web.profileDir;
    const { socketPath, key } = await geminiEndpoint(profile, "chatgpt");
    const deadline = Date.now() + 10000;
    let started = false;
    for (;;) {
      const socket = connect(socketPath);
      try {
        await once(socket, "connect");
      } catch (error) {
        if (!["ENOENT", "ECONNREFUSED"].includes((error as NodeJS.ErrnoException).code ?? "") || Date.now() >= deadline) throw error;
        if (!started) {
          const worker = fileURLToPath(new URL("./chatgptWorker.js", import.meta.url));
          spawn(process.execPath, [worker, profile], { detached: true, windowsHide: true, stdio: "ignore" }).unref();
          started = true;
        }
        await delay(100);
        continue;
      }
      socket.on("error", () => socket.destroy());
      socket.once("close", () => {
        this.connection = undefined;
        for (const call of this.pending.values()) call.reject(new Error("ChatGPT browser worker disconnected."));
        this.pending.clear();
      });
      createInterface({ input: socket }).on("line", line => {
        const { id, log, error, result } = JSON.parse(line);
        if (log) return console.error(log);
        const call = this.pending.get(id);
        this.pending.delete(id);
        if (error) call?.reject(new Error(error));
        else call?.resolve(result);
      });
      socket.write(JSON.stringify({ key, web: this.config.web, outputRoot: this.config.outputRoot }) + "\n");
      return socket;
    }
  }

  private async call<T>(method: string, args?: { signal?: AbortSignal } | BrowserVisibilityOptions): Promise<T> {
    const socket = await (this.connection ??= this.open().catch(error => {
      this.connection = undefined;
      throw error;
    }));
    const signal = args && "signal" in args ? args.signal : undefined;
    signal?.throwIfAborted();
    const id = ++this.sequence;
    const cancel = () => socket.write(JSON.stringify({ cancel: id }) + "\n");
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      return await new Promise<T>((resolve, reject) => {
        this.pending.set(id, { resolve: value => resolve(value as T), reject });
        socket.write(JSON.stringify({ id, method, args: { ...args, signal: undefined } }) + "\n");
      });
    } finally {
      signal?.removeEventListener("abort", cancel);
    }
  }

  start() { return this.call<void>("start"); }
  status() { return this.call<BackendStatus>("status"); }
  generateImage(args: GenerateImageArgs) { return this.call<GenerateImageResult>("generateImage", args); }
  collect(args: Parameters<ChatGptWebBackend["collect"]>[0]) { return this.call<GenerateImageResult>("collect", args); }
  browserVisibility(args: BrowserVisibilityOptions) { return this.call<BrowserVisibilityStatus>("browserVisibility", args); }

  async close() {
    const socket = await this.connection;
    socket?.end();
  }
}
