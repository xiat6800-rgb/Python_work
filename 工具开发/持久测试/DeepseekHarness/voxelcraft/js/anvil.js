/* VoxelCraft - anvil.js
 * 铁砧: 修复报价与执行。纯逻辑模块, 不依赖 DOM。
 */
(function (root) {
  'use strict';
  var VC = root.VC = root.VC || {};

  function quote(stack) {
    if (!stack) return null;
    var max = VC.Items.maxDurability(stack.id);
    if (!max) return null;
    var dur = VC.Items.stackDurability(stack);
    if (dur >= max) {
      return { full: true, dur: dur, max: max, missing: 0, ingots: 0, levels: 0 };
    }
    var missing = max - dur;
    var ingots = Math.max(1, Math.ceil(missing / max * 8));
    var levels = Math.max(1, Math.min(3, Math.ceil(missing / max * 3)));
    return { full: false, dur: dur, max: max, missing: missing, ingots: ingots, levels: levels };
  }

  function repair(stack, ironCount, playerLevel) {
    var q = quote(stack);
    if (!q) return { ok: false, reason: 'invalid' };
    if (q.full) return { ok: false, reason: 'full', quote: q };
    if ((ironCount | 0) < q.ingots) return { ok: false, reason: 'iron', quote: q };
    if ((playerLevel | 0) < q.levels) return { ok: false, reason: 'level', quote: q };
    stack.dur = q.max;
    return { ok: true, quote: q };
  }

  function combineQuote(a, b) {
    if (!a || !b || a.id !== b.id) return null;
    var max = VC.Items.maxDurability(a.id);
    if (!max) return null;
    var lv = 0;
    ['sharpness', 'efficiency', 'protection', 'unbreaking'].forEach(function (t) {
      lv += Math.max(VC.Enchant.levelOf(a, t), VC.Enchant.levelOf(b, t));
    });
    var levels = Math.max(1, Math.min(3, 1 + Math.floor(lv / 2)));
    return { levels: levels, max: max, durA: VC.Items.stackDurability(a), durB: VC.Items.stackDurability(b) };
  }

  function combine(a, b) {
    var q = combineQuote(a, b);
    if (!q) return { ok: false };
    if (!a.ench) a.ench = {};
    ['sharpness', 'efficiency', 'protection', 'unbreaking'].forEach(function (t) {
      var lv = Math.max(VC.Enchant.levelOf(a, t), VC.Enchant.levelOf(b, t));
      if (lv > 0) a.ench[t] = lv;
    });
    a.dur = Math.min(q.max, q.durA + q.durB + Math.floor(q.max * 0.12));
    return { ok: true, levels: q.levels };
  }

  VC.Anvil = { quote: quote, repair: repair, combineQuote: combineQuote, combine: combine };
})(typeof window !== 'undefined' ? window : globalThis);
