/* VoxelCraft - hopper.js
 * 漏斗传输的纯逻辑: 容器间一次移动一个物品。
 */
(function (root) {
  'use strict';
  var VC = root.VC = root.VC || {};

  function firstStack(inv) {
    if (!inv || !inv.slots) return null;
    for (var i = 0; i < inv.slots.length; i++) {
      var s = inv.slots[i];
      if (s && s.count > 0) return { slot: i, stack: s };
    }
    return null;
  }

  // 从 from 移动 1 个物品到 to (Inventory), 成功返回 true
  function moveOne(from, to) {
    var f = firstStack(from);
    if (!f || !to) return false;
    var left = to.add(f.stack.id, 1);
    if (left !== 0) return false;
    var s = from.slots[f.slot];
    s.count -= 1;
    if (s.count <= 0) from.slots[f.slot] = null;
    return true;
  }

  // 从 Inventory 移动 1 个到熔炉输入槽 (只有可冶炼物品)
  function moveToFurnace(from, state) {
    var f = firstStack(from);
    if (!f || !state) return false;
    var id = f.stack.id;
    if (VC.Smelting && !VC.Smelting.outputFor(id)) return false;
    var input = state.input;
    if (!input) {
      state.input = { id: id, count: 1 };
    } else if (input.id === id) {
      var max = VC.Items ? VC.Items.maxStack(id) : 64;
      if (input.count >= max) return false;
      input.count += 1;
    } else {
      return false;
    }
    var s = from.slots[f.slot];
    s.count -= 1;
    if (s.count <= 0) from.slots[f.slot] = null;
    return true;
  }

  // 从熔炉产物槽取出 1 个, 放入 Inventory; 成功返回 true
  function takeFurnaceOutput(state, to) {
    if (!state || !state.output || !to) return false;
    var out = state.output;
    if (!(out.count > 0)) return false;
    var left = to.add(out.id, 1);
    if (left !== 0) return false;
    out.count -= 1;
    if (out.count <= 0) state.output = null;
    return true;
  }

  VC.Hopper = {
    firstStack: firstStack,
    moveOne: moveOne,
    moveToFurnace: moveToFurnace,
    takeFurnaceOutput: takeFurnaceOutput
  };
})(typeof window !== 'undefined' ? window : globalThis);
