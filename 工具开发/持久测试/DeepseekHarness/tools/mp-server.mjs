/* VoxelCraft - 极简局域网联机服务器 (无第三方依赖)
 * 启动: node tools/mp-server.mjs --port 8787
 * 协议: WebSocket 文本 JSON
 *   -> {type:'hello', name}
 *   <- {type:'welcome', id, seed, edits:[[x,y,z,id]], players:[{id,name,x,y,z}]}
 *   -> {type:'edit', x, y, z, id}
 *   <- {type:'edit', x, y, z, id, from}
 *   -> {type:'pos', x, y, z}
 *   <- {type:'pos', id, name, x, y, z}
 */
import http from 'node:http';
import crypto from 'node:crypto';

const args = process.argv.slice(2);
function arg(name, def) {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] != null ? args[i + 1] : def;
}
const PORT = Number(arg('port', 8787));
const SEED = Number(arg('seed', Math.floor(Math.random() * 1e9))) >>> 0;

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const clients = new Set();
const edits = new Map();
const containers = new Map();
let nextId = 1;
const startAt = Date.now();
let worldTime = 0.22;
let weatherState = 'clear';
function timeNow() { return (worldTime + (Date.now() - startAt) / 600000) % 1; }

function frameEncode(str) {
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81; header[1] = 126; header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81; header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function decodeFrames(state, chunk) {
  state.buf = Buffer.concat([state.buf, chunk]);
  const out = [];
  while (state.buf.length >= 2) {
    const b0 = state.buf[0], b1 = state.buf[1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let offset = 2;
    if (len === 126) {
      if (state.buf.length < 4) break;
      len = state.buf.readUInt16BE(2); offset = 4;
    } else if (len === 127) {
      if (state.buf.length < 10) break;
      len = Number(state.buf.readBigUInt64BE(2)); offset = 10;
    }
    const maskLen = masked ? 4 : 0;
    if (state.buf.length < offset + maskLen + len) break;
    let payload = state.buf.subarray(offset + maskLen, offset + maskLen + len);
    if (masked) {
      const mask = state.buf.subarray(offset, offset + 4);
      payload = Buffer.from(payload);
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
    }
    state.buf = state.buf.subarray(offset + maskLen + len);
    out.push({ opcode, payload });
  }
  return out;
}

function send(client, obj) {
  if (client.socket.destroyed) return;
  try { client.socket.write(frameEncode(JSON.stringify(obj))); } catch (e) { /* ignore */ }
}

function broadcast(obj, except) {
  for (const c of clients) {
    if (c !== except && c.id != null) send(c, obj);
  }
}

function sendWelcome(client) {
  const players = [];
  for (const c of clients) {
    if (c === client || c.id == null) continue;
    players.push({ id: c.id, name: c.name, x: c.x, y: c.y, z: c.z });
  }
  const editList = [];
  for (const [k, v] of edits) {
    const p = k.split(',');
    editList.push([Number(p[0]), Number(p[1]), Number(p[2]), v]);
  }
  const containerList = [];
  for (const [k, v] of containers) containerList.push([k, v]);
  send(client, { type: 'welcome', id: client.id, seed: SEED, edits: editList, players, time: Number(timeNow().toFixed(4)), weather: weatherState, containers: containerList });
}

function handleMessage(client, msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'hello') {
    if (client.id == null) {
      client.id = nextId++;
      client.name = String(msg.name || ('玩家' + client.id)).slice(0, 24);
      sendWelcome(client);
      broadcast({ type: 'join', id: client.id, name: client.name }, client);
    }
  } else if (msg.type === 'edit') {
    const x = Math.floor(Number(msg.x)), y = Math.floor(Number(msg.y)), z = Math.floor(Number(msg.z));
    const id = Number(msg.id) | 0;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || id < 0) return;
    edits.set(x + ',' + y + ',' + z, id);
    broadcast({ type: 'edit', x, y, z, id, from: client.id }, client);
  } else if (msg.type === 'container') {
    var key = String(msg.key || '');
    if (!key || key.length > 64 || !Array.isArray(msg.data)) return;
    containers.set(key, msg.data);
    broadcast({ type: 'container', key: key, data: msg.data, from: client.id }, client);
  } else if (msg.type === 'chat') {
    var text = String(msg.text || '').trim().slice(0, 120);
    if (text) broadcast({ type: 'chat', id: client.id, name: client.name, text: text }, client);
  } else if (msg.type === 'pos') {
    const x = Number(msg.x), y = Number(msg.y), z = Number(msg.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    client.x = x; client.y = y; client.z = z;
    broadcast({ type: 'pos', id: client.id, name: client.name, x, y, z }, client);
  }
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('VoxelCraft MP server. Seed=' + SEED + ', clients=' + clients.size + '\n');
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    'Sec-WebSocket-Accept: ' + accept,
    '', ''
  ].join('\r\n'));
  const client = { socket, id: null, name: '', x: 0, y: 0, z: 0, state: { buf: Buffer.alloc(0) } };
  clients.add(client);
  socket.on('data', (chunk) => {
    let frames;
    try { frames = decodeFrames(client.state, chunk); } catch (e) { socket.destroy(); return; }
    for (const f of frames) {
      if (f.opcode === 0x8) { socket.destroy(); return; }
      if (f.opcode === 0x9) { /* ping -> pong */ try { socket.write(Buffer.from([0x8a, 0])); } catch (e) {} continue; }
      if (f.opcode !== 0x1) continue;
      let msg;
      try { msg = JSON.parse(f.payload.toString('utf8')); } catch (e) { continue; }
      handleMessage(client, msg);
    }
  });
  const cleanup = () => {
    clients.delete(client);
    if (client.id != null) broadcast({ type: 'leave', id: client.id });
  };
  socket.on('close', cleanup);
  socket.on('error', cleanup);
  socket.on('end', cleanup);
});

setInterval(() => {
  const t = Number(timeNow().toFixed(4));
  broadcast({ type: 'time', time: t });
  broadcast({ type: 'weather', weather: weatherState });
}, 4000);

server.listen(PORT, '127.0.0.1', () => {
  console.log('mp-server listening on ws://127.0.0.1:' + PORT + ' seed=' + SEED);
});

process.on('SIGINT', () => { server.close(); process.exit(0); });
