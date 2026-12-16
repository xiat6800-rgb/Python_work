/* VoxelCraft - smelting.js
 * 熔炉冶炼: 配方表 / 燃料表 / 燃烧与烹饪状态机。
 * 纯逻辑模块：不依赖 DOM，也不依赖 renderer / ui / main，可在 Node 中加载测试。
 * 依赖: blocks.js / items.js 的 ID 表；某个 ID 暂缺时退回内置兜底数值。
 * 加载顺序应位于 items.js 之后。state 为纯数据对象（无方法），UI/存档可直接读写与 JSON 序列化。
 *
 * API:
 *   VC.Smelting.SMELT_TIME                 每冶炼一个物品耗时（秒）
 *   VC.Smelting.RECIPES                    输入 id -> { id, count }
 *   VC.Smelting.FUEL                       燃料 id -> 燃烧秒数
 *   VC.Smelting.isFuel(id) -> bool
 *   VC.Smelting.fuelTime(id) -> seconds (非燃料返回 0)
 *   VC.Smelting.outputFor(inputId) -> { id, count } | null（返回拷贝）
 *   VC.Smelting.createState() -> 空熔炉状态
 *   VC.Smelting.canSmelt(state) -> bool
 *   VC.Smelting.tick(state, dt) -> { smelted, litStarted, litStopped }
 * 另导出解析后的 ID 快照 IDS（供 UI 层切换 FURNACE / FURNACE_LIT 等方块使用）。
 */
(function (root) {
  'use strict';
  var VC = root.VC = root.VC || {};
  var B = VC.Blocks || {};
  var Items = VC.Items || {};
  var BID = B.ID || {};
  var IID = Items.ID || {};

  // ===============================================================
  // 1. 常量
  // ===============================================================

  var SMELT_TIME = 3;   // 每冶炼一个物品耗时（秒）
  var MAX_STACK = 64;   // 输出槽最大堆叠数
  var MAX_STEP = 1;     // tick 内部单步最大秒数（dt<=1 时只有一步）
  var MAX_DT = 60;      // 防御性 dt 上限，避免异常值造成超长循环
  var EPS = 1e-9;       // 浮点累计容差（3 秒进度判定用）

  // ===============================================================
  // 2. ID 解析（运行时优先，缺失时兜底）
  // ===============================================================

  // 读取方块 ID：blocks.js 已定义则用运行时值，否则退回兜底数值
  // （主开发者会同时新增 FURNACE / FURNACE_LIT 等方块）
  function blockId(name, fallback) {
    var v = BID[name];
    return (typeof v === 'number' && v > 0) ? v : fallback;
  }

  // 读取物品 ID：items.js 已定义则用运行时值，否则退回兜底数值
  // （主开发者会同时新增 RAW_IRON / RAW_GOLD / COOKED_PORKCHOP / CHARCOAL）
  function itemId(name, fallback) {
    var v = IID[name];
    return (typeof v === 'number' && v > 0) ? v : fallback;
  }

  // 解析后的 ID 表：便于 UI / 游戏层引用，也方便排查兜底是否生效
  var IDS = {
    // 方块
    SAND: blockId('SAND', 5),
    STONE: blockId('STONE', 3),
    COBBLESTONE: blockId('COBBLESTONE', 4),
    GLASS: blockId('GLASS', 11),
    LOG: blockId('LOG', 8),
    PLANKS: blockId('PLANKS', 10),
    FURNACE: blockId('FURNACE', 25),
    FURNACE_LIT: blockId('FURNACE_LIT', 26),
    // 物品
    RAW_PORKCHOP: itemId('RAW_PORKCHOP', 123),
    COOKED_PORKCHOP: itemId('COOKED_PORKCHOP', 127),
    MUTTON: itemId('MUTTON', 137),
    COOKED_MUTTON: itemId('COOKED_MUTTON', 138),
    BEEF: itemId('BEEF', 139),
    COOKED_BEEF: itemId('COOKED_BEEF', 140),
    RAW_IRON: itemId('RAW_IRON', 125),
    RAW_GOLD: itemId('RAW_GOLD', 126),
    IRON_INGOT: itemId('IRON_INGOT', 103),
    GOLD_INGOT: itemId('GOLD_INGOT', 104),
    COAL: itemId('COAL', 102),
    CHARCOAL: itemId('CHARCOAL', 128),
    STICK: itemId('STICK', 100),
    APPLE: itemId('APPLE', 101)
  };

  // ===============================================================
  // 3. 配方表与燃料表
  // ===============================================================

  // 冶炼配方: 输入 id -> 产物 { id, count }
  var RECIPES = {};
  function recipe(inputId, outputId, count) {
    inputId = inputId | 0;
    outputId = outputId | 0;
    if (inputId <= 0 || outputId <= 0) return;
    RECIPES[inputId] = { id: outputId, count: count == null ? 1 : count };
  }

  recipe(IDS.RAW_IRON, IDS.IRON_INGOT, 1);        // 粗铁 -> 铁锭
  recipe(IDS.RAW_GOLD, IDS.GOLD_INGOT, 1);        // 粗金 -> 金锭
  recipe(IDS.RAW_PORKCHOP, IDS.COOKED_PORKCHOP, 1); // 生猪排 -> 熟猪排
  recipe(IDS.MUTTON, IDS.COOKED_MUTTON, 1);         // 生羊肉 -> 熟羊肉
  recipe(IDS.BEEF, IDS.COOKED_BEEF, 1);             // 生牛肉 -> 熟牛肉
  recipe(155, 156, 1);
  recipe(158, 159, 1);
  recipe(IDS.SAND, IDS.GLASS, 1);                 // 沙子 -> 玻璃
  recipe(IDS.COBBLESTONE, IDS.STONE, 1);          // 圆石 -> 石头
  recipe(IDS.LOG, IDS.CHARCOAL, 1);               // 原木 -> 木炭

  // 燃料燃烧时间（秒/个）；未列出的物品不是燃料
  var FUEL = {};
  function fuel(fuelId, seconds) {
    fuelId = fuelId | 0;
    if (fuelId <= 0 || !(seconds > 0)) return;
    FUEL[fuelId] = seconds;
  }

  fuel(IDS.COAL, 24);
  fuel(IDS.CHARCOAL, 24);
  fuel(IDS.PLANKS, 6);
  fuel(IDS.LOG, 6);
  fuel(IDS.STICK, 2);

  // ===============================================================
  // 4. 查询 API（全部容错，非法输入返回合理默认值）
  // ===============================================================

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  // 是否为有效燃料
  function isFuel(id) {
    var i = id | 0;
    return i > 0 && has(FUEL, i);
  }

  // 燃料燃烧秒数；非燃料返回 0
  function fuelTime(id) {
    var i = id | 0;
    if (i <= 0 || !has(FUEL, i)) return 0;
    var t = FUEL[i];
    return (typeof t === 'number' && t > 0) ? t : 0;
  }

  // 冶炼产物；无配方返回 null。返回独立拷贝，外部修改不会污染配方表
  function outputFor(inputId) {
    var i = inputId | 0;
    if (i <= 0 || !has(RECIPES, i)) return null;
    var r = RECIPES[i];
    if (!r) return null;
    return { id: r.id, count: r.count };
  }

  // ===============================================================
  // 5. 状态工具
  // ===============================================================

  // 槽位清洗: 空 / 非法 id / 数量<=0 一律视为空槽；非整数数量向下取整
  // 注意: 这里就地修整传入的槽位对象（UI 可能持有同一引用）
  function cleanSlot(slot) {
    if (!slot || slot.id == null) return null;
    var id = slot.id | 0;
    var count = Math.floor(slot.count);
    if (id <= 0 || !isFinite(count) || count <= 0) return null;
    slot.id = id;
    slot.count = count;
    return slot;
  }

  function numberOr(value, fallback) {
    return (typeof value === 'number' && isFinite(value)) ? value : fallback;
  }

  // 补齐并规整状态字段：state 由 UI/存档直接读写，可能缺字段或被 JSON 还原
  function ensureState(state) {
    var burn = numberOr(state.burn, 0);
    state.burn = burn > 0 ? burn : 0;
    var burnMax = numberOr(state.burnMax, 0);
    state.burnMax = burnMax > 0 ? burnMax : 0;
    var cook = numberOr(state.cook, 0);
    state.cook = cook > 0 ? cook : 0;
    // lit 缺失/非法时按 burn>0 推导；明确的布尔值则保留
    if (typeof state.lit !== 'boolean') state.lit = state.burn > 0;
    state.input = cleanSlot(state.input);
    state.fuel = cleanSlot(state.fuel);
    state.output = cleanSlot(state.output);
    return state;
  }

  // 输出槽能否再放入 out: 空槽可放；同 id 且合并后不超过堆叠上限也可放
  function canHoldOutput(slot, out) {
    if (!out) return false;
    if (!slot || slot.id == null) return true;
    var id = slot.id | 0;
    var count = Math.floor(slot.count);
    if (id <= 0 || !isFinite(count) || count <= 0) return true; // 视作空槽
    if (id !== out.id) return false;
    return count + out.count <= MAX_STACK;
  }

  // 是否具备冶炼条件（只看输入/配方/输出容量，与燃料无关）
  function canSmelt(state) {
    if (!state || typeof state !== 'object') return false;
    var input = state.input;
    if (!input || input.id == null) return false;
    var id = input.id | 0;
    var count = Math.floor(input.count);
    if (id <= 0 || !isFinite(count) || count <= 0) return false;
    var out = outputFor(id);
    if (!out) return false;
    return canHoldOutput(state.output, out);
  }

  // 新建空熔炉状态。槽位为 null 或 { id, count }（count>0），由 UI/游戏层直接读写
  function createState() {
    return {
      input: null,  // 输入槽
      fuel: null,   // 燃料槽
      output: null, // 产物槽
      burn: 0,      // 当前燃料剩余燃烧时间（秒）
      burnMax: 0,   // 当前燃料总燃烧时间（秒），供 UI 绘制火焰进度
      cook: 0,      // 当前物品已冶炼时间（秒）
      lit: false    // 是否正在燃烧（供 UI 切换 FURNACE / FURNACE_LIT）
    };
  }

  // ===============================================================
  // 6. 推进（tick）
  // ===============================================================

  // 单步推进（step <= 1 秒）。严格按“递减燃烧 -> 点燃 -> 烹饪 -> 熄灭”的顺序执行
  function stepTick(state, step, ev) {
    // 1) 燃烧时间递减（不小于 0）
    if (state.burn > 0) {
      state.burn -= step;
      if (state.burn < 0) state.burn = 0;
    }

    // 2) 点燃: 有可冶炼输入 + 燃料槽有有效燃料
    if (!(state.burn > 0) && canSmelt(state)) {
      var time = state.fuel ? fuelTime(state.fuel.id) : 0;
      if (time > 0) {
        state.fuel.count -= 1;
        if (state.fuel.count <= 0) state.fuel = null; // 数量归零自动清空
        state.burnMax = time;
        state.burn = time;
        if (!state.lit) ev.litStarted = true;
        state.lit = true;
      }
    }

    // 3) 烹饪进度: 只有燃烧中且可冶炼时才累计（无输入/配方失效时 cook 保留）
    if (state.burn > 0 && canSmelt(state)) {
      state.cook += step;
      if (state.cook >= SMELT_TIME - EPS) {
        var out = outputFor(state.input.id);
        // canSmelt 已保证可容纳；这里再校验一次以防外部并发改动
        if (out && canHoldOutput(state.output, out)) {
          if (state.output && state.output.id === out.id) {
            state.output.count += out.count; // 合并到已有产物
          } else {
            state.output = { id: out.id, count: out.count };
          }
          state.input.count -= 1;
          if (state.input.count <= 0) state.input = null; // 数量归零自动清空
          state.cook = 0;
          ev.smelted = { id: out.id, count: out.count };
        }
      }
    }

    // 4) 燃烧结束自然熄灭（无输入/无燃料时也会走到这里）
    if (!(state.burn > 0) && state.lit) state.lit = false;
  }

  // 推进 dt 秒。契约上 dt 最多 1 秒且正常游戏约 0.016；
  // 内部仍按不超过 1 秒的小步拆分，异常大 dt 也不会丢失燃烧/烹饪进度，
  // 且“单步最多完成一次冶炼”的语义保持不变（3 秒/个，dt<=1 时每帧最多 1 个）。
  function tick(state, dt) {
    var ev = { smelted: null, litStarted: false, litStopped: false };
    if (!state || typeof state !== 'object') return ev; // 容错: 空 state 直接返回空事件

    ensureState(state);
    var wasLit = state.lit;

    dt = Number(dt);
    if (!isFinite(dt) || dt < 0) dt = 0;
    if (dt > MAX_DT) dt = MAX_DT;

    var left = dt;
    var steps = Math.ceil(left / MAX_STEP);
    if (steps < 1) steps = 1; // dt=0 也要走一步，以便点燃燃料
    for (var i = 0; i < steps; i++) {
      var step = left >= MAX_STEP ? MAX_STEP : left;
      left -= step;
      if (step < 0) step = 0;
      stepTick(state, step, ev);
    }

    // 熄灭事件: 本 tick 开始时在燃烧，结束时已熄灭
    ev.litStopped = wasLit && !state.lit;
    return ev;
  }

  // ===============================================================
  // 7. 导出
  // ===============================================================

  VC.Smelting = {
    SMELT_TIME: SMELT_TIME,
    RECIPES: RECIPES,
    FUEL: FUEL,
    IDS: IDS,

    isFuel: isFuel,
    fuelTime: fuelTime,
    outputFor: outputFor,
    createState: createState,
    canSmelt: canSmelt,
    tick: tick
  };
})(typeof window !== 'undefined' ? window : globalThis);
