/* VoxelCraft - trading.js
 * 村民交易: 报价生成、材料检查、执行交易。纯逻辑模块, 不依赖 DOM。
 */
(function (root) {
  'use strict';
  var VC = root.VC = root.VC || {};

  // 交易池: 给出 give, 获得 get (使用现有物品/方块)
  var POOL = [
    { give: { id: 148, count: 4 }, get: { id: 149, count: 1 }, name: '小麦换面包' },   // 小麦 -> 面包
    { give: { id: 144, count: 6 }, get: { id: 101, count: 1 }, name: '种子换苹果' },   // 种子 -> 苹果
    { give: { id: 102, count: 3 }, get: { id: 103, count: 1 }, name: '煤炭换铁锭' },   // 煤 -> 铁
    { give: { id: 103, count: 3 }, get: { id: 105, count: 1 }, name: '铁锭换钻石' },   // 铁 -> 钻石
    { give: { id: 142, count: 4 }, get: { id: 28, count: 1 }, name: '线换羊毛' },      // 线 -> 羊毛
    { give: { id: 28, count: 2 }, get: { id: 29, count: 1 }, name: '羊毛换床' },        // 羊毛 -> 床
    { give: { id: 141, count: 3 }, get: { id: 129, count: 1 }, name: '皮革换头盔' },    // 皮革 -> 铁头盔
    { give: { id: 23, count: 8 }, get: { id: 111, count: 1 }, name: '火把换石镐' },     // 火把 -> 石镐
    { give: { id: 137, count: 3 }, get: { id: 138, count: 2 }, name: '羊肉换熟羊肉' },  // 生羊肉 -> 熟羊肉
    { give: { id: 2, count: 12 }, get: { id: 103, count: 1 }, name: '泥土换铁锭' }      // 泥土 -> 铁锭
  ];

  var TRADER_POOL = [
    { give: { id: 200, count: 4 }, get: { id: 105, count: 1 }, name: '\u7eff\u5b9d\u77f3\u6362\u94bb\u77f3' },
    { give: { id: 200, count: 3 }, get: { id: 191, count: 1 }, name: '\u7eff\u5b9d\u77f3\u6362\u91d1\u82f9\u679c' },
    { give: { id: 103, count: 4 }, get: { id: 200, count: 1 }, name: '\u94c1\u952d\u6362\u7eff\u5b9d\u77f3' },
    { give: { id: 200, count: 2 }, get: { id: 152, count: 8 }, name: '\u7eff\u5b9d\u77f3\u6362\u7bad' }
  ];

  function rngFor(seed) {
    return VC.Util.mulberry32(((seed >>> 0) || 1) >>> 0);
  }

  var PROFESSIONS = ['farmer', 'librarian', 'blacksmith', 'trader'];
  var PROFESSION_NAMES = { farmer: '农夫', librarian: '图书管理员', blacksmith: '铁匠', trader: '流浪商人' };
  var PROFESSION_POOLS = {
    farmer: [POOL[0], POOL[1], POOL[8]],
    librarian: [POOL[2], POOL[3], POOL[6]],
    blacksmith: [POOL[4], POOL[5], POOL[7]],
    trader: TRADER_POOL
  };
  var PROFESSION_BONUS = {
    farmer: { give: { id: 148, count: 10 }, get: { id: 105, count: 1 }, name: '小麦换钻石' },
    librarian: { give: { id: 103, count: 5 }, get: { id: 128, count: 3 }, name: '铁锭换木炭' },
    blacksmith: { give: { id: 102, count: 8 }, get: { id: 105, count: 1 }, name: '煤炭换钻石' },
    trader: { give: { id: 200, count: 5 }, get: { id: 105, count: 1 }, name: '绿宝石换钻石' }
  };

  function levelForTrades(trades) {
    return Math.max(1, Math.min(3, 1 + Math.floor((trades || 0) / 3)));
  }

  // 某个村民的固定报价 (3 条, 同一种子恒定); 职业与等级影响池
  function offersFor(seed, profession, level) {
    var rnd = rngFor(seed);
    var prof = PROFESSION_NAMES[profession] ? profession : 'farmer';
    var base = (PROFESSION_POOLS[prof] || POOL).slice();
    var idx = [];
    for (var i = 0; i < base.length; i++) idx.push(i);
    for (var j = idx.length - 1; j > 0; j--) {
      var k = Math.floor(rnd() * (j + 1));
      var t = idx[j]; idx[j] = idx[k]; idx[k] = t;
    }
    var out = [];
    for (var m = 0; m < 3 && m < idx.length; m++) {
      var o = base[idx[m]];
      out.push({
        give: { id: o.give.id, count: o.give.count },
        get: { id: o.get.id, count: o.get.count },
        name: o.name
      });
    }
    if ((level || 1) >= 2) {
      var b = PROFESSION_BONUS[prof];
      out[2] = {
        give: { id: b.give.id, count: b.give.count },
        get: { id: b.get.id, count: b.get.count },
        name: b.name
      };
    }
    return out;
  }

  function canTrade(inv, offer) {
    if (!inv || !offer || !offer.give) return false;
    return inv.countOf(offer.give.id) >= offer.give.count;
  }

  function shortfall(inv, offer) {
    if (!inv || !offer) return 0;
    var have = inv.countOf(offer.give.id);
    return Math.max(0, offer.give.count - have);
  }

  // 执行交易; 成功返回 {ok:true, leftover:[...]}, 失败 {ok:false}
  function applyTrade(inv, offer) {
    if (!canTrade(inv, offer)) return { ok: false };
    inv.remove(offer.give.id, offer.give.count);
    var left = inv.add(offer.get.id, offer.get.count);
    var leftover = [];
    if (left > 0) leftover.push({ id: offer.get.id, count: left });
    return { ok: true, leftover: leftover };
  }

  VC.Trading = {
    POOL: POOL,
    PROFESSIONS: PROFESSIONS,
    PROFESSION_NAMES: PROFESSION_NAMES,
    PROFESSION_POOLS: PROFESSION_POOLS,
    PROFESSION_BONUS: PROFESSION_BONUS,
    offersFor: offersFor,
    levelForTrades: levelForTrades,
    canTrade: canTrade,
    shortfall: shortfall,
    applyTrade: applyTrade
  };
})(typeof window !== 'undefined' ? window : globalThis);
