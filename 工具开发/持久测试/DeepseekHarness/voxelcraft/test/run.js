/* VoxelCraft - Node 逻辑测试 (不依赖浏览器)
 * 运行: node voxelcraft/test/run.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const ctx = vm.createContext({ console });
function load(file) {
  const code = fs.readFileSync(path.join(ROOT, 'js', file), 'utf8');
  vm.runInContext(code, ctx, { filename: file });
}
['util.js', 'blocks.js', 'items.js', 'smelting.js', 'hopper.js', 'redstone.js', 'trading.js', 'enchant.js', 'anvil.js', 'world.js', 'mesher.js', 'player.js', 'entities.js', 'mobs.js', 'light.js'].forEach(load);

const VC = ctx.VC;
const U = VC.Util;
const B = VC.Blocks;

let passed = 0, failed = 0;
const failures = [];
function ok(cond, name) {
  if (cond) { passed++; }
  else { failed++; failures.push(name); console.error('  FAIL: ' + name); }
}
function section(name) { console.log('\n== ' + name + ' =='); }
function approx(a, b, eps) { return Math.abs(a - b) <= (eps == null ? 1e-6 : eps); }

section('Perlin 噪声');
{
  const p1 = new VC.Perlin(1234), p2 = new VC.Perlin(1234), p3 = new VC.Perlin(999);
  let same = true, diff = false, min = 9, max = -9;
  for (let i = 0; i < 400; i++) {
    const x = i * 0.37 + 0.11, y = i * 0.73 - 2.5, z = i * 0.19 + 7;
    const a = p1.noise2(x, y), b = p2.noise2(x, y), c = p3.noise2(x, y);
    if (a !== b) same = false;
    if (Math.abs(a - c) > 1e-9) diff = true;
    min = Math.min(min, a); max = Math.max(max, a);
    if (!isFinite(a) || a < -1 || a > 1) { same = false; }
  }
  ok(same, '同种子 noise2 确定且在 [-1,1]');
  ok(diff, '不同种子噪声不同');
  ok(max - min > 0.3, '2D 噪声范围足够 (' + min.toFixed(2) + '..' + max.toFixed(2) + ')');
  const n3 = p1.noise3(1.1, 2.2, 3.3);
  ok(isFinite(n3) && n3 >= -1 && n3 <= 1, 'noise3 在 [-1,1]');
}

section('矩阵');
{
  const proj = VC.Mat4.perspective(Math.PI / 3, 16 / 9, 0.1, 500);
  const view = VC.Mat4.lookAt([5, 30, 8], [5, 30, 2], [0, 1, 0]);
  const vp = VC.Mat4.multiply(proj, view);
  const inv = VC.Mat4.invert(vp);
  ok(inv, 'viewProj 可逆');
  const p = [1, 2, 3];
  const s = VC.Mat4.transformPoint(vp, p);
  const back = VC.Mat4.transformPoint(inv, s);
  ok(approx(back[0], p[0], 1e-3) && approx(back[1], p[1], 1e-3) && approx(back[2], p[2], 1e-3),
    '矩阵乘逆元还原坐标 (' + back.map(v => v.toFixed(3)).join(',') + ')');
  const front = VC.Mat4.transformPoint(vp, [5, 30, 0]);
  ok(front[2] > -1 && front[2] < 1, '正前方点位于裁剪体内');
}

section('世界生成');
let world, ch;
{
  world = new VC.World(12345);
  const t0 = Date.now();
  ch = world.ensureChunk(0, 0);
  const genMs = Date.now() - t0;
  ok(ch.generated, '区块生成完成');
  ok(ch.blocks && ch.blocks.length === 16 * 16 * 96, '区块体积正确');

  // 底部基岩
  ok(ch.blocks[0] === B.ID.BEDROCK, 'y=0 为基岩');
  // 统计
  const counts = {};
  for (let i = 0; i < ch.blocks.length; i++) {
    const id = ch.blocks[i];
    counts[id] = (counts[id] || 0) + 1;
  }
  ok(counts[B.ID.STONE] > 1000, '石头数量合理 (' + (counts[B.ID.STONE] || 0) + ')');
  ok((counts[B.ID.GRASS] || 0) + (counts[B.ID.SAND] || 0) + (counts[B.ID.SNOWGRASS] || 0) > 20,
    '存在表层方块');
  ok((counts[B.ID.AIR] || 0) > 5000, '存在空气');
  ok((counts[B.ID.LOG] || 0) > 0, '存在树木');

  // 高度范围/海洋/生物群系分布采样
  let ocean = 0, land = 0, hmin = 999, hmax = -1;
  for (let i = 0; i < 400; i++) {
    const h = world.terrainHeight(i * 37 - 500, i * 53 + 200);
    if (h < 1 || h > VC.CH - 4) hmin = hmax = -999;
    hmin = Math.min(hmin, h); hmax = Math.max(hmax, h);
    if (h < VC.SEA) ocean++; else land++;
  }
  ok(hmin >= 1 && hmax <= VC.CH - 5, '地形高度在合法范围 (' + hmin + '..' + hmax + ')');
  ok(ocean > 20, '采样中存在海洋 (' + ocean + '/400)');
  ok(land > 50, '采样中存在陆地 (' + land + '/400)');
  console.log('  区块生成耗时: ' + genMs + 'ms, 方块统计: ' +
    Object.keys(counts).map(k => B.get(Number(k)).name + '=' + counts[k]).join(', '));
}

section('方块读写');
{
  ok(world.getBlock(0, 0, 0) === B.ID.BEDROCK, 'getBlock 读取基岩');
  const set = world.setBlock(3, 70, 3, B.ID.PLANKS);
  ok(set, 'setBlock 返回 true');
  ok(world.getBlock(3, 70, 3) === B.ID.PLANKS, 'setBlock 后读取正确');
  ok(world.setBlock(3, 70, 3, B.ID.PLANKS) === false, '重复设置返回 false');
  // 负坐标 / 跨区块
  ok(world.setBlock(-5, 70, -5, B.ID.BRICK), '负坐标写入成功');
  ok(world.getBlock(-5, 70, -5) === B.ID.BRICK, '负坐标读取正确');
  ok(world.setBlock(-1, 70, 0, B.ID.GLASS), '跨区块边界写入成功');
  ok(world.getBlock(-1, 70, 0) === B.ID.GLASS, '跨区块边界读取正确');
  ok(world.setBlock(99999, 0, 0, 0) === true || world.getBlock(99999, 0, 0) === 0, '远距离区块可写入');
}

section('存档编辑持久化');
{
  const e1 = world.exportEdits();
  ok(Object.keys(e1).length > 0, '导出编辑记录非空');
  const json = JSON.stringify({ edits: e1 });
  const back = JSON.parse(json).edits;
  const w2 = new VC.World(12345);
  w2.importEdits(back);
  w2.ensureChunk(0, 0);
  ok(w2.getBlock(3, 70, 3) === B.ID.PLANKS, '重新生成后编辑仍存在');
  w2.ensureChunk(-1, -1);
  ok(w2.getBlock(-5, 70, -5) === B.ID.BRICK, '负坐标区块编辑仍存在');
}

section('网格构建');
{
  // 构造一个空区块, 中心放一块石头
  const w = new VC.World(777);
  const c = w.ensureChunk(0, 0);
  c.blocks.fill(0);
  c.generated = true;
  const idx = (x, y, z) => x + z * 16 + y * 256;
  c.blocks[idx(8, 60, 8)] = B.ID.STONE;
  let mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 6, '孤立方块 6 个面 (实际 ' + mesh.faces + ')');
  ok(mesh.opaque.length === 6 * 6 * 8, '顶点浮点数正确 (' + mesh.opaque.length + ')');
  // 相邻方块 -> 10 面
  c.blocks[idx(9, 60, 8)] = B.ID.STONE;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 10, '两个相邻方块 10 个面 (实际 ' + mesh.faces + ')');
  // 火把: 十字交叉 (4 个面)
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.TORCH;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 4, '火把十字网格 4 个面 (实际 ' + mesh.faces + ')');
  ok(mesh.opaque && mesh.opaque.length === 4 * 6 * 8, '火把顶点数据正确');
  // 木门: 上下两格各一个薄面板 (6 面)
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.DOOR;
  c.blocks[idx(8, 61, 8)] = B.ID.DOOR_UPPER;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 12, '木门上下两格各 6 面 (实际 ' + mesh.faces + ')');
  // 木栅栏: 相邻两根, 立柱+横杆
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.FENCE;
  c.blocks[idx(9, 60, 8)] = B.ID.FENCE;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 36, '相连木栅栏立柱+横杆 36 面 (实际 ' + mesh.faces + ')');
  // 木台阶 / 木楼梯
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.SLAB;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 6, '木台阶 6 面 (实际 ' + mesh.faces + ')');
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.STAIRS_N;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 12, '木楼梯两段 12 面 (实际 ' + mesh.faces + ')');
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.HOPPER;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 18, '漏斗三段 18 面 (实际 ' + mesh.faces + ')');
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.DOOR_E;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 6, '东向门薄板 6 面 (实际 ' + mesh.faces + ')');
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.PLATE;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 6, '压力板 6 面 (实际 ' + mesh.faces + ')');
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.RAIL_X;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 6, '铁轨 6 面 (实际 ' + mesh.faces + ')');
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.POWERED_RAIL_X;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 6, '动力铁轨 6 面 (实际 ' + mesh.faces + ')');
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.WIRE;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 12, '红石线十字 12 面 (实际 ' + mesh.faces + ')');
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.LEVER;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 12, '拉杆两段 12 面 (实际 ' + mesh.faces + ')');
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.BUTTON;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 6, '按钮 6 面 (实际 ' + mesh.faces + ')');
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.REDSTONE_TORCH;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 4, '红石火把十字 4 面 (实际 ' + mesh.faces + ')');
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.REDSTONE_BLOCK;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 6, '红石块 6 面 (实际 ' + mesh.faces + ')');
  // 水方块
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.WATER;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.water && mesh.water.length > 0, '水生成于半透明通道');
  ok(!mesh.opaque, '水不产生不透明面');
  // 草方块纹理索引
  c.blocks.fill(0);
  c.blocks[idx(8, 60, 8)] = B.ID.GRASS;
  mesh = VC.Mesher.build(w, c);
  ok(mesh.faces === 6, '草方块 6 个面');
  ok(VC.Atlas.uv(VC.Atlas.GRID)[1] > VC.Atlas.uv(0)[1], '图集 UV 行递增');
}

section('射线拾取');
{
  const w = new VC.World(555);
  const c = w.ensureChunk(0, 0);
  c.blocks.fill(0);
  c.generated = true;
  c.blocks[8 + 8 * 16 + 50 * 256] = B.ID.STONE;
  const hit = VC.raycast(w, [8.5, 60.2, 8.5], [0, -1, 0], 20);
  ok(hit && hit.x === 8 && hit.y === 50 && hit.z === 8, '从上方命中方块');
  ok(hit && hit.ny === 1, '命中面法线上 (+Y)');
  const miss = VC.raycast(w, [8.5, 60.2, 8.5], [0, 1, 0], 8);
  ok(miss === null, '向上射线未命中');
  const hit2 = VC.raycast(w, [8.5, 50.5, 14.5], [0, 0, -1], 8);
  ok(hit2 && hit2.x === 8 && hit2.y === 50 && hit2.z === 8 && hit2.nz === 1, '水平射线命中 (+Z 面)');
}

section('随机数与哈希');
{
  const a = new VC.RNG(42), b = new VC.RNG(42);
  ok(a.next() === b.next(), 'RNG 同种子可复现');
  let h1 = 0, h2 = 0;
  for (let i = 0; i < 100; i++) { h1 += U.hash01(i, i * 3, -i, 9); h2 += U.hash01(i, i * 3, -i, 10); }
  ok(Math.abs(h1 - 50) < 12, 'hash01 均值接近 0.5 (' + (h1 / 100).toFixed(2) + ')');
  ok(Math.abs(h1 - h2) > 1, '不同种子哈希不同');
  ok(U.strSeed('hello') === U.strSeed('hello') && U.strSeed('hello') !== U.strSeed('hellp'), '字符串种子');
}

section('物品 / 背包 / 合成 / 挖掘');
{
  // items.test.js 复用本文件的 vm 上下文，返回自己的通过/失败计数
  const itemTests = require('./items.test.js');
  const r = itemTests.run(VC);
  passed += r.passed;
  failed += r.failed;
  r.failures.forEach(f => failures.push(f));
}

// ---------------- 生存模式 / 掉落物 ----------------
function makeTestWorld(seed) {
  const w = new VC.World(seed);
  const c = w.ensureChunk(0, 0);
  c.blocks.fill(0);
  c.generated = true;
  for (let x = 0; x < 16; x++) {
    for (let z = 0; z < 16; z++) {
      c.blocks[x + z * 16 + 40 * 256] = B.ID.STONE;
    }
  }
  return w;
}

section('玩家生存状态');
{
  const w = makeTestWorld(101);
  const p = new VC.Player(w, 8.5, 41.001, 8.5);
  p.setMode('survival');
  p.spawn = { x: 8.5, y: 41.001, z: 8.5 };
  ok(p.mode === 'survival' && p.health === 20 && p.hunger === 20, '生存模式初始状态');

  p.damage(3, 'test');
  ok(p.health === 17, '受到伤害后生命减少 (' + p.health + ')');
  p.damage(5, 'test');
  ok(p.health === 17, '无敌帧内不再受伤');
  const hurt = p.consumeHurt();
  ok(hurt && hurt.amount === 3 && hurt.cause === 'test', '受伤事件可消费');
  ok(p.consumeHurt() === null, '受伤事件只触发一次');

  p.invuln = 0;
  p.damage(100, 'test');
  ok(p.dead === true && p.health === 0, '生命归零后死亡');
  p.respawn();
  ok(!p.dead && p.health === 20 && p.hunger === 20 && p.air === 300, '重生重置状态');
  ok(Math.abs(p.pos.x - 8.5) < 0.01 && Math.abs(p.pos.z - 8.5) < 0.01, '重生回到出生点');

  // 盔甲减伤
  const pa = new VC.Player(w, 8.5, 41.001, 8.5);
  pa.setMode('survival');
  pa.setArmor(10);
  pa.damage(10, 'zombie');
  ok(Math.abs(pa.health - 14) < 0.001, '10 点防御减免 40% 伤害 (' + pa.health + ')');
  ok(pa.consumeArmorHit() === true, '受伤触发盔甲耐久');
  ok(pa.consumeArmorHit() === false, '盔甲耐久标记只消费一次');
  pa.invuln = 0;
  pa.health = 20;
  pa.setArmor(20);
  pa.damage(4, 'starve');
  ok(Math.abs(pa.health - 16) < 0.001, '饥饿伤害无视盔甲');
  ok(pa.consumeArmorHit() === false, '无视盔甲的伤害不消耗耐久');
  pa.setArmor(99);
  ok(pa.armorPoints === 20, '防御点上限 20');
  pa.setArmor(-5);
  ok(pa.armorPoints === 0, '防御点下限 0');

  p.setMode('creative');
  ok(p.damage(10, 'test') === false && p.health === 20, '创造模式免疫伤害');
}

section('坠落 / 溺水 / 饥饿');
{
  const w = makeTestWorld(102);
  // 坠落: 从 y=60 落到平台 y=41
  const p = new VC.Player(w, 8.5, 60, 8.5);
  p.setMode('survival');
  p.spawn = { x: 8.5, y: 41.001, z: 8.5 };
  for (let i = 0; i < 300 && !p.onGround; i++) p.update(1 / 60, {});
  ok(p.onGround === true, '玩家落到地面');
  ok(p.health < 20 && p.health > 0, '坠落造成伤害 (' + p.health + ')');
  const fallHurt = p.consumeHurt();
  ok(fallHurt && fallHurt.cause === 'fall', '坠落伤害来源正确');

  // 溺水
  const w2 = makeTestWorld(103);
  const c2 = w2.getChunk(0, 0);
  for (let x = 5; x <= 11; x++) {
    for (let z = 5; z <= 11; z++) {
      for (let y = 41; y <= 46; y++) c2.blocks[x + z * 16 + y * 256] = B.ID.WATER;
    }
  }
  const p2 = new VC.Player(w2, 8.5, 41.001, 8.5);
  p2.setMode('survival');
  p2.spawn = { x: 8.5, y: 41.001, z: 8.5 };
  ok(p2.isUnderwater() === true, '水下检测正确');
  for (let i = 0; i < 340; i++) p2.update(0.05, {}); // 17 秒
  ok(p2.air < 1, '水下氧气耗尽 (' + p2.air.toFixed(1) + ')');
  ok(p2.health < 20, '溺水造成伤害 (' + p2.health + ')');

  // 饥饿伤害
  const w3 = makeTestWorld(104);
  const p3 = new VC.Player(w3, 8.5, 41.001, 8.5);
  p3.setMode('survival');
  p3.spawn = { x: 8.5, y: 41.001, z: 8.5 };
  p3.hunger = 0;
  p3.health = 20;
  for (let i = 0; i < 100; i++) p3.update(0.05, {}); // 5 秒
  ok(p3.health < 20, '饥饿归零后掉血 (' + p3.health + ')');

  // 回血: 高饥饿缓慢回血
  const w4 = makeTestWorld(105);
  const p4 = new VC.Player(w4, 8.5, 41.001, 8.5);
  p4.setMode('survival');
  p4.spawn = { x: 8.5, y: 41.001, z: 8.5 };
  p4.health = 10;
  p4.hunger = 20;
  for (let i = 0; i < 80; i++) p4.update(0.05, {}); // 4 秒
  ok(p4.health >= 11, '饱食度充足时自然回血 (' + p4.health + ')');
}

section('进食');
{
  const w = makeTestWorld(106);
  const p = new VC.Player(w, 8.5, 41.001, 8.5);
  p.setMode('survival');
  p.hunger = 10;
  const apple = VC.Items.get(VC.Items.ID.APPLE);
  ok(apple && apple.kind === 'food', '苹果是食物');
  ok(p.eat(apple) === true && p.hunger === 14, '吃苹果恢复饥饿度');
  ok(p.eat(apple) === false, '进食冷却生效');
  for (let i = 0; i < 30; i++) p.update(0.05, {});
  ok(p.eat(apple) === true && p.hunger > 17.5, '冷却结束后可继续进食 (' + p.hunger.toFixed(2) + ')');
  p.update(0.05, {});
  p.hunger = 20;
  ok(p.eat(apple) === false, '饥饿度满时不能进食');
}

section('掉落物实体');
{
  const w = makeTestWorld(107);
  const items = new VC.Inventory(36);
  const p = new VC.Player(w, 8.5, 41.001, 8.5);
  p.setMode('survival');
  const em = new VC.EntityManager(w);
  em.spawnItem(8.5, 46, 8.5, B.ID.DIRT, 3);
  ok(em.items.length === 1, '生成掉落物实体');
  for (let i = 0; i < 120; i++) em.update(0.05, p, items);
  ok(em.items.length === 0, '掉落物被拾取');
  ok(items.countOf(B.ID.DIRT) === 3, '拾取后进入背包 (' + items.countOf(B.ID.DIRT) + ')');

  // 方块破坏粒子
  em.spawnBlockBreak(8, 41, 8, B.ID.STONE, 12);
  ok(em.particles.length === 12, '生成方块破坏粒子');
  for (let i = 0; i < 40; i++) em.update(0.05, p, items);
  ok(em.particles.length === 0, '粒子生命周期结束后清理');

  // 精灵数据
  em.spawnItem(9.5, 43, 9.5, VC.Items.ID.APPLE, 1);
  em.spawnItem(10.5, 43, 10.5, B.ID.DIRT, 1);
  const sprites = [];
  em.collectSprites(sprites);
  ok(sprites.length === 2 && sprites[0].tile === 27 && sprites[0].size > 0.2, '物品掉落物生成精灵数据');
  ok(sprites[1].blockId === B.ID.DIRT && sprites[1].tile === B.get(B.ID.DIRT).tex[2], '方块掉落物使用立方体渲染数据');
}

section('生物: 物理 / 战斗 / 掉落');
{
  const w = makeTestWorld(108);
  const p = new VC.Player(w, 8.5, 41.001, 8.5);
  p.setMode('survival');
  p.spawn = { x: 8.5, y: 41.001, z: 8.5 };
  const em = new VC.EntityManager(w);
  const mm = new VC.MobManager(w);
  const ctx = { player: p, entities: em, dayLight: 0.0 };

  // 生成与落地
  const pig = mm.spawn('pig', 12.5, 45, 12.5);
  ok(pig && pig.kind === 'pig' && pig.health === 10, '生成猪');
  for (let i = 0; i < 60; i++) mm.update(0.05, ctx);
  ok(pig.onGround && Math.abs(pig.pos.y - 41) < 0.15, '生物受重力落到地面 (' + pig.pos.y.toFixed(2) + ')');

  // 受伤/死亡/掉落
  const beforeItems = em.items.length;
  const res = mm.damageMob(pig, 20, 10, 10, ctx);
  ok(res.died === true, '生物生命归零死亡');
  ok(em.items.length > beforeItems, '死亡生成掉落物');
  const pork = em.items.find(e => e.id === VC.Items.ID.RAW_PORKCHOP);
  ok(!!pork && pork.count >= 1, '猪掉落生猪排');
  ok(em.particles.length > 0, '死亡产生粒子');
  for (let i = 0; i < 4; i++) mm.update(0.05, ctx);
  ok(mm.count('pig') === 0, '死亡生物被清理');

  // 僵尸追击并攻击玩家
  const mm2 = new VC.MobManager(w);
  const p2 = new VC.Player(w, 4.5, 41.001, 8.5);
  p2.setMode('survival');
  p2.spawn = { x: 4.5, y: 41.001, z: 8.5 };
  const ctx2 = { player: p2, entities: new VC.EntityManager(w), dayLight: 0.0 };
  const zombie = mm2.spawn('zombie', 14.5, 41.5, 8.5);
  const d0 = Math.abs(zombie.pos.x - p2.pos.x);
  for (let i = 0; i < 20; i++) mm2.update(0.05, ctx2);
  const d1 = Math.abs(zombie.pos.x - p2.pos.x);
  ok(d1 < d0, '僵尸向玩家靠近 (' + d0.toFixed(1) + ' -> ' + d1.toFixed(1) + ')');
  for (let i = 0; i < 80; i++) mm2.update(0.05, ctx2);
  ok(p2.health < 20, '僵尸近身攻击玩家 (' + p2.health + ')');

  // 白天燃烧
  const mm3 = new VC.MobManager(w);
  const p3 = new VC.Player(w, 4.5, 41.001, 8.5);
  const ctx3 = { player: p3, entities: new VC.EntityManager(w), dayLight: 1.0 };
  const z2 = mm3.spawn('zombie', 14.5, 41.5, 8.5);
  for (let i = 0; i < 80; i++) mm3.update(0.05, ctx3);
  ok(z2.health < 20, '僵尸白天燃烧掉血 (' + z2.health + ')');

  // 射线命中生物
  const mm4 = new VC.MobManager(w);
  mm4.spawn('pig', 12.0, 41.0, 8.5);
  const hit = mm4.rayHit(8.5, 41.5, 8.5, 1, 0, 0, 6);
  ok(hit && hit.mob.kind === 'pig' && hit.dist > 0, '射线可命中生物 AABB');
  const miss = mm4.rayHit(8.5, 50.0, 8.5, 1, 0, 0, 6);
  ok(miss === null, '高处射线未命中生物');

  // 渲染数据
  const sprites = [];
  mm4.collectSprites(sprites);
  ok(sprites.length >= 6 && sprites[0].box && sprites[0].color, '生物生成彩色方块渲染数据');

  // 生成位置选择
  const w5 = new VC.World(109);
  const c5 = w5.ensureChunk(0, 0);
  c5.blocks.fill(0);
  c5.generated = true;
  for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) c5.blocks[x + z * 16 + 45 * 256] = B.ID.GRASS;
  const mm5 = new VC.MobManager(w5);
  const farPlayer = { pos: { x: 60, y: 46, z: 60 } };
  ok(mm5.findSpawnY(8.5, 8.5, 'pig', { player: farPlayer }) === 45, '草地可生成被动生物');
  ok(mm5.findSpawnY(8.5, 8.5, 'pig', { player: { pos: { x: 9, y: 46, z: 9 } } }) === null, '离玩家太近不生成');
  ok(mm5.findSpawnY(8.5, 8.5, 'zombie', { player: farPlayer }) === 45, '草地可生成僵尸');
}

section('动物繁殖');
{
  const w = makeTestWorld(111);
  const mm = new VC.MobManager(w);
  const cowA = mm.spawn('cow', 8.5, 41, 8.5);
  const cowB = mm.spawn('cow', 10.5, 41, 8.5);
  const firstFeed = mm.feed(cowA);
  ok(firstFeed.ok === true && firstFeed.baby === null, '喂食进入求偶状态');
  const bred = mm.feed(cowB);
  ok(bred.ok === true && bred.baby != null, '两只求偶牛繁殖出小牛');
  const baby = bred.baby;
  ok(baby && baby.baby === true && baby.scale === 0.5, '小牛体型为成年的 50%');
  ok(baby.width < cowA.width && baby.height < cowA.height, '小牛碰撞体积减半');
  ok(baby.growTimer > 0, '小牛进入成长计时');
  ok(mm.feed(baby).ok === false, '幼年动物不能繁殖');
  ok(mm.feed(cowA).ok === false, '繁殖后冷却中');
  const out = [];
  mm.collectSprites(out);
  const babySprite = out.find(s => s.box[0] < 0.3);
  ok(!!babySprite, '小牛渲染方块按比例缩小');
  mm.ageMobs(100);
  ok(baby.baby === false && baby.scale === 1, '成长倒计时结束后变为成年');
  ok(baby.width === 0.95, '成年后恢复原始碰撞体积');
  // 村民繁殖
  const villA = mm.spawn('villager', 14.5, 41, 8.5);
  const villB = mm.spawn('villager', 16.0, 41, 8.5);
  const vf1 = mm.feed(villA);
  const vf2 = mm.feed(villB);
  ok(vf1.ok === true && vf2.ok === true && vf2.baby != null, '两名村民繁殖出小村民');
  const vBaby = vf2.baby;
  ok(vBaby && vBaby.kind === 'villager' && vBaby.baby === true && vBaby.scale === 0.5, '小村民体型减半');
  mm.ageMobs(100);
  ok(vBaby.baby === false && vBaby.scale === 1, '小村民成长为成年');
}

section('骷髅射手');
{
  const w = makeTestWorld(112);
  const p = new VC.Player(w, 4.5, 41.001, 8.5);
  p.setMode('survival');
  p.spawn = { x: 4.5, y: 41.001, z: 8.5 };
  const em = new VC.EntityManager(w);
  const mm = new VC.MobManager(w);
  const sk = mm.spawn('skeleton', 12.5, 41, 8.5);
  ok(sk && sk.kind === 'skeleton' && sk.health === 20, '生成骷髅射手');
  const ctx = { player: p, entities: em, dayLight: 0.0 };
  let shootEvents = 0;
  for (let i = 0; i < 20; i++) {
    const evs = mm.update(0.1, ctx);
    for (const e of evs) if (e.type === 'skeletonShoot') shootEvents++;
  }
  ok(shootEvents >= 1, '骷髅在射程内发射箭矢事件 (' + shootEvents + ')');
  const sprites = [];
  mm.collectSprites(sprites);
  ok(sprites.length >= 8, '骷髅方块模型可渲染 (' + sprites.length + ' 块)');
  ok(mm.count('skeleton') === 1, '骷髅计入生物管理');
}

section('经验与附魔');
{
  const p = new VC.Player(makeTestWorld(119), 8.5, 41.001, 8.5);
  p.addXp(45);
  ok(p.xp === 45 && p.xpLevel === 2, '经验累积与等级换算');
  ok(p.spendLevels(1) === true && p.xp === 25 && p.xpLevel === 1, '消耗等级');
  ok(p.spendLevels(2) === false, '等级不足无法消耗');

  const sword = VC.Items.makeStack(VC.Items.ID.IRON_SWORD, 1);
  const opts = VC.Enchant.optionsFor(123, sword);
  ok(opts.length === 3, '武器生成 3 个附魔选项');
  ok(VC.Enchant.itemCategory(sword.id) === 'weapon', '武器分类');
  ok(VC.Enchant.apply(sword, { type: 'sharpness', level: 2 }) === true, '应用锋利 II');
  ok(VC.Enchant.levelOf(sword, 'sharpness') === 2 && VC.Enchant.sharpnessBonus(sword) === 4, '锋利伤害加成');
  ok(VC.Enchant.apply(sword, { type: 'sharpness', level: 1 }) === false, '低等级不能覆盖高等级');
  const pick = VC.Items.makeStack(VC.Items.ID.IRON_PICKAXE, 1);
  VC.Enchant.apply(pick, { type: 'efficiency', level: 2 });
  ok(Math.abs(VC.Enchant.efficiencyMul(pick) - 1.7) < 1e-9, '效率挖掘倍率');
  const chest = VC.Items.makeStack(VC.Items.ID.IRON_CHESTPLATE, 1);
  VC.Enchant.apply(chest, { type: 'protection', level: 2 });
  ok(VC.Enchant.protectionBonus(chest) === 4, '保护减伤点数');
  ok(VC.Enchant.levelOf(VC.Items.makeStack(VC.Items.ID.STICK, 1), 'sharpness') === 0, '不可附魔物品');
  VC.Enchant.apply(sword, { type: 'knockback', level: 2 });
  VC.Enchant.apply(sword, { type: 'fireAspect', level: 2 });
  VC.Enchant.apply(sword, { type: 'looting', level: 3 });
  ok(VC.Enchant.knockbackLevel(sword) === 2, '击退等级');
  ok(VC.Enchant.fireAspectSeconds(sword) === 6, '火焰附加秒数');
  ok(VC.Enchant.lootingBonus(sword) === 3, '抢夺等级');
  const boots = VC.Items.makeStack(VC.Items.ID.IRON_BOOTS, 1);
  VC.Enchant.apply(boots, { type: 'featherFalling', level: 2 });
  ok(Math.abs(VC.Enchant.featherFallingMul(boots) - 0.6) < 1e-9, '落地缓冲减伤');
  const pick2 = VC.Items.makeStack(VC.Items.ID.IRON_PICKAXE, 1);
  VC.Enchant.apply(pick2, { type: 'fortune', level: 2 });
  ok(VC.Enchant.fortuneBonus(pick2) === 2, '时运等级');
  const powered = VC.Enchant.optionsFor(777, sword, 15);
  ok(powered.length === 3 && powered.every(function (o) { return o.level >= 1 && o.level <= 3 && o.cost >= 1 && o.cost <= 3; }), '书架加成下附魔选项合法');
  ok(VC.Enchant.optionsFor(777, sword, 15).some(function (o) { return o.level >= 2; }), '书架加成提高附魔等级');
  const bow = VC.Items.makeStack(VC.Items.ID.BOW, 1);
  ok(VC.Enchant.itemCategory(bow.id) === 'bow', '弓附魔分类');
  VC.Enchant.apply(bow, { type: 'power', level: 3 });
  VC.Enchant.apply(bow, { type: 'flame', level: 1 });
  VC.Enchant.apply(bow, { type: 'infinity', level: 1 });
  ok(VC.Enchant.powerBonus(bow) === 6 && VC.Enchant.flameArrow(bow) === true && VC.Enchant.infinityArrow(bow) === true, '弓附魔效果');
  const silkPick = VC.Items.makeStack(VC.Items.ID.IRON_PICKAXE, 1);
  VC.Enchant.apply(silkPick, { type: 'silkTouch', level: 1 });
  VC.Enchant.apply(silkPick, { type: 'mending', level: 1 });
  ok(VC.Enchant.silkTouch(silkPick) === true && VC.Enchant.mending(silkPick) === true, '精准采集/经验修补效果');
  const waterHelm = VC.Items.makeStack(VC.Items.ID.IRON_HELMET, 1);
  VC.Enchant.apply(waterHelm, { type: 'respiration', level: 3 });
  VC.Enchant.apply(waterHelm, { type: 'depthStrider', level: 2 });
  ok(VC.Enchant.respirationLevel(waterHelm) === 3 && VC.Enchant.depthStriderLevel(waterHelm) === 2, '水下呼吸/深海探索者效果');
  const thornChest = VC.Items.makeStack(VC.Items.ID.IRON_CHESTPLATE, 1);
  VC.Enchant.apply(thornChest, { type: 'thorns', level: 3 });
  ok(VC.Enchant.thornsLevel(thornChest) === 3, '荆棘效果');
}

section('沙漠神殿');
{
  const tw = makeTestWorld(4321);
  const ti = tw.buildDesertTempleNear(8, 8);
  ok(ti && ti.chest, '生成沙漠神殿');
  ok(tw.templeCount >= 1 && tw.desertTemples.length >= 1, '沙漠神殿登记');
  ok(tw.getBlock(ti.chest.x, ti.chest.y, ti.chest.z) === B.ID.CHEST, '神殿宝箱方块');
}

section('末地世界');
{
  const ew = new VC.World(999, 'end');
  const ec = ew.ensureChunk(0, 0);
  let endStone = 0;
  for (let i = 0; i < ec.blocks.length; i++) if (ec.blocks[i] === B.ID.END_STONE) endStone++;
  ok(ew.dimension === 'end', '末地世界维度标记');
  ok(endStone > 100, '末地区块生成末地石 (' + endStone + ')');
  ok(ec.generated === true, '末地区块完成生成');
}

section('下界生物');
{
  const w = makeTestWorld(777);
  const p = new VC.Player(w, 8.5, 41.001, 8.5);
  const mm = new VC.MobManager(w);
  const pm = mm.spawn('pigman', 12.5, 41, 8.5);
  ok(pm && pm.kind === 'pigman' && pm.health === 20, '生成僵尸猪人');
  const sprites = [];
  mm.collectSprites(sprites);
  ok(sprites.length >= 8, '猪人模型可渲染');
  mm.damageMob(pm, 1, 8.5, 8.5, { entities: null });
  ok(pm.angryTimer > 0, '猪人受击后进入愤怒状态');
  const em = mm.spawn('enderman', 12.5, 41, 8.5);
  ok(em && em.kind === 'enderman' && em.health === 40, '生成末影人');
  const es = [];
  mm.collectSprites(es);
  ok(es.length >= 7, '末影人模型可渲染');
  mm.damageMob(em, 1, 8.5, 8.5, { entities: null });
  ok(em.angryTimer > 0, '末影人受击后愤怒');
  const wf = mm.spawn('wolf', 12.5, 41, 8.5);
  ok(wf && wf.kind === 'wolf', '生成狼');
  const wsp = [];
  mm.collectSprites(wsp);
  ok(wsp.length >= 10, '狼模型可渲染');
  ok(mm.tameMob(wf) === true && wf.tamed === true, '骨头驯服狼');
  ok(mm.tameMob(wf) === false, '已驯服狼不可重复驯服');
  const sl = mm.spawn('slime', 14.5, 41, 8.5);
  ok(sl && sl.kind === 'slime' && sl.health === 16, '生成史莱姆');
  const wt = mm.spawn('witch', 15.5, 41, 8.5);
  ok(wt && wt.kind === 'witch' && wt.health === 26, '生成女巫');
  const mws = [];
  mm.collectSprites(mws);
  ok(mws.length >= 10, '史莱姆/女巫模型可渲染');
  const gh = mm.spawn('ghast', 18.5, 48, 8.5);
  ok(gh && gh.kind === 'ghast' && gh.health === 10, '生成恶魂');
  const gs = [];
  mm.collectSprites(gs);
  ok(gs.length >= 20, '恶魂模型可渲染');
  const gm = mm.spawn('golem', 18.5, 41, 8.5);
  ok(gm && gm.kind === 'golem' && gm.health === 100, '生成铁傀儡');
  const gms = [];
  mm.collectSprites(gms);
  ok(gms.length >= 25, '铁傀儡模型可渲染');
  const hs = mm.spawn('horse', 12.5, 41, 12.5);
  ok(hs && hs.kind === 'horse' && hs.health === 30, '生成马');
  hs.saddled = true;
  const hsp = [];
  mm.collectSprites(hsp);
  ok(hsp.length >= 30, '马模型可渲染');
  const cat = mm.spawn('cat', 12.5, 41, 12.5);
  ok(cat && cat.kind === 'cat' && cat.health === 10, '生成猫');
  const csp = [];
  mm.collectSprites(csp);
  ok(csp.length >= 30, '猫模型可渲染');
  ok(mm.tameMob(cat) === true && cat.tamed === true, '生鱼驯服猫');
  const ws = mm.spawn('witherSkeleton', 14.5, 41, 12.5);
  ok(ws && ws.kind === 'witherSkeleton' && ws.health === 20, '生成凋灵骷髅');
  const wss = [];
  mm.collectSprites(wss);
  ok(wss.length >= 30, '凋灵骷髅模型可渲染');
  const bat = mm.spawn('bat', 14.5, 45, 12.5);
  ok(bat && bat.kind === 'bat' && bat.health === 6, '生成蝙蝠');
  const squid = mm.spawn('squid', 14.5, 40, 12.5);
  ok(squid && squid.kind === 'squid' && squid.health === 10, '生成鱿鱼');
  const bss = [];
  mm.collectSprites(bss);
  ok(bss.length >= 30, '蝙蝠/鱿鱼模型可渲染');
  const pl = mm.spawn('pillager', 15.5, 41, 12.5);
  ok(pl && pl.kind === 'pillager' && pl.health === 24, '生成掠夺者');
  const pls = [];
  mm.collectSprites(pls);
  ok(pls.length >= 30, '掠夺者模型可渲染');
  const vi = mm.spawn('vindicator', 15.5, 41, 12.5);
  ok(vi && vi.kind === 'vindicator' && vi.health === 24, '生成卫道士');
  const vis = [];
  mm.collectSprites(vis);
  ok(vis.length >= 30, '卫道士模型可渲染');
  const ev = mm.spawn('evoker', 15.5, 41, 12.5);
  ok(ev && ev.kind === 'evoker' && ev.health === 24, '生成唤魔者');
  const evs = [];
  mm.collectSprites(evs);
  ok(evs.length >= 30, '唤魔者模型可渲染');
  const vx = mm.spawn('vex', 15.5, 42, 12.5);
  ok(vx && vx.kind === 'vex' && vx.health === 14, '生成恼鬼');
  const vxs = [];
  mm.collectSprites(vxs);
  ok(vxs.length >= 20, '恼鬼模型可渲染');
  const tr = mm.spawn('trader', 16.5, 41, 12.5);
  ok(tr && tr.kind === 'trader' && tr.profession === 'trader', '生成流浪商人');
  const to = VC.Trading.offersFor(99, 'trader', 2);
  ok(to.length === 3 && to.some(function (o) { return o.give.id === 200 || o.get.id === 200; }), '流浪商人提供绿宝石交易');
  const ink = mm.kill(squid, { entities: null });
  ok(ink.some(function (d) { return d.id === 196; }), '鱿鱼掉落墨囊');
  const wd = mm.kill(ws, { entities: null });
  ok(wd.some(function (d) { return d.id === 177; }), '凋灵骷髅掉落骨头');
  ok(VC.Items.get(VC.Items.ID.ELYTRA).elytra === true && VC.Items.armorInfo(VC.Items.ID.ELYTRA).slot === 'chest', '鞘翅为胸甲滑翔装备');
  ok(VC.Items.maxStack(VC.Items.ID.DRAGON_EGG) === 1, '龙蛋不可堆叠');
  const sh = mm.spawn('shulker', 14.5, 41, 8.5);
  ok(sh && sh.kind === 'shulker' && sh.health === 30, '生成潜影贝');
  const shs = [];
  mm.collectSprites(shs);
  ok(shs.length >= 10, '潜影贝模型可渲染');
  const bl = mm.spawn('blaze', 12.5, 41, 8.5);
  ok(bl && bl.kind === 'blaze' && bl.health === 20, '生成烈焰人');
  const bsprites = [];
  mm.collectSprites(bsprites);
  ok(bsprites.length >= 16, '烈焰人模型可渲染');
  let blazeShots = 0;
  const bctx = { player: p, entities: null, dayLight: 0 };
  for (let i = 0; i < 20; i++) {
    const evs = mm.update(0.1, bctx);
    for (const e of evs) if (e.type === 'blazeShoot') blazeShots++;
  }
  ok(blazeShots >= 1, '烈焰人发射火球事件');
}

section('下界世界');
{
  const nw = new VC.World(456, 'nether');
  const nc = nw.ensureChunk(0, 0);
  let netherrack = 0, glowstone = 0, lava = 0;
  for (let i = 0; i < nc.blocks.length; i++) {
    if (nc.blocks[i] === B.ID.NETHERRACK) netherrack++;
    if (nc.blocks[i] === B.ID.GLOWSTONE) glowstone++;
    if (nc.blocks[i] === B.ID.LAVA) lava++;
  }
  ok(nw.dimension === 'nether', '下界世界维度标记');
  ok(netherrack > 100, '下界区块生成下界岩 (' + netherrack + ')');
  ok(glowstone >= 1, '下界天花板生成萤石');
  ok(lava > 0, '下界低处生成岩浆 (' + lava + ')');
  ok(B.get(B.ID.LAVA).liquid === true && B.get(B.ID.LAVA).light === 1, '岩浆液体/发光');
  ok(nc.generated === true && nc.meshDirty === true, '下界区块完成生成');
  const ow = new VC.World(456);
  ok(ow.dimension === 'overworld', '主世界维度默认');
}

section('铁砧修复');
{
  const sword = VC.Items.makeStack(VC.Items.ID.IRON_SWORD, 1);
  sword.dur = 24;
  const q = VC.Anvil.quote(sword);
  ok(q && !q.full && q.max === 251 && q.missing === 227, '铁砧修复报价');
  ok(q.ingots >= 1 && q.levels >= 1 && q.levels <= 3, '修复消耗铁锭与等级');
  ok(VC.Anvil.repair(sword, q.ingots - 1, 3).ok === false, '铁锭不足无法修复');
  ok(VC.Anvil.repair(sword, q.ingots, 0).ok === false, '等级不足无法修复');
  const res = VC.Anvil.repair(sword, q.ingots, 3);
  ok(res.ok === true && VC.Items.stackDurability(sword) === 251, '铁砧修复满耐久');
  const full = VC.Anvil.quote(sword);
  ok(full.full === true, '满耐久无需修复');
  ok(VC.Anvil.quote(VC.Items.makeStack(VC.Items.ID.STICK, 1)) === null, '不可修复物品');
  const a = VC.Items.makeStack(VC.Items.ID.IRON_SWORD, 1);
  const b = VC.Items.makeStack(VC.Items.ID.IRON_SWORD, 1);
  a.dur = 120; b.dur = 100;
  a.ench = { sharpness: 2 }; b.ench = { unbreaking: 2 };
  const q2 = VC.Anvil.combineQuote(a, b);
  ok(q2 && q2.levels >= 1, '铁砧合并报价');
  const cres = VC.Anvil.combine(a, b);
  ok(cres.ok === true && a.ench.sharpness === 2 && a.ench.unbreaking === 2, '铁砧合并附魔');
  ok(a.dur > 120 && a.dur <= 251, '铁砧合并恢复耐久');
  ok(VC.Anvil.combineQuote(a, VC.Items.makeStack(VC.Items.ID.IRON_PICKAXE, 1)) === null, '不同物品不能合并');
}

section('新生物: 羊 / 牛 / 蜘蛛 / 苦力怕');section('新生物: 羊 / 牛 / 蜘蛛 / 苦力怕');section('新生物: 羊 / 牛 / 蜘蛛 / 苦力怕');section('新生物: 羊 / 牛 / 蜘蛛 / 苦力怕');
{
  const w = makeTestWorld(110);
  const p = new VC.Player(w, 8.5, 41.001, 8.5);
  p.setMode('survival');
  p.spawn = { x: 8.5, y: 41.001, z: 8.5 };
  const em = new VC.EntityManager(w);
  const mm = new VC.MobManager(w);
  const ctx = { player: p, entities: em, dayLight: 0.0 };

  const sheep = mm.spawn('sheep', 12.5, 45, 12.5);
  const cow = mm.spawn('cow', 14.5, 45, 12.5);
  ok(sheep && sheep.kind === 'sheep' && sheep.maxHealth === 8, '生成羊 (8 生命)');
  ok(cow && cow.kind === 'cow' && cow.maxHealth === 10, '生成牛 (10 生命)');
  ctx.frozen = true;
  for (let i = 0; i < 60; i++) mm.update(0.05, ctx);
  ok(sheep.onGround && cow.onGround, '羊/牛受重力落地');
  ctx.frozen = false;

  // 受伤逃跑
  mm.damageMob(sheep, 1, 8, 8, ctx);
  ok(sheep.fleeTimer > 0, '羊受伤后逃跑');

  // 羊掉落
  const sheepRes = mm.damageMob(sheep, 99, 8, 8, ctx);
  ok(sheepRes.died === true, '羊被击杀');
  ok(em.items.some(e => e.id === B.ID.WOOL), '羊掉落羊毛');
  ok(em.items.some(e => e.id === VC.Items.ID.MUTTON), '羊掉落生羊肉');
  const cowRes = mm.damageMob(cow, 99, 8, 8, ctx);
  ok(cowRes.died === true && em.items.some(e => e.id === VC.Items.ID.BEEF), '牛掉落生牛肉');

  // 蜘蛛追击并攻击
  const mmS = new VC.MobManager(w);
  const pS = new VC.Player(w, 4.5, 41.001, 8.5);
  pS.setMode('survival');
  pS.spawn = { x: 4.5, y: 41.001, z: 8.5 };
  const ctxS = { player: pS, entities: new VC.EntityManager(w), dayLight: 0.0 };
  const spider = mmS.spawn('spider', 8.5, 41.5, 8.5);
  const sd0 = Math.abs(spider.pos.x - pS.pos.x);
  for (let i = 0; i < 30; i++) mmS.update(0.05, ctxS);
  ok(Math.abs(spider.pos.x - pS.pos.x) < sd0, '蜘蛛向玩家靠近');
  for (let i = 0; i < 100; i++) mmS.update(0.05, ctxS);
  ok(pS.health < 20, '蜘蛛近身攻击玩家 (' + pS.health + ')');

  // 苦力怕靠近爆炸
  const mmC = new VC.MobManager(w);
  const pC = new VC.Player(w, 4.5, 41.001, 8.5);
  pC.setMode('survival');
  pC.spawn = { x: 4.5, y: 41.001, z: 8.5 };
  const ctxC = { player: pC, entities: new VC.EntityManager(w), dayLight: 0.0 };
  const creeper = mmC.spawn('creeper', pC.pos.x + 1.4, pC.pos.y, pC.pos.z);
  let exploded = null;
  for (let i = 0; i < 120 && !exploded; i++) {
    const evs = mmC.update(0.05, ctxC);
    for (let j = 0; j < evs.length; j++) if (evs[j].type === 'creeperExplode') exploded = evs[j];
  }
  ok(exploded && exploded.mob && exploded.mob.kind === 'creeper', '苦力怕引爆');
  ok(mmC.count('creeper') === 0, '爆炸后苦力怕消失');

  // 生成地形限制
  const w6 = new VC.World(111);
  const c6 = w6.ensureChunk(0, 0);
  c6.blocks.fill(0);
  c6.generated = true;
  for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) c6.blocks[x + z * 16 + 45 * 256] = B.ID.GRASS;
  const mm6 = new VC.MobManager(w6);
  const far = { player: { pos: { x: 60, y: 46, z: 60 } } };
  ok(mm6.findSpawnY(8.5, 8.5, 'sheep', far) === 45, '草地可生成羊');
  ok(mm6.findSpawnY(8.5, 8.5, 'cow', far) === 45, '草地可生成牛');
  ok(mm6.findSpawnY(8.5, 8.5, 'spider', far) === 45, '草地可生成蜘蛛');
  ok(mm6.findSpawnY(8.5, 8.5, 'creeper', far) === 45, '草地可生成苦力怕');
}

section('林地府邸');
{
  const mw = makeTestWorld(6666);
  const mi = mw.buildMansionNear(8, 8, 50);
  ok(mi && mi.chest, '生成林地府邸');
  ok(mw.mansions.length >= 1, '林地府邸登记');
  ok(mw.getBlock(mi.chest.x, mi.chest.y, mi.chest.z) === B.ID.CHEST, '府邸宝箱');
}

section('雪屋');
{
  const iw = makeTestWorld(7777);
  const ii = iw.buildIglooNear(8, 8, 50);
  ok(ii && ii.chest, '生成雪屋');
  ok(iw.igloos.length >= 1, '雪屋登记');
  ok(iw.getBlock(ii.chest.x, ii.chest.y, ii.chest.z) === B.ID.CHEST, '雪屋宝箱');
}

section('掠夺者前哨站');
{
  const ow = makeTestWorld(8888);
  const oi = ow.buildPillagerOutpostNear(8, 8, 50);
  ok(oi && oi.chest, '生成掠夺者前哨站');
  ok(ow.outposts.length >= 1, '前哨站登记');
  ok(ow.getBlock(oi.chest.x, oi.chest.y, oi.chest.z) === B.ID.CHEST, '前哨站宝箱');
}

section('村庄房屋结构');
{
  // 手工铺一块平地用于建造调试小屋
  const w = new VC.World(112);
  const c = w.ensureChunk(0, 0);
  c.blocks.fill(0);
  c.generated = true;
  for (let x = 0; x < 16; x++) {
    for (let z = 0; z < 16; z++) {
      c.blocks[x + z * 16 + 44 * 256] = B.ID.DIRT;
      c.blocks[x + z * 16 + 45 * 256] = B.ID.GRASS;
    }
  }
  const info = w.buildHouseNear(8, 8, 6);
  ok(!!info && !!info.chest, '生成村庄小屋');
  ok(w.getBlock(info.x, info.baseY + 1, info.z) === B.ID.LOG, '房屋四角为原木');
  ok(w.getBlock(info.chest.x, info.chest.y, info.chest.z) === B.ID.CHEST, '屋内宝箱方块');
  ok(w.getBlock(info.furnace.x, info.furnace.y, info.furnace.z) === B.ID.FURNACE, '屋内熔炉');
  ok(w.getBlock(info.crafting.x, info.crafting.y, info.crafting.z) === B.ID.CRAFTING_TABLE, '屋内工作台');
  ok(w.getBlock(info.bed.x, info.bed.y, info.bed.z) === B.ID.BED, '屋内床');
  ok(w.getBlock(info.x + 3, info.baseY + 1, info.z + 3) === B.ID.TORCH, '屋内火把');
  ok(w.lootChests.size === 1, '宝箱战利品已登记');
  const loot = w.takeLoot(info.chest.x, info.chest.y, info.chest.z);
  ok(Array.isArray(loot) && loot.length >= 3, '宝箱战利品非空 (' + (loot && loot.length) + ')');
  ok(w.takeLoot(info.chest.x, info.chest.y, info.chest.z) === null, '战利品只能领取一次');
  ok(w.structureCount === 1, '结构计数 +1');

  // 自然生成函数
  const seed = 113;
  let hx = -1, hz = -1;
  for (let cx = 0; cx < 64 && hx < 0; cx++) {
    for (let cz = 0; cz < 64; cz++) {
      const rnd = VC.Util.mulberry32(VC.Util.hash2(cx, cz, seed + 0x40A5E));
      if (rnd() <= 0.10) { hx = cx; hz = cz; break; }
    }
  }
  ok(hx >= 0, '找到自然结构候选区块');
  if (hx >= 0) {
    const w2 = new VC.World(seed);
    const ch = w2.ensureChunk(hx, hz);
    ch.blocks.fill(0);
    ch.generated = true;
    for (let x = 0; x < 16; x++) {
      for (let z = 0; z < 16; z++) {
        ch.blocks[x + z * 16 + 44 * 256] = B.ID.DIRT;
        ch.blocks[x + z * 16 + 45 * 256] = B.ID.GRASS;
      }
    }
    const built = w2.generateStructures(ch, hx * 16, hz * 16);
    ok(built === true && w2.structureCount >= 1 && w2.lootChests.size >= 1, '自然结构生成小屋与战利品');
  }
  // 村庄广场
  const wV = new VC.World(114);
  const cV = wV.ensureChunk(0, 0);
  cV.blocks.fill(0);
  cV.generated = true;
  for (let x = 0; x < 16; x++) {
    for (let z = 0; z < 16; z++) {
      cV.blocks[x + z * 16 + 44 * 256] = B.ID.DIRT;
      cV.blocks[x + z * 16 + 45 * 256] = B.ID.GRASS;
    }
  }
  const village = wV.buildVillageNear(8, 8, 12);
  ok(!!village && !!village.house, '生成村庄广场');
  if (village) {
    ok(wV.getBlock(village.well.x + 1, village.baseY, village.well.z + 1) === B.ID.WATER, '水井中心有水');
    ok(wV.getBlock(village.well.x, village.baseY + 1, village.well.z) === B.ID.COBBLESTONE, '水井有石壁');
    let flowers = 0;
    for (let dx = 0; dx < 13; dx++) {
      for (let dz = 0; dz < 13; dz++) {
        const id = wV.getBlock(village.x + dx, village.baseY + 1, village.z + dz);
        if (id === B.ID.TALL_GRASS) flowers++;
      }
    }
    ok(flowers > 0, '村庄生成花草 (' + flowers + ')');
    ok(wV.villageSpawns.length >= 4, '村庄登记多个村民出生点 (' + wV.villageSpawns.length + ')');
    ok(wV.structureCount >= 2, '村庄与屋内结构计数增加 (' + wV.structureCount + ')');
  }
  // 地下城
  const wD = new VC.World(115);
  const cD = wD.ensureChunk(0, 0);
  cD.blocks.fill(B.ID.STONE);
  cD.generated = true;
  const dungeon = wD.buildDungeonNear(0, 4);
  ok(!!dungeon && !!dungeon.spawner, '生成地下城');
  if (dungeon) {
    ok(wD.getBlock(dungeon.spawner.x, dungeon.spawner.y, dungeon.spawner.z) === B.ID.SPAWNER, '地下城刷怪笼方块');
    ok(wD.getBlock(dungeon.chests[0].x, dungeon.chests[0].y, dungeon.chests[0].z) === B.ID.CHEST, '地下城宝箱 1');
    ok(wD.getBlock(dungeon.x + 1, dungeon.y + 1, dungeon.z + 3) === B.ID.TORCH, '地下城火把');
    ok(wD.lootChests.size >= 2, '地下城宝箱战利品登记');
    ok(wD.spawnerPositions.length === 1, '刷怪笼坐标登记');
    ok(wD.dungeonCount === 1, '地下城计数 +1');
    const dLoot = wD.takeLoot(dungeon.chests[0].x, dungeon.chests[0].y, dungeon.chests[0].z);
    ok(Array.isArray(dLoot) && dLoot.length >= 3, '地下城宝箱战利品非空 (' + (dLoot && dLoot.length) + ')');
  }
  // 废弃矿井
  const wM = new VC.World(116);
  const cM = wM.ensureChunk(0, 0);
  cM.blocks.fill(B.ID.STONE);
  cM.generated = true;
  const shaft = wM.buildMineshaftNear(0, 4);
  ok(!!shaft && shaft.y === 22, '生成废弃矿井');
  if (shaft) {
    ok(wM.getBlock(0, 21, 4) === B.ID.PLANKS, '矿井木板地板');
    ok(wM.getBlock(6, 22, 4) === B.ID.TORCH, '矿井火把');
    ok(wM.getBlock(6, 25, 4) === B.ID.LOG, '矿井顶部横梁');
    ok(wM.getBlock(6, 22, 2) === B.ID.LOG, '矿井两侧木柱');
    let chests = 0;
    for (let i = 0; i < shaft.chests.length; i++) {
      const c = shaft.chests[i];
      if (wM.getBlock(c.x, c.y, c.z) === B.ID.CHEST) chests++;
    }
    ok(chests === 4, '矿井四条走廊尽头宝箱 (' + chests + ')');
    ok(wM.lootChests.size >= 4, '矿井宝箱战利品登记');
    ok(wM.mineshaftCount === 1, '矿井计数 +1');
    // 走廊连通: 沿 X 轴走 8 格仍是空气
    let open = true;
    for (let dx = -8; dx <= 8; dx++) if (wM.getBlock(dx, 22, 4) !== B.ID.AIR && wM.getBlock(dx, 22, 4) !== B.ID.TORCH) open = false;
    ok(open, '废弃矿井主走廊连通');
  }
}

section('方块光照');
{
  const lightTests = require('./light.test.js');
  const r = lightTests.run(VC);
  passed += r.passed;
  failed += r.failed;
  r.failures.forEach(f => failures.push(f));
}

section('红石传播');
{
  const rt = require('./redstone.test.js');
  const r = rt.run(VC);
  passed += r.passed;
  failed += r.failed;
  r.failures.forEach(f => failures.push(f));
}

section('漏斗传输');
{
  const hopperTests = require('./hopper.test.js');
  const r = hopperTests.run(VC);
  passed += r.passed;
  failed += r.failed;
  r.failures.forEach(f => failures.push(f));
}

section('村民交易');
{
  const tradeTests = require('./trading.test.js');
  const r = tradeTests.run(VC);
  passed += r.passed;
  failed += r.failed;
  r.failures.forEach(f => failures.push(f));
}

section('熔炉冶炼');
{
  const smeltTests = require('./smelting.test.js');
  const r = smeltTests.run(VC);
  passed += r.passed;
  failed += r.failed;
  r.failures.forEach(f => failures.push(f));
}



console.log('\n----------------------------------------');
console.log('通过: ' + passed + ', 失败: ' + failed);
if (failed) {
  console.log('失败用例:');
  failures.forEach(f => console.log(' - ' + f));
  process.exit(1);
}
console.log('全部逻辑测试通过 ✅');
