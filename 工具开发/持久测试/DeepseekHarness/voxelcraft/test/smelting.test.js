/* VoxelCraft - 熔炉冶炼逻辑测试
 * 独立运行: node voxelcraft/test/smelting.test.js
 * 由 run.js 复用上下文调用: require('./smelting.test.js').run(VC)
 *
 * 覆盖: 配方/燃料表与兜底 ID、燃料识别、空状态、点燃与 3 秒冶炼、
 *       单个煤炭连续冶炼、输出槽合并/满槽、输入移除后进度暂停、
 *       燃料耗尽熄灭、容错、JSON 序列化往返、全部配方产物
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.resolve(__dirname, '..');

// 独立加载: util.js / blocks.js / items.js / smelting.js（与 run.js 相同的 vm 方式）
function loadVC() {
  var ctx = vm.createContext({ console: console });
  ['util.js', 'blocks.js', 'items.js', 'smelting.js'].forEach(function (file) {
    var code = fs.readFileSync(path.join(ROOT, 'js', file), 'utf8');
    vm.runInContext(code, ctx, { filename: file });
  });
  return ctx.VC;
}

// 只加载 smelting.js：验证主工程尚未定义这些 ID 时全部使用数值兜底
function loadSmeltingOnly() {
  var ctx = vm.createContext({ console: console });
  var code = fs.readFileSync(path.join(ROOT, 'js', 'smelting.js'), 'utf8');
  vm.runInContext(code, ctx, { filename: 'smelting.js' });
  return ctx.VC;
}

function run(existingVC) {
  // 复用主测试上下文（其中应已加载 smelting.js）；否则独立加载
  var VC = (existingVC && existingVC.Smelting && existingVC.Blocks && existingVC.Items)
    ? existingVC : loadVC();
  var B = VC.Blocks;
  var Items = VC.Items;
  var Sm = VC.Smelting;

  // 与 smelting.js 相同的 ID 解析规则：运行时优先，缺失时用兜底数值
  function bid(name, fallback) {
    var v = B.ID[name];
    return (typeof v === 'number' && v > 0) ? v : fallback;
  }
  function iid(name, fallback) {
    var v = Items.ID[name];
    return (typeof v === 'number' && v > 0) ? v : fallback;
  }

  var SAND = bid('SAND', 5);
  var STONE = bid('STONE', 3);
  var COBBLESTONE = bid('COBBLESTONE', 4);
  var GLASS = bid('GLASS', 11);
  var LOG = bid('LOG', 8);
  var PLANKS = bid('PLANKS', 10);
  var RAW_PORKCHOP = iid('RAW_PORKCHOP', 123);
  var COOKED_PORKCHOP = iid('COOKED_PORKCHOP', 127);
  var MUTTON = iid('MUTTON', 137);
  var COOKED_MUTTON = iid('COOKED_MUTTON', 138);
  var BEEF = iid('BEEF', 139);
  var COOKED_BEEF = iid('COOKED_BEEF', 140);
  var RAW_IRON = iid('RAW_IRON', 125);
  var RAW_GOLD = iid('RAW_GOLD', 126);
  var IRON_INGOT = iid('IRON_INGOT', 103);
  var GOLD_INGOT = iid('GOLD_INGOT', 104);
  var COAL = iid('COAL', 102);
  var CHARCOAL = iid('CHARCOAL', 128);
  var STICK = iid('STICK', 100);
  var APPLE = iid('APPLE', 101);

  var passed = 0, failed = 0, failures = [];
  function ok(cond, name) {
    if (cond) { passed++; }
    else { failed++; failures.push(name); console.error('  FAIL: ' + name); }
  }
  function section(name) { console.log('\n== ' + name + ' =='); }
  function approx(a, b, eps) { return Math.abs(a - b) <= (eps == null ? 1e-9 : eps); }
  function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  // ---------------- 测试辅助 ----------------
  function stack(id, count) { return { id: id, count: count == null ? 1 : count }; }

  // 小步推进 seconds 秒（模拟游戏帧），汇总本段事件
  function advance(state, seconds, dt) {
    dt = (dt > 0) ? dt : 0.05;
    var left = seconds;
    var ev = { smelted: null, litStarted: false, litStopped: false, smeltCount: 0 };
    while (left > 1e-9) {
      var step = left > dt ? dt : left;
      left -= step;
      var r = Sm.tick(state, step);
      if (r.smelted) { ev.smelted = r.smelted; ev.smeltCount++; }
      if (r.litStarted) ev.litStarted = true;
      if (r.litStopped) ev.litStopped = true;
    }
    return ev;
  }

  // =============================================================
  section('配方与燃料表');
  {
    ok(Sm && typeof Sm.tick === 'function', 'VC.Smelting 已导出');
    ok(Sm.SMELT_TIME === 3, '每冶炼一个物品耗时 3 秒');

    // 运行时 ID 优先（blocks.js / items.js 中已有的 ID）
    ok(eq(Sm.RECIPES[SAND], { id: GLASS, count: 1 }), 'SAND -> GLASS x1');
    ok(eq(Sm.RECIPES[COBBLESTONE], { id: STONE, count: 1 }), 'COBBLESTONE -> STONE x1');
    ok(eq(Sm.RECIPES[LOG], { id: CHARCOAL, count: 1 }), 'LOG -> CHARCOAL x1');
    ok(eq(Sm.RECIPES[RAW_IRON], { id: IRON_INGOT, count: 1 }), 'RAW_IRON -> IRON_INGOT x1');
    ok(eq(Sm.RECIPES[RAW_GOLD], { id: GOLD_INGOT, count: 1 }), 'RAW_GOLD -> GOLD_INGOT x1');
    ok(eq(Sm.RECIPES[RAW_PORKCHOP], { id: COOKED_PORKCHOP, count: 1 }),
      'RAW_PORKCHOP -> COOKED_PORKCHOP x1');
    ok(Object.keys(Sm.RECIPES).length === 10, '冶炼配方共 10 条');
    ok(Object.keys(Sm.FUEL).length === 5, '燃料表共 5 条');

    // 兜底 ID：在只加载 smelting.js 的 VM 中验证（主工程尚未新增这些 ID 时）
    var F = loadSmeltingOnly().Smelting;
    ok(F && F.RECIPES[125] && F.RECIPES[125].id === 103 && F.RECIPES[125].count === 1,
      '兜底: RAW_IRON(125) -> IRON_INGOT(103)');
    ok(F.RECIPES[126] && F.RECIPES[126].id === 104, '兜底: RAW_GOLD(126) -> GOLD_INGOT(104)');
    ok(F.RECIPES[123] && F.RECIPES[123].id === 127, '兜底: RAW_PORKCHOP(123) -> COOKED_PORKCHOP(127)');
    ok(F.RECIPES[5] && F.RECIPES[5].id === 11, '兜底: SAND(5) -> GLASS(11)');
    ok(F.RECIPES[4] && F.RECIPES[4].id === 3, '兜底: COBBLESTONE(4) -> STONE(3)');
    ok(F.RECIPES[8] && F.RECIPES[8].id === 128, '兜底: LOG(8) -> CHARCOAL(128)');
    ok(F.FUEL[102] === 24 && F.FUEL[128] === 24 && F.FUEL[10] === 6 &&
      F.FUEL[8] === 6 && F.FUEL[100] === 2, '兜底燃料表 5 项燃烧时间正确');
    ok(F.IDS.FURNACE === 25 && F.IDS.FURNACE_LIT === 26, '兜底熔炉方块 ID 25 / 26');

    // outputFor: 非配方一律 null，返回独立拷贝
    ok(Sm.outputFor(COAL) === null, 'outputFor(煤炭) 为 null（燃料不是配方输入）');
    ok(Sm.outputFor(IRON_INGOT) === null, 'outputFor(铁锭) 为 null');
    ok(Sm.outputFor(-1) === null, 'outputFor(-1) 为 null');
    ok(Sm.outputFor(9999) === null, 'outputFor(未知 id) 为 null');
    ok(Sm.outputFor(null) === null && Sm.outputFor(undefined) === null, 'outputFor(null/undefined) 为 null');
    ok(Sm.outputFor('abc') === null, 'outputFor(非数字) 为 null');
    var r1 = Sm.outputFor(RAW_IRON);
    ok(eq(r1, { id: IRON_INGOT, count: 1 }), 'outputFor 返回 { id, count }');
    r1.count = 99;
    ok(Sm.outputFor(RAW_IRON).count === 1, 'outputFor 返回独立拷贝，不污染配方表');
  }

  // =============================================================
  section('燃料识别');
  {
    ok(Sm.isFuel(COAL) && Sm.isFuel(CHARCOAL), '煤炭 / 木炭是燃料');
    ok(Sm.isFuel(PLANKS) && Sm.isFuel(LOG) && Sm.isFuel(STICK), '木板 / 原木 / 木棍是燃料');
    ok(Sm.fuelTime(COAL) === 24 && Sm.fuelTime(CHARCOAL) === 24, '煤炭 / 木炭燃烧 24 秒');
    ok(Sm.fuelTime(PLANKS) === 6 && Sm.fuelTime(LOG) === 6, '木板 / 原木燃烧 6 秒');
    ok(Sm.fuelTime(STICK) === 2, '木棍燃烧 2 秒');
    ok(Sm.isFuel(IRON_INGOT) === false && Sm.fuelTime(IRON_INGOT) === 0, '铁锭不是燃料');
    ok(Sm.isFuel(APPLE) === false && Sm.fuelTime(APPLE) === 0, '苹果不是燃料');
    ok(Sm.isFuel(SAND) === false && Sm.fuelTime(SAND) === 0, '沙子不是燃料');
    ok(Sm.isFuel(9999) === false && Sm.fuelTime(9999) === 0, '未知 id 不是燃料');
    ok(Sm.isFuel(null) === false && Sm.fuelTime(null) === 0, 'null 不是燃料');
    ok(Sm.isFuel(undefined) === false && Sm.fuelTime(undefined) === 0, 'undefined 不是燃料');
    ok(Sm.isFuel(0) === false && Sm.isFuel(-1) === false, '0 / 负数不是燃料');
    ok(Sm.fuelTime(NaN) === 0, 'NaN 燃烧时间为 0');
    ok(Sm.fuelTime(String(COAL)) === 24, '数字字符串 id 容错');
  }

  // =============================================================
  section('状态与 canSmelt');
  {
    var s = Sm.createState();
    ok(s && s.input === null && s.fuel === null && s.output === null, 'createState 槽位均为 null');
    ok(s.burn === 0 && s.burnMax === 0 && s.cook === 0 && s.lit === false, 'createState 计数字段为 0');
    ok(Object.keys(s).length === 7, 'createState 共 7 个字段');
    s.burn = 5;
    ok(Sm.createState().burn === 0, 'createState 每次返回独立新对象');

    ok(Sm.canSmelt(s) === false, '空状态不能冶炼');
    ok(Sm.canSmelt(null) === false && Sm.canSmelt(undefined) === false, 'canSmelt(null/undefined) 返回 false');
    ok(Sm.canSmelt(0) === false, 'canSmelt(非对象) 返回 false');

    // 有输入 + 配方即可冶炼（燃料由 tick 处理）
    var s3 = Sm.createState();
    s3.input = stack(RAW_IRON, 1);
    ok(Sm.canSmelt(s3) === true, '有输入+配方时 canSmelt 为 true（与燃料无关）');
    s3.input = stack(IRON_INGOT, 1);
    ok(Sm.canSmelt(s3) === false, '无配方的输入不能冶炼');
    s3.input = stack(9999, 1);
    ok(Sm.canSmelt(s3) === false, '非法输入 id 不能冶炼');
    s3.input = stack(RAW_IRON, 0);
    ok(Sm.canSmelt(s3) === false, '数量 0 的输入视为空槽');
    s3.input = stack(RAW_IRON, 1);
    s3.output = stack(IRON_INGOT, 64);
    ok(Sm.canSmelt(s3) === false, '输出槽满 64 时 canSmelt 为 false');
    s3.output = stack(IRON_INGOT, 63);
    ok(Sm.canSmelt(s3) === true, '输出 63 个仍可再放入 1 个');
    s3.output = stack(STONE, 1);
    ok(Sm.canSmelt(s3) === false, '输出槽被其它物品占用时不能冶炼');
  }

  // =============================================================
  section('点燃与冶炼');
  {
    var s = Sm.createState();
    s.input = stack(RAW_IRON, 3);
    s.fuel = stack(COAL, 2);

    // dt=0: 只点燃燃料，不推进进度
    var r0 = Sm.tick(s, 0);
    ok(r0.litStarted === true && s.lit === true, 'tick(0) 点燃燃料并触发 litStarted');
    ok(r0.smelted === null && s.cook === 0, 'tick(0) 不产生进度 / 产物');
    ok(s.burn > 0 && s.burn === 24 && s.burnMax === 24, '煤炭燃烧时间 24 秒');
    ok(s.fuel && s.fuel.count === 1, '消耗 1 个煤炭（2 -> 1）');

    // 累计 3 秒前不产出
    var ev = advance(s, 2.9);
    ok(ev.smelted === null, '2.9 秒时尚未产出');
    ok(s.cook > 2.8 && s.cook < 3, '2.9 秒时进度约 2.9 (' + s.cook.toFixed(3) + ')');
    ok(s.output === null, '尚未有产物');

    // 累计到 3 秒产出 1 个铁锭
    ev = advance(s, 0.1);
    ok(ev.smelted && ev.smelted.id === IRON_INGOT && ev.smelted.count === 1,
      '累计 3 秒产出铁锭 x1');
    ok(s.cook === 0, '冶炼后 cook 归零');
    ok(s.input && s.input.count === 2, '输入数量减少（3 -> 2）');
    ok(s.output && s.output.id === IRON_INGOT && s.output.count === 1, '产物进入输出槽');
    ok(s.lit === true && s.burn > 0 && s.burn < 24, '仍在燃烧并消耗燃烧时间');

    // 只放 1 个煤炭: 点燃后燃料槽清空
    var s2 = Sm.createState();
    s2.input = stack(RAW_IRON, 1);
    s2.fuel = stack(COAL, 1);
    Sm.tick(s2, 0);
    ok(s2.fuel === null, '燃料数量归零后槽位自动置 null');

    // 空燃料时不会点燃
    var s4 = Sm.createState();
    s4.input = stack(RAW_IRON, 1);
    var r4 = advance(s4, 1);
    ok(r4.litStarted === false && s4.burn === 0 && s4.lit === false, '无燃料不会点燃');
  }

  // =============================================================
  section('一个煤炭连续冶炼');
  {
    var s = Sm.createState();
    s.input = stack(RAW_IRON, 8);
    s.fuel = stack(COAL, 1);

    var ev = advance(s, 6.5);
    ok(ev.litStarted === true, '首帧点燃煤炭');
    ok(ev.smeltCount >= 2, '6.5 秒内至少冶炼 2 个 (实际 ' + ev.smeltCount + ')');
    ok(s.output && s.output.id === IRON_INGOT && s.output.count >= 2, '产物在输出槽累计');
    ok(s.burn > 0 && s.lit === true, '产出 2 个后仍有剩余燃烧时间 (' + s.burn.toFixed(2) + 's)');
    ok(s.fuel === null, '一个煤炭用完即清空燃料槽');
    ok(s.input.count === 8 - ev.smeltCount, '输入数量与产物数量同步');

    // 继续烧到燃料耗尽
    var ev2 = advance(s, 30);
    ok(ev2.litStopped === true, '燃料烧尽触发 litStopped');
    ok(s.lit === false && s.burn === 0, '燃料耗尽后熄灭');
    ok(s.output.count >= 6, '一个煤炭可连续冶炼多个物品 (实际 ' + s.output.count + ' 个)');
    ok((s.input ? s.input.count : 0) + s.output.count === 8, '输入+产物总数守恒');
    var total = s.output.count;
    var ev3 = advance(s, 5);
    ok(ev3.smelted === null && s.output.count === total && s.lit === false, '熄灭后不再冶炼');
  }

  // =============================================================
  section('输出槽容量与合并');
  {
    // 同 id 产物合并
    var s = Sm.createState();
    s.input = stack(RAW_IRON, 2);
    s.fuel = stack(COAL, 1);
    s.output = stack(IRON_INGOT, 5);
    var ev = advance(s, 3.05);
    ok(ev.smeltCount === 1, '输出已有同 id 产物时正常冶炼');
    ok(s.output && s.output.id === IRON_INGOT && s.output.count === 6, '同 id 产物合并计数 (5 -> 6)');
    ok(s.input && s.input.count === 1, '输入减少 1 个');

    // 输入用尽后槽位置 null
    var last = Sm.createState();
    last.input = stack(SAND, 1);
    last.fuel = stack(PLANKS, 1);
    advance(last, 3.05);
    ok(last.input === null, '输入数量归零后槽位置 null');
    ok(last.output && last.output.id === GLASS && last.output.count === 1, '沙子烧成玻璃');

    // 输出槽满 64: canSmelt=false，不消耗输入/燃料，也不点燃
    var f = Sm.createState();
    f.input = stack(RAW_IRON, 2);
    f.fuel = stack(COAL, 1);
    f.output = stack(IRON_INGOT, 64);
    ok(Sm.canSmelt(f) === false, '输出满时 canSmelt=false');
    var rf = advance(f, 1);
    ok(f.input.count === 2 && f.fuel.count === 1, '输出满时不消耗输入与燃料');
    ok(f.burn === 0 && f.lit === false && rf.litStarted === false, '输出满时不点燃');
    ok(rf.smelted === null && f.cook === 0, '输出满时无进度、无产物');

    // 移走产物后继续冶炼
    f.output = null;
    var rf2 = advance(f, 3.05);
    ok(rf2.smeltCount === 1 && f.output && f.output.count === 1, '移走产物后可继续冶炼');
    ok(f.input.count === 1, '移走产物后输入正常消耗');

    // 输出槽被其它物品占用: 不能冶炼
    var d = Sm.createState();
    d.input = stack(RAW_IRON, 1);
    d.fuel = stack(COAL, 1);
    d.output = stack(STONE, 1);
    ok(Sm.canSmelt(d) === false, '输出被其它物品占用时不能冶炼');
    var rd = advance(d, 1);
    ok(rd.litStarted === false && d.fuel.count === 1 && d.burn === 0, '输出被占用时不点火不耗燃料');
  }

  // =============================================================
  section('输入移除后进度暂停');
  {
    var s = Sm.createState();
    s.input = stack(RAW_IRON, 1);
    s.fuel = stack(COAL, 1);

    advance(s, 1.5);
    var cook = s.cook, burn = s.burn;
    ok(approx(cook, 1.5, 0.02), '1.5 秒后进度约 1.5 (' + cook.toFixed(3) + ')');
    ok(burn > 0 && burn < 24, '燃料正在燃烧');

    s.input = null;
    advance(s, 1.0);
    ok(approx(s.cook, cook, 1e-9), '移除输入后 cook 保留且不增长');
    ok(s.burn < burn && s.burn > 0, '移除输入后燃料继续燃烧 (' + s.burn.toFixed(2) + 's)');
    var ev = advance(s, 0.4);
    ok(ev.smelted === null && s.output === null, '无输入不会产出');

    // 重新放回输入: 从保留的进度继续
    s.input = stack(RAW_IRON, 1);
    var ev2 = advance(s, 2.0);
    ok(ev2.smelted && ev2.smelted.id === IRON_INGOT, '重新放入输入后继续并完成冶炼');
    ok(s.output && s.output.count === 1 && s.input === null, '恢复后计数正确');

    // 配方失效（换成无配方物品）也会暂停进度
    var s2 = Sm.createState();
    s2.input = stack(RAW_IRON, 1);
    s2.fuel = stack(COAL, 1);
    advance(s2, 1.0);
    var cook2 = s2.cook;
    s2.input = stack(IRON_INGOT, 1);
    advance(s2, 2.0);
    ok(approx(s2.cook, cook2, 1e-9), '配方失效时进度保留不增长');
    ok(s2.output === null, '配方失效时不产出');
  }

  // =============================================================
  section('燃料耗尽与熄灭');
  {
    // 木棍只有 2 秒，不足以完成 3 秒冶炼
    var s = Sm.createState();
    s.input = stack(RAW_IRON, 8);
    s.fuel = stack(STICK, 1);

    var ev = advance(s, 1);
    ok(ev.litStarted === true && s.lit === true, '木棍点燃');
    ok(s.burn > 0 && s.burn < 2, '木棍燃烧时间 2 秒');

    // 推进到烧尽
    var stopped = false, guard = 0;
    while (s.burn > 0 && guard++ < 1000) {
      var r = Sm.tick(s, 0.05);
      if (r.litStopped) stopped = true;
    }
    ok(stopped, '燃烧时间归零时触发 litStopped');
    ok(s.lit === false && s.burn === 0, '熄灭后 lit=false、burn=0');
    ok(s.output === null, '燃料不足 3 秒不产出');
    ok(s.cook > 1 && s.cook < 3, '熄灭时保留未完成进度 (' + s.cook.toFixed(2) + ')');

    // 熄灭后不再冶炼 / 不再点燃
    var ev2 = advance(s, 3.5);
    ok(ev2.smelted === null && ev2.litStarted === false, '熄灭后不再冶炼/点燃');
    ok(s.lit === false && s.output === null, '熄灭后状态稳定');
    ok(s.input && s.input.count === 8, '熄灭后输入未被消耗');

    // 无输入时燃料自然烧完熄灭
    var s2 = Sm.createState();
    s2.input = stack(RAW_IRON, 1);
    s2.fuel = stack(COAL, 1);
    Sm.tick(s2, 0); // 点燃
    s2.input = null;
    var ev3 = advance(s2, 25);
    ok(ev3.litStopped === true && s2.burn === 0 && s2.lit === false, '无输入时燃料烧完自然熄灭');
    ok(s2.output === null, '无输入不产出');
  }

  // =============================================================
  section('容错');
  {
    // 空 / 非对象 state
    var e1 = Sm.tick(null, 0.05);
    ok(e1 && e1.smelted === null && e1.litStarted === false && e1.litStopped === false,
      'tick(null) 返回空事件');
    ok(Sm.tick(undefined, 1) !== null, 'tick(undefined) 不抛异常');
    ok(Sm.tick(123, 1) !== null, 'tick(非对象) 不抛异常');
    var bare = {};
    var rb = Sm.tick(bare, 1);
    ok(rb && bare.burn === 0 && bare.cook === 0 && bare.lit === false && bare.input === null,
      'tick({}) 补齐缺失字段');

    // 非法 id / 负数数量槽位会被清洗为 null
    var bad = Sm.createState();
    bad.input = { id: 'abc', count: 1 };
    bad.fuel = { id: -5, count: 1 };
    bad.output = { id: 0, count: 3 };
    ok(Sm.canSmelt(bad) === false, '非法输入 id 时 canSmelt=false 不抛异常');
    var rb2 = Sm.tick(bad, 1);
    ok(rb2 && bad.input === null && bad.fuel === null && bad.output === null, '非法槽位被清洗为 null');

    // 有效燃料 id 但无效 state 数字
    var s2 = Sm.createState();
    s2.input = stack(RAW_IRON, 1);
    s2.fuel = stack(9999, 1); // 未知“燃料”
    var r2 = advance(s2, 1);
    ok(r2.litStarted === false && s2.fuel && s2.fuel.count === 1, '未知燃料不会被消耗/点燃');

    // NaN / 负数 / 字符串 dt
    var s3 = Sm.createState();
    s3.input = stack(RAW_IRON, 1);
    s3.fuel = stack(COAL, 1);
    ok(Sm.tick(s3, NaN) !== null && s3.lit === true, 'dt=NaN 按 0 处理，仍可点燃');
    ok(Sm.tick(s3, -5) !== null && s3.cook === 0, 'dt<0 不推进进度');
    ok(Sm.tick(s3, 'abc') !== null, 'dt 非数字不抛异常');
    ok(Sm.tick(s3, '0.5') !== null && s3.cook > 0, '数字字符串 dt 可用');

    // 异常大 dt 不会卡死，且进度/产物仍在合法范围
    var big = Sm.createState();
    big.input = stack(SAND, 64);
    big.fuel = stack(COAL, 64);
    var t0 = Date.now();
    var rbig = Sm.tick(big, 1000);
    var cost = Date.now() - t0;
    ok(cost < 2000, '异常大 dt 不会长时间阻塞 (' + cost + 'ms)');
    ok(rbig.smelted && rbig.smelted.id === GLASS, '异常大 dt 仍产出至少一个');
    ok(big.output && big.output.count > 1 && big.output.count <= 64, '大 dt 下产物数量合法');
    ok(big.cook >= 0 && big.cook < 3, '大 dt 下 cook 在合法范围');
    ok(big.input && big.input.count + big.output.count === 64, '大 dt 下输入+产物总数守恒');
  }

  // =============================================================
  section('JSON 序列化往返');
  {
    var s = Sm.createState();
    s.input = stack(RAW_IRON, 2);
    s.fuel = stack(COAL, 1);
    advance(s, 1.5);

    var json = JSON.stringify(s);
    var back = JSON.parse(json);
    ok(back.input && back.input.id === RAW_IRON && back.input.count === 2, 'JSON 保留输入槽');
    ok(back.fuel === null, 'JSON 保留已消耗的燃料槽');
    ok(back.burn > 0 && back.burn < 24 && back.lit === true, 'JSON 保留燃烧状态');
    ok(back.cook > 1.4 && back.cook < 1.6, 'JSON 保留烹饪进度 (' + back.cook.toFixed(2) + ')');
    ok(JSON.stringify(back) === json, '序列化结果稳定');

    var ev = advance(back, 1.6);
    ok(ev.smelted && ev.smelted.id === IRON_INGOT && ev.smelted.count === 1,
      '反序列化后继续冶炼并产出');
    ok(back.output && back.output.count === 1, '反序列化后产物正确');
    ok(back.cook < 0.2 && back.input.count === 1, '反序列化后计数正确');

    // 带燃料槽的存档同样可继续
    var s2 = Sm.createState();
    s2.input = stack(RAW_PORKCHOP, 1);
    s2.fuel = stack(CHARCOAL, 2);
    Sm.tick(s2, 0);
    var back2 = JSON.parse(JSON.stringify(s2));
    var ev2 = advance(back2, 3.05);
    ok(ev2.smelted && ev2.smelted.id === COOKED_PORKCHOP, '带燃料槽存档反序列化后正常冶炼');
    ok(back2.fuel && back2.fuel.count === 1, '存档中的剩余燃料保留');
  }

  // =============================================================
  section('全部配方产物');
  {
    var cases = [
      { input: RAW_IRON, out: IRON_INGOT, name: '粗铁 -> 铁锭' },
      { input: RAW_GOLD, out: GOLD_INGOT, name: '粗金 -> 金锭' },
      { input: RAW_PORKCHOP, out: COOKED_PORKCHOP, name: '生猪排 -> 熟猪排' },
      { input: MUTTON, out: COOKED_MUTTON, name: '生羊肉 -> 熟羊肉' },
      { input: BEEF, out: COOKED_BEEF, name: '生牛肉 -> 熟牛肉' },
      { input: SAND, out: GLASS, name: '沙子 -> 玻璃' },
      { input: COBBLESTONE, out: STONE, name: '圆石 -> 石头' },
      { input: LOG, out: CHARCOAL, name: '原木 -> 木炭' },
      { input: 155, out: 156, name: 'fish -> cooked fish' },
      { input: 158, out: 159, name: 'raw chicken -> cooked chicken' }
    ];
    for (var ci = 0; ci < cases.length; ci++) {
      var c = cases[ci];
      ok(eq(Sm.outputFor(c.input), { id: c.out, count: 1 }), c.name + ' 配方表正确');
      var st = Sm.createState();
      st.input = stack(c.input, 2);
      st.fuel = stack(COAL, 1);
      var ev = advance(st, 3.05);
      ok(ev.smeltCount === 1, c.name + ' 单次 tick 段只产出一个');
      ok(ev.smelted && ev.smelted.id === c.out && ev.smelted.count === 1, c.name + ' 产物正确');
      ok(st.output && st.output.id === c.out && st.output.count === 1, c.name + ' 进入输出槽');
      ok(st.input && st.input.count === 1, c.name + ' 输入恰好消耗 1 个');
      ok(st.lit === true && st.burn > 0, c.name + ' 冶炼后仍在燃烧');
    }
    ok(cases.length === Object.keys(Sm.RECIPES).length, '测试覆盖全部配方条目');
  }

  // =============================================================
  return { passed: passed, failed: failed, failures: failures };
}

module.exports = { run: run, loadVC: loadVC };

// 直接执行: node voxelcraft/test/smelting.test.js
if (require.main === module) {
  var res = run();
  console.log('\n----------------------------------------');
  console.log('通过: ' + res.passed + ', 失败: ' + res.failed);
  if (res.failed) {
    console.log('失败用例:');
    res.failures.forEach(function (f) { console.log(' - ' + f); });
    process.exit(1);
  }
  console.log('全部熔炉冶炼测试通过 ✅');
}
