/* VoxelCraft - 方块光照引擎测试 (火把 / 萤石)
 * 独立运行: node voxelcraft/test/light.test.js
 * 由 run.js 复用上下文调用: require('./light.test.js').run(VC)
 *
 * 覆盖: 中心光照衰减 / 跨区块传播 / 遮挡与打通 / 光源移除 / updateBlock /
 *       onChunkGenerated 播种 / takeDirty / 光照范围与不透明格
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

// 独立加载: util.js / blocks.js / world.js / light.js (与 run.js 相同的 vm 方式)
function loadVC() {
  var ROOT = path.resolve(__dirname, '..');
  var ctx = vm.createContext({ console: console });
  ['util.js', 'blocks.js', 'world.js', 'light.js'].forEach(function (file) {
    var code = fs.readFileSync(path.join(ROOT, 'js', file), 'utf8');
    vm.runInContext(code, ctx, { filename: file });
  });
  return ctx.VC;
}

function run(existingVC) {
  var VC = existingVC || loadVC();
  var B = VC.Blocks;
  var CS = VC.CS;
  var CH = VC.CH;
  var VOL = CS * CS * CH;
  var AIR = B.ID.AIR;
  var STONE = B.ID.STONE;
  var GLASS = B.ID.GLASS;
  var GLOWSTONE = B.ID.GLOWSTONE;
  // 火把: blocks.js 本轮才加入 TORCH, 未定义时回退 23 (与引擎一致)
  var TORCH = (B.ID && typeof B.ID.TORCH === 'number') ? B.ID.TORCH : 23;
  var LightEngine = VC.LightEngine;

  var passed = 0, failed = 0, failures = [];
  function ok(cond, name) {
    if (cond) { passed++; }
    else { failed++; failures.push(name); console.error('  FAIL: ' + name); }
  }
  function section(name) { console.log('\n== ' + name + ' =='); }

  // ---------------- 测试辅助 ----------------
  // world.js 若已接入 LightEngine (world.light), 直接复用集成引擎;
  // 否则单独创建引擎, 保证测试在两种形态下都能运行。
  function makeEngine(w) {
    if (w.light && typeof w.light.getBlockLight === 'function') return w.light;
    return new LightEngine(w);
  }

  // 创建区块并把方块清空为空气 (generated=true)
  function airChunk(w, cx, cz) {
    var ch = w.ensureChunk(cx, cz);
    ch.blocks.fill(AIR);
    ch.generated = true;
    return ch;
  }

  // 放置/破坏方块: 先改世界; world 未接入引擎时再手动通知
  function place(w, eng, x, y, z, id) {
    var old = w.getBlock(x, y, z);
    if (old === id) return false;
    w.setBlock(x, y, z, id);
    if (w.light !== eng) eng.updateBlock(x, y, z, old, id);
    return true;
  }

  // 直接改世界方块后再通知引擎 (world 未接入引擎时使用)
  function notifyEngine(w, eng, x, y, z, oldId, newId) {
    if (w.light === eng) return; // world.setBlock 内部已通知
    eng.updateBlock(x, y, z, oldId, newId);
  }

  // 用公开 API 扫描若干区块内的最大光照
  function maxLightIn(w, eng, coords) {
    var max = 0;
    for (var c = 0; c < coords.length; c++) {
      var cx = coords[c][0], cz = coords[c][1];
      if (!w.getChunk(cx, cz)) continue;
      for (var y = 0; y < CH; y++) {
        for (var z = 0; z < CS; z++) {
          for (var x = 0; x < CS; x++) {
            var l = eng.getBlockLight(cx * CS + x, y, cz * CS + z);
            if (l > max) max = l;
          }
        }
      }
    }
    return max;
  }

  // =============================================================
  section('接口与惰性数组');
  {
    ok(typeof LightEngine === 'function', 'VC.LightEngine 已导出');
    ok(LightEngine.MAX_LIGHT === 15, 'LightEngine.MAX_LIGHT = 15');

    var w = new VC.World(2001);
    var eng = makeEngine(w);

    // 手工区块: 尚未创建 light 数组
    var raw = new VC.Chunk(0, 0);
    ok(!raw.light, '新建区块未创建 light 数组');
    raw.blocks.fill(AIR);
    raw.generated = true;
    w.chunks.set(raw.key, raw);
    ok(eng.getBlockLight(0, 50, 0) === 0, '区块已生成但无 light 数组时返回 0');
    var arr = eng.ensureChunk(raw);
    ok(arr && arr.length === VOL, 'ensureChunk 创建 16*16*96 Uint8Array');
    ok(eng.ensureChunk(raw) === arr, 'ensureChunk 幂等');
    ok(eng.getBlockLight(8, 50, 8) === 0, '空 light 数组读取 0');

    // 未生成区块
    var raw2 = new VC.Chunk(5, 5);
    w.chunks.set(raw2.key, raw2); // generated = false
    ok(eng.getBlockLight(5 * CS + 1, 50, 5 * CS + 1) === 0, '未生成区块返回 0');

    ok(eng.getBlockLight(8, -1, 8) === 0 && eng.getBlockLight(8, CH, 8) === 0,
      'Y 越界返回 0');
    ok(eng.getBlockLight(999, 50, 999) === 0, '不存在的区块返回 0');
    ok(eng.getBlockLight(-1, 50, 8) === 0, '负坐标未生成区块返回 0');
    ok(eng.takeDirty().size === 0, '初始 dirty 为空');
    ok(eng.addQueue.length === 0 && eng.removeQueue.length === 0, '初始队列为空');
  }

  // =============================================================
  section('中心火把光照');
  {
    var w = new VC.World(2002);
    airChunk(w, 0, 0);
    var eng = makeEngine(w);
    eng.addSource(8, 50, 8, 14);

    ok(eng.getBlockLight(8, 50, 8) === 14, '火把格光照 14');
    ok(eng.getBlockLight(9, 50, 8) === 13, '+X 邻格光照 13');
    ok(eng.getBlockLight(7, 50, 8) === 13, '-X 邻格光照 13');
    ok(eng.getBlockLight(8, 51, 8) === 13, '+Y 邻格光照 13');
    ok(eng.getBlockLight(8, 49, 8) === 13, '-Y 邻格光照 13');
    ok(eng.getBlockLight(8, 50, 9) === 13, '+Z 邻格光照 13');
    ok(eng.getBlockLight(13, 50, 8) === 9, '距离 5 (X 方向) 光照 9');
    ok(eng.getBlockLight(8, 45, 8) === 9, '距离 5 (Y 方向) 光照 9');
    ok(eng.getBlockLight(3, 50, 8) === 9, '距离 5 (负 X 方向) 光照 9');
    ok(eng.getBlockLight(8, 37, 8) === 1, '距离 13 光照 1');
    ok(eng.getBlockLight(8, 36, 8) === 0, '距离 14 光照 0');
    ok(eng.getBlockLight(8, 35, 8) === 0, '距离 15 光照 0');
    ok(eng.getBlockLight(-1, 50, 8) === 0, '未加载邻块方向不传播');
  }

  // =============================================================
  section('跨区块传播与移除');
  {
    var w = new VC.World(2003);
    airChunk(w, 0, 0);
    airChunk(w, 1, 0);
    var eng = makeEngine(w);
    eng.addSource(15, 50, 8, 14);

    ok(eng.getBlockLight(15, 50, 8) === 14, '火把(区块边界)自身 14');
    ok(eng.getBlockLight(14, 50, 8) === 13, '本区块内邻格 13');
    ok(eng.getBlockLight(16, 50, 8) === 13, '相邻区块世界坐标 (16,y,8) 为 13');
    ok(eng.getBlockLight(17, 50, 8) === 12, '相邻区块深入一格 12');
    var b = w.getChunk(1, 0);
    ok(b.light && b.light.length === VOL, '相邻区块存在 light 数组');
    ok(b.light[0 + 8 * CS + 50 * CS * CS] === 13,
      '相邻区块本地坐标 (0,y,8) 光照 13');

    eng.removeSource(15, 50, 8);
    ok(eng.getBlockLight(15, 50, 8) === 0, '移除后火把格 0');
    ok(eng.getBlockLight(14, 50, 8) === 0, '移除后本区块 0');
    ok(eng.getBlockLight(16, 50, 8) === 0, '移除后相邻区块 0');
    ok(b.light[0 + 8 * CS + 50 * CS * CS] === 0, '移除后相邻区块本地坐标 0');
    ok(eng.getBlockLight(17, 50, 8) === 0, '移除后相邻区块深入格 0');
    ok(maxLightIn(w, eng, [[0, 0], [1, 0]]) === 0, '移除后两个区块全归零');
  }

  // =============================================================
  section('遮挡与打通');
  {
    var w = new VC.World(2004);
    var ch = airChunk(w, 0, 0);
    var eng = makeEngine(w);

    // 整面石头墙 x=10 (z 全宽, y 全高), 光照无法绕行
    var y, z;
    for (y = 0; y < CH; y++) {
      for (z = 0; z < CS; z++) ch.blocks[10 + z * CS + y * CS * CS] = STONE;
    }
    eng.addSource(8, 50, 8, 14);

    ok(eng.getBlockLight(9, 50, 8) === 13, '墙前邻格仍 13');
    ok(eng.getBlockLight(10, 50, 8) === 0, '石头墙自身光照 0');
    ok(eng.getBlockLight(11, 50, 8) === 0, '墙后一格光照 0');
    ok(eng.getBlockLight(12, 50, 8) === 0, '墙后两格光照 0');

    // 挖穿墙上的一格: 先改世界, 再通知引擎
    w.setBlock(10, 50, 8, AIR);
    notifyEngine(w, eng, 10, 50, 8, STONE, AIR);
    ok(eng.getBlockLight(10, 50, 8) === 12, '打通后新空格光照 12');
    ok(eng.getBlockLight(11, 50, 8) === 11, '打通后墙后一格光照 11');
    ok(eng.getBlockLight(12, 50, 8) === 10, '打通后墙后两格光照 10');

    // 玻璃可透光
    var w2 = new VC.World(2005);
    airChunk(w2, 0, 0);
    var eng2 = makeEngine(w2);
    place(w2, eng2, 8, 50, 8, TORCH);
    place(w2, eng2, 9, 50, 8, GLASS);
    ok(eng2.getBlockLight(9, 50, 8) === 13, '玻璃格自身可被照亮');
    ok(eng2.getBlockLight(10, 50, 8) === 12, '玻璃可透光');
  }

  // =============================================================
  section('移除光源');
  {
    // 单光源: 移除后全区域归零
    var w = new VC.World(2006);
    airChunk(w, 0, 0);
    var eng = makeEngine(w);
    eng.addSource(8, 50, 8, 14);
    ok(eng.getBlockLight(9, 50, 8) === 13, '移除前邻格 13');
    eng.removeSource(8, 50, 8);
    ok(eng.getBlockLight(8, 50, 8) === 0, '移除后中心 0');
    ok(eng.getBlockLight(9, 50, 8) === 0, '移除后邻格 0');
    ok(eng.getBlockLight(13, 50, 8) === 0, '移除后距离 5 处 0');
    ok(maxLightIn(w, eng, [[0, 0]]) === 0, '移除后区块全归零');

    // 两个火把: 移除一个, 另一个光照保留
    var w2 = new VC.World(2007);
    airChunk(w2, 0, 0);
    var eng2 = makeEngine(w2);
    eng2.addSource(4, 50, 4, 14);
    eng2.addSource(12, 50, 4, 14);
    ok(eng2.getBlockLight(4, 50, 4) === 14 && eng2.getBlockLight(12, 50, 4) === 14,
      '两个火把各自光照 14');
    eng2.removeSource(4, 50, 4);
    ok(eng2.getBlockLight(12, 50, 4) === 14, '另一个火把光照保留 14');
    ok(eng2.getBlockLight(12, 50, 6) === 12, '另一个火把周围光照正常 12');
    ok(eng2.getBlockLight(8, 50, 4) === 10, '两火把中间格由剩余火把提供 10');
    ok(eng2.getBlockLight(4, 50, 4) === 6, '被移除火把格由另一光源提供 6');
    ok(eng2.getBlockLight(0, 50, 4) === 2, '远处仍保留另一光源的光 2');
    eng2.removeSource(12, 50, 4);
    ok(maxLightIn(w2, eng2, [[0, 0]]) === 0, '全部移除后区块归零');
  }

  // =============================================================
  section('updateBlock 方块变化');
  {
    // 放火把 -> 砌墙挡光 -> 挖开入光 -> 重新堵住 -> 火把换石头
    var w = new VC.World(2008);
    airChunk(w, 0, 0);
    var eng = makeEngine(w);

    place(w, eng, 8, 50, 8, TORCH);
    ok(w.getBlock(8, 50, 8) === TORCH, 'updateBlock 放置火把成功');
    ok(eng.getBlockLight(8, 50, 8) === 14, '放置火把后自身 14');
    ok(eng.getBlockLight(9, 50, 8) === 13, '放置火把后邻格 13');

    var y, z;
    for (y = 0; y < CH; y++) {
      for (z = 0; z < CS; z++) place(w, eng, 10, y, z, STONE);
    }
    ok(eng.getBlockLight(10, 50, 8) === 0, '石头格自身无光照');
    ok(eng.getBlockLight(11, 50, 8) === 0, '放置石头墙挡住火把光');

    place(w, eng, 10, 50, 8, AIR);
    ok(eng.getBlockLight(10, 50, 8) === 12, '挖开墙后该格 12');
    ok(eng.getBlockLight(11, 50, 8) === 11, '挖开墙后光流入 11');

    place(w, eng, 10, 50, 8, STONE);
    ok(eng.getBlockLight(11, 50, 8) === 0, '重新放置石头后再次遮挡');

    place(w, eng, 8, 50, 8, STONE);
    ok(eng.getBlockLight(8, 50, 8) === 0, '火把替换为石头后自身无光');
    ok(eng.getBlockLight(9, 50, 8) === 0, '火把替换为石头后邻格无光');
    ok(maxLightIn(w, eng, [[0, 0]]) === 0, '火把被替换后区块归零');

    // 萤石: 放置 15 级光, 移除清光
    var w2 = new VC.World(2009);
    airChunk(w2, 0, 0);
    var eng2 = makeEngine(w2);
    place(w2, eng2, 8, 50, 8, GLOWSTONE);
    ok(w2.getBlock(8, 50, 8) === GLOWSTONE, 'updateBlock 放置萤石成功');
    ok(eng2.getBlockLight(8, 50, 8) === 15, '萤石格光照 15');
    ok(eng2.getBlockLight(9, 50, 8) === 14, '萤石邻格 14');
    ok(eng2.getBlockLight(13, 50, 8) === 10, '萤石距离 5 格 10');
    place(w2, eng2, 8, 50, 8, AIR);
    ok(eng2.getBlockLight(8, 50, 8) === 0, '移除萤石后自身 0');
    ok(eng2.getBlockLight(9, 50, 8) === 0, '移除萤石后邻格 0');
    ok(maxLightIn(w2, eng2, [[0, 0]]) === 0, '移除萤石后区块归零');

    // 光源互相替换: 火把 -> 萤石 -> 空气
    var w3 = new VC.World(2010);
    airChunk(w3, 0, 0);
    var eng3 = makeEngine(w3);
    place(w3, eng3, 8, 50, 8, TORCH);
    ok(eng3.getBlockLight(8, 50, 8) === 14, '火把 14');
    place(w3, eng3, 8, 50, 8, GLOWSTONE);
    ok(eng3.getBlockLight(8, 50, 8) === 15, '火把替换为萤石后 15');
    ok(eng3.getBlockLight(9, 50, 8) === 14, '替换后邻格 14');
    place(w3, eng3, 8, 50, 8, AIR);
    ok(eng3.getBlockLight(8, 50, 8) === 0 && eng3.getBlockLight(9, 50, 8) === 0,
      '萤石替换为空气后清光');
    ok(maxLightIn(w3, eng3, [[0, 0]]) === 0, '替换链结束后区块归零');
  }

  // =============================================================
  section('onChunkGenerated 区块生成播种');
  {
    var w = new VC.World(2011);
    var a = airChunk(w, 0, 0);
    var eng = makeEngine(w);

    // A 内贴边放火把 (世界 x=15)
    place(w, eng, 15, 50, 8, TORCH);
    ok(eng.getBlockLight(15, 50, 8) === 14, 'A 内火把自身 14');
    ok(eng.getBlockLight(14, 50, 8) === 13, 'A 内传播正常 13');
    ok(eng.getBlockLight(16, 50, 8) === 0, 'B 生成前不跨区块传播');

    // 手工构造“已生成但引擎尚未播种”的相邻区块 B (模拟 onChunkGenerated 之前)
    var b = new VC.Chunk(1, 0);
    b.blocks.fill(AIR);
    b.generated = true;
    w.chunks.set(b.key, b);
    ok(!b.light, 'B 生成后尚未由引擎播种时无 light 数组');
    ok(eng.getBlockLight(16, 50, 8) === 0, '未播种的 B 光照为 0');

    eng.onChunkGenerated(b);
    ok(b.light && b.light.length === VOL, 'onChunkGenerated 创建 light 数组');
    ok(eng.getBlockLight(16, 50, 8) === 13, 'A 的光流入新生成的 B');
    ok(b.light[0 + 8 * CS + 50 * CS * CS] === 13, 'B 本地坐标 (0,y,8) 为 13');
    ok(eng.getBlockLight(17, 50, 8) === 12, 'B 内深入一格 12');
    ok(eng.getBlockLight(16, 51, 8) === 12, 'B 内竖向邻格 12');

    // B 内直接写入火把方块, 由 onChunkGenerated 扫描播种 (B 本地 x=2, z=15)
    b.blocks[2 + 15 * CS + 50 * CS * CS] = TORCH;
    eng.onChunkGenerated(b);
    ok(eng.getBlockLight(18, 50, 15) === 14, 'onChunkGenerated 扫描到 B 内火把');
    ok(eng.getBlockLight(16, 50, 15) === 12, 'B 内火把照亮本区块边界内侧 12');
    ok(eng.getBlockLight(15, 50, 15) === 11, 'B 内光源流向 A 边界 11');
    ok(eng.getBlockLight(14, 50, 15) === 10, 'B 内光源继续深入 A 为 10');
    eng.onChunkGenerated(b);
    ok(eng.getBlockLight(15, 50, 15) === 11, '重复 onChunkGenerated 结果稳定');
    ok(eng.getBlockLight(15, 50, 8) === 14, 'A 边界火把仍为 14');

    // A 内火把经 B 再传播: B 已播种, 后续 A 侧变化不破坏 B
    ok(a.light[15 + 8 * CS + 50 * CS * CS] === 14, 'A 区块内火把格 light 数组为 14');
  }

  // =============================================================
  section('takeDirty');
  {
    var w = new VC.World(2012);
    airChunk(w, 0, 0);
    airChunk(w, 1, 0);
    airChunk(w, 0, 1);
    var eng = makeEngine(w);
    ok(eng.takeDirty().size === 0, '初始 dirty 为空');

    // X 边界: 两个区块都脏
    eng.addSource(15, 50, 8, 14);
    var d1 = eng.takeDirty();
    ok(d1 && typeof d1.has === 'function' && typeof d1.size === 'number',
      'takeDirty 返回 Set');
    ok(d1.has(w.key(0, 0)), 'X 边界变化包含光源所在区块');
    ok(d1.has(w.key(1, 0)), 'X 边界变化包含相邻区块');
    ok(eng.takeDirty().size === 0, 'takeDirty 后已清空');

    // Z 边界: 两个区块都脏
    eng.addSource(8, 50, 15, 14);
    var d2 = eng.takeDirty();
    ok(d2.has(w.key(0, 0)) && d2.has(w.key(0, 1)), 'Z 边界变化包含相邻区块');

    // 未触及区块边界的内部变化只标记自身
    var w2 = new VC.World(2013);
    airChunk(w2, 0, 0);
    var eng2 = makeEngine(w2);
    eng2.addSource(8, 50, 8, 3); // 半径 3, 不触及区块边界
    var d3 = eng2.takeDirty();
    ok(d3.size === 1 && d3.has(w2.key(0, 0)), '未触及边界的内部变化只标记自身区块');

    // clear 清空队列与 dirty
    eng2.addSource(2, 50, 2, 14);
    eng2.clear();
    ok(eng2.takeDirty().size === 0, 'clear 清空 dirty');
    ok(eng2.addQueue.length === 0 && eng2.removeQueue.length === 0, 'clear 清空队列');
  }

  // =============================================================
  section('光照范围与不透明格');
  {
    var w = new VC.World(2014);
    airChunk(w, 0, 0);
    airChunk(w, 1, 0);
    var eng = makeEngine(w);

    eng.addSource(4, 50, 4, 14);              // 火把 (空气格光源)
    place(w, eng, 12, 50, 4, GLOWSTONE);      // 萤石
    var y, z;
    for (y = 40; y <= 60; y++) {              // 火把与萤石之间的石墙
      for (z = 0; z < CS; z++) place(w, eng, 8, y, z, STONE);
    }

    var badRange = 0, opaqueLit = 0, minL = 99, maxL = -1;
    var seen15 = false, seen14 = false;
    var coords = [[0, 0], [1, 0]];
    for (var c = 0; c < coords.length; c++) {
      var cx = coords[c][0], cz = coords[c][1];
      var ch = w.getChunk(cx, cz);
      for (y = 0; y < CH; y++) {
        for (z = 0; z < CS; z++) {
          for (var x = 0; x < CS; x++) {
            var wx = cx * CS + x, wz = cz * CS + z;
            var l = eng.getBlockLight(wx, y, wz);
            var id = ch.blocks[x + z * CS + y * CS * CS];
            if (!(l >= 0 && l <= 15)) badRange++;
            if (l > maxL) maxL = l;
            if (l < minL) minL = l;
            if (l === 15) seen15 = true;
            if (l === 14) seen14 = true;
            // 不透明格自身光照必须为 0, 光源格除外 (萤石/火把)
            if (B.isOpaque(id) && l !== 0 && id !== GLOWSTONE && id !== TORCH) opaqueLit++;
          }
        }
      }
    }
    ok(badRange === 0, '所有格子光照都在 0..15');
    ok(minL >= 0 && maxL <= 15, '最小/最大光照在 0..15 (' + minL + '..' + maxL + ')');
    ok(maxL === 15, '场景中存在 15 级光源 (萤石)');
    ok(seen15 && seen14, '场景中同时存在 15 / 14 级光照');
    ok(opaqueLit === 0, '不透明方块格光照为 0 (光源格除外)');
    ok(w.getBlock(8, 50, 4) === STONE && eng.getBlockLight(8, 50, 4) === 0,
      '石头墙格光照为 0');
    ok(eng.getBlockLight(4, 50, 4) === 14, '火把光源格自身 14');
    ok(eng.getBlockLight(12, 50, 4) === 15, '萤石光源格自身 15');
    ok(eng.getBlockLight(11, 50, 4) === 14, '萤石邻格 14');
    ok(eng.getBlockLight(7, 50, 4) === 11, '火把通往墙前邻格 11');
  }

  // =============================================================
  return { passed: passed, failed: failed, failures: failures };
}

module.exports = { run: run, loadVC: loadVC };

// 直接执行: node voxelcraft/test/light.test.js
if (require.main === module) {
  var res = run();
  console.log('\n----------------------------------------');
  console.log('通过: ' + res.passed + ', 失败: ' + res.failed);
  if (res.failed) {
    console.log('失败用例:');
    res.failures.forEach(function (f) { console.log(' - ' + f); });
    process.exit(1);
  }
  console.log('全部光照引擎测试通过 ✅');
}
