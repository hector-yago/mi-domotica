// Arnés e2e sin dependencias: Edge o Chrome sin cabeza controlado por CDP (WebSocket nativo de Node 22) + servidor local de la app.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
export const findBrowser = () => process.env.BROWSER_PATH || CANDIDATES.find((p) => existsSync(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function startApp(port) {
  const proc = spawn(process.execPath, ['serve.mjs', String(port)], { cwd: new URL('../../', import.meta.url), stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`http://localhost:${port}/`)).ok) break;
    } catch {
      await sleep(100);
    }
  }
  return { url: `http://localhost:${port}/`, stop: () => proc.kill() };
}

export async function launchBrowser() {
  const exe = findBrowser();
  if (!exe) throw new Error('No se encontró Edge ni Chrome (usa BROWSER_PATH).');
  const dir = mkdtempSync(join(tmpdir(), 'md-e2e-'));
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--disable-gpu', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('El navegador no arrancó')), 15000);
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(t);
        resolve(m[1]);
      }
    });
  });
  const origin = new URL(wsUrl);
  const port = origin.port;

  async function newPage({ width = 390, height = 844, mobile = true } = {}) {
    const info = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(info.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) {
        const { res, rej } = pending.get(m.id);
        pending.delete(m.id);
        m.error ? rej(new Error(m.error.message)) : res(m.result);
      }
    };
    const send = (method, params = {}) => new Promise((res, rej) => {
      pending.set(++id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile });
    if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });

    const page = {
      send,
      async goto(url) {
        await send('Page.navigate', { url });
        await sleep(300);
      },
      async eval(expr) {
        const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'Error en eval');
        return r.result.value;
      },
      async waitFor(expr, ms = 8000) {
        const t = Date.now();
        while (Date.now() - t < ms) {
          try {
            if (await page.eval(expr)) return true;
          } catch {
            /* la página aún no está lista */
          }
          await sleep(50);
        }
        throw new Error(`Timeout esperando: ${expr}`);
      },
      click: (sel) => page.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error('No existe ${sel.replace(/'/g, '')}'); e.click(); return true; })()`),
      text: (sel) => page.eval(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`),
      /** Cambia el valor de un input/select y lanza `input` + `change` como haría un usuario. */
      setValue: (sel, v) => page.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(String(v))}; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`),
      async setOffline(offline) {
        await send('Network.enable');
        await send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      },
      async screenshot(file) {
        const { data } = await send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(file, Buffer.from(data, 'base64'));
      },
      /** Desbordamiento horizontal de la página (debe ser 0). */
      overflowX: () => page.eval('document.documentElement.scrollWidth - document.documentElement.clientWidth'),
      async close() {
        ws.close();
        await fetch(`http://127.0.0.1:${port}/json/close/${info.id}`).catch(() => {});
      },
    };
    return page;
  }

  return {
    newPage,
    async close() {
      proc.kill();
      await sleep(300);
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        /* Windows puede retener ficheros un instante */
      }
    },
  };
}
