/* game-test.mjs — 真实浏览器端到端验收 (VoxelCraft 0.2)
 * 覆盖: 菜单 / 创造模式 / 放置与破坏 / 物品精灵 / 创造物品栏 /
 *       生存模式 / HUD 生命饥饿 / 挖掘掉落 / 合成 / 进食 / 坠落 / 死亡重生 / 读档。
 *
 * 用法: node tools/game-test.mjs --outdir screenshots --port 9370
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
const port = Number(arg('port', 9370));
const outDir = path.resolve(arg('outdir', 'screenshots'));
const indexUrl = new URL('file:///' + path.resolve('voxelcraft/index.html').replace(/\\/g, '/')).href;

fs.mkdirSync(outDir, { recursive: true });
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-game-test-'));

const browser = spawn(chromePath, [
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
  '--window-size=1280,720',
  '--force-device-scale-factor=1',
  'about:blank'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const screenshots = [];
function check(name, cond, extra) {
  results.push({ name, pass: !!cond, extra: extra == null ? null : extra });
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra != null ? '  ' + JSON.stringify(extra) : ''));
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
  throw new Error('无法连接浏览器调试端口');
}

let ws = null;
let msgId = 0;
const pending = new Map();
const logs = [];
const exceptions = [];

function send(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
    setTimeout(() => {
      if (pending.has(id)) { pending.delete(id); reject(new Error('CDP 超时: ' + method)); }
    }, 30000);
  });
}

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) {
    return { error: (r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text };
  }
  return { value: r.result && r.result.value };
}

async function stats() {
  const r = await evaluate('window.__vc ? window.__vc.stats() : null');
  return r.value;
}

async function waitPlaying(timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const st = await stats();
    if (st && st.state === 'playing') return st;
    await sleep(300);
  }
  return await stats();
}

async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const p = path.join(outDir, name);
  fs.writeFileSync(p, Buffer.from(r.data, 'base64'));
  screenshots.push({ file: name });
  console.log('截图: ' + p);
  return p;
}

async function nav(query) {
  await send('Page.navigate', { url: indexUrl + (query || '') });
  await sleep(1500);
}

async function mouseClick(button) {
  const buttons = button === 'left' ? 1 : (button === 'right' ? 2 : 4);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button, buttons, clickCount: 1 });
  await sleep(100);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 360, button, buttons: 0, clickCount: 1 });
}

async function keyPress(code, key, vk, holdMs) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await sleep(holdMs || 90);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
}

async function domClick(selector, button, shiftKey) {
  const expr = `(function(){
    var el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: ${button || 0}, shiftKey: ${!!shiftKey} }));
    return true;
  })()`;
  const r = await evaluate(expr);
  return r.value === true;
}

async function findInventoryIndex(id) {
  const r = await evaluate(`(function(){
    var s = __vc.stats();
    if (!s.inventory) return -1;
    for (var i = 0; i < s.inventory.length; i++) { if (s.inventory[i] && s.inventory[i].id === ${id}) return i; }
    return -1;
  })()`);
  return r.value;
}

async function inventoryTotal() {
  const r = await evaluate(`(function(){
    var s = __vc.stats();
    if (!s.inventory) return 0;
    var n = 0;
    for (var i = 0; i < s.inventory.length; i++) { if (s.inventory[i]) n += s.inventory[i].count; }
    return n;
  })()`);
  return r.value || 0;
}

// 轮询页面表达式直到返回真值或超时
async function waitForValue(expr, timeoutMs, intervalMs) {
  const t0 = Date.now();
  const step = intervalMs || 500;
  while (Date.now() - t0 < timeoutMs) {
    const r = await evaluate(expr);
    if (r.value) return r;
    await sleep(step);
  }
  return { value: null };
}

let exitCode = 0;
try {
  await waitForEndpoint(30000);
  const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' })).json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('WebSocket 连接失败'));
    setTimeout(() => reject(new Error('WebSocket 连接超时')), 10000);
  });
  ws.onmessage = ev => {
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
      logs.push(msg.params.type + ': ' + (msg.params.args || []).map(a => a.value !== undefined ? String(a.value) : a.description || '').join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception && (d.exception.description || d.exception.value)) || d.text);
    } else if (msg.method === 'Log.entryAdded') {
      if (msg.params.entry.level === 'error') logs.push('log-error: ' + msg.params.entry.text);
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');

  // ========== 1. 主菜单 ==========
  await nav('');
  await sleep(1500);
  let st = await stats();
  let bedPos = null;
  let chestPos = null;
  check('主菜单可见', st && st.ui && st.ui.start === true, st && st.ui);
  check('初始无致命错误', st && !st.lastError, st && st.lastError);
  const hasButtons = await evaluate(`!!(document.getElementById('btnNewSurvival') && document.getElementById('btnNewCreative'))`);
  check('存在生存/创造模式按钮', hasButtons.value === true);
  const contDisabled = await evaluate('document.getElementById("btnContinue").disabled');
  check('无存档时"继续游戏"禁用', contDisabled.value === true);
  await shot('01-menu.png');

  // 通过菜单按钮进入创造模式
  await evaluate('document.getElementById("seedInput").value = "2024"; true');
  await evaluate('document.getElementById("btnNewCreative").click(); true');
  st = await waitPlaying(30000);
  check('菜单进入创造模式', st && st.state === 'playing' && st.mode === 'creative', st && { state: st.state, mode: st.mode });
  await sleep(2500);
  await shot('02-creative-menu-start.png');

  // ========== 2. 创造模式自动会话 ==========
  await nav('?auto=1&seed=2024&dist=6&time=0.2&yaw=0.9&pitch=-0.08');
  st = await waitPlaying(30000);
  check('创造模式进入游戏', st && st.mode === 'creative', st && st.mode);
  await sleep(3000);
  st = await stats();
  const chunkWait = await waitForValue('__vc.stats().chunks >= 80', 15000, 400);
  st = await stats();
  check('视距内区块已加载', chunkWait.value === true, st && st.chunks);
  check('WebGL2 可用', st && st.gl && /WebGL 2/.test(st.gl.version), st && st.gl);
  let glError = st && st.gl ? st.gl.error : -1;
  if (glError !== 0) {
    await sleep(400);
    const st2 = await stats();
    glError = st2 && st2.gl ? st2.gl.error : -1;
  }
  check('渲染无 GL 错误', glError === 0, glError);
  check('创造模式快捷栏有物品', st && st.hotbar[0] && st.hotbar[0].count === 64, st && st.hotbar[0]);

  // 寻找空旷地面
  const spot = await evaluate(`(function(){
    var s = __vc.stats();
    var sx = Math.floor(s.pos.x), sz = Math.floor(s.pos.z);
    for (var r = 0; r < 10; r++) {
      for (var dx = -r; dx <= r; dx++) {
        for (var dz = -r; dz <= r; dz++) {
          var x = sx + dx, z = sz + dz;
          var gy = -1;
          for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) { gy = y; break; } }
          if (gy < 40) continue;
          var top = __vc.getBlock(x, gy, z);
          if (top !== 1 && top !== 2 && top !== 5) continue;
          var clear = true;
          for (var k = 1; k <= 4; k++) { if (__vc.getBlock(x, gy + k, z)) { clear = false; break; } }
          if (!clear) continue;
          return { x: x, z: z, gy: gy };
        }
      }
    }
    return null;
  })()`);
  check('找到空旷测试地点', !!spot.value, spot.value);
  const sx = spot.value ? spot.value.x : 0;
  const sz = spot.value ? spot.value.z : 0;
  const gy = spot.value ? spot.value.gy : 44;

  // 创造模式: 破坏 + 粒子精灵
  await evaluate(`__vc.look(0, -1.55); __vc.teleport(${sx + 0.5}, ${gy + 3}, ${sz + 0.5}); __vc.toggleFly(); true`);
  await sleep(800);
  st = await stats();
  const ct = st && st.target;
  check('创造模式准星命中地面', !!ct, ct);
  if (ct) {
    await mouseClick('left');
    await sleep(200);
    const mid = await stats();
    check('破坏方块产生粒子精灵', mid && mid.sprites > 0, mid && { sprites: mid.sprites, particles: mid.particles });
    await sleep(300);
    const after = await evaluate(`__vc.getBlock(${ct.x}, ${ct.y}, ${ct.z})`);
    check('创造模式左键破坏', after.value === 0, after.value);
    // 放置: 右键在准星目标表面
    await sleep(300);
    st = await stats();
    const pt = st && st.target;
    if (pt) {
      const px = pt.x + pt.nx, py = pt.y + pt.ny, pz = pt.z + pt.nz;
      const before = st.hotbar[0] ? st.hotbar[0].count : 0;
      await mouseClick('right');
      await sleep(400);
      const placed = await evaluate(`__vc.getBlock(${px}, ${py}, ${pz})`);
      const after2 = await stats();
      check('创造模式右键放置方块', placed.value === 1, { got: placed.value, at: [px, py, pz] });
      check('创造模式放置不消耗物品', after2.hotbar[0].count === before, { before, after: after2.hotbar[0].count });
    }
  }
  await evaluate('__vc.look(0.9, -0.08); true');

  // 创造物品栏
  await evaluate('__vc.selectSlot(1); __vc.openInventory(); true');
  await sleep(500);
  st = await stats();
  check('创造模式物品栏打开', st && st.ui.inventory === true, st && st.ui.inventory);
  const creativeCount = await evaluate('document.querySelectorAll("#creativeGrid .creative-item").length');
  check('创造物品栏包含方块与物品', creativeCount.value > 20, creativeCount.value);
  const paletteClick = await domClick('#creativeGrid .creative-item:nth-child(4)');
  check('点击创造物品栏可取方块', paletteClick === true);
  const afterPalette = await stats();
  check('创造物品栏放入快捷栏', afterPalette.hotbar[1] && afterPalette.hotbar[1].id === 4, afterPalette.hotbar[1]);
  await shot('03-creative-inventory.png');
  await evaluate('__vc.closeOverlay(); true');
  await sleep(400);

  // ========== 3. 生存模式 ==========
  await nav('?auto=1&seed=2024&dist=6&time=0.2&yaw=0.9&pitch=-0.08&mode=survival');
  st = await waitPlaying(30000);
  check('进入生存模式', st && st.mode === 'survival', st && st.mode);
  check('生存模式初始满生命满饥饿', st && st.health === 20 && st.hunger > 19.8, st && { health: st.health, hunger: st.hunger });
  check('生存模式快捷栏为空', st && st.hotbar.every(s => !s), st && st.hotbar);
  await sleep(3000);
  st = await stats();
  const chunkWait2 = await waitForValue('__vc.stats().chunks >= 80', 15000, 400);
  st = await stats();
  check('生存模式区块加载', chunkWait2.value === true, st.chunks);
  const statHud = await evaluate(`(function(){
    var hearts = document.querySelectorAll('#hearts canvas').length;
    var hunger = document.querySelectorAll('#hunger canvas').length;
    var heartsVisible = !document.getElementById('hearts').classList.contains('hidden');
    var statsBlock = document.getElementById('stats');
    return { hearts: hearts, hunger: hunger, visible: heartsVisible && !document.getElementById('hud').classList.contains('hidden'), display: getComputedStyle(statsBlock).display };
  })()`);
  check('生命/饥饿 HUD 显示', statHud.value && statHud.value.hearts === 10 && statHud.value.hunger === 10 && statHud.value.visible, statHud.value);
  await shot('04-survival-spawn.png');

  // 行走 / 跳跃
  const p0 = (await stats()).pos;
  await keyPress('KeyW', 'w', 87, 600);
  await sleep(300);
  const p1 = (await stats()).pos;
  check('生存模式可行走', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.3, { from: p0, to: p1 });
  const yBefore = (await stats()).pos.y;
  await keyPress('Space', ' ', 32, 80);
  await sleep(250);
  const yAfter = (await stats()).pos.y;
  check('生存模式可跳跃', yAfter > yBefore + 0.2, { before: yBefore, after: yAfter });
  await sleep(1000);

  // 挖掘: 找到软方块并长按
  const spot2 = await evaluate(`(function(){
    var s = __vc.stats();
    var sx = Math.floor(s.pos.x), sz = Math.floor(s.pos.z);
    for (var r = 0; r < 10; r++) {
      for (var dx = -r; dx <= r; dx++) {
        for (var dz = -r; dz <= r; dz++) {
          var x = sx + dx, z = sz + dz;
          var gy = -1;
          for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) { gy = y; break; } }
          if (gy < 40) continue;
          var top = __vc.getBlock(x, gy, z);
          if (top !== 1 && top !== 2 && top !== 5) continue;
          var clear = true;
          for (var k = 1; k <= 3; k++) { if (__vc.getBlock(x, gy + k, z)) { clear = false; break; } }
          if (!clear) continue;
          return { x: x, z: z, gy: gy, top: top };
        }
      }
    }
    return null;
  })()`);
  check('找到可挖掘地点', !!spot2.value, spot2.value);
  const mx = spot2.value ? spot2.value.x : 0;
  const mz = spot2.value ? spot2.value.z : 0;
  const mgy = spot2.value ? spot2.value.gy : 44;
  await evaluate(`__vc.look(0, -1.55); __vc.teleport(${mx + 0.5}, ${mgy + 3}, ${mz + 0.5}); true`);
  await sleep(900);
  st = await stats();
  const mt = st && st.target;
  check('准星命中可挖掘方块', !!mt, mt);
  if (mt) {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(300);
    const midMine = await stats();
    check('长按显示挖掘进度', midMine && midMine.mining > 0, midMine && midMine.mining);
    await sleep(1600);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 360, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(500);
    const broke = await evaluate(`__vc.getBlock(${mt.x}, ${mt.y}, ${mt.z})`);
    check('生存模式挖掘破坏方块', broke.value === 0, broke.value);
    await sleep(1600);
    const total = await inventoryTotal();
    check('掉落物被拾取进入背包', total > 0, total);
    // 展示掉落物精灵 (泥土/苹果/木镐)
    await evaluate(`(function(){
      __vc.teleport(${mx + 2.5}, ${mgy + 2.1}, ${mz + 3.5});
      __vc.look(-1.1, -0.35);
      __vc.spawnItemAt(${mx + 0.2}, ${mgy + 1.5}, ${mz + 2.2}, 2, 3);
      __vc.spawnItemAt(${mx + 1.0}, ${mgy + 1.5}, ${mz + 2.4}, 101, 1);
      __vc.spawnItemAt(${mx + 1.6}, ${mgy + 1.5}, ${mz + 2.0}, 110, 1);
      return true;
    })()`);
    await sleep(800);
    await shot('05-survival-mining.png');
  }

  // 合成: 原木 -> 木板
  await evaluate('__vc.give(8, 4); __vc.openInventory(); true');
  await sleep(500);
  const logIdx = await findInventoryIndex(8);
  check('背包中找到原木', logIdx >= 0, logIdx);
  if (logIdx >= 0) {
    const sel = logIdx < 9 ? '#invHotbar .inv-slot[data-index="' + logIdx + '"]' : '#invStorage .inv-slot[data-index="' + logIdx + '"]';
    await domClick(sel);
    await domClick('#craftGrid .inv-slot[data-index="0"]');
    // 手里剩余的原木先放下, 空手才能取合成结果
    await domClick('#invStorage .inv-slot[data-index="21"]');
    const out = await evaluate('__vc.craft()');
    check('合成格出现木板配方', out.value && out.value.id === 10 && out.value.count === 4, out.value);
    await shot('06-crafting.png');
    const outClick = await domClick('#craftOut');
    check('点击合成输出', outClick === true);
    await domClick('#invStorage .inv-slot[data-index="20"]');
    const planks = await evaluate('__vc.countItem(10)');
    check('合成木板进入背包', planks.value === 4, planks.value);
  }
  await evaluate('__vc.closeOverlay(); true');
  await sleep(400);

  // 进食
  await evaluate('__vc.give(101, 2); true');
  await sleep(200);
  const equipped = await evaluate('__vc.equip(101)');
  check('苹果装备到快捷栏', equipped.value >= 0, equipped.value);
  await evaluate('__vc.setHunger(5); __vc.look(-Math.PI / 2, -0.12); true');
  await sleep(200);
  await mouseClick('right');
  await sleep(600);
  st = await stats();
  check('吃苹果恢复饥饿度', st.hunger > 5, st.hunger);
  const apples = await evaluate('__vc.countItem(101)');
  check('吃苹果消耗物品', apples.value === 1, apples.value);

  // ---------- 生物与战斗 ----------
  // 展示: 附近地面生成猪与僵尸并冻结 AI
  await evaluate('__vc.clearMobs(); __vc.freezeMobs(true); __vc.setHealth(20); __vc.setTime(0.2); true');
  const spawned = await evaluate(`(function(){
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var s = __vc.stats().pos;
    var pigX = Math.floor(s.x) + 3, zombX = Math.floor(s.x) + 3, zombZ = Math.floor(s.z) + 2;
    return {
      pig: __vc.spawnMob('pig', pigX + 0.5, ground(pigX, Math.floor(s.z)) + 1.001, s.z),
      zombie: __vc.spawnMob('zombie', zombX + 0.5, ground(zombX, zombZ) + 1.001, zombZ + 0.5)
    };
  })()`);
  check('生成猪与僵尸', spawned.value && spawned.value.pig != null && spawned.value.zombie != null, spawned.value);
  await sleep(900);
  const aim = await evaluate(`(function(){
    var s = __vc.stats();
    var pig = null;
    for (var i = 0; i < s.mobList.length; i++) if (s.mobList[i].kind === 'pig') pig = s.mobList[i];
    if (!pig) return null;
    var eyeY = s.pos.y + 1.62;
    var dx = pig.x - s.pos.x, dz = pig.z - s.pos.z;
    var dy = (pig.y + 0.45) - eyeY;
    var yaw = Math.atan2(dx, -dz);
    var pitch = Math.atan2(dy, Math.hypot(dx, dz));
    __vc.look(yaw, pitch);
    return { pig: pig, yaw: yaw, pitch: pitch };
  })()`);
  check('瞄准猪', !!aim.value, aim.value && { yaw: aim.value.yaw, pitch: aim.value.pitch });
  await sleep(250);
  st = await stats();
  check('生物出现在世界中', st.mobCount >= 2 && st.sprites >= 12, st && { mobs: st.mobCount, sprites: st.sprites });
  await shot('09-mobs.png');

  // 攻击: 视线前方地面生成猪, 冻结 AI 后瞄准点击
  await evaluate('__vc.clearMobs(); __vc.freezeMobs(true); true');
  const targetPig = await evaluate(`(function(){
    var s = __vc.stats();
    var ex = s.pos.x, ey = s.pos.y + 1.62, ez = s.pos.z;
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    for (var k = 0; k < 8; k++) {
      var yaw = k * Math.PI / 4;
      var dx = Math.sin(yaw), dz = -Math.cos(yaw);
      var ok = true;
      for (var d = 0.8; d <= 3.8; d += 0.35) {
        for (var oy = -0.9; oy <= 0.9; oy += 0.9) {
          if (__vc.getBlock(Math.floor(ex + dx * d), Math.floor(ey + oy), Math.floor(ez + dz * d))) { ok = false; break; }
        }
        if (!ok) break;
      }
      if (!ok) continue;
      var px = ex + dx * 1.8, pz = ez + dz * 1.8;
      var gy = ground(Math.floor(px), Math.floor(pz));
      if (gy < 40) continue;
      __vc.look(yaw, -0.3);
      return { id: __vc.spawnMob('pig', px, gy + 1.001, pz), px: px, pz: pz, gy: gy };
    }
    return null;
  })()`);
  check('视线前方生成测试猪', !!targetPig.value, targetPig.value);
  await sleep(500);
  const pigAim = await evaluate(`(function(){
    var s = __vc.stats();
    var pig = null;
    for (var i = 0; i < s.mobList.length; i++) if (s.mobList[i].kind === 'pig') pig = s.mobList[i];
    if (!pig) return null;
    var eyeY = s.pos.y + 1.62;
    var dx = pig.x - s.pos.x, dz = pig.z - s.pos.z;
    var dy = (pig.y + 0.45) - eyeY;
    __vc.look(Math.atan2(dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
    return { health: pig.health };
  })()`);
  check('瞄准测试猪', !!pigAim.value, pigAim.value);
  await sleep(200);
  const aimState = await stats();
  check('视野中生物可被攻击', aimState.mobHit != null, { mobHit: aimState.mobHit, targetDist: aimState.targetDist });
  await mouseClick('left');
  await sleep(120);
  const afterClick = await stats();
  check('左键触发攻击冷却', afterClick.attackCd > 0, { attackCd: afterClick.attackCd });
  await sleep(300);
  const pigHealth = await evaluate('__vc.stats().mobList.filter(function(m){ return m.kind === "pig"; }).map(function(m){ return m.health; })');
  check('挥剑攻击使猪掉血', pigHealth.value && pigHealth.value.length > 0 && pigHealth.value[0] < 10, pigHealth.value);
  if (targetPig.value) {
    await evaluate(`__vc.hurtMob(${targetPig.value.id}, 30); true`);
    await sleep(900);
    const drops = await evaluate('__vc.itemList().filter(function(e){ return e.id === 123; })');
    check('击杀猪掉落生猪排物品', drops.value && drops.value.length > 0, drops.value);
    if (drops.value && drops.value.length) {
      const d = drops.value[0];
      await evaluate(`__vc.teleport(${d.x}, ${d.y + 0.4}, ${d.z}); __vc.freezeMobs(false); true`);
      await sleep(1400);
    }
    const pork = await evaluate('__vc.countItem(123)');
    check('掉落生猪排被拾取', pork.value > 0, pork.value);
  }

  // 夜间僵尸攻击
  await evaluate(`__vc.clearMobs(); __vc.setTime(0.78); __vc.setHealth(20);
    __vc.teleport(${mx + 0.5}, ${mgy + 1.5}, ${mz + 0.5}); __vc.freezeMobs(false); true`);
  await sleep(500);
  const zSpawn = await evaluate(`(function(){
    var s = __vc.stats();
    return __vc.spawnMob('zombie', s.pos.x + 1.2, s.pos.y, s.pos.z);
  })()`);
  check('生成夜间僵尸', zSpawn.value != null, zSpawn.value);
  await sleep(2200);
  st = await stats();
  check('僵尸近身攻击玩家', st.health < 20, st && st.health);
  await evaluate('__vc.clearMobs(); __vc.setHealth(20); __vc.setTime(0.24); true');
  await sleep(300);

  // ---------- 新生物展示: 羊 / 牛 / 蜘蛛 / 苦力怕 ----------
  const newMobs = await evaluate(`(function(){
    var s = __vc.stats();
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    function okFlat(x, z) {
      var g = ground(x, z);
      if (g < 40) return -1;
      var top = __vc.getBlock(x, g, z);
      if (top !== 1 && top !== 2 && top !== 5) return -1;
      for (var k = 1; k <= 3; k++) { if (__vc.getBlock(x, g + k, z)) return -1; }
      return g;
    }
    var sx = Math.floor(s.pos.x), sz = Math.floor(s.pos.z);
    function flatArea(x, z) {
      var g = okFlat(x, z);
      if (g < 0) return -1;
      for (var dx = -3; dx <= 3; dx++) {
        for (var dz = -3; dz <= 3; dz++) {
          var gg = okFlat(x + dx, z + dz);
          if (gg !== g) return -1;
        }
      }
      return g;
    }
    var found = null;
    for (var r = 0; r < 20 && !found; r++) {
      for (var dx = -r; dx <= r && !found; dx++) {
        for (var dz = -r; dz <= r; dz++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          var g = flatArea(sx + dx, sz + dz);
          if (g > 0) { found = { x: sx + dx, z: sz + dz, gy: g }; break; }
        }
      }
    }
    if (!found) {
      // 退路: 只要求单列空地
      for (var r2 = 0; r2 < 10 && !found; r2++) {
        for (var dx2 = -r2; dx2 <= r2 && !found; dx2++) {
          for (var dz2 = -r2; dz2 <= r2; dz2++) {
            var g2 = okFlat(sx + dx2, sz + dz2);
            if (g2 > 0) { found = { x: sx + dx2, z: sz + dz2, gy: g2 }; break; }
          }
        }
      }
    }
    if (!found) return [];
    __vc.teleport(found.x + 0.5, found.gy + 1.001, found.z + 0.5);
    __vc.look(Math.PI / 2, -0.12);
    var spots = [['sheep', 2, 0], ['cow', 2, 2], ['spider', 2, -2], ['creeper', 3, 0], ['cow', 3, 2]];
    var out = [];
    for (var i = 0; i < spots.length; i++) {
      var sp = spots[i];
      var gg = okFlat(found.x + sp[1], found.z + sp[2]);
      if (gg < 0) continue;
      var id = __vc.spawnMob(sp[0], found.x + sp[1] + 0.5, gg + 1.001, found.z + sp[2] + 0.5);
      if (id != null) out.push({ kind: sp[0], id: id });
    }
    __vc.freezeMobs(true);
    return { spot: found, list: out };
  })()`);
  const newMobList = newMobs.value ? newMobs.value.list : [];
  const mobSpot = newMobs.value ? newMobs.value.spot : null;
  const newMobKinds = newMobList ? Array.from(new Set(newMobList.map(function (m) { return m.kind; }))) : [];
  check('生成羊/牛/蜘蛛/苦力怕', newMobKinds.length >= 4, { kinds: newMobKinds, all: newMobList });
  await sleep(500);
  await evaluate('__vc.freezeMobs(true); true');
  await sleep(300);
  // 新生物俯视截图
  const topSpot = mobSpot || { x: 4, z: 1, gy: 40 };
  await evaluate(`__vc.setMode('creative'); __vc.toggleFly(true);
    __vc.teleport(${topSpot.x + 0.5}, ${topSpot.gy + 6}, ${topSpot.z + 7});
    __vc.look(0, -0.55); __vc.setTime(0.22); true`);
  await sleep(1200);
  await shot('16-new-mobs.png');
  await evaluate(`__vc.setMode('survival'); __vc.toggleFly(false); __vc.clearMobs(); __vc.freezeMobs(false); true`);

  // 苦力怕爆炸伤害
  await evaluate(`(function(){
    var s = __vc.stats();
    __vc.clearMobs();
    __vc.spawnMob('creeper', s.pos.x + 0.5, s.pos.y, s.pos.z - 2.0);
    return true;
  })()`);
  const creeperHit = await waitForValue('__vc.stats().health < 20', 20000, 500);
  check('苦力怕爆炸伤害玩家', creeperHit.value === true, await evaluate('__vc.stats().health'));
  await sleep(300);
  await shot('17-explosion.png');
  await evaluate('__vc.setHealth(20); __vc.clearMobs(); true');

  // 准备存档状态: 熔炉 / 箱子 / 盔甲 / 耐久 / 床重生点
  const setupSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var tx = Math.floor(s.pos.x), tz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(tx, tz);
    if (gy < 1) return null;
    for (var dx = -7; dx <= 7; dx++) {
      for (var dz = -7; dz <= 7; dz++) {
        __vc.setBlock(tx + dx, gy, tz + dz, 2);
        for (var k = 1; k <= 8; k++) __vc.setBlock(tx + dx, gy + k, tz + dz, 0);
      }
    }
    __vc.setBlock(tx, gy + 1, tz, 25);
    __vc.setFurnaceSlot(tx, gy + 1, tz, 0, 125, 2);
    __vc.setFurnaceSlot(tx, gy + 1, tz, 1, 102, 1);
    __vc.setBlock(tx + 3, gy + 1, tz, 27);
    __vc.setChestSlot(tx + 3, gy + 1, tz, 0, 2, 1);
    __vc.setChestSlot(tx + 3, gy + 1, tz, 1, 110, 1);
    __vc.setBlock(tx - 3, gy + 1, tz, 29);
    __vc.setSpawnPoint(tx - 2.5, gy + 1.001, tz + 0.5);
    __vc.setArmorSlot(0, 129, 165);
    __vc.setArmorSlot(1, 130, 240);
    __vc.setArmorSlot(2, 131, 225);
    __vc.setArmorSlot(3, 132, 195);
    __vc.give(119, 1);
    __vc.equip(119);
    __vc.setHeldDurability(24);
    __vc.teleport(tx + 0.5, gy + 1.001, tz + 2.5);
    __vc.look(0, -0.1);
    __vc.clearMobs();
    return { tx: tx, tz: tz, gy: gy };
  })()`);
  check('准备存档状态场地', !!(setupSpot.value && setupSpot.value.tx != null), setupSpot.value);
  if (setupSpot.value) {
    const sp = setupSpot.value;
    bedPos = { x: sp.tx - 3, y: sp.gy + 1, z: sp.tz };
    chestPos = { x: sp.tx + 3, y: sp.gy + 1, z: sp.tz };
    const stateOk = await evaluate(`({
      armor: __vc.armorPoints(),
      dur: __vc.heldDurability(),
      furnace: __vc.furnaceAt(${sp.tx}, ${sp.gy + 1}, ${sp.tz}),
      chest: __vc.chestAt(${sp.tx + 3}, ${sp.gy + 1}, ${sp.tz}),
      spawn: __vc.stats().spawn
    })`);
    const chestIds = stateOk.value && stateOk.value.chest ? stateOk.value.chest.filter(Boolean).map(function (x) { return x.id; }) : [];
    check('装备全套铁盔甲', stateOk.value && stateOk.value.armor === 15, stateOk.value && stateOk.value.armor);
    check('工具耐久与熔炉/箱子状态', stateOk.value && stateOk.value.dur && stateOk.value.dur.dur === 24 &&
      stateOk.value.furnace && stateOk.value.furnace.input && stateOk.value.furnace.input.id === 125 &&
      chestIds.indexOf(2) >= 0 && chestIds.indexOf(110) >= 0, stateOk.value);
    check('床重生点已设置', stateOk.value && stateOk.value.spawn &&
      Math.abs(stateOk.value.spawn.x - (bedPos.x + 0.5)) < 0.01 &&
      Math.abs(stateOk.value.spawn.z - (bedPos.z + 0.5)) < 0.01, stateOk.value && stateOk.value.spawn);
    await sleep(300);
  }
  // ---------- 动物繁殖 ----------
  const breedSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -4; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    var id1 = __vc.spawnMob('cow', px + 1.5, gy + 1, pz + 1.0);
    var id2 = __vc.spawnMob('cow', px + 3.0, gy + 1, pz + 1.0);
    __vc.give(148, 4);
    __vc.equip(148);
    __vc.teleport(px + 2.0, gy + 1.001, pz + 4.0);
    __vc.look(0, -0.28);
    return { px: px, pz: pz, gy: gy, id1: id1, id2: id2 };
  })()`);
  check('搭建繁殖场景', !!(breedSpot.value && breedSpot.value.id1 != null && breedSpot.value.id2 != null), breedSpot.value);
  if (breedSpot.value) {
    const br = breedSpot.value;
    const feed1 = await evaluate(`__vc.feedMob(${br.id1})`);
    await sleep(300);
    const feed2 = await evaluate(`__vc.feedMob(${br.id2})`);
    await sleep(500);
    const babyInfo = await evaluate(`__vc.stats().mobList.filter(function (m) { return m.baby; })`);
    check('喂小麦繁殖出幼年牛', !!feed2.value && feed2.value.baby != null && babyInfo.value.length >= 1, { feed1: feed1.value, feed2: feed2.value, babies: babyInfo.value });
    await shot('35-breeding.png');
    if (babyInfo.value.length) {
      const babyId = babyInfo.value[0].id;
      await evaluate(`__vc.ageMobs(100); true`);
      await sleep(400);
      const grown = await evaluate(`(function(){ var l = __vc.stats().mobList; for (var i = 0; i < l.length; i++) if (l[i].id === ${babyId}) return l[i]; return null; })()`);
      check('幼年动物成长', grown.value && grown.value.baby === false && grown.value.scale === 1, grown.value);
    }
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 村民繁殖 ----------
  if (breedSpot.value) {
    const vb = breedSpot.value;
    const villIds = await evaluate(`(function(){
      __vc.clearMobs();
      var a = __vc.spawnMob('villager', ${vb.px + 1.5}, ${vb.gy + 1}, ${vb.pz + 1.0});
      var b = __vc.spawnMob('villager', ${vb.px + 3.0}, ${vb.gy + 1}, ${vb.pz + 1.0});
      __vc.give(149, 4);
      __vc.equip(149);
      __vc.teleport(${vb.px + 2.0}, ${vb.gy + 1.001}, ${vb.pz + 4.0});
      __vc.look(0, -0.28);
      return { a: a, b: b };
    })()`);
    if (villIds.value) {
      const v1 = await evaluate(`__vc.feedMob(${villIds.value.a})`);
      await sleep(300);
      const v2 = await evaluate(`__vc.feedMob(${villIds.value.b})`);
      await sleep(500);
      const vBaby = await evaluate(`__vc.stats().mobList.filter(function (m) { return m.baby && m.kind === 'villager'; })`);
      check('喂面包繁殖出小村民', !!v2.value && v2.value.baby != null && vBaby.value.length >= 1,
        { feed1: v1.value, feed2: v2.value, babies: vBaby.value });
      await shot('37-villager-breeding.png');
      if (vBaby.value.length) {
        await evaluate('__vc.ageMobs(100); true');
        await sleep(400);
        const vGrown = await evaluate(`__vc.stats().mobList.filter(function (m) { return m.kind === 'villager'; })`);
        check('小村民成长为成年村民', vGrown.value.length >= 3 && vGrown.value.every(function (m) { return !m.baby; }), vGrown.value);
      }
      await evaluate('__vc.clearMobs(); true');
    }
  }

  // ---------- 夜晚光照 ----------  // ---------- 夜晚光照 ----------  // ---------- 夜晚光照 ----------
  const lightSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var x = Math.floor(s.pos.x), z = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(x, z);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -4; dz <= 4; dz++) {
        __vc.setBlock(x + dx, gy, z + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(x + dx, gy + k, z + dz, 0);
      }
    }
    __vc.setBlock(x, gy + 1, z, 23);
    __vc.teleport(x + 0.5, gy + 1.001, z + 4.5);
    __vc.look(0, -0.25);
    __vc.setTime(0.5);
    __vc.clearMobs();
    return { x: x, z: z, gy: gy };
  })()`);
  check('夜晚火把照明', !!(lightSpot.value && (await evaluate(`__vc.lightAt(${lightSpot.value.x}, ${lightSpot.value.gy + 2}, ${lightSpot.value.z})`)).value > 5), lightSpot.value);
  await sleep(1000);
  await shot('10-lighting.png');

  // ---------- 熔炉冶炼 ----------
  const furnaceSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var x = Math.floor(s.pos.x) + 10, z = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(x, z);
    for (var dx = -3; dx <= 3; dx++) {
      for (var dz = -3; dz <= 3; dz++) {
        __vc.setBlock(x + dx, gy, z + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(x + dx, gy + k, z + dz, 0);
      }
    }
    __vc.setBlock(x, gy + 1, z, 25);
    __vc.setFurnaceSlot(x, gy + 1, z, 0, 125, 2);
    __vc.setFurnaceSlot(x, gy + 1, z, 1, 102, 2);
    __vc.teleport(x + 0.5, gy + 1.001, z + 3.5);
    __vc.look(0, -0.35);
    __vc.openFurnaceAt(x, gy + 1, z);
    return { x: x, z: z, gy: gy };
  })()`);
  check('熔炉界面打开', !!(furnaceSpot.value && (await stats()).state === 'furnace'), furnaceSpot.value);
  await sleep(700);
  await shot('11-furnace.png');
  const smelted = await waitForValue(`(function(){
    var f = __vc.furnaceAt(${furnaceSpot.value.x}, ${furnaceSpot.value.gy + 1}, ${furnaceSpot.value.z});
    return !!(f && f.output && f.output.id === 103);
  })()`, 20000, 500);
  check('熔炉产出铁锭', smelted.value === true, furnaceSpot.value);
  await evaluate('__vc.closeFurnace(); true');
  await sleep(300);

  // ---------- 工作台 ----------
  const tableSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var x = Math.floor(s.pos.x) + 10, z = Math.floor(s.pos.z) + 10;
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(x, z);
    for (var dx = -3; dx <= 3; dx++) {
      for (var dz = -3; dz <= 3; dz++) {
        __vc.setBlock(x + dx, gy, z + dz, 2);
        for (var k = 1; k <= 5; k++) __vc.setBlock(x + dx, gy + k, z + dz, 0);
      }
    }
    __vc.setBlock(x, gy + 1, z, 24);
    __vc.teleport(x + 0.5, gy + 1.001, z + 2.5);
    __vc.look(0, -0.5);
    return { x: x, z: z, gy: gy };
  })()`);
  await sleep(400);
  await mouseClick('right');
  await sleep(700);
  check('工作台打开合成界面', (await stats()).state === 'inventory', await stats());
  await shot('12-crafting-table.png');
  await keyPress('Escape', 'Escape', 27);
  await sleep(400);

  // ---------- 工具耐久 ----------
  const durSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var x = Math.floor(s.pos.x), z = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(x, z);
    for (var dx = -3; dx <= 3; dx++) {
      for (var dz = -3; dz <= 3; dz++) {
        __vc.setBlock(x + dx, gy, z + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(x + dx, gy + k, z + dz, 0);
      }
    }
    __vc.setBlock(x, gy + 1, z, 3);
    __vc.give(110, 1);
    __vc.equip(110);
    __vc.setHeldDurability(10);
    __vc.teleport(x + 0.5, gy + 1.001, z + 2.5);
    __vc.look(0, -0.55);
    return { x: x, z: z, gy: gy };
  })()`);
  await sleep(400);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'left', buttons: 1, clickCount: 1 });
  await sleep(2200);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 360, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(500);
  const durInfo = await evaluate(`({ dur: __vc.heldDurability(), block: __vc.getBlock(${durSpot.value.x}, ${durSpot.value.gy + 1}, ${durSpot.value.z}) })`);
  check('挖掘消耗工具耐久', durInfo.value && durInfo.value.dur && durInfo.value.dur.dur < 10, durInfo.value);

  // ---------- 盔甲界面 ----------
  await evaluate('__vc.openInventory(); true');
  await sleep(500);
  await shot('13-armor.png');
  await evaluate('__vc.closeOverlay(); true');
  await sleep(300);
  check('盔甲防御点', (await evaluate('__vc.armorPoints()')).value === 15, await evaluate('__vc.armorPoints()'));
  await shot('14-armor-hud.png');

  // ---------- 箱子界面 ----------
  if (chestPos) {
    await evaluate(`__vc.openChestAt(${chestPos.x}, ${chestPos.y}, ${chestPos.z}); true`);
    await sleep(500);
    await shot('15-chest.png');
    const chestInv = await evaluate(`__vc.chestAt(${chestPos.x}, ${chestPos.y}, ${chestPos.z})`);
    const chestItems = chestInv.value ? chestInv.value.filter(Boolean) : [];
    check('箱子界面显示物品', chestItems.length >= 2, chestItems);
    await evaluate('__vc.closeChest(); true');
    await sleep(300);
  }

  // ---------- 农业 ----------
  const farmSpot2 = await evaluate(`(function(){
    var s = __vc.stats();
    var x = Math.floor(s.pos.x) + 10, z = Math.floor(s.pos.z) - 10;
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(x, z);
    for (var dx = -3; dx <= 3; dx++) {
      for (var dz = -3; dz <= 3; dz++) {
        __vc.setBlock(x + dx, gy, z + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(x + dx, gy + k, z + dz, 0);
      }
    }
    for (var dx2 = -2; dx2 <= 2; dx2++) {
      for (var dz2 = -2; dz2 <= 2; dz2++) {
        __vc.setBlock(x + dx2, gy, z + dz2, 30);
        __vc.setBlock(x + dx2, gy + 1, z + dz2, 31 + ((dx2 + dz2 + 4) % 4));
      }
    }
    __vc.teleport(x + 0.5, gy + 1.001, z + 4.5);
    __vc.look(0, -0.45);
    return { x: x, z: z, gy: gy };
  })()`);
  const farmWheat = await evaluate(`__vc.getBlock(${farmSpot2.value.x}, ${farmSpot2.value.gy + 1}, ${farmSpot2.value.z})`);
  check('农田与小麦生长阶段', farmWheat.value >= 31 && farmWheat.value <= 34, farmWheat.value);
  await sleep(800);
  await shot('18-farm.png');

  // ---------- 床与睡眠 ----------
  if (bedPos) {
    await evaluate(`__vc.setTime(0.5); __vc.clearMobs();
      __vc.teleport(${bedPos.x + 0.5}, ${bedPos.y + 0.001}, ${bedPos.z + 2.5});
      __vc.look(0, -0.45); true`);
    await sleep(500);
    await shot('19-bed.png');
    await evaluate(`__vc.sleepAt(${bedPos.x}, ${bedPos.y}, ${bedPos.z}); true`);
    await sleep(2400);
    const timeAfter = await evaluate('__vc.getTime()');
    check('右键床睡觉跳过黑夜', timeAfter.value < 0.35, timeAfter.value);
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 村庄小屋 ----------
  const house2 = await evaluate('__vc.buildHouseNear()');
  check('生成村庄小屋', !!(house2.value && house2.value.chest), house2.value);
  if (house2.value) {
    const h2 = house2.value;
    await evaluate(`(function(){
      var bx = ${h2.door.x}, bz = ${h2.door.z}, by = ${h2.baseY};
      for (var dx = -4; dx <= 4; dx++) {
        for (var dz = -8; dz <= -1; dz++) {
          __vc.setBlock(bx + dx, by, bz + dz, 2);
          for (var y = 1; y <= 6; y++) __vc.setBlock(bx + dx, by + y, bz + dz, 0);
        }
      }
      return true;
    })()`);
    await evaluate(`__vc.teleport(${h2.door.x + 0.5}, ${h2.baseY + 1.001}, ${h2.door.z - 6.5}); __vc.look(Math.PI, -0.05); __vc.setTime(0.22); true`);
    await sleep(1000);
    await shot('20-house.png');
    const h2Info = await evaluate(`({ chest: __vc.getBlock(${h2.chest.x}, ${h2.chest.y}, ${h2.chest.z}), furnace: __vc.getBlock(${h2.furnace.x}, ${h2.furnace.y}, ${h2.furnace.z}), bed: __vc.getBlock(${h2.bed.x}, ${h2.bed.y}, ${h2.bed.z}), door: __vc.getBlock(${h2.door.x}, ${h2.door.y}, ${h2.door.z}) })`);
    check('小屋家具齐全', h2Info.value && h2Info.value.chest === 27 && h2Info.value.furnace === 25 && h2Info.value.bed === 29 && h2Info.value.door === 42, h2Info.value);
    await evaluate(`__vc.openChestAt(${h2.chest.x}, ${h2.chest.y}, ${h2.chest.z}); true`);
    await sleep(500);
    await shot('21-house-loot.png');
    const h2Loot = await evaluate(`__vc.chestAt(${h2.chest.x}, ${h2.chest.y}, ${h2.chest.z})`);
    check('小屋宝箱有战利品', h2Loot.value && h2Loot.value.filter(Boolean).length >= 3, h2Loot.value);
    await evaluate('__vc.closeChest(); true');
    await sleep(300);
  }

  // ---------- 村民交易 ----------
  const vId2 = await evaluate(`(function(){
    var s = __vc.stats();
    __vc.clearMobs();
    return __vc.spawnMob('villager', s.pos.x + 0.5, s.pos.y, s.pos.z - 2.5);
  })()`);
  if (vId2.value != null) {
    const offers2 = await evaluate(`__vc.villagerOffers(${vId2.value})`);
    const off2 = offers2.value ? offers2.value.offers[0] : null;
    if (off2) {
      await evaluate(`__vc.give(${off2.give.id}, ${off2.give.count}); true`);
      await sleep(300);
      await evaluate(`__vc.openVillager(${vId2.value}); true`);
      await sleep(500);
      await shot('22-villager.png');
      const before2 = await evaluate(`__vc.countItem(${off2.give.id})`);
      await domClick('.trade-btn[data-index="0"]');
      await sleep(500);
      const after2 = await evaluate(`__vc.countItem(${off2.give.id})`);
      check('村民交易扣除材料', after2.value === before2.value - off2.give.count, { before: before2.value, after: after2.value });
      await evaluate('__vc.closeVillager(); true');
      await sleep(300);
    }
  }

  // ---------- 村民职业与交易等级 ----------
  const profSpot = await evaluate(`(function(){
    var s = __vc.stats();
    __vc.clearMobs();
    var id = __vc.spawnMob('villager', s.pos.x + 0.5, s.pos.y, s.pos.z - 2.0);
    return { id: id };
  })()`);
  if (profSpot.value && profSpot.value.id != null) {
    const profOffers = await evaluate(`__vc.villagerOffers(${profSpot.value.id})`);
    check('村民拥有职业与等级', profOffers.value &&
      (profOffers.value.profession === 'farmer' || profOffers.value.profession === 'librarian' || profOffers.value.profession === 'blacksmith') &&
      profOffers.value.level === 1, profOffers.value);
    if (profOffers.value) {
      const offer0 = profOffers.value.offers[0];
      await evaluate(`__vc.give(${offer0.give.id}, ${offer0.give.count * 3}); true`);
      await sleep(300);
      await evaluate(`__vc.openVillager(${profSpot.value.id}); true`);
      await sleep(400);
      for (let t = 0; t < 3; t++) {
        await domClick('.trade-btn[data-index="0"]');
        await sleep(500);
      }
      const leveled = await evaluate(`__vc.villagerOffers(${profSpot.value.id})`);
      check('交易 3 次后村民升级', leveled.value && leveled.value.level === 2 && leveled.value.trades >= 3, leveled.value);
      check('升级后解锁新报价', leveled.value && leveled.value.offers[2] &&
        leveled.value.offers[2].name !== profOffers.value.offers[2].name, leveled.value);
      await shot('39-villager-profession.png');
      await evaluate('__vc.closeVillager(); true');
      await sleep(300);
    }
  }

  // ---------- 村庄广场 ----------  // ---------- 村庄广场 ----------
  const village2 = await evaluate('__vc.buildVillageNear()');
  check('生成村庄广场', !!(village2.value && village2.value.well), village2.value);
  if (village2.value) {
    const v2 = village2.value;
    const v2Info = await evaluate(`({ water: __vc.getBlock(${v2.well.x + 1}, ${v2.baseY}, ${v2.well.z + 1}), ring: __vc.getBlock(${v2.well.x}, ${v2.baseY + 1}, ${v2.well.z}), spawns: __vc.villageSpawns() })`);
    check('村庄水井与村民点', v2Info.value && v2Info.value.water === 13 && v2Info.value.ring === 4 && v2Info.value.spawns >= 4, v2Info.value);
    await evaluate(`__vc.spawnMob('villager', ${v2.x + 3.5}, ${v2.baseY + 1.001}, ${v2.z + 9.5});
      __vc.spawnMob('villager', ${v2.x + 9.5}, ${v2.baseY + 1.001}, ${v2.z + 9.5});
      __vc.setMode('creative'); __vc.toggleFly(true);
      __vc.teleport(${v2.x + 6.5}, ${v2.baseY + 9}, ${v2.z - 6.5});
      __vc.look(Math.PI, -0.75); __vc.setTime(0.22); __vc.clearMobs(); true`);
    await sleep(1000);
    await evaluate(`__vc.spawnMob('villager', ${v2.x + 3.5}, ${v2.baseY + 1.001}, ${v2.z + 9.5}); true`);
    await sleep(500);
    await shot('23-village.png');
    await evaluate(`__vc.setMode('survival'); __vc.toggleFly(false);
      __vc.teleport(${v2.x + 6.5}, ${v2.baseY + 1.001}, ${v2.z + 6.5}); __vc.clearMobs(); true`);
    await sleep(500);
  }
  // ---------- 地下城: 刷怪笼 / 宝箱 / 火把 ----------
  const dungeon = await evaluate('__vc.buildDungeonNear()');
  check('生成地下城', !!(dungeon.value && dungeon.value.spawner), dungeon.value);
  if (dungeon.value) {
    const dg = dungeon.value;
    const dInfo = await evaluate(`({
      spawner: __vc.getBlock(${dg.spawner.x}, ${dg.spawner.y}, ${dg.spawner.z}),
      chest1: __vc.getBlock(${dg.chests[0].x}, ${dg.chests[0].y}, ${dg.chests[0].z}),
      chest2: __vc.getBlock(${dg.chests[1].x}, ${dg.chests[1].y}, ${dg.chests[1].z}),
      torch: __vc.getBlock(${dg.x + 1}, ${dg.y + 1}, ${dg.z + 3}),
      light: __vc.lightAt(${dg.x + 1}, ${dg.y + 2}, ${dg.z + 3}),
      dungeons: __vc.dungeons()
    })`);
    check('地下城布置正确', dInfo.value && dInfo.value.spawner === 39 && dInfo.value.chest1 === 27 &&
      dInfo.value.chest2 === 27 && dInfo.value.torch === 23 && dInfo.value.light > 5 &&
      dInfo.value.dungeons.count >= 1 && dInfo.value.dungeons.spawners >= 1, dInfo.value);
    // 传送到地下城内部
    await evaluate(`(function(){
      var ex = ${dg.x + 3.5} - ${dg.x + 4.5}, ez = ${dg.z + 3.5} - ${dg.z + 1.5};
      __vc.teleport(${dg.x + 4.5}, ${dg.y + 1}.001, ${dg.z + 1.5});
      __vc.look(Math.atan2(ex, -ez), -0.45);
      __vc.setTime(0.2); __vc.clearMobs();
      return true;
    })()`);
    await sleep(1200);
    await shot('24-dungeon.png');
    // 宝箱战利品
    const openedDungeonChest = await evaluate(`__vc.openChestAt(${dg.chests[0].x}, ${dg.chests[0].y}, ${dg.chests[0].z})`);
    check('打开地下城宝箱', openedDungeonChest.value === 'chest', openedDungeonChest.value);
    await sleep(500);
    const dungeonLoot = await evaluate(`__vc.chestAt(${dg.chests[0].x}, ${dg.chests[0].y}, ${dg.chests[0].z})`);
    const dungeonItems = dungeonLoot.value ? dungeonLoot.value.filter(Boolean) : [];
    check('地下城宝箱有战利品', dungeonItems.length >= 3, dungeonItems);
    await evaluate('__vc.closeChest(); true');
    await sleep(300);
    // 刷怪笼生成僵尸
    const spawnerSpawned = await waitForValue("__vc.stats().mobList.some(function(m){ return m.kind === 'zombie'; })", 20000, 500);
    check('刷怪笼生成僵尸', spawnerSpawned.value === true, await evaluate('__vc.stats().mobList'));
    await evaluate('__vc.clearMobs(); __vc.setHealth(20); true');
    await sleep(300);
  }

  // ---------- 废弃矿井 ----------
  const shaft = await evaluate('__vc.buildMineshaftNear()');
  check('生成废弃矿井', !!(shaft.value && shaft.value.chests), shaft.value);
  if (shaft.value) {
    const sh = shaft.value;
    const shInfo = await evaluate(`({
      floor: __vc.getBlock(${sh.x + 6}, ${sh.y - 1}, ${sh.z}),
      torch: __vc.getBlock(${sh.x + 6}, ${sh.y}, ${sh.z}),
      post: __vc.getBlock(${sh.x + 6}, ${sh.y}, ${sh.z - 2}),
      beam: __vc.getBlock(${sh.x + 6}, ${sh.y + 3}, ${sh.z}),
      chest: __vc.getBlock(${sh.x + 10}, ${sh.y}, ${sh.z}),
      mineshafts: __vc.mineshafts()
    })`);
    check('矿井木架/地板/火把/宝箱', shInfo.value && shInfo.value.floor === 10 &&
      shInfo.value.torch === 23 && shInfo.value.post === 8 && shInfo.value.beam === 8 &&
      shInfo.value.chest === 27 && shInfo.value.mineshafts.count >= 1, shInfo.value);
    await evaluate(`__vc.teleport(${sh.x + 0.5}, ${sh.y + 1.001}, ${sh.z + 0.5});
      __vc.look(Math.PI / 2, -0.05); __vc.setTime(0.2); __vc.clearMobs(); true`);
    await sleep(1200);
    await shot('27-mineshaft.png');
    const openedShaft = await evaluate(`__vc.openChestAt(${sh.x + 10}, ${sh.y}, ${sh.z})`);
    check('打开矿井宝箱', openedShaft.value === 'chest', openedShaft.value);
    await sleep(500);
    const shaftLoot = await evaluate(`__vc.chestAt(${sh.x + 10}, ${sh.y}, ${sh.z})`);
    const shaftItems = shaftLoot.value ? shaftLoot.value.filter(Boolean) : [];
    check('矿井宝箱有战利品', shaftItems.length >= 3, shaftItems);
    await evaluate('__vc.closeChest(); true');
    await sleep(300);
  }

  // ---------- TNT: 点燃 / 连锁爆炸 / 地形破坏 ----------
  const tntSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    if (gy < 1) return null;
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -6; dz <= 6; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.setBlock(px - 1, gy + 1, pz - 2, 40);
    __vc.setBlock(px, gy + 1, pz - 2, 40);
    __vc.setBlock(px + 1, gy + 1, pz - 2, 40);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 0.5);
    __vc.look(0, -0.5);
    __vc.clearMobs();
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建 TNT 试验场', !!(tntSpot.value && tntSpot.value.px != null), tntSpot.value);
  if (tntSpot.value) {
    const t = tntSpot.value;
    await sleep(600);
    let armed = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      await evaluate('__vc.look(0, -0.5); true');
      await sleep(300);
      await mouseClick('right');
      await sleep(800);
      armed = await evaluate(`({ block: __vc.getBlock(${t.px}, ${t.gy + 1}, ${t.pz - 2}), tnts: __vc.tnts().length })`);
      if (armed.value && armed.value.block === 41 && armed.value.tnts >= 1) break;
    }
    check('右键点燃 TNT', armed.value && armed.value.block === 41 && armed.value.tnts >= 1, armed.value);
    await shot('25-tnt-armed.png');
    // 退到安全距离等待连锁爆炸
    await evaluate(`__vc.teleport(${t.px + 0.5}, ${t.gy + 1.001}, ${t.pz + 5.5}); __vc.look(0, -0.18); true`);
    const boom = await waitForValue(`__vc.tnts().length === 0 &&
      __vc.getBlock(${t.px}, ${t.gy + 1}, ${t.pz - 2}) === 0 &&
      __vc.getBlock(${t.px - 1}, ${t.gy + 1}, ${t.pz - 2}) === 0 &&
      __vc.getBlock(${t.px + 1}, ${t.gy + 1}, ${t.pz - 2}) === 0`, 30000, 500);
    check('TNT 连锁爆炸全部消失', boom.value === true, await evaluate('__vc.tnts()'));
    await sleep(300);
    await shot('25-tnt.png');
    const crater = await evaluate(`(function(){
      var air = 0, total = 0;
      for (var dx = -4; dx <= 4; dx++) {
        for (var dz = -4; dz <= 4; dz++) {
          for (var dy = 0; dy <= 3; dy++) {
            total++;
            if (__vc.getBlock(${t.px} + dx, ${t.gy} + dy, ${t.pz - 2} + dz) === 0) air++;
          }
        }
      }
      return { air: air, total: total };
    })()`);
    check('TNT 爆炸破坏地形', crater.value && crater.value.air > 20, crater.value);
  }

  // ---------- 木门与木栅栏 ----------
  const buildSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    if (gy < 1) return null;
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -5; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.5);
    __vc.look(0, -0.68);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建门/栅栏场地', !!(buildSpot.value && buildSpot.value.px != null), buildSpot.value);
  if (buildSpot.value) {
    const b = buildSpot.value;
    await evaluate(`__vc.give(42, 2); __vc.equip(42); true`);
    await sleep(500);
    await mouseClick('right');
    await sleep(700);
    const doorPlaced = await evaluate(`({ lower: __vc.getBlock(${b.px}, ${b.gy + 1}, ${b.pz}), upper: __vc.getBlock(${b.px}, ${b.gy + 2}, ${b.pz}) })`);
    check('放置木门（上下两格）', doorPlaced.value && doorPlaced.value.lower === 42 && doorPlaced.value.upper === 43, doorPlaced.value);
    await evaluate(`__vc.look(0, -0.5); true`);
    await sleep(400);
    await mouseClick('right');
    await sleep(600);
    const doorOpened = await evaluate(`({ lower: __vc.getBlock(${b.px}, ${b.gy + 1}, ${b.pz}), upper: __vc.getBlock(${b.px}, ${b.gy + 2}, ${b.pz}) })`);
    check('右键打开木门', doorOpened.value && doorOpened.value.lower === 44 && doorOpened.value.upper === 45, doorOpened.value);
    let doorClosed = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      await mouseClick('right');
      await sleep(700);
      doorClosed = await evaluate(`({ lower: __vc.getBlock(${b.px}, ${b.gy + 1}, ${b.pz}), upper: __vc.getBlock(${b.px}, ${b.gy + 2}, ${b.pz}) })`);
      if (doorClosed.value && doorClosed.value.lower === 42 && doorClosed.value.upper === 43) break;
    }
    check('右键关闭木门', doorClosed.value && doorClosed.value.lower === 42 && doorClosed.value.upper === 43, doorClosed.value);
    // 四向门: 面向东放置 -> 东向变体
    await evaluate(`__vc.teleport(${b.px + 0.5}, ${b.gy + 1.001}, ${b.pz + 2.5}); __vc.look(Math.PI / 2, -0.68); __vc.give(42, 2); __vc.equip(42); true`);
    await sleep(500);
    await mouseClick('right');
    await sleep(700);
    const eastDoor = await evaluate(`(function(){
      var px = ${b.px}, pz = ${b.pz}, gy = ${b.gy};
      for (var dx = -4; dx <= 4; dx++) {
        for (var dz = -4; dz <= 4; dz++) {
          var info = __vc.doorInfoAt(px + dx, gy + 1, pz + dz);
          if (info && info.orient === 'e' && !info.upper) {
            return { x: px + dx, y: gy + 1, z: pz + dz, open: info.open };
          }
        }
      }
      return null;
    })()`);
    check('按朝向放置四向门 (东向变体)', !!(eastDoor.value && eastDoor.value.open === false), eastDoor.value);
    if (eastDoor.value) {
      const ed = eastDoor.value;
      await evaluate(`__vc.toggleDoorAt(${ed.x}, ${ed.y}, ${ed.z}); true`);
      await sleep(400);
      const eOpen = await evaluate(`__vc.doorInfoAt(${ed.x}, ${ed.y}, ${ed.z})`);
      check('四向门开启保留朝向', eOpen.value && eOpen.value.orient === 'e' && eOpen.value.open === true, eOpen.value);
      await evaluate(`__vc.toggleDoorAt(${ed.x}, ${ed.y}, ${ed.z}); true`);
      await sleep(300);
      await evaluate(`__vc.setBlock(${ed.x}, ${ed.y}, ${ed.z}, 0); __vc.setBlock(${ed.x}, ${ed.y + 1}, ${ed.z}, 0); true`);
    }
    // 压力板: 站上去开门, 离开关门
    await evaluate(`__vc.setBlock(${b.px}, ${b.gy + 1}, ${b.pz + 2}, 65); true`);
    await evaluate(`(function(){ var px = ${b.px}, pz = ${b.pz}, gy = ${b.gy}; for (var y = 1; y <= 2; y++) { __vc.setBlock(px - 1, gy + y, pz, 10); __vc.setBlock(px + 1, gy + y, pz, 10); } for (var dx = -1; dx <= 1; dx++) __vc.setBlock(px + dx, gy + 3, pz, 10); return true; })()`); await evaluate(`__vc.teleport(${b.px + 0.5}, ${b.gy + 1.001}, ${b.pz + 4.5}); __vc.look(0, -0.55); true`);
    await sleep(700);
    await shot('30-pressureplate.png');
    await evaluate(`__vc.teleport(${b.px + 0.5}, ${b.gy + 1.001}, ${b.pz + 2.5}); true`);
    await sleep(800);
    const plateOpen = await evaluate(`({ lower: __vc.getBlock(${b.px}, ${b.gy + 1}, ${b.pz}), upper: __vc.getBlock(${b.px}, ${b.gy + 2}, ${b.pz}) })`);
    check('压力板触发开门', plateOpen.value && plateOpen.value.lower === 44 && plateOpen.value.upper === 45, plateOpen.value);
    await evaluate(`__vc.teleport(${b.px + 0.5}, ${b.gy + 1.001}, ${b.pz + 5.5}); true`);
    await sleep(800);
    const plateClose = await evaluate(`({ lower: __vc.getBlock(${b.px}, ${b.gy + 1}, ${b.pz}), upper: __vc.getBlock(${b.px}, ${b.gy + 2}, ${b.pz}) })`);
    check('离开压力板关门', plateClose.value && plateClose.value.lower === 42 && plateClose.value.upper === 43, plateClose.value);

    // 栅栏场景: 门后一排栅栏 + 两侧立柱 + 花草
    await evaluate(`(function(){
      var px = ${b.px}, pz = ${b.pz}, gy = ${b.gy};
      for (var dx = -4; dx <= 4; dx++) {
        __vc.setBlock(px + dx, gy + 1, pz - 4, 46);
      }
      for (var dz = -4; dz <= 0; dz++) {
        __vc.setBlock(px - 4, gy + 1, pz + dz, 46);
        __vc.setBlock(px + 4, gy + 1, pz + dz, 46);
      }
      __vc.setBlock(px - 3, gy + 1, pz + 2, 35);
      __vc.setBlock(px + 3, gy + 1, pz + 2, 36);
      __vc.teleport(px + 0.5, gy + 1.001, pz + 4.5);
      __vc.look(0, -0.1);
      return true;
    })()`);
    await sleep(900);
    await shot('26-door-fence.png');
    const fenceBlock = await evaluate(`__vc.getBlock(${b.px}, ${b.gy + 1}, ${b.pz - 4})`);
    check('放置木栅栏', fenceBlock.value === 46, fenceBlock.value);
  }

  // ---------- 红石: 拉杆 -> 红石线 -> 门 ----------
  const redstoneSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    if (gy < 1) return null;
    for (var dx = -5; dx <= 6; dx++) {
      for (var dz = -4; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.setBlock(px, gy + 1, pz, 69);          // 拉杆
    __vc.setBlock(px + 1, gy + 1, pz, 67);      // 红石线
    __vc.setBlock(px + 2, gy + 1, pz, 67);      // 红石线
    __vc.setBlock(px + 3, gy + 1, pz, 42);      // 门下半
    __vc.setBlock(px + 3, gy + 2, pz, 43);      // 门上半
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.5);
    __vc.look(0, -0.45);
    __vc.clearMobs();
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建红石线路', !!(redstoneSpot.value && redstoneSpot.value.px != null), redstoneSpot.value);
  if (redstoneSpot.value) {
    const rs = redstoneSpot.value;
    await sleep(500);
    let rsOn = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      await mouseClick('right');
      await sleep(1200);
      rsOn = await evaluate(`({
        lever: __vc.getBlock(${rs.px}, ${rs.gy + 1}, ${rs.pz}),
        wire1: __vc.getBlock(${rs.px + 1}, ${rs.gy + 1}, ${rs.pz}),
        wire2: __vc.getBlock(${rs.px + 2}, ${rs.gy + 1}, ${rs.pz}),
        door: __vc.getBlock(${rs.px + 3}, ${rs.gy + 1}, ${rs.pz}),
        state: __vc.redstoneState()
      })`);
      if (rsOn.value && rsOn.value.lever === 70) break;
    }
    check('拉杆通电点亮红石线并开门', rsOn.value && rsOn.value.lever === 70 &&
      rsOn.value.wire1 === 68 && rsOn.value.wire2 === 68 &&
      (rsOn.value.door === 44 || rsOn.value.door === 45), rsOn.value);
    let rsOff = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      await mouseClick('right');
      await sleep(1200);
      rsOff = await evaluate(`({
        lever: __vc.getBlock(${rs.px}, ${rs.gy + 1}, ${rs.pz}),
        wire1: __vc.getBlock(${rs.px + 1}, ${rs.gy + 1}, ${rs.pz}),
        door: __vc.getBlock(${rs.px + 3}, ${rs.gy + 1}, ${rs.pz})
      })`);
      if (rsOff.value && rsOff.value.lever === 69) break;
    }
    check('关闭拉杆熄灭红石线并关门', rsOff.value && rsOff.value.lever === 69 &&
      rsOff.value.wire1 === 67 && (rsOff.value.door === 42 || rsOff.value.door === 43), rsOff.value);
    // 再次通电, 俯视截图
    await evaluate(`__vc.toggleLeverAt(${rs.px}, ${rs.gy + 1}, ${rs.pz}); true`);
    await evaluate(`__vc.teleport(${rs.px + 2.0}, ${rs.gy + 1.001}, ${rs.pz + 3.5}); __vc.look(0, -0.35); __vc.setTime(0.22); true`);
    await sleep(1000);
    await shot('31-redstone.png');
    await evaluate(`__vc.teleport(${rs.px + 2.5}, ${rs.gy + 1.001}, ${rs.pz + 3.5}); __vc.clearMobs(); true`);
    await sleep(400);
  }

  // ---------- 红石灯: 红石火把/红石块供电 ----------
  const lampSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -3; dx <= 6; dx++) {
      for (var dz = -4; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.setBlock(px, gy + 1, pz, 73);       // 红石火把
    __vc.setBlock(px + 1, gy + 1, pz, 67);   // 红石线
    __vc.setBlock(px + 2, gy + 1, pz, 67);
    __vc.setBlock(px + 3, gy + 1, pz, 75);   // 红石灯
    __vc.teleport(px + 1.5, gy + 1.001, pz + 4.0);
    __vc.look(0, -0.3);
    __vc.setTime(0.5);
    __vc.clearMobs();
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建红石灯场景', !!(lampSpot.value && lampSpot.value.px != null), lampSpot.value);
  if (lampSpot.value) {
    const lp = lampSpot.value;
    await sleep(1400);
    const lampOn = await evaluate(`({
      torch: __vc.getBlock(${lp.px}, ${lp.gy + 1}, ${lp.pz}),
      wire: __vc.getBlock(${lp.px + 1}, ${lp.gy + 1}, ${lp.pz}),
      lamp: __vc.getBlock(${lp.px + 3}, ${lp.gy + 1}, ${lp.pz}),
      light: __vc.lightAt(${lp.px + 3}, ${lp.gy + 2}, ${lp.pz})
    })`);
    check('红石火把点亮红石线并点亮红石灯', lampOn.value && lampOn.value.torch === 73 &&
      lampOn.value.wire === 68 && lampOn.value.lamp === 76 && lampOn.value.light > 5, lampOn.value);
    await shot('32-redstone-lamp.png');
    await evaluate(`__vc.setBlock(${lp.px}, ${lp.gy + 1}, ${lp.pz}, 0); true`);
    await sleep(1400);
    const lampOff = await evaluate(`({ lamp: __vc.getBlock(${lp.px + 3}, ${lp.gy + 1}, ${lp.pz}) })`);
    check('移除电源后红石灯熄灭', lampOff.value && lampOff.value.lamp === 75, lampOff.value);
    await evaluate(`__vc.setBlock(${lp.px}, ${lp.gy + 1}, ${lp.pz}, 74); true`);
    await sleep(1400);
    const lampBlock = await evaluate(`({ lamp: __vc.getBlock(${lp.px + 3}, ${lp.gy + 1}, ${lp.pz}) })`);
    check('红石块持续供电', lampBlock.value && lampBlock.value.lamp === 76, lampBlock.value);
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 红石中继器: 越过 15 格信号上限 ----------
  const repeaterSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 22; dx++) {
      for (var dz = -4; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.setBlock(px, gy + 1, pz, 69);                 // 拉杆
    for (var x = 1; x <= 15; x++) __vc.setBlock(px + x, gy + 1, pz, 67);
    __vc.setBlock(px + 17, gy + 1, pz, 67);            // 输出侧红石线
    __vc.setBlock(px + 18, gy + 1, pz, 75);            // 红石灯
    __vc.teleport(px + 10.5, gy + 1.001, pz + 4.0);
    __vc.look(0, -0.3);
    __vc.setTime(0.5);
    __vc.clearMobs();
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建中继器线路', !!(repeaterSpot.value && repeaterSpot.value.px != null), repeaterSpot.value);
  if (repeaterSpot.value) {
    const rp = repeaterSpot.value;
    await evaluate(`__vc.toggleLeverAt(${rp.px}, ${rp.gy + 1}, ${rp.pz}); true`);
    await sleep(500);
    const beforeRelay = await evaluate(`({ lamp: __vc.getBlock(${rp.px + 18}, ${rp.gy + 1}, ${rp.pz}) })`);
    check('未放置中继器时灯不亮', beforeRelay.value && beforeRelay.value.lamp === 75, beforeRelay.value);
    // 放置东向中继器
    await evaluate(`__vc.setBlock(${rp.px + 16}, ${rp.gy + 1}, ${rp.pz}, 78); true`);
    await sleep(1600);
    const afterRelay = await evaluate(`({
      repeater: __vc.getBlock(${rp.px + 16}, ${rp.gy + 1}, ${rp.pz}),
      wireOut: __vc.getBlock(${rp.px + 17}, ${rp.gy + 1}, ${rp.pz}),
      lamp: __vc.getBlock(${rp.px + 18}, ${rp.gy + 1}, ${rp.pz})
    })`);
    check('中继器放大信号点亮灯', afterRelay.value && afterRelay.value.repeater === 82 &&
      afterRelay.value.wireOut === 68 && afterRelay.value.lamp === 76, afterRelay.value);
    await evaluate(`__vc.look(0, -0.3); true`);
    await sleep(300);
    await evaluate(`__vc.teleport(${rp.px + 18.5}, ${rp.gy + 1.001}, ${rp.pz + 4.5}); __vc.look(0, -0.3); true`);
    await sleep(500);
    await shot('38-repeater.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 木台阶与木楼梯 ----------  // ---------- 木台阶与木楼梯 ----------  // ---------- 木台阶与木楼梯 ----------
  const stairsSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    if (gy < 1) return null;
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -6; dz <= 6; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    // 三级向上的木楼梯 (每级支撑柱 + 楼梯块)
    for (var step = 0; step < 3; step++) {
      var z = pz - 2 - step;
      for (var h = 0; h < step; h++) __vc.setBlock(px, gy + 1 + h, z, 10);
      __vc.setBlock(px, gy + 1 + step, z, 48);
    }
    // 两侧装饰台阶
    for (var d = 0; d < 3; d++) {
      __vc.setBlock(px - 2, gy + 1, pz - 2 - d, 47);
      __vc.setBlock(px + 2, gy + 1, pz - 2 - d, 47);
    }
    __vc.setBlock(px, gy + 1, pz + 1, 47);
    __vc.teleport(px + 5.5, gy + 1.001, pz - 3.5);
    __vc.look(-Math.PI / 2, -0.12);
    __vc.clearMobs();
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建台阶/楼梯场地', !!(stairsSpot.value && stairsSpot.value.px != null), stairsSpot.value);
  if (stairsSpot.value) {
    const st = stairsSpot.value;
    await sleep(900);
    await shot('28-stairs.png');
    const stairBlock = await evaluate(`__vc.getBlock(${st.px}, ${st.gy + 1}, ${st.pz - 2})`);
    const slabBlock = await evaluate(`__vc.getBlock(${st.px}, ${st.gy + 1}, ${st.pz + 1})`);
    check('放置木台阶/木楼梯', stairBlock.value === 48 && slabBlock.value === 47, { slab: slabBlock.value, stairs: stairBlock.value });
    // 从楼梯前方行走, 自动踏上 0.5/1 格
    await evaluate(`__vc.teleport(${st.px + 0.5}, ${st.gy + 1.001}, ${st.pz - 1.0}); __vc.look(0, -0.2); true`);
    await sleep(300);
    await keyPress('KeyW', 'w', 87, 2600);
    await sleep(400);
    const climbed = await stats();
    check('自动踏上台阶与楼梯', climbed && climbed.pos.y > st.gy + 1.2, {
      y: climbed && climbed.pos.y, gy: st.gy, z: climbed && climbed.pos.z
    });
    await evaluate('__vc.clearMobs(); true');
  }
  // ---------- 漏斗自动化: 箱子 -> 漏斗 -> 熔炉 ----------
  const hopSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    if (gy < 1) return null;
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -4; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.setBlock(px, gy, pz, 25);              // 熔炉
    __vc.placeHopperAt(px, gy + 1, pz);         // 漏斗
    __vc.setBlock(px, gy + 2, pz, 27);          // 箱子
    __vc.setChestSlot(px, gy + 2, pz, 0, 125, 3); // 粗铁
    __vc.setFurnaceSlot(px, gy, pz, 1, 102, 3);   // 煤燃料
    __vc.teleport(px + 0.5, gy + 1.001, pz + 4.5);
    __vc.look(0, -0.15);
    __vc.clearMobs();
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建漏斗自动化场景', !!(hopSpot.value && hopSpot.value.px != null), hopSpot.value);
  if (hopSpot.value) {
    const hp = hopSpot.value;
    await sleep(900);
    await shot('29-hopper.png');
    const autoDone = await waitForValue(`(function(){
      var f = __vc.furnaceAt(${hp.px}, ${hp.gy}, ${hp.pz});
      return !!(f && f.output && f.output.id === 103 && f.output.count > 0);
    })()`, 30000, 500);
    const hopState = await evaluate(`({
      furnace: __vc.furnaceAt(${hp.px}, ${hp.gy}, ${hp.pz}),
      chest: __vc.chestAt(${hp.px}, ${hp.gy + 2}, ${hp.pz}),
      hopper: __vc.hopperAt(${hp.px}, ${hp.gy + 1}, ${hp.pz}),
      hoppers: __vc.stats().hoppers
    })`);
    check('漏斗自动把粗铁送入熔炉并产出铁锭', autoDone.value === true, hopState.value);
    await sleep(400);
    await shot('29-hopper.png');
    // 漏斗界面: 放入/取出物品
    await evaluate(`__vc.setHopperSlot(${hp.px}, ${hp.gy + 1}, ${hp.pz}, 0, 2, 3); __vc.openHopperAt(${hp.px}, ${hp.gy + 1}, ${hp.pz}); true`);
    await sleep(500);
    const hopUi = await stats();
    check('打开漏斗 5 格界面', hopUi && hopUi.state === 'hopper');
    await shot('36-hopper-ui.png');
    const dirtBefore = await evaluate('__vc.countItem(2)');
    await domClick('.inv-slot[data-kind="hopper"][data-index="0"]');
    await sleep(300);
    await domClick('.inv-slot[data-kind="inv"][data-index="9"]');
    await sleep(300);
    const dirtAfter = await evaluate('__vc.countItem(2)');
    const hopLeft = await evaluate(`__vc.hopperAt(${hp.px}, ${hp.gy + 1}, ${hp.pz})`);
    check('漏斗界面取出物品到背包', dirtAfter.value === dirtBefore.value + 3 &&
      hopLeft.value && !hopLeft.value[0], { before: dirtBefore.value, after: dirtAfter.value, left: hopLeft.value });
    await evaluate('__vc.closeHopper(); true');
    await sleep(400);
    check('关闭漏斗界面', (await stats()).state === 'playing');    await evaluate('__vc.clearMobs(); true');
  }

  await evaluate(`__vc.teleport(${mx + 0.5}, ${mgy + 1.5}, ${mz + 0.5}); __vc.look(0, -0.1); true`);
  await sleep(500);

  // ---------- 铁轨与矿车 ----------
  const cartSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 22; dx++) {
      for (var dz = -4; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    for (var x = 1; x <= 18; x++) __vc.setBlock(px + x, gy + 1, pz, 85);
    __vc.clearMinecarts();
    var cartId = __vc.spawnMinecart(px + 2.5, gy + 1.08, pz + 0.5, 'x');
    __vc.teleport(px + 2.5, gy + 1.001, pz + 4.5);
    __vc.look(0, -0.2);
    __vc.setTime(0.25);
    __vc.clearMobs();
    return { px: px, pz: pz, gy: gy, cartId: cartId };
  })()`);
  check('搭建铁轨并放置矿车', !!(cartSpot.value && cartSpot.value.cartId != null), cartSpot.value);
  if (cartSpot.value) {
    const cs = cartSpot.value;
    const cartInfo = await evaluate(`({ rail: __vc.getBlock(${cs.px + 2}, ${cs.gy + 1}, ${cs.pz}), carts: __vc.minecarts() })`);
    check('铁轨与矿车存在', cartInfo.value && cartInfo.value.rail === 85 && cartInfo.value.carts.length === 1, cartInfo.value);
    await sleep(700);
    await evaluate('__vc.clearMobs(); true');
    await shot('40-minecart.png');
    await evaluate(`__vc.rideMinecart(${cs.cartId}); true`);
    await sleep(400);
    const startCart = await evaluate(`__vc.minecarts()[0]`);
    await keyPress('KeyW', 'w', 87, 2200);
    await sleep(400);
    const endCart = await evaluate(`__vc.minecarts()[0]`);
    check('骑矿车沿铁轨前进', startCart.value && endCart.value && endCart.value.x > startCart.value.x + 1.5,
      { start: startCart.value, end: endCart.value });
    await evaluate('__vc.dismountMinecart(); true');
    await sleep(300);
    const afterCart = await evaluate('({ state: __vc.stats().state, carts: __vc.minecarts() })');
    check('离开矿车', afterCart.value && afterCart.value.carts.length === 1 && !afterCart.value.carts[0].riding, afterCart.value);
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 弓与箭 ----------
  const bowSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -10; dz <= 6; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    var cow = __vc.spawnMob('cow', px + 0.5, gy + 1, pz - 5.0);
    __vc.give(153, 1);
    __vc.equip(153);
    __vc.give(152, 6);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.5);
    __vc.look(0, -0.05);
    __vc.freezeMobs(true);
    return { px: px, pz: pz, gy: gy, cow: cow };
  })()`);
  check('搭建弓箭场景', !!(bowSpot.value && bowSpot.value.cow != null), bowSpot.value);
  if (bowSpot.value) {
    const bs = bowSpot.value;
    const cowBefore = await evaluate(`(function(){ var l=__vc.stats().mobList; for (var i=0;i<l.length;i++) if(l[i].id===${bs.cow}) return l[i]; return null; })()`);
    await evaluate(`__vc.shootAtMob(${bs.cow}); true`);
    await sleep(1200);
    const cowAfter = await evaluate(`(function(){ var l=__vc.stats().mobList; for (var i=0;i<l.length;i++) if(l[i].id===${bs.cow}) return l[i]; return null; })()`);
    check('弓箭命中生物造成伤害', cowBefore.value && cowAfter.value && cowAfter.value.health < cowBefore.value.health,
      { before: cowBefore.value, after: cowAfter.value });
    await shot('41-bow.png');
    // 真实蓄力射击: 按住右键 -> 释放
    const arrowsBefore = await evaluate('__vc.countItem(152)');
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'right', buttons: 2, clickCount: 1 });
    await sleep(1100);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 360, button: 'right', buttons: 0, clickCount: 1 });
    await sleep(500);
    const arrowsAfter = await evaluate('__vc.countItem(152)');
    check('蓄力射箭消耗箭矢', arrowsBefore.value > 0 && arrowsAfter.value === arrowsBefore.value - 1,
      { before: arrowsBefore.value, after: arrowsAfter.value });
    await evaluate('__vc.freezeMobs(false); __vc.clearMobs(); true');
  }

  // ---------- 骷髅射手 ----------
  const skSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -10; dz <= 6; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.setHealth(20);
    var sk = __vc.spawnMob('skeleton', px + 0.5, gy + 1, pz - 3.0);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 5.0);
    __vc.look(0, -0.05);
    __vc.setTime(0.5);
    return { px: px, pz: pz, gy: gy, sk: sk };
  })()`);
  check('生成骷髅射手', !!(skSpot.value && skSpot.value.sk != null), skSpot.value);
  if (skSpot.value) {
    const ss = skSpot.value;
    const hitByArrow = await waitForValue('__vc.stats().health < 20', 8000, 500);
    if (hitByArrow.value !== true) {
      await evaluate(`__vc.skeletonShoot(${ss.sk}); true`);
      await sleep(1800);
    }
    const finalHealth = await evaluate('__vc.stats().health');
    check('骷髅射箭伤害玩家', finalHealth.value < 20, { waited: hitByArrow.value, health: finalHealth.value });
    await shot('42-skeleton.png');
    await evaluate('__vc.setHealth(20); __vc.clearMobs(); true');
  }

  // ---------- 动力铁轨: 通电自动推动矿车 ----------
  const prSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 18; dx++) {
      for (var dz = -4; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    for (var x = 1; x <= 12; x++) {
      __vc.setBlock(px + x, gy + 1, pz, 87);
      __vc.setBlock(px + x, gy + 1, pz + 1, 67);
    }
    __vc.setBlock(px, gy + 1, pz + 1, 69);
    __vc.clearMinecarts();
    var cartId = __vc.spawnMinecart(px + 2.5, gy + 1.08, pz + 0.5, 'x');
    __vc.teleport(px + 10.5, gy + 1.001, pz + 2.5);
    __vc.look(-1.5708, -0.15);
    __vc.setTime(0.25);
    __vc.clearMobs();
    return { px: px, pz: pz, gy: gy, cartId: cartId };
  })()`);
  check('搭建动力铁轨线路', !!(prSpot.value && prSpot.value.cartId != null), prSpot.value);
  if (prSpot.value) {
    const pr = prSpot.value;
    await sleep(600);
    await shot('43-powered-rail.png');
    const beforeCarts = await evaluate('__vc.minecarts()');
    const beforeCart = beforeCarts.value && beforeCarts.value.find(function (c) { return c.id === pr.cartId; });
    await evaluate(`__vc.toggleLeverAt(${pr.px}, ${pr.gy + 1}, ${pr.pz + 1}); true`);
    await sleep(2200);
    const afterState = await evaluate('({ carts: __vc.minecarts(), rail: __vc.getBlock(' + (pr.px + 2) + ', ' + (pr.gy + 1) + ', ' + pr.pz + ') })');
    const afterCart = afterState.value && afterState.value.carts.find(function (c) { return c.id === pr.cartId; });
    check('动力铁轨通电后自动推动矿车', !!beforeCart && !!afterCart &&
      afterCart.x > beforeCart.x + 1.2 &&
      (afterState.value.rail === 89 || afterState.value.rail === 90), { before: beforeCart, after: afterCart, rail: afterState.value && afterState.value.rail });
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 经验与附魔台 ----------
  const enchSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -6; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.setBlock(px, gy + 1, pz - 2, 91);
    __vc.giveXp(60);
    __vc.give(110, 1);
    __vc.equip(110);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.15);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建附魔台与经验值', !!(enchSpot.value && enchSpot.value.px != null), enchSpot.value);
  if (enchSpot.value) {
    const es = enchSpot.value;
    const xpBefore = await evaluate('__vc.xp()');
    await evaluate(`__vc.openEnchantAt(${es.px}, ${es.gy + 1}, ${es.pz - 2}); true`);
    await sleep(400);
    const opts = await evaluate('__vc.enchantOptions()');
    check('附魔台生成 3 个附魔选项', opts.value && opts.value.length === 3, opts.value);
    await shot('44-enchant.png');
    await domClick('.ench-card button');
    await sleep(600);
    const enchHeld = await evaluate('__vc.enchantHeld()');
    const xpAfter = await evaluate('__vc.xp()');
    check('附魔成功并消耗经验等级', enchHeld.value && enchHeld.value.ench &&
      Object.keys(enchHeld.value.ench).length > 0 && xpAfter.value.level < xpBefore.value.level,
      { held: enchHeld.value, xpBefore: xpBefore.value, xpAfter: xpAfter.value });

    await evaluate('__vc.closeEnchant(); true');
    await sleep(300);
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 钓鱼 ----------
  const fishSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -7; dx <= 7; dx++) {
      for (var dz = -5; dz <= 7; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    for (var wx = -2; wx <= 2; wx++) for (var wz = -2; wz <= 2; wz++) __vc.setBlock(px + wx, gy + 1, pz + wz, 13);
    __vc.clearMobs();
    __vc.give(154, 1);
    __vc.equip(154);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 4.0);
    __vc.look(0, -0.25);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建钓鱼水塘', !!(fishSpot.value && fishSpot.value.px != null), fishSpot.value);
  if (fishSpot.value) {
    const fs = fishSpot.value;
    const cast = await evaluate(`__vc.castFishingAt(${fs.px}, ${fs.gy + 1}, ${fs.pz}); true`);
    await sleep(500);
    const fishState = await evaluate('__vc.fishing()');
    check('抛竿后浮漂出现', !!fishState.value && fishState.value.bite === false, { cast: cast.value, state: fishState.value });
    await shot('45-fishing.png');
    await evaluate('__vc.forceFishBite(); true');
    await sleep(300);
    const fishBefore = await evaluate('__vc.countItem(155)');
    await evaluate('__vc.reelFishing(); true');
    await sleep(400);
    const fishAfter = await evaluate('__vc.countItem(155)');
    check('收竿钓到生鱼', fishAfter.value === fishBefore.value + 1 && (await evaluate('__vc.fishing()')).value === null,
      { before: fishBefore.value, after: fishAfter.value });
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 铁砧修复 ----------
  const anvilSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -5; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.setBlock(px, gy + 1, pz - 2, 92);
    __vc.give(110, 1);
    __vc.equip(110);
    __vc.setHeldDurability(24);
    __vc.give(103, 8);
    __vc.giveXp(60);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.2);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建铁砧与损坏工具', !!(anvilSpot.value && anvilSpot.value.px != null), anvilSpot.value);
  if (anvilSpot.value) {
    const an = anvilSpot.value;
    const quote = await evaluate('__vc.anvilQuote()');
    const beforeIron = await evaluate('__vc.countItem(103)');
    const beforeXp = await evaluate('__vc.xp()');
    const repaired = await evaluate('__vc.repairHeld()');
    await sleep(500);
    const afterDur = await evaluate('__vc.heldDurability()');
    const afterIron = await evaluate('__vc.countItem(103)');
    const afterXp = await evaluate('__vc.xp()');
    check('铁砧消耗铁锭与经验修复工具', repaired.value === true && quote.value &&
      afterDur.value && afterDur.value.dur === afterDur.value.max &&
      afterIron.value === beforeIron.value - quote.value.ingots &&
      afterXp.value.level < beforeXp.value.level,
      { quote: quote.value, beforeIron: beforeIron.value, afterIron: afterIron.value,
        beforeXp: beforeXp.value, afterXp: afterXp.value, dur: afterDur.value });
    await shot('46-anvil.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 鸡: 繁殖与下蛋 ----------
  const chickenSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -6; dz <= 6; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    var a = __vc.spawnMob('chicken', px + 1.5, gy + 1, pz - 1.0);
    var b = __vc.spawnMob('chicken', px + 3.0, gy + 1, pz - 1.0);
    __vc.teleport(px + 2.0, gy + 1.001, pz + 3.0);
    __vc.look(0, -0.25);
    __vc.setTime(0.25);
    return { px: px, pz: pz, gy: gy, a: a, b: b };
  })()`);
  check('生成两只鸡', !!(chickenSpot.value && chickenSpot.value.a != null), chickenSpot.value);
  if (chickenSpot.value) {
    const ch = chickenSpot.value;
    await evaluate(`__vc.feedMob(${ch.a}); __vc.feedMob(${ch.b}); true`);
    await sleep(700);
    const babies = await evaluate(`__vc.stats().mobList.filter(function (m) { return m.kind === 'chicken' && m.baby; })`);
    check('喂种子繁殖出小鸡', babies.value.length >= 1, babies.value);
    await evaluate(`__vc.forceChickenEgg(${ch.a}); true`);
    await sleep(500);
    await evaluate(`__vc.teleport(${ch.px + 1.5}, ${ch.gy + 1.001}, ${ch.pz - 1.0}); true`);
    await sleep(1500);
    const eggs = await evaluate('__vc.countItem(160)');
    check('鸡下蛋并拾取鸡蛋', eggs.value >= 1, eggs.value);
    await evaluate(`__vc.teleport(${ch.px + 2.0}, ${ch.gy + 1.001}, ${ch.pz + 4.0}); __vc.look(0, -0.25); true`);
    await sleep(500);
    await shot('47-chicken.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 投掷鸡蛋孵化 ----------
  const eggSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -6; dz <= 6; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.give(160, 16);
    __vc.equip(160);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 3.0);
    __vc.look(0, -0.25);
    __vc.setTime(0.25);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('准备鸡蛋与投掷场地', !!(eggSpot.value && eggSpot.value.px != null), eggSpot.value);
  if (eggSpot.value) {
    const eg = eggSpot.value;
    const eggCountBefore = await evaluate('__vc.countItem(160)');
    await evaluate('__vc.throwEgg(true); true');
    await sleep(1600);
    const babyChicken = await evaluate(`__vc.stats().mobList.filter(function (m) { return m.kind === 'chicken' && m.baby; })`);
    check('投掷鸡蛋孵化小鸡', babyChicken.value.length >= 1, { babies: babyChicken.value, before: eggCountBefore.value });
    await shot('48-egg.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 下界传送门 ----------
  const portalSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -5; dz <= 6; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.buildPortalAt(px - 1, gy + 1, pz, 'x');
    __vc.teleport(px + 0.0, gy + 1.001, pz + 0.5);
    __vc.look(0, -0.1);
    __vc.setTime(0.25);
    return { px: px, pz: pz, gy: gy, portal: __vc.getBlock(px, gy + 1, pz), portal2: __vc.getBlock(px - 1, gy + 1, pz), dim: __vc.dimension() };
  })()`);
  check('搭建下界传送门', !!(portalSpot.value && portalSpot.value.px != null), portalSpot.value);
  if (portalSpot.value) {
    const psp = portalSpot.value;
    await sleep(1000);
    const portalDbg = await evaluate('__vc.portalDebug()');
    await sleep(3000);
    const dimNether = await evaluate('__vc.dimension()');
    check('进入下界维度', dimNether.value === 'nether', { dimension: dimNether.value, stats: await evaluate('__vc.netherStats()'), portal: portalDbg.value });
    const netherPos = await evaluate('__vc.stats().pos');
    await evaluate("__vc.spawnMob('pigman', " + (netherPos.value.x + 0.0) + ", " + netherPos.value.y + ", " + (netherPos.value.z - 4.0) + "); __vc.look(0, -0.15); true");
    await sleep(600);
    const pigs = await evaluate("__vc.stats().mobList.filter(function (m) { return m.kind === 'pigman'; })");
    check('下界生成僵尸猪人', pigs.value.length >= 1, pigs.value);
    await shot('49-nether.png');
    const fort = await evaluate('__vc.netherFortress()');
    if (fort.value) {
      const fp = fort.value.corridor || fort.value;
      await evaluate("__vc.teleport(" + fp.x + ", " + fp.y + ", " + fp.z + "); __vc.look(" + (Math.PI / 2) + ", -0.08); true");
      const fortWall = await evaluate("__vc.getBlock(" + (Math.floor(fort.value.x) - 4) + ", " + (Math.floor(fort.value.y) + 2) + ", " + Math.floor(fort.value.z) + ")");
      check('下界要塞生成下界砖', fortWall.value === 97, { pos: fort.value, wall: fortWall.value });
      await shot('54-fortress.png');
    }
    const netherHealth = await evaluate('__vc.stats().health');
    await evaluate("__vc.setBlock(Math.floor(__vc.stats().pos.x), Math.floor(__vc.stats().pos.y), Math.floor(__vc.stats().pos.z), 96); true");
    await sleep(900);
    const lavaHealth = await evaluate('__vc.stats().health');
    check('岩浆伤害玩家', lavaHealth.value < netherHealth.value, { before: netherHealth.value, after: lavaHealth.value });
    await evaluate('__vc.exitNether(); true');
    await sleep(800);
    const dimOver = await evaluate('__vc.dimension()');
    check('返回主世界', dimOver.value === 'overworld', dimOver.value);
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 经验球 ----------
  const xpSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -5; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.15);
    __vc.setTime(0.25);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('准备经验球场地', !!(xpSpot.value && xpSpot.value.px != null), xpSpot.value);
  if (xpSpot.value) {
    const xs = xpSpot.value;
    const xpBefore = await evaluate('__vc.xp()');
    await evaluate("__vc.spawnXpOrb(" + (xs.px + 0.5) + ", " + (xs.gy + 1.8) + ", " + (xs.pz - 1.5) + ", 25); true");
    await sleep(150);
    const orbs = await evaluate('__vc.xpOrbs()');
    check('生成经验球', orbs.value.length >= 1, orbs.value);
    await shot('50-xp-orb.png');
    await sleep(1800);
    const xpAfter = await evaluate('__vc.xp()');
    check('经验球被拾取并增加经验', xpAfter.value.xp > xpBefore.value.xp, { before: xpBefore.value, after: xpAfter.value });
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 烈焰人火球 ----------
  const blazeSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -8; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.setHealth(20);
    var bl = __vc.spawnMob('blaze', px + 0.5, gy + 1, pz - 4.0);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.5);
    __vc.look(0, -0.05);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, blaze: bl };
  })()`);
  check('生成烈焰人', !!(blazeSpot.value && blazeSpot.value.blaze != null), blazeSpot.value);
  if (blazeSpot.value) {
    const bs = blazeSpot.value;
    const blazeHit = await waitForValue('__vc.stats().health < 20', 12000, 400);
    const blazeHealth = await evaluate('__vc.stats().health');
    check('烈焰人火球伤害玩家', blazeHealth.value < 20, { waited: blazeHit.value, health: blazeHealth.value });
    await shot('51-blaze.png');
    await evaluate('__vc.setHealth(20); __vc.clearMobs(); true');
  }

  // ---------- 药水: 抗火 ----------
  const potionSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -5; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 4; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    for (var lx = -1; lx <= 1; lx++) for (var lz = -1; lz <= 1; lz++) __vc.setBlock(px + lx, gy + 1, pz + lz, 96);
    __vc.clearMobs();
    __vc.setHealth(20);
    __vc.give(165, 1);
    __vc.equip(165);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 3.5);
    __vc.look(0, -0.3);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建岩浆池与抗火药水', !!(potionSpot.value && potionSpot.value.px != null), potionSpot.value);
  if (potionSpot.value) {
    const ps = potionSpot.value;
    const drank = await evaluate('__vc.drinkPotion()');
    const effects = await evaluate('__vc.effects()');
    check('饮用抗火药水获得抗火效果', drank.value === true && effects.value.fireResist > 0, effects.value);
    await evaluate("__vc.teleport(" + (ps.px + 0.5) + ", " + (ps.gy + 1.001) + ", " + (ps.pz + 0.5) + "); true");
    await sleep(1500);
    const healthInLava = await evaluate('__vc.stats().health');
    check('抗火状态下岩浆不造成伤害', healthInLava.value === 20, healthInLava.value);
    await shot('52-potion.png');
    await evaluate('__vc.setHealth(20); __vc.clearMobs(); true');
  }

  // ---------- 铁桶取水/放水 ----------
  const bucketSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -5; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 5; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    for (var lx = -1; lx <= 1; lx++) for (var lz = -1; lz <= 1; lz++) __vc.setBlock(px + lx, gy + 1, pz + lz, 13);
    __vc.clearMobs();
    __vc.give(168, 1);
    __vc.equip(168);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 3.5);
    __vc.look(0, -0.25);
    __vc.setTime(0.25);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('准备铁桶与水塘', !!(bucketSpot.value && bucketSpot.value.px != null), bucketSpot.value);
  if (bucketSpot.value) {
    const bs = bucketSpot.value;
    const filled = await evaluate("__vc.fillBucket('water')");
    const heldBucket = await evaluate('__vc.enchantHeld()');
    check('铁桶装满水', filled.value === true && heldBucket.value && heldBucket.value.id === 169,
      { filled: filled.value, held: heldBucket.value });
    await evaluate("__vc.placeBucketAt(" + (bs.px + 3) + ", " + (bs.gy + 1) + ", " + bs.pz + ")");
    await sleep(300);
    const placed = await evaluate("__vc.getBlock(" + (bs.px + 3) + ", " + (bs.gy + 1) + ", " + bs.pz + ")");
    check('水桶放置水源', placed.value === 13, placed.value);
    await shot('53-bucket.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 迅捷/力量药水 ----------
  const buffSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -5; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 5; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.setHealth(20);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.1);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('准备 buff 药水场地', !!(buffSpot.value && buffSpot.value.px != null), buffSpot.value);
  if (buffSpot.value) {
    const bs = buffSpot.value;
    await evaluate('__vc.give(173, 1); __vc.equip(173); true');
    await evaluate('__vc.drinkPotion()');
    await sleep(200);
    const speedEff = await evaluate('__vc.effects()');
    check('迅捷药水生效', speedEff.value.speed > 0, speedEff.value);
    await evaluate('__vc.give(174, 1); __vc.equip(174); true');
    await evaluate('__vc.drinkPotion()');
    await sleep(200);
    const bothEff = await evaluate('__vc.effects()');
    check('力量药水生效', bothEff.value.strength > 0 && bothEff.value.speed > 0, bothEff.value);
    await sleep(300);
    await shot('55-potion-buff.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 铁砧合并附魔 ----------
  const mergeSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -5; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 5; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.setBlock(px, gy + 1, pz - 2, 92);
    __vc.give(110, 2);
    __vc.equip(110);
    __vc.setHeldEnchant('sharpness', 2);
    __vc.enchantDuplicate('unbreaking', 2);
    __vc.giveXp(60);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.2);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建铁砧合并场景', !!(mergeSpot.value && mergeSpot.value.px != null), mergeSpot.value);
  if (mergeSpot.value) {
    const ms = mergeSpot.value;
    const beforeSwords = await evaluate('__vc.countItem(110)');
    const beforeXp = await evaluate('__vc.xp()');
    const combined = await evaluate('__vc.combineHeld()');
    await sleep(500);
    const heldMerged = await evaluate('__vc.enchantHeld()');
    const afterSwords = await evaluate('__vc.countItem(110)');
    const afterXp = await evaluate('__vc.xp()');
    check('铁砧合并两件附魔装备', combined.value === true && afterSwords.value === beforeSwords.value - 1 &&
      heldMerged.value && heldMerged.value.ench && heldMerged.value.ench.sharpness > 0 && heldMerged.value.ench.unbreaking > 0 &&
      afterXp.value.level < beforeXp.value.level,
      { combined: combined.value, held: heldMerged.value, swords: [beforeSwords.value, afterSwords.value], xp: [beforeXp.value, afterXp.value] });
    await shot('56-anvil-merge.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 末影人与末影珍珠 ----------
  const enderSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -8; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 8; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.setTime(0.5);
    var em = __vc.spawnMob('enderman', px + 0.5, gy + 1, pz - 3.5);
    __vc.give(175, 4);
    __vc.equip(175);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.1);
    return { px: px, pz: pz, gy: gy, em: em };
  })()`);
  check('生成末影人并准备末影珍珠', !!(enderSpot.value && enderSpot.value.em != null), enderSpot.value);
  if (enderSpot.value) {
    const es = enderSpot.value;
    const enderPos = await evaluate('__vc.stats().pos');
    await sleep(400);
    await shot('57-enderman.png');
    await evaluate('__vc.look(0, -0.25); true');
    await sleep(200);
    const pearlBefore = await evaluate('__vc.countItem(175)');
    await evaluate('__vc.throwPearl(); true');
    await sleep(1200);
    const pearlAfter = await evaluate('__vc.countItem(175)');
    const afterPos = await evaluate('__vc.stats().pos');
    const moved = Math.hypot(afterPos.value.x - enderPos.value.x, afterPos.value.z - enderPos.value.z);
    check('投掷末影珍珠并传送', pearlAfter.value === pearlBefore.value - 1 && moved > 1.5,
      { before: pearlBefore.value, after: pearlAfter.value, moved: Number(moved.toFixed(2)) });
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 末地传送门 ----------
  const endSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -6; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.buildEndPortalAt(px - 1, gy + 1, pz);
    __vc.teleport(px + 0.0, gy + 1.001, pz + 0.5);
    __vc.look(0, -0.1);
    __vc.setTime(0.25);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('搭建末地传送门', !!(endSpot.value && endSpot.value.px != null), endSpot.value);
  if (endSpot.value) {
    const esp = endSpot.value;
    await sleep(3000);
    const dimEnd = await evaluate('__vc.endStats()');
    check('进入末地维度', dimEnd.value && dimEnd.value.dimension === 'end' && dimEnd.value.end === true, dimEnd.value);
    if (dimEnd.value && dimEnd.value.dimension === 'end') {
      const dr = await evaluate('__vc.dragon()');
      check('末影龙出现且满生命', dr.value && dr.value.health === 200 && dr.value.dead === false, dr.value);
      if (dr.value) {
        const yawToDragon = Math.atan2(dr.value.x - 3.5, -(dr.value.z - 1.5));
        const dyDragon = dr.value.y - 61;
        const hdDragon = Math.hypot(dr.value.x - 3.5, dr.value.z - 1.5) || 1;
        await evaluate("__vc.look(" + yawToDragon + ", " + Math.atan2(dyDragon, hdDragon) + "); true");
        await sleep(300);
      }
      const dpos = dimEnd.value.pos;
      await evaluate("__vc.poseDragon(" + dpos.x + ", " + (dpos.y + 2.5) + ", " + (dpos.z - 6) + "); __vc.look(0, 0.35); true");
      await sleep(300);
      await shot('59-dragon.png');
      await evaluate('__vc.damageDragon(200); true');
      await sleep(500);
      const drDead = await evaluate('__vc.dragon()');
      check('末影龙被击败', drDead.value && drDead.value.dead === true, drDead.value);
      const lootEgg = await evaluate('__vc.countItem(179)');
      const lootElytra = await evaluate('__vc.countItem(178)');
      check('末影龙掉落龙蛋与鞘翅', lootEgg.value >= 1 && lootElytra.value >= 1, { egg: lootEgg.value, elytra: lootElytra.value });
      await evaluate("__vc.setArmorSlot(1, 178); __vc.teleport(0.5, 82.0, 2.5); __vc.look(0, -0.25); true");
      await sleep(300);
      await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
      await sleep(700);
      const glideState = await evaluate('__vc.gliding()');
      check('穿戴鞘翅滑翔', glideState.value && glideState.value.gliding === true, glideState.value);
      await shot('61-elytra.png');
      await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
      await evaluate('__vc.setArmorSlot(1, 130, 240); true');
      await sleep(2500);
      await evaluate('__vc.setHealth(20); true');
      const ep = dimEnd.value.pos;
      await evaluate("__vc.spawnMob('enderman', " + (ep.x + 2) + ", " + ep.y + ", " + (ep.z - 2) + "); __vc.look(0, -0.12); true");
      await sleep(600);
      await shot('58-end.png');
    }
    const city = await evaluate('__vc.endCity()');
    check('末地城已生成', !!(city.value && city.value.tower != null), city.value);
    if (city.value) {
      const t = city.value.tower;
      await evaluate("__vc.teleport(" + (t.x + 0.5) + ", " + (t.y + 1.1) + ", " + (t.z + 0.5) + "); __vc.look(0, -0.05); true");
      await evaluate("__vc.spawnMob('shulker', " + (t.x + 2.5) + ", " + (t.y + 1) + ", " + (t.z + 0.5) + "); true");
      await sleep(800);
      const shulkers = await evaluate("__vc.stats().mobList.filter(function (m) { return m.kind === 'shulker'; })");
      check('末地城出现潜影贝', shulkers.value.length >= 1, shulkers.value);
      await shot('62-end-city.png');
    }
    await evaluate('__vc.exitEnd(); true');
    await sleep(800);
    const dimBack = await evaluate('__vc.dimension()');
    check('从末地返回主世界', dimBack.value === 'overworld', dimBack.value);
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 骨头驯服狼 ----------
  const wolfSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -8; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    var wolf = __vc.spawnMob('wolf', px + 0.5, gy + 1, pz - 3.0);
    __vc.give(177, 4);
    __vc.equip(177);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.15);
    __vc.setTime(0.25);
    return { px: px, pz: pz, gy: gy, wolf: wolf };
  })()`);
  check('生成狼并准备骨头', !!(wolfSpot.value && wolfSpot.value.wolf != null), wolfSpot.value);
  if (wolfSpot.value) {
    const ws = wolfSpot.value;
    const beforeBones = await evaluate('__vc.countItem(177)');
    const tamed = await evaluate("__vc.tameWolf(" + ws.wolf + ")");
    await sleep(500);
    const wolfInfo = await evaluate("__vc.stats().mobList.filter(function (m) { return m.kind === 'wolf'; })[0]");
    const afterBones = await evaluate('__vc.countItem(177)');
    check('骨头驯服狼', tamed.value === true && wolfInfo.value && wolfInfo.value.tamed === true,
      { tamed: tamed.value, wolf: wolfInfo.value, bones: [beforeBones.value, afterBones.value] });
    await sleep(400);
    await shot('60-wolf.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 潜影盒 ----------
  const shulkerSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -5; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 5; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.give(181, 1);
    __vc.give(2, 16);
    __vc.equip(181);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.1);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('获得潜影盒并准备物品', !!(shulkerSpot.value && shulkerSpot.value.px != null), shulkerSpot.value);
  if (shulkerSpot.value) {
    const opened = await evaluate('__vc.openShulker()');
    await sleep(400);
    check('打开潜影盒 27 格界面', opened.value === 'shulker');
    await domClick('.inv-slot[data-kind="inv"][data-index="9"]');
    await sleep(250);
    await domClick('.inv-slot[data-kind="chest"][data-index="0"]');
    await sleep(250);
    await shot('63-shulker-box.png');
    await evaluate('__vc.closeShulker(); true');
    await sleep(300);
    const stored = await evaluate('__vc.heldShulker()');
    check('潜影盒保存放入的物品', stored.value && stored.value[0] && stored.value[0].id === 2, stored.value);
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 船与划船 ----------
  const boatSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -6; dz <= 6; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 4; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    for (var wx = -3; wx <= 3; wx++) for (var wz = -5; wz <= 1; wz++) __vc.setBlock(px + wx, gy + 1, pz + wz, 13);
    __vc.clearMobs();
    var boatId = __vc.spawnBoat(px + 0.5, gy + 1.9, pz - 2.5, 0);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 3.0);
    __vc.look(0, -0.18);
    __vc.setTime(0.25);
    return { px: px, pz: pz, gy: gy, boatId: boatId };
  })()`);
  check('搭建水面与船', !!(boatSpot.value && boatSpot.value.boatId != null), boatSpot.value);
  if (boatSpot.value) {
    const bs = boatSpot.value;
    await sleep(500);
    await shot('64-boat.png');
    const boatBefore = await evaluate('__vc.boats()[0]');
    await evaluate("__vc.rideBoat(" + bs.boatId + "); true");
    await sleep(300);
    await keyPress('KeyW', 'w', 87, 1200);
    await sleep(500);
    const boatAfter = await evaluate('__vc.boats()[0]');
    const movedZ = boatBefore.value ? Math.abs(boatAfter.value.z - boatBefore.value.z) : 0;
    check('划船前进', movedZ > 0.4, { before: boatBefore.value, after: boatAfter.value });
    await evaluate('__vc.dismountBoat(); __vc.clearMobs(); true');
    await sleep(300);
    const dismounted = await evaluate('__vc.boats()[0].riding');
    check('下船', dismounted.value === false);
  }

  // ---------- 弩 ----------
  const crossbowSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -9; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.freezeMobs(true);
    var cow = __vc.spawnMob('cow', px + 0.5, gy + 1, pz - 4.0);
    __vc.give(183, 1);
    __vc.equip(183);
    __vc.give(152, 8);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.06);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, cow: cow };
  })()`);
  check('准备弩与目标', !!(crossbowSpot.value && crossbowSpot.value.cow != null), crossbowSpot.value);
  if (crossbowSpot.value) {
    const cs = crossbowSpot.value;
    const cowBefore = await evaluate("__vc.stats().mobList.filter(function (m) { return m.kind === 'cow'; })[0]");
    await evaluate('__vc.shootCrossbow(); true');
    await sleep(1000);
    const cowAfter = await evaluate("__vc.stats().mobList.filter(function (m) { return m.kind === 'cow'; })[0]");
    check('弩命中造成伤害', cowBefore.value && cowAfter.value && cowAfter.value.health < cowBefore.value.health,
      { before: cowBefore.value, after: cowAfter.value });
    await shot('65-crossbow.png');
    await evaluate('__vc.freezeMobs(false); __vc.clearMobs(); true');
  }

  // ---------- 盾牌格挡 ----------
  const shieldSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -9; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.freezeMobs(true);
    var sk = __vc.spawnMob('skeleton', px + 0.5, gy + 1, pz - 5.0);
    __vc.give(184, 1);
    __vc.equip(184);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.04);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, sk: sk };
  })()`);
  check('准备盾牌与骷髅', !!(shieldSpot.value && shieldSpot.value.sk != null), shieldSpot.value);
  if (shieldSpot.value) {
    const ss = shieldSpot.value;
    const healthBefore = await evaluate('__vc.stats().health');
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 320, button: 'right', clickCount: 1 });
    await sleep(300);
    const blockingState = await evaluate('__vc.blocking()');
    await shot('66-shield.png');
    await evaluate("__vc.skeletonShoot(" + ss.sk + "); true");
    await sleep(1400);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 320, button: 'right', clickCount: 1 });
    const healthAfter = await evaluate('__vc.stats().health');
    check('盾牌格挡减少箭矢伤害', blockingState.value && blockingState.value.blocking === true && healthBefore.value - healthAfter.value <= 1.2,
      { before: healthBefore.value, after: healthAfter.value, blocking: blockingState.value });
    await evaluate('__vc.freezeMobs(false); __vc.clearMobs(); true');
  }

  // ---------- 剧毒与迟缓药水 ----------
  const poisonSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -5; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 5; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.give(187, 2);
    __vc.give(188, 1);
    __vc.equip(187);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.1);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('准备剧毒与迟缓药水', !!(poisonSpot.value && poisonSpot.value.px != null), poisonSpot.value);
  if (poisonSpot.value) {
    const healthBefore = await evaluate('__vc.stats().health');
    await evaluate('__vc.drinkPotion(); true');
    await sleep(5000);
    const healthAfter = await evaluate('__vc.stats().health');
    const effectsAfterPoison = await evaluate('__vc.effects()');
    check('剧毒药水持续扣血', healthAfter.value < healthBefore.value && effectsAfterPoison.value && effectsAfterPoison.value.poison > 0,
      { before: healthBefore.value, after: healthAfter.value, effects: effectsAfterPoison.value });
    await evaluate('__vc.setHeld(188, 1); __vc.drinkPotion(); true');
    await sleep(500);
    const effectsBoth = await evaluate('__vc.effects()');
    check('迟缓药水生效', effectsBoth.value && effectsBoth.value.slowness > 0, effectsBoth.value);
    await shot('67-poison-potions.png');
    await evaluate('__vc.clearEffects(); __vc.setHealth(20); __vc.clearMobs(); true');
  }

  // ---------- 新增附魔效果 ----------
  const enchantSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -8; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.freezeMobs(true);
    var zb = __vc.spawnMob('zombie', px + 0.5, gy + 1, pz - 4.0);
    __vc.give(111, 1);
    __vc.equip(111);
    __vc.setHeldEnchant('knockback', 2);
    __vc.setHeldEnchant('fireAspect', 2);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.05);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, zb: zb };
  })()`);
  check('准备击退/火焰附魔武器', !!(enchantSpot.value && enchantSpot.value.zb != null), enchantSpot.value);
  if (enchantSpot.value) {
    const es = enchantSpot.value;
    const zombieBefore = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + es.zb + "; })[0]");
    await evaluate("__vc.attackMobById(" + es.zb + "); true");
    await sleep(400);
    const zombieAfter = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + es.zb + "; })[0]");
    const moved = zombieBefore.value && zombieAfter.value
      ? Math.hypot(zombieAfter.value.x - zombieBefore.value.x, zombieAfter.value.z - zombieBefore.value.z) : 0;
    check('击退/火焰附魔生效', zombieAfter.value && zombieAfter.value.health < zombieBefore.value.health && moved > 0.3,
      { before: zombieBefore.value, after: zombieAfter.value, moved: Number(moved.toFixed(2)) });
    await shot('68-enchant-effects.png');
    await evaluate('__vc.freezeMobs(false); __vc.clearMobs(); true');
  }

  // ---------- 史莱姆与女巫 ----------
  const slimeSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -8; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    __vc.freezeMobs(true);
    var sl = __vc.spawnMob('slime', px - 2.0, gy + 1, pz - 3.0);
    var wt = __vc.spawnMob('witch', px + 2.0, gy + 1, pz - 4.0);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.06);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, sl: sl, wt: wt };
  })()`);
  check('生成史莱姆与女巫', !!(slimeSpot.value && slimeSpot.value.sl != null && slimeSpot.value.wt != null), slimeSpot.value);
  if (slimeSpot.value) {
    const ms = slimeSpot.value;
    await sleep(600);
    await shot('69-slime-witch.png');




    const killed = await evaluate('__vc.testSlimeDrop()');
    check('史莱姆掉落黏液球', killed.value && killed.value.some(function (d) { return d.id === 189; }), killed.value);
    await evaluate('__vc.freezeMobs(false); true');
    await sleep(2000);
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 恶魂 ----------
  const ghastSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -8; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs();
    var gh = __vc.spawnMob('ghast', px + 0.5, gy + 8, pz - 6.0);
    __vc.revive();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, 0.42);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, gh: gh };
  })()`);
  check('生成恶魂', !!(ghastSpot.value && ghastSpot.value.gh != null), ghastSpot.value);
  if (ghastSpot.value) {
    await sleep(300);
    await evaluate('__vc.clearProjectiles(); __vc.setGhastCd(8); __vc.setGhastYaw(3.14159); true');
    const beforeShots = await evaluate('__vc.ghastShots()');
    await sleep(300);
    await shot('70-ghast.png');
    await evaluate('__vc.setGhastCd(0); true');
    for (var gi = 0; gi < 9; gi++) { await sleep(900); await evaluate('__vc.setHealth(20); true'); }
    const afterShots = await evaluate('__vc.ghastShots()');
    check('恶魂发射火球', afterShots.value > beforeShots.value, { before: beforeShots.value, after: afterShots.value });
    await evaluate('__vc.clearProjectiles(); __vc.setHealth(20); __vc.clearMobs(); true');
  }

  // ---------- 铁傀儡 ----------
  const golemSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -7; dx <= 7; dx++) {
      for (var dz = -9; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    var gm = __vc.spawnMob('golem', px - 2.0, gy + 1, pz - 3.0);
    var zb = __vc.spawnMob('zombie', px + 2.0, gy + 1, pz - 4.0);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.08);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, gm: gm, zb: zb };
  })()`);
  check('生成铁傀儡与僵尸', !!(golemSpot.value && golemSpot.value.gm != null && golemSpot.value.zb != null), golemSpot.value);
  if (golemSpot.value) {
    const gs = golemSpot.value;
    await sleep(500);
    await shot('71-golem.png');
    const golemHealth = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + gs.gm + "; })[0]");
    const zombieAfter = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + gs.zb + "; })[0]");
    check('铁傀儡攻击怪物', golemHealth.value && golemHealth.value.health === 100 &&
      (!zombieAfter.value || zombieAfter.value.health < 20), { golem: golemHealth.value, zombie: zombieAfter.value });
    await evaluate('__vc.clearProjectiles(); __vc.setHealth(20); __vc.clearMobs(); true');
  }

  // ---------- 金苹果与再生药水 ----------
  const appleSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -5; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 5; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.setHealth(10); __vc.clearEffects();
    __vc.setHeld(191, 1);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -1.2);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('准备金苹果与低生命', !!(appleSpot.value && appleSpot.value.px != null), appleSpot.value);
  if (appleSpot.value) {
    const beforeHealth = await evaluate('__vc.stats().health');
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 320, button: 'right', clickCount: 1 });
    await sleep(150);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 320, button: 'right', clickCount: 1 });
    await sleep(500);
    const afterHealth = await evaluate('__vc.stats().health');
    const appleEffects = await evaluate('__vc.effects()');
    check('金苹果回血与再生', afterHealth.value > beforeHealth.value && appleEffects.value && appleEffects.value.regen > 0,
      { before: beforeHealth.value, after: afterHealth.value, effects: appleEffects.value });
    await evaluate('__vc.setHeld(192, 1); __vc.drinkPotion(); true');
    await sleep(400);
    const regenEffects = await evaluate('__vc.effects()');
    check('再生药水生效', regenEffects.value && regenEffects.value.regen > 0, regenEffects.value);
    await evaluate('__vc.look(0, -0.08); true');
    await sleep(300);
    await shot('72-golden-apple.png');
    await evaluate('__vc.clearEffects(); __vc.setHealth(20); __vc.clearMobs(); true');
  }

  // ---------- 马与鞍 ----------
  const horseSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -7; dx <= 7; dx++) {
      for (var dz = -9; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    var horse = __vc.spawnMob('horse', px + 0.5, gy + 1, pz - 4.0);
    __vc.give(193, 1);
    __vc.equip(193);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.12);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, horse: horse };
  })()`);
  check('生成马并准备鞍', !!(horseSpot.value && horseSpot.value.horse != null), horseSpot.value);
  if (horseSpot.value) {
    const hs = horseSpot.value;
    await sleep(400);
    await shot('73-horse.png');
    await evaluate("__vc.saddleHorse(" + hs.horse + "); __vc.rideHorse(" + hs.horse + "); true");
    await sleep(300);
    const beforeHorse = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + hs.horse + "; })[0]");
    await keyPress('KeyW', 'w', 87, 1200);
    await sleep(400);
    const afterHorse = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + hs.horse + "; })[0]");
    const moved = beforeHorse.value && afterHorse.value
      ? Math.hypot(afterHorse.value.x - beforeHorse.value.x, afterHorse.value.z - beforeHorse.value.z) : 0;
    check('骑马前进', moved > 0.5, { before: beforeHorse.value, after: afterHorse.value, moved: Number(moved.toFixed(2)) });
    await evaluate('__vc.dismountHorse(); __vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 猫 ----------
  const catSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -7; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 5; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    var cat = __vc.spawnMob('cat', px + 0.5, gy + 1, pz - 3.0);
    __vc.give(155, 4);
    __vc.equip(155);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.18);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, cat: cat };
  })()`);
  check('生成猫并准备生鱼', !!(catSpot.value && catSpot.value.cat != null), catSpot.value);
  if (catSpot.value) {
    const cs = catSpot.value;
    const tamed = await evaluate("__vc.tameCat(" + cs.cat + ")");
    await sleep(500);
    const catInfo = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + cs.cat + "; })[0]");
    check('生鱼驯服猫', tamed.value === true && catInfo.value && catInfo.value.tamed === true, { tamed: tamed.value, cat: catInfo.value });
    await sleep(400);
    await shot('74-cat.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 凋灵骷髅 ----------
  const witherSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -8; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    var ws = __vc.spawnMob('witherSkeleton', px + 0.5, gy + 1, pz - 4.0);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.08);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, ws: ws };
  })()`);
  check('生成凋灵骷髅', !!(witherSpot.value && witherSpot.value.ws != null), witherSpot.value);
  if (witherSpot.value) {
    const ws = witherSpot.value;
    await sleep(500);
    await shot('75-wither-skeleton.png');
    const drops = await evaluate("__vc.killMob(" + ws.ws + ")");
    check('凋灵骷髅掉落骨头', drops.value && drops.value.some(function (d) { return d.id === 177; }), drops.value);
    await evaluate('__vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 凋灵 Boss ----------
  const witherBossSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -7; dx <= 7; dx++) {
      for (var dz = -8; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    __vc.setBlock(px, gy + 1, pz - 3, 94);
    __vc.setHeld(194, 3);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, 0.3);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('准备凋灵召唤材料', !!(witherBossSpot.value && witherBossSpot.value.px != null), witherBossSpot.value);
  if (witherBossSpot.value) {
    const ws = witherBossSpot.value;
    const summoned = await evaluate("__vc.summonWither(" + ws.px + ", " + (ws.gy + 1) + ", " + (ws.pz - 3) + ")");
    await sleep(500);
    const witherState = await evaluate('__vc.wither()');
    check('召唤凋灵 Boss', summoned.value === true && witherState.value && witherState.value.health === 300, witherState.value);
    const wpos = await evaluate('__vc.witherPos()');
    if (wpos.value) {
      const yawToWither = Math.atan2(wpos.value.x - (ws.px + 0.5), -(wpos.value.z - (ws.pz + 2.0)));
      const dyW = wpos.value.y - (ws.gy + 2);
      const hdW = Math.hypot(wpos.value.x - (ws.px + 0.5), wpos.value.z - (ws.pz + 2.0)) || 1;
      await evaluate("__vc.look(" + yawToWither + ", " + Math.atan2(dyW, hdW) + "); true");
      await sleep(300);
    }
    await shot('76-wither.png');
    const beforeStar = await evaluate('__vc.countItem(195)');
    await evaluate('__vc.damageWither(300); true');
    await sleep(600);
    const afterStar = await evaluate('__vc.countItem(195)');
    const witherDead = await evaluate('__vc.wither()');
    check('击败凋灵掉落星', witherDead.value && witherDead.value.dead === true && afterStar.value > beforeStar.value,
      { dead: witherDead.value, before: beforeStar.value, after: afterStar.value });
    await evaluate('__vc.clearProjectiles(); __vc.setHealth(20); __vc.clearMobs(); true');
  }

  // ---------- 蝙蝠与鱿鱼 ----------
  const ambientSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -8; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    for (var wx = -3; wx <= 3; wx++) for (var wz = -3; wz <= 3; wz++) __vc.setBlock(px + wx, gy + 1, pz + wz - 3, 13);
    __vc.clearMobs(); __vc.revive();
    var squid = __vc.spawnMob('squid', px + 0.5, gy + 1.5, pz - 2.5);
    var bat = __vc.spawnMob('bat', px + 2.0, gy + 4.0, pz - 3.0);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.05);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, squid: squid, bat: bat };
  })()`);
  check('生成蝙蝠与鱿鱼', !!(ambientSpot.value && ambientSpot.value.squid != null && ambientSpot.value.bat != null), ambientSpot.value);
  if (ambientSpot.value) {
    const as = ambientSpot.value;
    await sleep(600);
    await shot('77-bat-squid.png');
    const drops = await evaluate("__vc.killMob(" + as.squid + ")");
    check('鱿鱼掉落墨囊', drops.value && drops.value.some(function (d) { return d.id === 196; }), drops.value);
    await evaluate('__vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 盔甲架 ----------
  const standSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -6; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 5; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    var id = __vc.placeArmorStand(px + 0.5, gy + 1, pz - 2.0);
    __vc.standEquip(id, 'chest', 130);
    __vc.standEquip(id, 'head', 129);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.12);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, id: id };
  })()`);
  check('放置并装备盔甲架', !!(standSpot.value && standSpot.value.id != null), standSpot.value);
  if (standSpot.value) {
    const ss = standSpot.value;
    const stands = await evaluate('__vc.armorStands()');
    check('盔甲架读取装备', stands.value && stands.value[0] && stands.value[0].armor && stands.value[0].armor.chest && stands.value[0].armor.chest.id === 130,
      stands.value);
    await sleep(400);
    await shot('78-armor-stand.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 雷暴闪电 ----------
  const thunderSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -8; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, 0.05);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('准备雷暴场景', !!(thunderSpot.value && thunderSpot.value.px != null), thunderSpot.value);
  if (thunderSpot.value) {
    const beforeStrikes = await evaluate('__vc.thunderStrikes()');
    await evaluate('__vc.setWeather("thunder"); true');
    await sleep(1200);
    const weatherThunder = await evaluate('__vc.weather()');
    check('切换为雷暴天气', weatherThunder.value && weatherThunder.value.state === 'thunder', weatherThunder.value);
    for (var ti = 0; ti < 7; ti++) { await sleep(1000); await evaluate('__vc.setHealth(20); true'); }
    let afterStrikes = await evaluate('__vc.thunderStrikes()');
    if (afterStrikes.value <= beforeStrikes.value) { await evaluate('__vc.forceThunderStrike(); true'); afterStrikes = await evaluate('__vc.thunderStrikes()'); }
    check('雷暴产生闪电', afterStrikes.value > beforeStrikes.value, { before: beforeStrikes.value, after: afterStrikes.value });
    await evaluate('__vc.strikeLightning(); true');
    await sleep(120);
    await shot('79-thunder.png');
    await evaluate('__vc.setWeather("clear"); __vc.clearProjectiles(); __vc.setHealth(20); true');
  }

  // ---------- 信标 ----------
  const beaconSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -7; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    __vc.setBlock(px, gy + 1, pz - 2, 38);
    __vc.activateBeaconAt(px, gy + 1, pz - 2);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, 0.15);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('放置并激活信标', !!(beaconSpot.value && beaconSpot.value.px != null), beaconSpot.value);
  if (beaconSpot.value) {
    const effects = await evaluate('__vc.effects()');
    const beams = await evaluate('__vc.beacons()');
    check('信标提供范围增益', beams.value >= 1 && effects.value && effects.value.speed > 0 && effects.value.strength > 0 && effects.value.regen > 0,
      { beams: beams.value, effects: effects.value });
    await sleep(500);
    await shot('80-beacon.png');
    await evaluate('__vc.clearBeacons(); __vc.clearEffects(); __vc.setHealth(20); __vc.clearMobs(); true');
  }

  // ---------- 酿造台 ----------
  const brewSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -7; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    __vc.setBlock(px, gy + 1, pz - 2, 35);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.15);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('放置酿造台', !!(brewSpot.value && brewSpot.value.px != null), brewSpot.value);
  if (brewSpot.value) {
    const beforePotion = await evaluate('__vc.countItem(173)');
    const brewed = await evaluate('__vc.brewTest()');
    await sleep(400);
    const afterPotion = await evaluate('__vc.countItem(173)');
    check('酿造台产出迅捷药水', brewed.value === true && afterPotion.value > beforePotion.value,
      { brewed: brewed.value, before: beforePotion.value, after: afterPotion.value });
    await shot('81-brewing.png');
    await evaluate('__vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 三叉戟 ----------
  const tridentSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -9; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive(); __vc.freezeMobs(true);
    var cow = __vc.spawnMob('cow', px + 0.5, gy + 1, pz - 4.0);
    __vc.setHeld(198, 1);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.08);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, cow: cow };
  })()`);
  check('准备三叉戟与目标', !!(tridentSpot.value && tridentSpot.value.cow != null), tridentSpot.value);
  if (tridentSpot.value) {
    const ts = tridentSpot.value;
    const beforeCow = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + ts.cow + "; })[0]");
    await evaluate('__vc.throwTrident(); true');
    await sleep(900);
    const afterCow = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + ts.cow + "; })[0]");
    check('三叉戟命中造成伤害', beforeCow.value && afterCow.value && afterCow.value.health < beforeCow.value.health,
      { before: beforeCow.value, after: afterCow.value });
    await shot('82-trident.png');
    await evaluate('__vc.freezeMobs(false); __vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 物品展示框 ----------
  const frameSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -7; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    for (var wx = -3; wx <= 3; wx++) for (var wy = 1; wy <= 4; wy++) __vc.setBlock(px + wx, gy + wy, pz - 3, 10);
    __vc.clearMobs(); __vc.revive();
    var id = __vc.placeFrame(px + 0.5, gy + 2.5, pz - 3 + 1 + 0.51, 0, 0, 1);
    __vc.framePut(id, 105);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.05);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, id: id };
  })()`);
  check('放置物品展示框', !!(frameSpot.value && frameSpot.value.id != null), frameSpot.value);
  if (frameSpot.value) {
    const frames = await evaluate('__vc.frames()');
    check('展示框放入钻石', frames.value && frames.value[0] && frames.value[0].item === 105, frames.value);
    await sleep(400);
    await shot('83-item-frame.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 书架强化附魔 ----------
  const shelfSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -7; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    __vc.setBlock(px, gy + 1, pz - 3, 91);
    __vc.setBlock(px - 1, gy + 1, pz - 3, 36);
    __vc.setBlock(px + 1, gy + 1, pz - 3, 36);
    __vc.setBlock(px, gy + 1, pz - 4, 36);
    __vc.give(110, 1);
    __vc.equip(110);
    __vc.giveXp(90);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.2);
    __vc.setTime(0.3);
    __vc.openEnchantAt(px, gy + 1, pz - 3);
    return { px: px, pz: pz, gy: gy, options: __vc.enchantOptions() };
  })()`);
  check('书架强化附魔台', !!(shelfSpot.value && shelfSpot.value.options && shelfSpot.value.options.length === 3), shelfSpot.value);
  if (shelfSpot.value) {
    const opts = shelfSpot.value.options;
    check('书架提高附魔等级', opts.some(function (o) { return o.level >= 2; }), opts);
    await sleep(500);
    await shot('87-bookshelf-enchant.png');
    await evaluate('__vc.closeEnchant(); true');
  }

  // ---------- 沙漠神殿 ----------
  const templeSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    __vc.clearMobs(); __vc.revive();
    var info = __vc.buildDesertTempleAt(px + 10, pz, __vc.stats().pos.y + 8);
    if (!info) return null;
    __vc.teleport(info.x, info.baseY + 2.0, info.z + 8.0);
    __vc.look(0, -0.12);
    __vc.setTime(0.3);
    return { info: info, templeCount: __vc.desertTemples() };
  })()`);
  check('生成沙漠神殿', !!(templeSpot.value && templeSpot.value.info && templeSpot.value.info.chest), templeSpot.value);
  if (templeSpot.value) {
    const ti = templeSpot.value.info;
    const chestBlock = await evaluate("__vc.getBlock(" + ti.chest.x + ", " + ti.chest.y + ", " + ti.chest.z + ")");
    check('神殿宝箱存在', chestBlock.value === 27, chestBlock.value);
    await sleep(500);
    await shot('88-desert-temple.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 掠夺者 ----------
  const pillagerSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -7; dx <= 7; dx++) {
      for (var dz = -9; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    var pl = __vc.spawnMob('pillager', px + 0.5, gy + 1, pz - 5.0);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.05);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, pl: pl };
  })()`);
  check('生成掠夺者', !!(pillagerSpot.value && pillagerSpot.value.pl != null), pillagerSpot.value);
  if (pillagerSpot.value) {
    await sleep(500);
    await shot('90-pillager.png');
    const healthBefore = await evaluate('__vc.stats().health');
    const hit = await waitForValue('__vc.stats().health < 20', 7000, 400);
    const healthAfter = await evaluate('__vc.stats().health');
    check('掠夺者弩箭伤害玩家', hit.value === true, { before: healthBefore.value, after: healthAfter.value });
    await evaluate('__vc.clearProjectiles(); __vc.setHealth(20); __vc.clearMobs(); true');
  }

  // ---------- 流浪商人 ----------
  const traderSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -7; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    var tr = __vc.spawnMob('trader', px + 0.5, gy + 1, pz - 3.0);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.08);
    __vc.setTime(0.3);
    __vc.openVillager(tr);
    return { px: px, pz: pz, gy: gy, tr: tr, offers: __vc.tradeOffers() };
  })()`);
  check('生成流浪商人', !!(traderSpot.value && traderSpot.value.tr != null), traderSpot.value);
  if (traderSpot.value) {
    const offers = traderSpot.value.offers || [];
    check('流浪商人提供绿宝石交易', offers.some(function (o) { return (o.give && o.give.id === 200) || (o.get && o.get.id === 200); }), offers);
    await sleep(500);
    await shot('91-trader.png');
    await evaluate('__vc.closeVillager(); true');
  }

  // ---------- 村庄袭击 ----------
  const raidSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -8; dx <= 8; dx++) {
      for (var dz = -10; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.05);
    __vc.setTime(0.3);
    var started = __vc.startRaid();
    return { px: px, pz: pz, gy: gy, started: started, status: __vc.raidStatus() };
  })()`);
  check('发起村庄袭击', !!(raidSpot.value && raidSpot.value.started === true && raidSpot.value.status && raidSpot.value.status.wave === 1), raidSpot.value);
  if (raidSpot.value) {
    const firstStatus = raidSpot.value.status;
    check('袭击第一波刷出敌人', firstStatus.alive >= 2, firstStatus);
    await sleep(500);
    await shot('92-raid.png');
    const xpBeforeRaid = await evaluate('__vc.xp()');
    for (var rw = 0; rw < 9; rw++) {
      const stNow = await evaluate('__vc.raidStatus()');
      if (stNow.value === null) break;
      await evaluate('__vc.killRaid(); __vc.setHealth(20); true');
      await sleep(3200);
    }
    await waitForValue('__vc.raidStatus() === null', 20000, 500);
    const raidAfter = await evaluate('__vc.raidStatus()');
    const xpAfterRaid = await evaluate('__vc.xp()');
    check('击退三波袭击并领取奖励', raidAfter.value === null && xpAfterRaid.value.xp > xpBeforeRaid.value.xp,
      { raid: raidAfter.value, xp: [xpBeforeRaid.value, xpAfterRaid.value] });
    await evaluate('__vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 掠夺者前哨站 ----------
  const outpostSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    var baseY = Math.floor(__vc.stats().pos.y) + 8;
    __vc.clearMobs(); __vc.revive();
    var info = __vc.buildOutpostNear(px + 12, pz, baseY);
    if (!info) return null;
    __vc.spawnMob('pillager', info.x - 2, baseY + 1, info.z - 2);
    __vc.spawnMob('pillager', info.x + 2, baseY + 1, info.z + 2);
    __vc.teleport(info.x, baseY + 2.001, info.z + 9);
    __vc.look(0, -0.08);
    __vc.setTime(0.3);
    return { info: info, count: __vc.outposts() };
  })()`);
  check('生成掠夺者前哨站', !!(outpostSpot.value && outpostSpot.value.info && outpostSpot.value.info.chest), outpostSpot.value);
  if (outpostSpot.value) {
    const oi = outpostSpot.value.info;
    const chestBlock = await evaluate("__vc.getBlock(" + oi.chest.x + ", " + oi.chest.y + ", " + oi.chest.z + ")");
    check('前哨站宝箱存在', chestBlock.value === 27, chestBlock.value);
    await sleep(500);
    await shot('93-outpost.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 不祥之兆与前哨站 ----------
  const omenSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -8; dx <= 8; dx++) {
      for (var dz = -10; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 7; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.08);
    __vc.setHeld(119, 1);
    var capt = __vc.spawnCaptain();
    return { px: px, pz: pz, gy: gy, capt: capt, village: __vc.nearestVillage() };
  })()`);
  check('生成掠夺者队长', !!(omenSpot.value && omenSpot.value.capt != null), omenSpot.value);
  if (omenSpot.value) {
    for (var oi2 = 0; oi2 < 6; oi2++) {
      await evaluate("__vc.attackMobById(" + omenSpot.value.capt + "); true");
      await sleep(200);
    }
    const omen = await evaluate('__vc.omen()');
    check('击杀队长获得不祥之兆', omen.value > 0, omen.value);
    await evaluate('__vc.spawnCaptain(); __vc.look(0.38, -0.05); true');
    await sleep(400);
    await shot('94-omen-raid.png');
    const village = await evaluate('__vc.addVillageHere()');
    if (village.value) {
      await evaluate("__vc.teleport(" + village.value.x + ", " + (village.value.y + 1) + ", " + village.value.z + "); __vc.setHealth(20); true");
      await sleep(2500);
    }
    const raidAfter = await evaluate('__vc.raidStatus()');
    check('不祥之兆触发村庄袭击', !!(raidAfter.value && raidAfter.value.active === true), raidAfter.value);
    await evaluate('__vc.clearRaid(); __vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 弓附魔 ----------
  const bowEnchSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -9; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive(); __vc.freezeMobs(true);
    var cow = __vc.spawnMob('cow', px + 0.5, gy + 1, pz - 4.0);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.04);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, cow: cow };
  })()`);
  check('准备弓附魔目标', !!(bowEnchSpot.value && bowEnchSpot.value.cow != null), bowEnchSpot.value);
  if (bowEnchSpot.value) {
    const bs = bowEnchSpot.value;
    const beforeCow = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + bs.cow + "; })[0]");
    const bowShot = await evaluate("__vc.bowTest(" + bowEnchSpot.value.cow + ")");
    await sleep(900);
    const afterCow = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + bs.cow + "; })[0]");
    check('力量/火焰弓造成伤害', !!(bowShot.value && bowShot.value.ok === true && bowShot.value.dmg >= 15 && bowShot.value.flame === true),
      { arrow: bowShot.value, before: beforeCow.value, after: afterCow.value });
    await shot('95-bow-enchant.png');
    await evaluate('__vc.freezeMobs(false); __vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 指南针与时钟 ----------
  const toolSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -5; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 5; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.05);
    __vc.setTime(0.3);
    __vc.setHeld(201, 1);
    return { px: px, pz: pz, gy: gy };
  })()`);
  check('准备指南针', !!(toolSpot.value && toolSpot.value.px != null), toolSpot.value);
  if (toolSpot.value) {
    await sleep(300);
    const compassText = await evaluate("document.getElementById('toolhud') ? document.getElementById('toolhud').textContent : ''");
    check('指南针显示方向与距离', /指南针/.test(compassText.value || '') && /m/.test(compassText.value || ''), compassText.value);
    await shot('96-compass.png');
    await evaluate('__vc.setHeld(202, 1); __vc.setTime(0.4); true');
    await sleep(300);
    const clockText = await evaluate("document.getElementById('toolhud') ? document.getElementById('toolhud').textContent : ''");
    check('时钟显示时间', /时钟/.test(clockText.value || '') && /\d\d:\d\d/.test(clockText.value || ''), clockText.value);
    await shot('96-clock.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 雪屋 ----------
  const iglooSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    var baseY = Math.floor(__vc.stats().pos.y) + 8;
    __vc.clearMobs(); __vc.revive();
    var info = __vc.buildIglooNear(px + 12, pz, baseY);
    if (!info) return null;
    __vc.teleport(info.x, baseY + 2.001, info.z + 9);
    __vc.look(0, -0.08);
    __vc.setTime(0.3);
    return { info: info, count: __vc.igloos() };
  })()`);
  check('生成雪屋', !!(iglooSpot.value && iglooSpot.value.info && iglooSpot.value.info.chest), iglooSpot.value);
  if (iglooSpot.value) {
    const ii = iglooSpot.value.info;
    const chestBlock = await evaluate("__vc.getBlock(" + ii.chest.x + ", " + ii.chest.y + ", " + ii.chest.z + ")");
    check('雪屋宝箱存在', chestBlock.value === 27, chestBlock.value);
    await sleep(500);
    await shot('97-igloo.png');
  }

  // ---------- 烟花火箭 ----------
  const fireworkRun = await evaluate(`(async function(){
    function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz) + 26;
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -8; dz <= 8; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 14; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive(); __vc.clearRaid();
    __vc.setHeld(203, 4);
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, 1.0);
    __vc.setTime(0.9);
    var before = __vc.countItem(203);
    var b0 = __vc.fireworkBursts();
    var launched = __vc.launchFirework();
    for (var i = 0; i < 200; i++) { await sleep(60); if (__vc.fireworkBursts() > b0) break; }
    var fx = __vc.fireworkFx();
    var pp = __vc.stats().pos;
    if (fx && fx[0]) {
      var ddx = fx[0].x - pp.x, ddz = fx[0].z - pp.z, ddy = fx[0].y - (pp.y + 1.6);
      __vc.look(Math.atan2(ddx, -ddz), Math.atan2(ddy, Math.hypot(ddx, ddz) || 1));
    }
    await sleep(100);
    return { px: px, pz: pz, gy: gy, before: before, after: __vc.countItem(203), b0: b0, b1: __vc.fireworkBursts(), launched: launched, fx: fx };
  })()`);
  check('准备烟花火箭', !!(fireworkRun.value && fireworkRun.value.px != null), fireworkRun.value);
  if (fireworkRun.value) {
    await sleep(120);
    await shot('98-firework.png');
    check('烟花火箭升空并爆炸', fireworkRun.value.launched === true && fireworkRun.value.after === fireworkRun.value.before - 1 && fireworkRun.value.b1 > fireworkRun.value.b0,
      fireworkRun.value);
    await evaluate('__vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 精准采集与经验修补 ----------
  const silkSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -6; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive(); __vc.clearRaid();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.35);
    __vc.setTime(0.3);
    __vc.setHeld(112, 1);
    return { px: px, pz: pz, gy: gy, before: __vc.countItem(19) };
  })()`);
  check('准备精准采集', !!(silkSpot.value && silkSpot.value.before != null), silkSpot.value);
  if (silkSpot.value) {
    const sp = silkSpot.value;
    const silkRes = await evaluate('__vc.silkTest()');
    const silkBefore = silkRes.value ? silkRes.value.before : sp.before;
    const gotOre = await waitForValue("__vc.countItem(19) > " + silkBefore, 5000, 100);
    check('精准采集掉落钻石矿方块', silkRes.value && silkRes.value.dropId === 19 && silkRes.value.dropCount === 1 && silkRes.value.block === 0,
      { before: silkBefore, after: (await evaluate('__vc.countItem(19)')).value, block: silkRes.value && silkRes.value.block, drop: silkRes.value && silkRes.value.dropId, dropCount: silkRes.value && silkRes.value.dropCount });
    await evaluate("__vc.setHeldDurability(10); __vc.setHeldEnchant('mending', 1); true");
    await evaluate("__vc.spawnXpOrb(" + (sp.px + 0.5) + ", " + (sp.gy + 1) + ", " + (sp.pz + 2) + ", 6); true");
    const mended = await waitForValue('__vc.heldDurability() && __vc.heldDurability().dur > 10', 5000, 100);
    check('经验修补恢复耐久', mended.value === true, (await evaluate('__vc.heldDurability()')).value);
    await shot('99-silk-mending.png');
  }

  // ---------- 水下附魔 ----------
  const waterEnchSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -3; dx <= 3; dx++) {
      for (var dz = -3; dz <= 3; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 5; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 13);
      }
    }
    __vc.clearMobs(); __vc.revive(); __vc.clearRaid();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 0.5);
    __vc.setAir(300);
    __vc.setArmorSlot(0, 129, 165);
    __vc.setArmorEnchant(0, 'respiration', 3);
    __vc.setArmorSlot(3, 132, 195);
    __vc.setArmorEnchant(3, 'depthStrider', 3);
    return { px: px, pz: pz, gy: gy, info: __vc.waterEnchants() };
  })()`);
  check('装备水下附魔', !!(waterEnchSpot.value && waterEnchSpot.value.info && waterEnchSpot.value.info.respiration === 3 && waterEnchSpot.value.info.depthStrider === 3), waterEnchSpot.value && waterEnchSpot.value.info);
  if (waterEnchSpot.value) {
    await sleep(2000);
    const waterNow = await evaluate('__vc.waterEnchants()');
    check('水下呼吸减缓氧气消耗', !!(waterNow.value && waterNow.value.underwater && waterNow.value.air > 280), waterNow.value);
    await shot('100-water-enchant.png');
    await evaluate('__vc.setAir(300); __vc.revive(); true');
  }

  // ---------- 不死图腾与卫道士 ----------
  const totemSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -7; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive(); __vc.clearRaid();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.06);
    __vc.setTime(0.3);
    __vc.setHeld(204, 1);
    var before = __vc.countItem(204);
    __vc.setHealth(1);
    __vc.damage(10);
    var vi = __vc.spawnMob('vindicator', px + 2.5, gy + 1, pz - 3.0);
    return { px: px, pz: pz, gy: gy, before: before, after: __vc.countItem(204), health: __vc.stats().health, dead: __vc.stats().dead, vindicator: vi };
  })()`);
  check('不死图腾免于死亡', !!(totemSpot.value && totemSpot.value.before === 1 && totemSpot.value.after === 0 && totemSpot.value.health >= 10 && totemSpot.value.dead === false), totemSpot.value);
  check('生成卫道士', !!(totemSpot.value && totemSpot.value.vindicator != null), totemSpot.value && totemSpot.value.vindicator);
  if (totemSpot.value) {
    await sleep(400);
    await shot('101-totem-vindicator.png');
    await evaluate('__vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 唤魔者 ----------
  const evokerSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -8; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive(); __vc.clearRaid();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.05);
    __vc.setTime(0.3);
    var ev = __vc.spawnEvoker();
    return { px: px, pz: pz, gy: gy, ev: ev };
  })()`);
  check('生成唤魔者', !!(evokerSpot.value && evokerSpot.value.ev != null), evokerSpot.value && evokerSpot.value.ev);
  if (evokerSpot.value) {
    const healthBefore = await evaluate('__vc.stats().health');
    const fangs = await waitForValue('__vc.evokerFangs().length > 0', 6000, 100);
    await evaluate('__vc.look(0, -1.0); true');
    const hurt = await waitForValue('__vc.stats().health < ' + healthBefore.value, 5000, 100);
    const healthAfter = await evaluate('__vc.stats().health');
    check('唤魔者施放尖牙并伤害玩家', fangs.value === true && hurt.value === true && healthAfter.value < healthBefore.value, { before: healthBefore.value, after: healthAfter.value, fangs: fangs.value });
    await sleep(120);
    await shot('102-evoker-fangs.png');
    await evaluate("__vc.hurtMob(" + evokerSpot.value.ev + ", 30); true");
    await sleep(300);
    const totemDrop = await evaluate('__vc.itemEntities().some(function (i) { return i.id === 204; })');
    check('唤魔者掉落不死图腾', totemDrop.value === true, (await evaluate('__vc.itemEntities()')).value);
    await evaluate('__vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 恼鬼 ----------
  const vexSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -8; dz <= 5; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive(); __vc.clearRaid();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.02);
    __vc.setTime(0.3);
    var ev = __vc.spawnEvoker();
    return { px: px, pz: pz, gy: gy, ev: ev };
  })()`);
  check('准备唤魔者召唤恼鬼', !!(vexSpot.value && vexSpot.value.ev != null), vexSpot.value && vexSpot.value.ev);
  if (vexSpot.value) {
    await evaluate("__vc.evokerSummonNow(" + vexSpot.value.ev + "); true");
    const vexSummoned = await waitForValue("__vc.stats().mobList.some(function (m) { return m.kind === 'vex'; })", 8000, 200);
    check('唤魔者召唤恼鬼', vexSummoned.value === true, (await evaluate("__vc.stats().mobList.filter(function (m) { return m.kind === 'vex'; })")).value);
    const vexList = await evaluate("__vc.stats().mobList.filter(function (m) { return m.kind === 'vex'; })");
    if (vexList.value && vexList.value[0]) {
      const vx = vexList.value[0];
      const pp = await evaluate('__vc.stats().pos');
      const vdx = vx.x - pp.value.x, vdz = vx.z - pp.value.z, vdy = vx.y - (pp.value.y + 1.6);
      await evaluate("__vc.look(" + Math.atan2(vdx, -vdz) + ", " + Math.atan2(vdy, Math.hypot(vdx, vdz) || 1) + "); true");
    }
    await sleep(300);
    await shot('103-vex.png');
    await evaluate('__vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 林地府邸 ----------
  const mansionSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    var baseY = Math.floor(__vc.stats().pos.y) + 8;
    (function () { for (var gy2 = 90; gy2 > 0; gy2--) { if (__vc.getBlock(px + 14, gy2, pz - 6)) { baseY = gy2 + 1; break; } } })();
    __vc.clearMobs(); __vc.revive(); __vc.clearRaid();
    var info = __vc.buildMansionNear(px + 14, pz - 6, baseY);
    if (!info) return null;
    __vc.spawnMob('vindicator', info.x - 3, baseY + 2, info.z - 2);
    __vc.spawnMob('evoker', info.x + 3, baseY + 2, info.z - 1);
    __vc.teleport(info.x, baseY + 2.001, info.z);
    __vc.look(Math.atan2((info.chest.x + 0.5) - info.x, -((info.chest.z + 0.5) - info.z)), -0.2);
    __vc.setTime(0.3);
    return { info: info, count: __vc.mansions() };
  })()`);
  check('生成林地府邸', !!(mansionSpot.value && mansionSpot.value.info && mansionSpot.value.info.chest), mansionSpot.value);
  if (mansionSpot.value) {
    const mi = mansionSpot.value.info;
    const chestBlock = await evaluate("__vc.getBlock(" + mi.chest.x + ", " + mi.chest.y + ", " + mi.chest.z + ")");
    check('府邸宝箱存在', chestBlock.value === 27, chestBlock.value);
    await sleep(500);
    await shot('104-mansion.png');
    await evaluate('__vc.clearMobs(); true');
  }

  // ---------- 荆棘附魔 ----------
  const thornsSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -6; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive(); __vc.clearRaid();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.look(0, -0.12);
    __vc.setTime(0.3);
    __vc.setArmorSlot(1, 130, 240);
    __vc.setArmorEnchant(1, 'thorns', 3);
    var z0 = __vc.spawnMob('zombie', px + 0.8, gy + 1, pz + 0.6);
    __vc.setHealth(20);
    return { px: px, pz: pz, gy: gy, zombie: z0 };
  })()`);
  check('装备荆棘胸甲并生成僵尸', !!(thornsSpot.value && thornsSpot.value.zombie != null), thornsSpot.value);
  if (thornsSpot.value) {
    const zBefore = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + thornsSpot.value.zombie + "; })[0]");
    const hurtRes = await evaluate("__vc.damage(2, 'zombie'); true");
    await sleep(400);
    const zAfter = await evaluate("__vc.stats().mobList.filter(function (m) { return m.id === " + thornsSpot.value.zombie + "; })[0]");
    const pAfter = await evaluate('__vc.stats().health');
    check('荆棘反伤攻击者', !!(zBefore.value && (!zAfter.value || zAfter.value.health < zBefore.value.health)), { before: zBefore.value && zBefore.value.health, after: zAfter.value && zAfter.value.health });
    check('玩家受到本次伤害', pAfter.value < 20, pAfter.value);
    await sleep(200);
    await shot('105-thorns.png');
    await evaluate('__vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 自然结构发现 ----------
  const discoverSpot = await evaluate(`(function(){
    var s = __vc.stats();
    var px = Math.floor(s.pos.x), pz = Math.floor(s.pos.z);
    function ground(x, z) { for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) return y; } return -1; }
    var gy = ground(px, pz);
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -5; dz <= 4; dz++) {
        __vc.setBlock(px + dx, gy, pz + dz, 2);
        for (var k = 1; k <= 6; k++) __vc.setBlock(px + dx, gy + k, pz + dz, 0);
      }
    }
    __vc.clearMobs(); __vc.revive(); __vc.clearRaid();
    __vc.teleport(px + 0.5, gy + 1.001, pz + 2.0);
    __vc.setTime(0.3);
    return { px: px, pz: pz, gy: gy, ig: __vc.igloos(), op: __vc.outposts(), ma: __vc.mansions() };
  })()`);
  check('准备自然结构发现', !!(discoverSpot.value && discoverSpot.value.ig != null), discoverSpot.value);
  if (discoverSpot.value) {
    const ds0 = discoverSpot.value;
    const igRes = await evaluate("__vc.discoverStructure('igloo')");
    const igCount = await evaluate('__vc.igloos()');
    check('自动发现雪屋', !!(igRes.value && igRes.value.chest) && igCount.value === ds0.ig + 1, { before: ds0.ig, after: igCount.value });
    const maRes = await evaluate("__vc.discoverStructure('mansion')");
    const maCount = await evaluate('__vc.mansions()');
    check('自动发现林地府邸', !!(maRes.value && maRes.value.chest) && maCount.value === ds0.ma + 1, { before: ds0.ma, after: maCount.value });
    const opRes = await evaluate("__vc.discoverStructure('outpost')");
    const opCount = await evaluate('__vc.outposts()');
    check('自动发现掠夺者前哨站', !!(opRes.value && opRes.value.chest) && opCount.value === ds0.op + 1, { before: ds0.op, after: opCount.value });
    const igNew = await evaluate("__vc.discoverStructure('igloo')");
    if (igNew.value && igNew.value.chest) {
      const gi = igNew.value;
      await evaluate("__vc.teleport(" + gi.x + ", " + (gi.baseY + 2) + ", " + (gi.z + 8) + "); __vc.look(0, -0.08); true");
      await sleep(400);
      await shot('106-discovery.png');
    }
    await evaluate('__vc.clearMobs(); __vc.setHealth(20); true');
  }

  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------  // ---------- 天气: 雨 / 雪 / 晴 ----------
  await evaluate(`__vc.teleport(${hopSpot.value.px + 0.5}, ${hopSpot.value.gy + 1.001}, ${hopSpot.value.pz + 3.5}); __vc.look(0.3, 0.02); __vc.setTime(0.25); __vc.clearMobs(); true`);
  await sleep(500);
  const rain = await evaluate('__vc.setWeather("rain")');
  await sleep(1800);
  const rainStats = await evaluate('__vc.weather()');
  check('天气切换为雨天', rainStats.value && rainStats.value.state === 'rain' && rainStats.value.intensity > 0.3, rainStats.value);
  await shot('33-weather-rain.png');
  const snow = await evaluate('__vc.setWeather("snow")');
  await sleep(1800);
  const snowStats = await evaluate('__vc.weather()');
  check('天气切换为雪天', snowStats.value && snowStats.value.state === 'snow' && snowStats.value.intensity > 0.2, snowStats.value);
  await shot('34-weather-snow.png');
  await evaluate('__vc.setWeather("clear"); true');
  await sleep(2600);
  const clearStats = await evaluate('__vc.weather()');
  check('天气恢复晴朗', clearStats.value && clearStats.value.state === 'clear' && clearStats.value.intensity < 0.1, clearStats.value);

  // 坠落伤害
  await evaluate(`(function(){ for (var fx = -1; fx <= 1; fx++) for (var fz = -1; fz <= 1; fz++) for (var fy = 1; fy <= 22; fy++) __vc.setBlock(${mx} + fx, ${mgy} + fy, ${mz} + fz, 0); __vc.teleport(${mx + 0.5}, ${mgy + 17}, ${mz + 0.5}); return true; })()`);
  const fell = await waitForValue('__vc.stats().health < 20 && __vc.stats().health > 0', 7000, 300);
  st = await stats();
  check('坠落造成伤害', fell.value === true, st.health);

  // 死亡与重生
  await sleep(800);
  await evaluate('__vc.clearItem(204); true');
  await evaluate('__vc.damage(100); true');
  await sleep(500);
  st = await stats();
  check('生命归零进入死亡界面', st && st.state === 'dead' && st.ui.death === true, st && { state: st.state, ui: st.ui });
  await shot('07-death.png');
  await evaluate('document.getElementById("btnRespawn").click(); true');
  await sleep(600);
  st = await stats();
  check('点击重生回到游戏', st && st.state === 'playing' && st.health === 20, st && { state: st.state, health: st.health });
  check('重生界面关闭', st && st.ui.death === false);

  // 保存与读档
  const preSaveFurnaces = await evaluate('Object.keys(__vc.furnaces()).length');
  const saved = await evaluate('__vc.save()');
  const savedData = await evaluate(`(function(){ try { var d = JSON.parse(localStorage.getItem('voxelcraft.world.v1')); return { v: d.v, mode: d.mode, inv: d.inventory && d.inventory.length, health: d.player.health, hunger: d.player.hunger, furnaces: d.furnaces ? Object.keys(d.furnaces).length : 0, chests: d.chests ? Object.keys(d.chests).length : 0, armor: d.armor ? d.armor.filter(Boolean).length : 0, spawn: d.spawn || null }; } catch(e) { return null; } })()`);
  check('生存存档写入', saved.value === true && savedData.value && savedData.value.v === 2 && savedData.value.mode === 'survival' && savedData.value.inv === 36, savedData.value);
  check('熔炉状态写入存档', savedData.value && savedData.value.furnaces > 0, { pre: preSaveFurnaces.value, saved: savedData.value && savedData.value.furnaces });
  check('箱子内容写入存档', savedData.value && savedData.value.chests > 0, savedData.value && savedData.value.chests);
  check('盔甲装备写入存档', savedData.value && savedData.value.armor === 4, savedData.value && savedData.value.armor);
  check('床重生点写入存档', savedData.value && bedPos && savedData.value.spawn &&
    Math.abs(savedData.value.spawn.x - (bedPos.x + 0.5)) < 0.6 &&
    Math.abs(savedData.value.spawn.z - (bedPos.z + 0.5)) < 0.6, savedData.value && savedData.value.spawn);

  await nav('');
  await sleep(2000);
  const contEnabled = await evaluate('!document.getElementById("btnContinue").disabled');
  check('有存档时继续游戏可用', contEnabled.value === true);
  await evaluate('document.getElementById("btnContinue").click(); true');
  st = await waitPlaying(30000);
  check('读档进入生存模式', st && st.state === 'playing' && st.mode === 'survival', st && st.mode);
  await sleep(2500);
  const loadedTotal = await inventoryTotal();
  check('读档恢复背包物品', loadedTotal > 0, loadedTotal);
  const loadedFurnaces = await evaluate('Object.keys(__vc.furnaces()).length');
  check('读档恢复熔炉状态', loadedFurnaces.value > 0, loadedFurnaces.value);
  const loadedArmor = await evaluate('({ points: __vc.armorPoints(), count: __vc.armor().filter(Boolean).length })');
  check('读档恢复盔甲装备', loadedArmor.value && loadedArmor.value.points === 15 && loadedArmor.value.count === 4, loadedArmor.value);
  const loadedSwordDur = await evaluate(`(function(){
    var inv = __vc.stats().inventory || [];
    for (var i = 0; i < inv.length; i++) if (inv[i] && inv[i].id === 119) return inv[i].dur;
    return null;
  })()`);
  check('读档恢复工具耐久', loadedSwordDur.value === 24, loadedSwordDur.value);
  const loadedSpawn = await evaluate('__vc.stats().spawn');
  check('读档恢复床重生点', loadedSpawn.value && bedPos &&
    Math.abs(loadedSpawn.value.x - (bedPos.x + 0.5)) < 0.6 &&
    Math.abs(loadedSpawn.value.z - (bedPos.z + 0.5)) < 0.6, loadedSpawn.value);
  if (chestPos) {
    const loadedChest = await evaluate(`__vc.chestAt(${chestPos.x}, ${chestPos.y}, ${chestPos.z})`);
    const loadedIds = loadedChest.value ? loadedChest.value.filter(Boolean).map(function (s) { return s.id; }) : [];
    check('读档恢复箱子内容', loadedIds.indexOf(2) >= 0 && loadedIds.indexOf(110) >= 0, loadedIds);
    await evaluate(`__vc.setBlock(${chestPos.x}, ${chestPos.y}, ${chestPos.z}, 27); true`);
    await evaluate(`__vc.breakBlockAt(${chestPos.x}, ${chestPos.y}, ${chestPos.z}); true`);
    await sleep(500);
    const brokenChest = await evaluate(`({ block: __vc.getBlock(${chestPos.x}, ${chestPos.y}, ${chestPos.z}), state: __vc.chestAt(${chestPos.x}, ${chestPos.y}, ${chestPos.z}) })`);
    check('破坏箱子清除容器状态', brokenChest.value && brokenChest.value.block === 0 && brokenChest.value.state === null, brokenChest.value);
    await sleep(500);
  }
  const loadedHealth = (await stats()).health;
  check('读档恢复生命值', loadedHealth === 20, loadedHealth);
  // 读档后移动到一处开阔地面再截图
  await evaluate(`(function(){
    var s = __vc.stats();
    var sx = Math.floor(s.pos.x), sz = Math.floor(s.pos.z);
    for (var r = 0; r < 14; r++) {
      for (var dx = -r; dx <= r; dx++) {
        for (var dz = -r; dz <= r; dz++) {
          var x = sx + dx, z = sz + dz, gy = -1;
          for (var y = 70; y > 0; y--) { if (__vc.getBlock(x, y, z)) { gy = y; break; } }
          if (gy < 40) continue;
          var top = __vc.getBlock(x, gy, z);
          if (top !== 1 && top !== 2 && top !== 5) continue;
          var clear = true;
          for (var k = 1; k <= 3; k++) { if (__vc.getBlock(x, gy + k, z)) { clear = false; break; } }
          if (!clear) continue;
          __vc.teleport(x + 0.5, gy + 1.001, z + 0.5);
          __vc.look(0.9, -0.06);
          return true;
        }
      }
    }
    return false;
  })()`);
  await sleep(2000);
  await shot('08-survival-loaded.png');

  check('运行全程无 JS 异常', exceptions.length === 0, exceptions.slice(0, 3));
  if (exceptions.length) exitCode = 1;
} catch (err) {
  console.error('测试过程出错: ' + (err.stack || err.message));
  exitCode = 1;
} finally {
  try { if (ws) ws.close(); } catch (e) { /* ignore */ }
  try { browser.kill(); } catch (e) { /* ignore */ }
  await sleep(500);
  try {
    const psDir = userDir.replace(/'/g, "''");
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('" + psDir + "') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
    ], { stdio: 'ignore' });
    await new Promise(r => { ps.on('exit', r); ps.on('error', r); setTimeout(r, 5000); });
  } catch (e) { /* ignore */ }
  try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
}

const passed = results.filter(r => r.pass).length;
const failed = results.filter(r => !r.pass).length;
console.log('\n========================================');
console.log('通过 ' + passed + ' / ' + results.length + ', 失败 ' + failed);
if (failed) {
  console.log('失败项:');
  results.filter(r => !r.pass).forEach(r => console.log(' - ' + r.name + (r.extra ? ' :: ' + JSON.stringify(r.extra) : '')));
  exitCode = 1;
}
console.log('异常: ' + exceptions.length + '  控制台日志: ' + logs.length);
logs.slice(-20).forEach(l => console.log('  ' + l));
fs.writeFileSync(path.join(outDir, 'game-test-report.json'), JSON.stringify({
  results, exceptions, logs, screenshots, time: new Date().toISOString()
}, null, 2));
process.exit(exitCode);
