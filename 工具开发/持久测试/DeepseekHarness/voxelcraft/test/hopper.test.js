/* VoxelCraft - hopper.test.js
 * 漏斗传输逻辑测试。独立运行: node voxelcraft/test/hopper.test.js
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

function loadVC() {
  var ROOT = path.resolve(__dirname, '..');
  var ctx = vm.createContext({ console: console });
  ['util.js', 'blocks.js', 'items.js', 'smelting.js', 'hopper.js'].forEach(function (file) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', file), 'utf8'), ctx, { filename: file });
  });
  return ctx.VC;
}

function run(existingVC) {
  var VC = existingVC || loadVC();
  var H = VC.Hopper;
  var passed = 0, failed = 0, failures = [];
  function ok(cond, name) {
    if (cond) passed++;
    else { failed++; failures.push(name); }
  }
  function section(name) { console.log('== ' + name + ' =='); }

  section('容器移动');
  {
    var a = new VC.Inventory(5);
    var b = new VC.Inventory(5);
    a.add(148, 4);          // 小麦
    ok(H.firstStack(a) !== null && H.firstStack(a).stack.id === 148, 'firstStack 找到物品');
    ok(H.moveOne(a, b) === true, 'moveOne 成功');
    ok(a.countOf(148) === 3 && b.countOf(148) === 1, '一次只移动 1 个');
    for (var i = 0; i < 3; i++) H.moveOne(a, b);
    ok(a.countOf(148) === 0 && b.countOf(148) === 4, '连续移动 4 个');
    ok(H.moveOne(a, b) === false, '空容器移动失败');
    var full = new VC.Inventory(1);
    full.set(0, { id: 1, count: 64 });
    var from = new VC.Inventory(1);
    from.add(1, 1);
    ok(H.moveOne(from, full) === false, '目标满时移动失败');
    ok(from.countOf(1) === 1, '失败不减少源物品');
  }

  section('熔炉输入/输出');
  {
    var inv = new VC.Inventory(5);
    var state = VC.Smelting.createState();
    inv.add(125, 3); // 粗铁
    ok(H.moveToFurnace(inv, state) === true, '可冶炼物品进入输入槽');
    ok(state.input && state.input.id === 125 && state.input.count === 1, '输入槽有 1 个粗铁');
    ok(inv.countOf(125) === 2, '源物品减少 1');
    var dirt = new VC.Inventory(5);
    dirt.add(2, 3);
    var state2 = VC.Smelting.createState();
    ok(H.moveToFurnace(dirt, state2) === false, '不可冶炼物品不进入输入槽');
    ok(!state2.input && dirt.countOf(2) === 3, '输入槽保持空');
    state.output = { id: 103, count: 2 };
    var out = new VC.Inventory(5);
    ok(H.takeFurnaceOutput(state, out) === true, '取出熔炉产物');
    ok(out.countOf(103) === 1 && state.output.count === 1, '产物一次取 1 个');
    ok(H.takeFurnaceOutput(state, out) === true, '继续取产物');
    ok(!state.output && out.countOf(103) === 2, '产物取空后槽位清空');
  }

  return { passed: passed, failed: failed, failures: failures };
}

module.exports = { run: run, loadVC: loadVC };

if (require.main === module) {
  var res = run();
  console.log('\n----------------------------------------');
  console.log('通过: ' + res.passed + ', 失败: ' + res.failed);
  if (res.failed) {
    res.failures.forEach(function (f) { console.log(' - ' + f); });
    process.exit(1);
  }
  console.log('全部漏斗测试通过 ✅');
}
