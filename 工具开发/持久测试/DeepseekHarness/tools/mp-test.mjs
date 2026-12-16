/* 联机协议测试: 启动 mp-server, 两个 WebSocket 客户端验证 welcome/edit/pos 广播 */
import { spawn } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const port = 8799;
const server = spawn(process.execPath, [path.join(root, 'tools', 'mp-server.mjs'), '--port', String(port), '--seed', '12345'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe']
});

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
function waitFor(cond, timeout, step) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const tick = () => {
      if (cond()) return resolve(true);
      if (Date.now() - t0 > timeout) return resolve(false);
      setTimeout(tick, step || 50);
    };
    tick();
  });
}

await new Promise((resolve, reject) => {
  let out = '';
  const t = setTimeout(() => reject(new Error('server start timeout')), 5000);
  server.stdout.on('data', (d) => {
    out += d.toString();
    if (out.includes('mp-server listening')) { clearTimeout(t); resolve(); }
  });
  server.stderr.on('data', (d) => process.stderr.write(d));
});

let passed = 0, failed = 0;
function check(cond, name, extra) {
  if (cond) { passed++; console.log('PASS ' + name); }
  else { failed++; console.log('FAIL ' + name + (extra ? ' ' + JSON.stringify(extra) : '')); }
}

function client(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket('ws://127.0.0.1:' + port);
    const state = { name, ws, welcome: null, edits: [], pos: [], joins: [], chats: [], containers: [] };
    ws.onopen = () => { ws.send(JSON.stringify({ type: 'hello', name })); };
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.type === 'welcome') state.welcome = msg;
      else if (msg.type === 'edit') state.edits.push(msg);
      else if (msg.type === 'pos') state.pos.push(msg);
      else if (msg.type === 'join') state.joins.push(msg);
      else if (msg.type === 'chat') state.chats.push(msg);
      else if (msg.type === 'container') state.containers.push(msg);
    };
    ws.onerror = (e) => reject(e);
    waitFor(() => state.welcome != null, 3000).then((ok) => {
      if (!ok) reject(new Error(name + ' welcome timeout'));
      else resolve(state);
    });
  });
}

try {
  const c1 = await client('A');
  const c2 = await client('B');
  check(c1.welcome && c1.welcome.seed === 12345, '服务器下发种子', c1.welcome);
  check(c1.welcome && typeof c1.welcome.time === 'number' && c1.welcome.weather === 'clear', '服务器下发时间/天气', c1.welcome);
  check(c2.welcome && Array.isArray(c2.welcome.players) && c2.welcome.players.some((p) => p.name === 'A'), '新客户端收到在线玩家列表', c2.welcome && c2.welcome.players);
  check(c2.welcome && c2.welcome.id !== c1.welcome.id, '两个客户端获得不同 id', { a: c1.welcome.id, b: c2.welcome.id });

  c1.ws.send(JSON.stringify({ type: 'edit', x: 3, y: 40, z: -2, id: 0 }));
  const gotEdit = await waitFor(() => c2.edits.some((e) => e.x === 3 && e.y === 40 && e.z === -2 && e.id === 0), 2000);
  check(gotEdit, '方块修改广播到另一客户端', c2.edits);

  c1.ws.send(JSON.stringify({ type: 'pos', x: 10.5, y: 41, z: 5.5 }));
  const gotPos = await waitFor(() => c2.pos.some((p) => p.id === c1.welcome.id && Math.abs(p.x - 10.5) < 1e-6), 2000);
  check(gotPos, '玩家位置广播到另一客户端', c2.pos);

  c1.ws.send(JSON.stringify({ type: 'chat', text: '大家好' }));
  const gotChat = await waitFor(() => c2.chats.some((c) => c.text === '大家好'), 2000);
  check(gotChat, '聊天消息广播到另一客户端', c2.chats);

  c1.ws.send(JSON.stringify({ type: 'container', key: '3,40,2', data: [{ id: 105, count: 2 }, null] }));
  const gotContainer = await waitFor(() => c2.containers.some((c) => c.key === '3,40,2' && c.data && c.data[0] && c.data[0].id === 105), 2000);
  check(gotContainer, '容器内容广播到另一客户端', c2.containers);

  // 新客户端应收到已保存的编辑
  const c3 = await client('C');
  const hasEdit = (c3.welcome.edits || []).some((e) => e[0] === 3 && e[1] === 40 && e[2] === -2 && e[3] === 0);
  check(hasEdit, '新客户端同步历史编辑', c3.welcome.edits);
  const hasContainer = (c3.welcome.containers || []).some((c) => c[0] === '3,40,2');
  check(hasContainer, '新客户端同步容器内容', c3.welcome.containers);

  c1.ws.close(); c2.ws.close(); c3.ws.close();
  await wait(150);
  console.log('----------------------------------------');
  console.log('通过: ' + passed + ', 失败: ' + failed);
  if (failed) process.exitCode = 1;
} catch (err) {
  console.error('联机测试异常: ' + (err && err.message));
  process.exitCode = 1;
} finally {
  server.kill();
  await wait(100);
}
