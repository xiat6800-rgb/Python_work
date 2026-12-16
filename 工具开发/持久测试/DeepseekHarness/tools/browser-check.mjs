/* browser-check.mjs — 用 Chrome DevTools Protocol 在无头浏览器中加载游戏,
 * 收集控制台错误、页面状态, 并截图。
 *
 * 用法:
 *   node tools/browser-check.mjs --url "file:///.../voxelcraft/index.html?auto=1&seed=2024" --out screenshots/shot.png --wait 12000
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const args = process.argv.slice(2);
function arg(name, def) {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : def;
}

const CHROME_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
];
const chromePath = arg('chrome', CHROME_CANDIDATES.find(p => fs.existsSync(p)));
const url = arg('url');
const out = arg('out', 'screenshots/shot.png');
const waitMs = Number(arg('wait', 12000));
const port = Number(arg('port', 9333));
const width = Number(arg('width', 1280));
const height = Number(arg('height', 720));

if (!url) {
  console.error('缺少 --url');
  process.exit(2);
}
if (!chromePath) {
  console.error('找不到 Chrome/Edge, 请用 --chrome 指定路径');
  process.exit(2);
}

const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-chrome-'));
const chrome = spawn(chromePath, [
  '--headless=new',
  '--no-sandbox',
  '--disable-crashpad',
  '--disable-breakpad',
  '--disable-crash-reporter',
  '--noerrdialogs',
  '--remote-debugging-port=' + port,
  '--remote-allow-origins=*',
  '--user-data-dir=' + userDir,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-background-networking',
  '--enable-unsafe-swiftshader',
  '--use-angle=swiftshader',
  '--hide-scrollbars',
  '--mute-audio',
  '--window-size=' + width + ',' + height,
  '--force-device-scale-factor=1',
  'about:blank'
], { stdio: 'ignore' });

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function killProfileProcesses(dir) {
  return new Promise(resolve => {
    try {
      const psDir = dir.replace(/'/g, "''");
      const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('" + psDir + "') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
      ], { stdio: 'ignore' });
      ps.on('exit', resolve);
      ps.on('error', resolve);
      setTimeout(resolve, 5000);
    } catch (e) { resolve(); }
  });
}

async function waitForEndpoint(ms) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const r = await fetch('http://127.0.0.1:' + port + '/json/version');
      if (r.ok) return await r.json();
    } catch (e) { /* retry */ }
    await sleep(250);
  }
  throw new Error('无法连接 Chrome 调试端口');
}

const logs = [];
const exceptions = [];
let ws = null;
let msgId = 0;
const pending = new Map();

function send(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        reject(new Error('CDP 超时: ' + method));
      }
    }, 30000);
  });
}

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
    allowUnsafeEvalBlocks: false
  });
  if (r.exceptionDetails) {
    return { error: r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || '') };
  }
  return { value: r.result && r.result.value };
}

let exitCode = 0;
let screenshotData = null;
let finalStats = null;

try {
  await waitForEndpoint(30000);
  const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?' + encodeURIComponent(url), { method: 'PUT' })).json();
  const wsUrl = target.webSocketDebuggerUrl;
  ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('WebSocket 连接失败'));
    setTimeout(() => reject(new Error('WebSocket 连接超时')), 10000);
  });
  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch (e) { return; }
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.consoleAPICalled') {
      const text = (msg.params.args || []).map(a => a.value !== undefined ? String(a.value) : a.description || '').join(' ');
      logs.push(msg.params.type + ': ' + text);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception && (d.exception.description || d.exception.value)) || d.text);
    } else if (msg.method === 'Log.entryAdded') {
      const e = msg.params.entry;
      if (e.level === 'error') logs.push('log-error: ' + e.text);
    }
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.navigate', { url });
  await sleep(1200);

  const deadline = Date.now() + waitMs;
  let lastStats = null;
  let lastStatsPrev = null;
  let stable = 0;
  while (Date.now() < deadline) {
    await sleep(500);
    const res = await evaluate('window.__vc ? JSON.stringify(window.__vc.stats()) : null');
    if (res.value) {
      try {
        const st = JSON.parse(res.value);
        lastStats = st;
        if (st.state === 'playing') {
          if (lastStatsPrev && st.chunks === lastStatsPrev.chunks && st.drawnChunks > 0) stable++;
          else stable = 0;
        }
        lastStatsPrev = st;
        if (st.state === 'playing' && stable >= 4) break;
      } catch (e) { /* ignore */ }
    }
  }
  finalStats = await evaluate('window.__vc ? JSON.stringify(window.__vc.stats(), null, 2) : "no __vc"');
  if (finalStats.value) {
    try { finalStats = JSON.parse(finalStats.value); } catch (e) { /* keep string */ }
  }

  // 可选: 截图前执行一段页面脚本 (例如传送/调整视角)
  const evalExpr = arg('eval', null);
  if (evalExpr) {
    const r = await evaluate(evalExpr);
    console.log('eval: ' + JSON.stringify(r));
    await sleep(Number(arg('evalwait', 8000)));
    const after = await evaluate('window.__vc ? JSON.stringify(window.__vc.stats()) : null');
    if (after.value) {
      try { finalStats = JSON.parse(after.value); } catch (e) { /* ignore */ }
    }
  }

  const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  screenshotData = shot.data;
} catch (err) {
  console.error('检查过程出错: ' + err.message);
  exitCode = 1;
} finally {
  try { if (ws) ws.close(); } catch (e) { /* ignore */ }
  try { chrome.kill(); } catch (e) { /* ignore */ }
  await sleep(400);
  await killProfileProcesses(userDir);
  await sleep(400);
  try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
}

if (screenshotData) {
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, Buffer.from(screenshotData, 'base64'));
  console.log('截图已保存: ' + path.resolve(out));
}
console.log('--- 页面状态 ---');
console.log(JSON.stringify(finalStats, null, 2));
console.log('--- 控制台日志 (' + logs.length + ') ---');
logs.slice(-40).forEach(l => console.log(l));
console.log('--- 异常 (' + exceptions.length + ') ---');
exceptions.slice(-20).forEach(e => console.log(e));

if (exceptions.length > 0) exitCode = 1;
if (finalStats && finalStats.ui && finalStats.ui.fatal) exitCode = 1;
process.exit(exitCode);
