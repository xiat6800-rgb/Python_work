/* VoxelCraft - redstone.js
 * 红石线的简单信号传播 (水平 4 邻接, 最大 15 格)。
 */
(function (root) {
  'use strict';
  var VC = root.VC = root.VC || {};

  function key(x, y, z) { return x + ',' + y + ',' + z; }
  function parse(k) {
    var p = k.split(',');
    return { x: +p[0], y: +p[1], z: +p[2] };
  }

  // sources: 可迭代的 "x,y,z"; wires: Set("x,y,z")
  // 返回供电格集合 (含源格与可达红石线)
  function propagate(sources, wires, limit) {
    var max = limit == null ? 15 : limit;
    var powered = new Set();
    var queue = [];
    if (!sources || !wires) return powered;
    sources.forEach(function (k) {
      powered.add(k);
      queue.push({ k: k, level: max });
    });
    while (queue.length) {
      var cur = queue.shift();
      if (cur.level <= 0) continue;
      var p = parse(cur.k);
      var dirs = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
      for (var i = 0; i < 4; i++) {
        var nk = (p.x + dirs[i][0]) + ',' + p.y + ',' + (p.z + dirs[i][2]);
        if (!wires.has(nk) || powered.has(nk)) continue;
        powered.add(nk);
        queue.push({ k: nk, level: cur.level - 1 });
      }
    }
    return powered;
  }

  // 带中继器的传播: repeaters = [{key,inputKey,outputKey}]
  // 中继器只在输入侧通电时激活, 并把输出侧作为新的信号源 (可越过 15 格上限)
  function propagateRelays(sources, wires, repeaters, limit) {
    var sourceSet = new Set();
    if (sources) sources.forEach(function (k) { sourceSet.add(k); });
    var powered = propagate(sourceSet, wires, limit);
    var active = new Set();
    var changed = true;
    var guard = 0;
    while (changed && guard++ < 32) {
      changed = false;
      if (!repeaters) break;
      for (var i = 0; i < repeaters.length; i++) {
        var r = repeaters[i];
        if (!r || active.has(r.key)) continue;
        if (powered.has(r.inputKey)) {
          active.add(r.key);
          sourceSet.add(r.outputKey);
          changed = true;
        }
      }
      if (changed) powered = propagate(sourceSet, wires, limit);
    }
    return { powered: powered, active: active };
  }

  VC.Redstone = { key: key, parse: parse, propagate: propagate, propagateRelays: propagateRelays };
})(typeof window !== 'undefined' ? window : globalThis);
