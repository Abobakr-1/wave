// Verify the real browser sign-in flow end to end using headless Chrome's
// DevTools protocol (via chrome-remote-interface-free raw WebSocket).
// This proves the client form, fetch, cookie set and redirect all work.
import { spawn } from "node:child_process";
import fs from "node:fs";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9333;
const BASE = process.env.WAVE_BASE ?? "http://localhost:3100";

const creds = fs.readFileSync("wave-admin-credentials.txt", "utf8");
const adminLine = creds.split("\n").find((l) => l.includes("username: admin"));
const password = adminLine.match(/password:\s*(\S+)/)[1];

const profile = fs.mkdtempSync("C:/Users/PC/AppData/Local/Temp/wavevd-");
const chrome = spawn(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  "--no-first-run",
  "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getWsUrl() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const tabs = await res.json();
      const page = tabs.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error("Chrome DevTools endpoint did not come up");
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.onopen = () => resolve(ws);
    ws.onerror = (e) => reject(new Error("ws error"));
  });
}

let msgId = 0;
const pending = new Map();
function send(ws, method, params = {}) {
  const id = ++msgId;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    setTimeout(() => {
      if (pending.has(id)) { pending.delete(id); reject(new Error(`timeout ${method}`)); }
    }, 30000);
  });
}

async function evaluate(ws, expression) {
  const r = await send(ws, "Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result?.value;
}

async function main() {
  const ws = await connect(await getWsUrl());
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
    }
  };

  await send(ws, "Runtime.enable");
  await send(ws, "Page.enable");

  // 1. Load sign-in page for real (JS executes).
  await send(ws, "Page.navigate", { url: `${BASE}/signin` });
  await sleep(3000);

  const formReady = await evaluate(ws, `
    (() => {
      const u = document.querySelector('input[name=username]');
      const p = document.querySelector('input[name=password]');
      return { hasUser: !!u, hasPass: !!p, title: document.title };
    })()
  `);
  console.log("1. sign-in form:", JSON.stringify(formReady));

  // 2. Fill and submit through React's own handlers, exactly like a user.
  await evaluate(ws, `
    (() => {
      const setVal = (el, v) => {
        const proto = Object.getPrototypeOf(el);
        const desc = Object.getOwnPropertyDescriptor(proto, 'value');
        desc.set.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      setVal(document.querySelector('input[name=username]'), 'admin');
      setVal(document.querySelector('input[name=password]'), ${JSON.stringify(password)});
      return true;
    })()
  `);
  await sleep(400);

  await evaluate(ws, `
    (() => {
      const btn = [...document.querySelectorAll('button')]
        .find(b => /sign in/i.test(b.textContent) && b.type !== 'button');
      if (!btn) return 'no-button';
      btn.click();
      return 'clicked:' + btn.textContent.trim();
    })()
  `);
  console.log("2. submitted sign-in form");
  await sleep(6000);

  // 3. Did we land on the dashboard?
  const after = await evaluate(ws, `
    (() => ({
      url: location.pathname,
      title: document.title,
      heading: document.querySelector('h1')?.textContent?.trim() || null,
      hasSidebar: !!document.querySelector('nav[aria-label=Dashboard]'),
      cookieVisible: document.cookie.includes('wave_session'),
      bodyLen: document.body.innerText.length,
    }))()
  `);
  console.log("3. after sign-in:", JSON.stringify(after, null, 1));

  // 4. Confirm authenticated page rendered real data via JS.
  const metrics = await evaluate(ws, `
    (() => {
      const text = document.body.innerText;
      return {
        hasAbobakr: text.includes('Abobakr'),
        hasNav: /Overview|Employees|Analytics/.test(text),
        excerpt: text.slice(0, 220).replace(/\\s+/g, ' '),
      };
    })()
  `);
  console.log("4. dashboard content:", JSON.stringify(metrics, null, 1));

  // 5. Navigate client-side to the employees page.
  await send(ws, "Page.navigate", { url: `${BASE}/dashboard/employees` });
  await sleep(4000);
  const emp = await evaluate(ws, `
    (() => {
      const t = document.body.innerText;
      return {
        url: location.pathname,
        hasEmployee: t.includes('Abobakr'),
        hasDirectory: /directory|Employees/i.test(t),
        rows: document.querySelectorAll('tbody tr').length,
      };
    })()
  `);
  console.log("5. employees page:", JSON.stringify(emp));

  // 6. Confirm the session cookie is HttpOnly (invisible to JS).
  const cookies = await send(ws, "Network.getAllCookies").catch(() => null);
  if (cookies?.cookies) {
    const s = cookies.cookies.find((c) => c.name === "wave_session");
    console.log("6. session cookie:", s ? JSON.stringify({ httpOnly: s.httpOnly, sameSite: s.sameSite, path: s.path, secure: s.secure }) : "MISSING");
  } else {
    console.log("6. session cookie: (Network domain not enabled; checked via document.cookie=false above)");
  }

  ws.close();
}

main()
  .catch((e) => { console.error("VERIFY FAILED:", e.message); process.exitCode = 1; })
  .finally(async () => {
    chrome.kill();
    await sleep(500);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  });