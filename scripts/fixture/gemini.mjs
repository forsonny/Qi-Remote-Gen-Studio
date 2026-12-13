import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "patchright";

const launch = chromium.launchPersistentContext.bind(chromium);
const tmp = process.env.GEMINI_FIXTURE;
const html = `<!doctype html>
<textarea aria-label="Enter a prompt for Gemini" id="promptBox"></textarea>
<button>Upload &amp; tools</button>
<button role="menuitem" onclick="file.click()">Upload files</button>
<input type="file" hidden id="file" onchange="removeFile.hidden=false">
<button id="removeFile" hidden>Remove attachment</button>
<button id="send">Send message</button>
<main id="thread"></main>
<script>
function reply(width) {
  const el = document.createElement("model-response");
  thread.append(el);
  if(width) {
    el.innerHTML = '<single-image><button></button><button>More options</button></single-image>';
    el.querySelector("single-image").lastChild.onclick = () => {
      const a = document.createElement("a"), c = document.createElement("canvas");
      c.width = width;
      a.href = c.toDataURL(); a.download = "server-name.png"; a.role = "menuitem";
      a.textContent = "Download"; document.body.append(a);
    };
  }
  if (!width) el.innerHTML = "<message-content>Text only</message-content>";
  el.insertAdjacentHTML("beforeend", "<button>Good response</button>");
}
if(location.pathname.startsWith('/app/')) reply(640);
send.onclick = () => {
  if (promptBox.value === "hold") {
    fetch("/hold");
    return;
  }
  if (promptBox.value === "survive") fetch("/survive");
  const pair = promptBox.value.match(/^pair-(a|b)$/);
  history.replaceState({}, "", pair ? "/app/" + pair[1] : location.pathname === "/image" ? "/app/test" : location.pathname);
  if (pair) {
    const channel = new BroadcastChannel("pair");
    const timer = setInterval(() => channel.postMessage("ready"), 100);
    channel.onmessage = () => {
      channel.postMessage("ready");
      clearInterval(timer);
      channel.close();
      reply(pair[1] === "a" ? 700 : 800);
      send.textContent = "Send message";
    };
    return;
  }
  send.textContent = "Stop response";
  setTimeout(() => {
    reply(promptBox.value === "text" ? 0 : file.files.length ? 1024 : 640);
    send.textContent = "Send message";
  }, promptBox.value === "survive" ? 1500 : 200);
};
</script>`;

chromium.launchPersistentContext = async (dir, options) => {
  assert.equal(dir, process.env.GEMINI_FIXTURE_PROFILE);
  assert.notEqual(dir, path.join(tmp, "qrgs", "profile"));
  assert.equal(options.headless, true);
  assert.equal(options.acceptDownloads, true);
  const context = await launch(dir, options);
  appendFileSync(path.join(tmp, "starts"), "x");
  const starts = readFileSync(path.join(tmp, "starts"), "utf8").length;
  await context.route("**/*", (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === "/hold" || pathname === "/survive") {
      appendFileSync(path.join(tmp, pathname.slice(1)), "x");
      return route.fulfill({ body: "ok" });
    }
    const signedIn = route.request().headers().cookie?.includes("fixture=yes");
    return route.fulfill({
      contentType: "text/html",
      headers: starts === 1 ? { "set-cookie": "fixture=yes; Max-Age=3600; Path=/; Secure" } : {},
      body: !existsSync(path.join(tmp, "signed-out")) && (starts === 1 || signedIn) ? html : "<button>Sign in</button>",
    });
  });
  return context;
};
