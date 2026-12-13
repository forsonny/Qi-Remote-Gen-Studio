import { AsyncLocalStorage } from "node:async_hooks";
import { createServer, type Socket } from "node:net";
import { createInterface } from "node:readline";
import { format } from "node:util";

import { loadConfig } from "../config.js";
import { ChatGptWebBackend } from "./chatgptWeb.js";
import { geminiEndpoint } from "./geminiClient.js";

const profile = process.argv[2];
const { socketPath, key } = await geminiEndpoint(profile, "chatgpt");
const caller = new AsyncLocalStorage<Socket>();
console.error = (...args) => {
  const socket = caller.getStore();
  if (socket?.writable) socket.write(JSON.stringify({ log: format(...args) }) + "\n");
};

let clients = 0;
let idle: NodeJS.Timeout;
const server = createServer(socket => {
  clients++;
  clearTimeout(idle);
  const running = new Map<number, AbortController>();
  let backend: ChatGptWebBackend | undefined;
  socket.on("error", () => socket.destroy());
  socket.on("close", async () => {
    for (const controller of running.values()) controller.abort();
    await backend?.close();
    if (--clients === 0) idle = setTimeout(() => server.close(), 1000);
  });
  createInterface({ input: socket }).on("line", line => caller.run(socket, async () => {
    let id: number | undefined;
    try {
      const message = JSON.parse(line);
      if (!backend) {
        if (message.key !== key) return socket.destroy();
        backend = new ChatGptWebBackend({
          ...loadConfig({}), web: { ...message.web, profileDir: profile }, outputRoot: message.outputRoot,
        });
        return;
      }
      if (message.cancel) return running.get(message.cancel)?.abort();
      id = message.id;
      const controller = new AbortController();
      running.set(message.id, controller);
      const args = { ...message.args, signal: controller.signal };
      let result;
      switch (message.method) {
        case "generateImage": result = await backend.generateImage(args); break;
        case "collect": result = await backend.collect(args); break;
        case "status": result = await backend.status(); break;
        case "start": result = await backend.start(); break;
        case "browserVisibility": result = await backend.browserVisibility(args); break;
        default: throw new Error("Unknown ChatGPT operation.");
      }
      if (socket.writable) socket.write(JSON.stringify({ id, result }) + "\n");
    } catch (error) {
      if (!id) return socket.destroy();
      if (socket.writable) socket.write(JSON.stringify({ id, error: error instanceof Error ? error.message : String(error) }) + "\n");
    } finally {
      if (id) running.delete(id);
    }
  }));
});

server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EADDRINUSE") throw error;
});
server.listen(socketPath, () => {
  idle = setTimeout(() => server.close(), 10000);
});
