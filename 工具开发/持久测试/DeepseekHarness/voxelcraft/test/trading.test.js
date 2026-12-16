/* VoxelCraft - trading.test.js
 * 村民交易逻辑测试。独立运行: node voxelcraft/test/trading.test.js
 * 也导出 run(VC) 供 run.js 复用。
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

function loadVC() {
  var ROOT = path.resolve(__dirname, '..');
  var ctx = vm.createContext({ console: console });
  ['util.js', 'blocks.js', 'items.js', 'trading.js'].forEach(function (file) {
    var code = fs.readFileSync(path.join(ROOT, 'js', file), 'utf8');
    vm.runInContext(code, ctx, { filename: file });
  });
  return ctx.VC;
}

function run(existingVC) {
  var VC = existingVC || loadVC();
  var T = VC.Trading;
  var Items = VC.Items;
  var inv = new VC.Inventory(36);
  var passed = 0, failed = 0, failures = [];

  function eq(a, b) {
    if (a === b) return true;
    if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
    var ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (var i = 0; i < ka.length; i++) if (!eq(a[ka[i]], b[kb[i]])) return false;
    return true;
  }
  function ok(cond, name) {
    if (cond) passed++;
    else { failed++; failures.push(name); }
  }
  function section(name) { console.log('== ' + name + ' =='); }

  section('交易池与报价');
  {
    ok(T && typeof T.offersFor === 'function', 'Trading 已导出');
    ok(T.POOL.length >= 6, '交易池条目足够 (' + T.POOL.length + ')');
    var poolOk = true;
    for (var i = 0; i < T.POOL.length; i++) {
      var o = T.POOL[i];
      if (!Items.get(o.give.id) || !Items.get(o.get.id)) poolOk = false;
      if (!(o.give.count > 0) || !(o.get.count > 0)) poolOk = false;
      if (o.give.id === o.get.id) poolOk = false;
    }
    ok(poolOk, '交易池物品 id 有效且给出/获得不同');

    var a = T.offersFor(12345);
    var b = T.offersFor(12345);
    ok(a.length === 3, '每个村民 3 条报价');
    ok(JSON.stringify(a) === JSON.stringify(b), '同一村民报价固定');
    var c = T.offersFor(999);
    ok(JSON.stringify(a) !== JSON.stringify(c), '不同村民报价不同');
    var valid = true;
    for (var j = 0; j < a.length; j++) {
      if (!Items.get(a[j].give.id) || !Items.get(a[j].get.id)) valid = false;
      if (!(a[j].give.count > 0) || !(a[j].get.count > 0)) valid = false;
    }
    ok(valid, '报价结构合法');
    var gives = {};
    for (var k = 0; k < a.length; k++) gives[a[k].give.id] = true;
    ok(Object.keys(gives).length === 3, '同一村民报价不重复');
  }

  section('职业与等级');
  {
    ok(T.PROFESSIONS.length === 4, '四种村民/商人职业');
    ok(T.PROFESSION_NAMES.trader === '流浪商人', '流浪商人职业名');
    ok(T.PROFESSION_NAMES.farmer === '农夫', '职业中文名');
    var fo = T.offersFor(777, 'farmer', 1);
    ok(fo.length === 3, '职业报价 3 条');
    var lo = T.offersFor(777, 'librarian', 1);
    var bo = T.offersFor(777, 'blacksmith', 1);
    ok(JSON.stringify(fo) !== JSON.stringify(lo), '不同职业报价不同');
    var hi = T.offersFor(777, 'farmer', 2);
    ok(hi[2].name === '小麦换钻石', 'Lv.2 解锁职业特价报价');
    ok(T.levelForTrades(0) === 1 && T.levelForTrades(3) === 2 && T.levelForTrades(9) === 3, '交易次数决定等级');
    ok(T.offersFor(777, 'farmer', 1)[0].name === T.offersFor(777, 'farmer', 1)[0].name, '同等级报价稳定');
  }

  section('材料检查与交易执行');
  {
    inv = new VC.Inventory(36);
    var offer = { give: { id: 148, count: 4 }, get: { id: 149, count: 1 }, name: 't' };
    ok(T.canTrade(inv, offer) === false, '空背包不能交易');
    ok(T.shortfall(inv, offer) === 4, '缺少材料数量正确');
    inv.add(148, 3);
    ok(T.canTrade(inv, offer) === false && T.shortfall(inv, offer) === 1, '材料不足时不能交易');
    var failRes = T.applyTrade(inv, offer);
    ok(failRes.ok === false && inv.countOf(148) === 3 && inv.countOf(149) === 0, '材料不足交易不改变背包');
    inv.add(148, 1);
    ok(T.canTrade(inv, offer) === true && T.shortfall(inv, offer) === 0, '材料充足可交易');
    var res = T.applyTrade(inv, offer);
    ok(res.ok === true && inv.countOf(148) === 0 && inv.countOf(149) === 1, '交易成功扣除材料并获得物品');
    ok(res.leftover && res.leftover.length === 0, '背包有空位时无剩余');
    // 多格子材料/多次交易
    inv.add(148, 8);
    T.applyTrade(inv, offer);
    T.applyTrade(inv, offer);
    ok(inv.countOf(148) === 0 && inv.countOf(149) === 3, '连续交易正确累计');
    // 不存在的报价
    ok(T.canTrade(inv, null) === false, 'null 报价不能交易');
    ok(T.applyTrade(inv, null).ok === false, 'null 报价交易失败');
    // 输出堆叠受 maxStack 限制 -> leftover
    var small = new VC.Inventory(1);
    small.set(0, { id: 148, count: 4 });
    var offer2 = { give: { id: 148, count: 4 }, get: { id: 149, count: 100 } };
    var r2 = T.applyTrade(small, offer2);
    ok(r2.ok === true, '交易成功 (即使输出放不下)');
    ok(r2.leftover.length === 1 && r2.leftover[0].id === 149 && r2.leftover[0].count === 36,
      '输出槽不足时返回剩余 (' + (r2.leftover[0] && r2.leftover[0].count) + ')');
  }

  section('全部报价可执行');
  {
    for (var i = 0; i < T.POOL.length; i++) {
      var o = T.POOL[i];
      var testInv = new VC.Inventory(36);
      testInv.add(o.give.id, o.give.count);
      var r = T.applyTrade(testInv, o);
      ok(r.ok === true && testInv.countOf(o.get.id) >= o.get.count,
        '报价可执行: ' + (o.name || (o.give.id + '->' + o.get.id)));
    }
  }

  return { passed: passed, failed: failed, failures: failures };
}

module.exports = { run: run, loadVC: loadVC };

if (require.main === module) {
  var res = run();
  console.log('\n----------------------------------------');
  console.log('通过: ' + res.passed + ', 失败: ' + res.failed);
  if (res.failed) {
    console.log('失败用例:');
    res.failures.forEach(function (f) { console.log(' - ' + f); });
    process.exit(1);
  }
  console.log('全部村民交易测试通过 ✅');
}
