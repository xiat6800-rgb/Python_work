/* VoxelCraft - enchant.js
 * 附魔: 选项生成、应用、效果计算。纯逻辑模块, 不依赖 DOM。
 */
(function (root) {
  'use strict';
  var VC = root.VC = root.VC || {};

  var TYPES = {
    sharpness: { name: '锋利', max: 3, color: '#ff9a7a' },
    efficiency: { name: '效率', max: 3, color: '#8ad0ff' },
    protection: { name: '保护', max: 3, color: '#9aff9a' },
    unbreaking: { name: '耐久', max: 3, color: '#d9c27a' },
    knockback: { name: '\u51fb\u9000', max: 2, color: '#ffd27a' },
    fireAspect: { name: '\u706b\u7130', max: 2, color: '#ff7a3a' },
    featherFalling: { name: '\u843d\u5730\u7f13\u51b2', max: 3, color: '#9ad0ff' },
    fortune: { name: '\u65f6\u8fd0', max: 3, color: '#ffe27a' },
    looting: { name: '\u62a2\u593a', max: 3, color: '#ff9ad0' },
    power: { name: '\u529b\u91cf', max: 3, color: '#ffb36a' },
    punch: { name: '\u51b2\u51fb', max: 2, color: '#8ad0ff' },
    flame: { name: '\u706b\u7130\u5f13', max: 1, color: '#ff7a3a' },
    infinity: { name: '\u65e0\u9650', max: 1, color: '#d9c27a' },
    silkTouch: { name: '\u7cbe\u51c6\u91c7\u96c6', max: 1, color: '#d8e8a0' },
    mending: { name: '\u7ecf\u9a8c\u4fee\u8865', max: 1, color: '#8ae8d0' },
    respiration: { name: '\u6c34\u4e0b\u547c\u5438', max: 3, color: '#8ad8ff' },
    depthStrider: { name: '\u6df1\u6d77\u63a2\u7d22\u8005', max: 3, color: '#6ab8ff' },
    thorns: { name: '\u8346\u68d8', max: 3, color: '#ff9a8a' }
  };

  function itemCategory(id) {
    var d = VC.Items.defs[id | 0];
    if (!d) return null;
    if (d.bow) return 'bow';
    if (d.tool) {
      if (d.tool.kind === 'sword') return 'weapon';
      return 'tool';
    }
    if (d.armor) return 'armor';
    return null;
  }

  function optionsFor(seed, stack, power) {
    if (!stack) return [];
    var cat = itemCategory(stack.id);
    if (!cat) return [];
    var pool = cat === 'weapon' ? ['sharpness', 'knockback', 'fireAspect', 'looting', 'unbreaking', 'mending']
      : (cat === 'tool' ? ['efficiency', 'fortune', 'unbreaking', 'silkTouch', 'mending']
      : (cat === 'bow' ? ['power', 'punch', 'flame', 'infinity', 'unbreaking'] : ['protection', 'featherFalling', 'unbreaking', 'mending', 'respiration', 'depthStrider', 'thorns']));
    power = Math.max(0, Math.min(15, power || 0));
    var bonus = Math.floor(power / 3);
    var rnd = VC.Util.mulberry32(((seed >>> 0) || 1) >>> 0);
    var out = [];
    for (var i = 0; i < 3; i++) {
      var type = pool[Math.floor(rnd() * pool.length)];
      var t = TYPES[type];
      var level = Math.min(t.max, 1 + Math.floor(rnd() * 3) + bonus);
      out.push({ type: type, level: level, cost: Math.min(3, level + Math.floor(power / 6)), name: t.name + ' ' + toRoman(level), color: t.color });
    }
    if (bonus > 0 && !out.some(function (o) { return o.level >= 2; })) {
      var hiPool = pool.filter(function (t) { return TYPES[t].max >= 2; });
      if (hiPool.length) {
        var ht = hiPool[Math.floor(rnd() * hiPool.length)];
        var hl = Math.min(TYPES[ht].max, 1 + bonus);
        out[2] = { type: ht, level: hl, cost: Math.min(3, hl + Math.floor(power / 6)), name: TYPES[ht].name + ' ' + toRoman(hl), color: TYPES[ht].color };
      }
    }
    return out;
  }

  function toRoman(n) {
    return ['', 'I', 'II', 'III'][Math.max(0, Math.min(3, n | 0))] || String(n);
  }

  function apply(stack, option) {
    if (!stack || !option || !TYPES[option.type]) return false;
    if (!stack.ench) stack.ench = {};
    var cur = stack.ench[option.type] || 0;
    var next = Math.min(TYPES[option.type].max, Math.max(1, option.level | 0));
    if (next <= cur) return false;
    stack.ench[option.type] = next;
    return true;
  }

  function levelOf(stack, type) {
    return stack && stack.ench && stack.ench[type] ? stack.ench[type] : 0;
  }

  function sharpnessBonus(stack) { return levelOf(stack, 'sharpness') * 2; }
  function efficiencyMul(stack) { return 1 + levelOf(stack, 'efficiency') * 0.35; }
  function protectionBonus(stack) { return levelOf(stack, 'protection') * 2; }
  function unbreakingChance(stack) { return levelOf(stack, 'unbreaking') * 0.2; }
  function knockbackLevel(stack) { return levelOf(stack, 'knockback'); }
  function fireAspectSeconds(stack) { return levelOf(stack, 'fireAspect') * 3; }
  function featherFallingMul(stack) { return 1 - levelOf(stack, 'featherFalling') * 0.2; }
  function fortuneBonus(stack) { return levelOf(stack, 'fortune'); }
  function lootingBonus(stack) { return levelOf(stack, 'looting'); }
  function powerBonus(stack) { return levelOf(stack, 'power') * 2; }
  function punchLevel(stack) { return levelOf(stack, 'punch'); }
  function flameArrow(stack) { return levelOf(stack, 'flame') > 0; }
  function infinityArrow(stack) { return levelOf(stack, 'infinity') > 0; }
  function silkTouch(stack) { return levelOf(stack, 'silkTouch') > 0; }
  function mending(stack) { return levelOf(stack, 'mending') > 0; }
  function respirationLevel(stack) { return levelOf(stack, 'respiration'); }
  function depthStriderLevel(stack) { return levelOf(stack, 'depthStrider'); }
  function thornsLevel(stack) { return levelOf(stack, 'thorns'); }

  VC.Enchant = {
    TYPES: TYPES,
    itemCategory: itemCategory,
    optionsFor: optionsFor,
    apply: apply,
    levelOf: levelOf,
    sharpnessBonus: sharpnessBonus,
    efficiencyMul: efficiencyMul,
    protectionBonus: protectionBonus,
    unbreakingChance: unbreakingChance,
    knockbackLevel: knockbackLevel,
    fireAspectSeconds: fireAspectSeconds,
    featherFallingMul: featherFallingMul,
    fortuneBonus: fortuneBonus,
    lootingBonus: lootingBonus,
    powerBonus: powerBonus,
    punchLevel: punchLevel,
    flameArrow: flameArrow,
    infinityArrow: infinityArrow,
    silkTouch: silkTouch,
    mending: mending,
    respirationLevel: respirationLevel,
    depthStriderLevel: depthStriderLevel,
    thornsLevel: thornsLevel,
    toRoman: toRoman
  };
})(typeof window !== 'undefined' ? window : globalThis);
