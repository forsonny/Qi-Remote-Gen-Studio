import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { request } from "node:http";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

import type { GeminiJob, GeminiReply } from "./geminiWeb.js";

export async function geminiEndpoint(profile: string, provider = "gemini") {
  await mkdir(provider === "gemini" ? profile : dirname(profile), { recursive: true, mode: 0o700 });
  const file = profile + (provider === "gemini" ? ".ipc-key" : ".chatgpt-ipc-key");
  let key = randomBytes(32).toString("hex");
  try {
    await writeFile(file, key, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    key = await readFile(file, "utf8");
    if (!key) {
      await delay(50);
      key = await readFile(file, "utf8");
    }
  }
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error("Invalid browser worker key.");
  const id = createHash("sha256").update(key).digest("hex").slice(0, 32);
  const socketPath = process.platform === "win32" ? `\\\\.\\pipe\\${provider}-${id}` : profile + (provider === "gemini" ? ".sock" : ".chatgpt.sock");
  return { socketPath, key };
}

export async function requestGemini(profile: string, job: GeminiJob, signal: AbortSignal): Promise<GeminiReply> {
  const { socketPath, key } = await geminiEndpoint(profile);
  const start = Date.now();
  const deadline = start + job.args.timeoutSeconds * 1000;
  let started = false;
  for (;;) {
    signal.throwIfAborted();
    try {
      return await new Promise<GeminiReply>((resolve, reject) => {
        const req = request({ socketPath, method: "POST", agent: false, signal, headers: { authorization: key } }, (res) => {
          let body = "";
          res.setEncoding("utf8");
          res.on("data", chunk => { body += chunk; });
          res.on("error", reject);
          res.on("end", () => {
            try { resolve(JSON.parse(body)); } catch { reject(new Error("Invalid Gemini worker response.")); }
          });
        });
        req.on("error", reject);
        req.end(JSON.stringify({ ...job, deadline }));
      });
    } catch (error) {
      if (!["ENOENT", "ECONNREFUSED"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
      if (!started) {
        const worker = fileURLToPath(new URL("./geminiWorker.js", import.meta.url));
        const child = spawn(process.execPath, [worker, profile], { detached: true, windowsHide: true, stdio: "ignore" });
        child.unref();
        started = true;
      }
      if (Date.now() - start > 10000) throw new Error("Gemini browser worker did not start.");
      await delay(100, undefined, { signal });
    }
  }
}
