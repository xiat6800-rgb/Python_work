/* VoxelCraft - redstone.test.js */
'use strict';
var fs = require('fs');
var path = require('path');
var vm = require('vm');

function loadVC() {
  var ROOT = path.resolve(__dirname, '..');
  var ctx = vm.createContext({ console: console });
  ['util.js', 'blocks.js', 'items.js', 'redstone.js'].forEach(function (file) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', file), 'utf8'), ctx, { filename: file });
  });
  return ctx.VC;
}

function run(existingVC) {
  var VC = existingVC || loadVC();
  var R = VC.Redstone;
  var passed = 0, failed = 0, failures = [];
  function ok(cond, name) {
    if (cond) passed++;
    else { failed++; failures.push(name); }
  }
  function k(x, y, z) { return R.key(x, y, z); }
  function set(list) { var s = new Set(); list.forEach(function (p) { s.add(k(p[0], p[1], p[2])); }); return s; }

  ok(!!R && typeof R.propagate === 'function', 'Redstone 模块已导出');

  var src = set([[0, 64, 0]]);
  var line = set([[0, 64, 0], [1, 64, 0], [2, 64, 0], [3, 64, 0]]);
  var p = R.propagate(src, line, 15);
  ok(p.has(k(0, 64, 0)), '源格本身供电');
  ok(p.has(k(1, 64, 0)) && p.has(k(3, 64, 0)), '红石线沿直线传播');
  ok(!p.has(k(4, 64, 0)), '线路外不供电');

  var gap = set([[0, 64, 0], [1, 64, 0], [3, 64, 0]]);
  p = R.propagate(src, gap, 15);
  ok(p.has(k(1, 64, 0)) && !p.has(k(3, 64, 0)), '断开的红石线不导通');

  var branch = set([[0, 64, 0], [1, 64, 0], [2, 64, 0], [1, 64, 1], [1, 64, 2]]);
  p = R.propagate(src, branch, 15);
  ok(p.has(k(2, 64, 0)) && p.has(k(1, 64, 2)), '红石线分叉同时传播');

  var longLine = new Set();
  for (var i = 0; i <= 20; i++) longLine.add(k(i, 64, 0));
  p = R.propagate(set([[0, 64, 0]]), longLine, 15);
  ok(p.has(k(15, 64, 0)) && !p.has(k(16, 64, 0)), '信号最远 15 格');

  var twoSources = set([[0, 64, 0], [4, 64, 0]]);
  p = R.propagate(twoSources, line, 15);
  ok(p.has(k(2, 64, 0)) && p.has(k(3, 64, 0)), '多个源可以共同供电');

  ok(R.parse(k(3, 65, 7)).x === 3 && R.parse(k(3, 65, 7)).y === 65, '坐标解析正确');

  // 中继器
  var w1 = new Set();
  for (var x = 0; x <= 14; x++) w1.add(k(x, 64, 0));
  var w2 = new Set();
  for (var x2 = 16; x2 <= 30; x2++) w2.add(k(x2, 64, 0));
  var both = new Set();
  w1.forEach(function (v) { both.add(v); });
  w2.forEach(function (v) { both.add(v); });
  var relay = [{ key: k(15, 64, 0), inputKey: k(14, 64, 0), outputKey: k(16, 64, 0) }];
  var rr = R.propagateRelays(set([[0, 64, 0]]), both, relay, 15);
  ok(rr.active.has(k(15, 64, 0)), '中继器输入有电时激活');
  ok(rr.powered.has(k(30, 64, 0)), '中继器放大信号越过 15 格');
  var noRelay = R.propagate(set([[0, 64, 0]]), both, 15);
  ok(!noRelay.has(k(30, 64, 0)), '无中继器时超过 15 格无电');
  var rr2 = R.propagateRelays(set([k(0, 64, 0)]), both, [{ key: k(15, 64, 0), inputKey: k(20, 64, 0), outputKey: k(16, 64, 0) }], 15);
  ok(!rr2.active.has(k(15, 64, 0)), '中继器输入侧无电时不激活');

  return { passed: passed, failed: failed, failures: failures };
}

module.exports = { run: run, loadVC: loadVC };

if (require.main === module) {
  var res = run();
  console.log('\n通过: ' + res.passed + ', 失败: ' + res.failed);
  res.failures.forEach(function (f) { console.log(' - ' + f); });
  process.exit(res.failed ? 1 : 0);
}
