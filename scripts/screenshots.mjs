// Capture dashboard screenshots with a real authenticated session.
// Usage: node scripts/screenshots.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const BASE = "http://localhost:3100";
const OUT = path.join(process.cwd(), "docs", "screens");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

fs.mkdirSync(OUT, { recursive: true });

// Read the admin password generated at provisioning time.
const creds = fs.readFileSync("wave-admin-credentials.txt", "utf8");
const adminLine = creds.split("\n").find((l) => l.includes("username: admin"));
const password = adminLine.match(/password:\s*(\S+)/)[1];

const login = await fetch(`${BASE}/api/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "admin", password }),
});

if (!login.ok) {
  console.error("Login failed:", login.status, await login.text());
  process.exit(1);
}

const setCookie = login.headers.get("set-cookie") ?? "";
const token = /wave_session=([^;]+)/.exec(setCookie)?.[1];
if (!token) {
  console.error("No session cookie returned");
  process.exit(1);
}

const pages = [
  ["02-dashboard", "/dashboard"],
  ["03-employees", "/dashboard/employees"],
  ["04-monitoring", "/dashboard/monitoring"],
  ["05-analytics", "/dashboard/analytics"],
  ["06-reports", "/dashboard/reports"],
  ["07-devices", "/dashboard/devices"],
  ["08-settings", "/dashboard/settings"],
  ["09-signin", "/signin"],
];

// Chrome needs the cookie before first paint, so use a user-data-dir with a
// pre-seeded cookie jar is fragile; instead we authenticate via a header shim
// using Chrome's --headless=new with a temporary profile and a script.
// Simplest reliable path: write a tiny HTML bootstrap that navigates after
// setting document.cookie via a same-origin page — not possible for HttpOnly.
// So we instead rely on Chrome DevTools Protocol through puppeteer-free CDP.
import http from "node:http";

async function cdpScreenshot(url, outFile, tokenValue) {
  // Launch Chrome with remote debugging.
  const port = 9222 + Math.floor(Math.random() * 500);
  const profile = path.join(process.env.TEMP ?? ".", `wave-shot-${port}`);
  const chrome = spawn(CHROME, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "--window-size=1440,1100",
    "about:blank",
  ]);

  const waitFor = async (fn, ms = 15000) => {
    const start = Date.now();
    while (Date.now() - start < ms) {
      try {
        const r = await fn();
        if (r) return r;
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error("timeout waiting for CDP");
  };

  const target = await waitFor(async () => {
    const res = await fetch(`http://127.0.0.1:${port}/json/version`);
    if (!res.ok) return null;
    const json = await res.json();
    return json.webSocketDebuggerUrl ? json : null;
  });

  // Create a page target.
  const newPage = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, {
    method: "PUT",
  }).catch(() => null);
  let pageInfo = newPage && newPage.ok ? await newPage.json() : null;
  if (!pageInfo) {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    pageInfo = list.find((t) => t.type === "page");
  }

  const ws = new WebSocket(pageInfo.webSocketDebuggerUrl);
  let msgId = 0;
  const pending = new Map();
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg.result);
      pending.delete(msg.id);
    }
  });
  await new Promise((r) => ws.addEventListener("open", r));
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = ++msgId;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send("Network.enable");
  await send("Network.setCookie", {
    name: "wave_session",
    value: tokenValue,
    domain: "localhost",
    path: "/",
    httpOnly: true,
  });
  await send("Page.enable");
  await send("Page.navigate", { url });
  await new Promise((r) => setTimeout(r, 3500));

  const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  if (shot?.data) {
    fs.writeFileSync(outFile, Buffer.from(shot.data, "base64"));
    console.log("captured", path.basename(outFile));
  } else {
    console.error("no image data for", url);
  }

  ws.close();
  chrome.kill();
  await new Promise((r) => setTimeout(r, 400));
  try {
    fs.rmSync(profile, { recursive: true, force: true });
  } catch {}
  void target;
}

for (const [name, pathname] of pages) {
  await cdpScreenshot(`${BASE}${pathname}`, path.join(OUT, `${name}.png`), token);
}

console.log("done");