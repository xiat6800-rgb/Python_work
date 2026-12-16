/* probe.mjs — 定点排查渲染异常: 分别关闭水面/地形, 对比截图。
 * 用法: node tools/probe.mjs --seed 2024 --port 9380
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const args = process.argv.slice(2);
function arg(name, def) { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; }
const chromePath = arg('chrome', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe');
const port = Number(arg('port', 9380));
const outDir = path.resolve(arg('outdir', 'temp/debug-shots'));
const seed = arg('seed', '2024');
fs.mkdirSync(outDir, { recursive: true });
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-probe-'));
const indexUrl = new URL('file:///' + path.resolve('voxelcraft/index.html').replace(/\\/g, '/')).href;
const browser = spawn(chromePath, [
  '--headless=new', '--no-sandbox', '--disable-crashpad', '--disable-breakpad', '--disable-crash-reporter',
  '--noerrdialogs', '--remote-debugging-port=' + port, '--remote-allow-origins=*',
  '--user-data-dir=' + userDir, '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars', '--mute-audio',
  '--window-size=1280,720', '--force-device-scale-factor=1', 'about:blank'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitForEndpoint(ms) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try { const r = await fetch('http://127.0.0.1:' + port + '/json/version'); if (r.ok) return true; } catch (e) { }
    await sleep(250);
  }
  throw new Error('无法连接调试端口');
}
let ws = null, msgId = 0;
const pending = new Map();
function send(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('timeout ' + method)); } }, 30000);
  });
}
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) return { error: (r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text };
  return { value: r.result && r.result.value };
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(path.join(outDir, name), Buffer.from(r.data, 'base64'));
  console.log('截图 ' + name);
}

try {
  await waitForEndpoint(30000);
  const t = await (await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' })).json();
  ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws fail')); setTimeout(() => rej(new Error('ws timeout')), 8000); });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.reject(new Error(m.error.message)); else p.resolve(m.result); }
  };
  await send('Page.enable');
  await send('Runtime.enable');
  const url = indexUrl + '?auto=1&seed=' + encodeURIComponent(seed) + '&dist=6&time=0.2&yaw=0.9&pitch=-0.08';
  await send('Page.navigate', { url });
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    const st = (await evaluate('window.__vc ? __vc.stats() : null')).value;
    if (st && st.state === 'playing' && st.drawnChunks > 5) break;
  }
  await sleep(4000);
  const st = (await evaluate('__vc.stats()')).value;
  console.log('状态: ' + JSON.stringify({ state: st.state, pos: st.pos, chunks: st.chunks, drawn: st.drawnChunks }));
  await shot('probe-1-normal.png');
  await evaluate('__vc.setRenderOpts({ skipWater: true }); true');
  await sleep(400);
  await shot('probe-2-no-water.png');
  await evaluate('__vc.setRenderOpts({ skipWater: true, skipSky: true, skipOpaque: false }); true');
  await sleep(400);
  await shot('probe-3-no-water-no-sky.png');
  await evaluate('__vc.setRenderOpts({ skipWater: false, skipSky: true, skipOpaque: true }); true');
  await sleep(400);
  await shot('probe-4-water-only.png');
  await evaluate('__vc.setRenderOpts({}); true');
} catch (err) {
  console.error('probe 出错: ' + (err.stack || err.message));
} finally {
  try { if (ws) ws.close(); } catch (e) { }
  try { browser.kill(); } catch (e) { }
  await sleep(400);
  try {
    const psDir = userDir.replace(/'/g, "''");
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('" + psDir + "') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"], { stdio: 'ignore' });
    await new Promise(r => { ps.on('exit', r); ps.on('error', r); setTimeout(r, 5000); });
  } catch (e) { }
  try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) { }
}
