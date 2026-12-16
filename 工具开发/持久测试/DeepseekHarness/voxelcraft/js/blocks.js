/* VoxelCraft - blocks.js
 * 方块注册表 + 纹理图集布局。不依赖 DOM。
 */
(function (root) {
  'use strict';
  var VC = root.VC;

  // 图集: 8x8 个格子, 每格 64px, 内容 32px, 四周 16px 边缘复制以避免 mipmap 渗色。
  var Atlas = VC.Atlas = {
    SIZE: 1024,
    GRID: 16,
    CELL: 64,
    TILE: 32,
    PAD: 16,
    uv: function (tile) {
      var col = tile % Atlas.GRID, row = (tile / Atlas.GRID) | 0;
      var cell = 1 / Atlas.GRID, inset = Atlas.PAD / Atlas.SIZE, tsz = Atlas.TILE / Atlas.SIZE;
      var u0 = col * cell + inset, v0 = row * cell + inset;
      return [u0, v0, u0 + tsz, v0 + tsz];
    },
    iconRect: function (tile) {
      var col = tile % Atlas.GRID, row = (tile / Atlas.GRID) | 0;
      return [col * Atlas.CELL + Atlas.PAD, row * Atlas.CELL + Atlas.PAD, Atlas.TILE, Atlas.TILE];
    }
  };

  var ID = {
    AIR: 0,
    GRASS: 1,
    DIRT: 2,
    STONE: 3,
    COBBLESTONE: 4,
    SAND: 5,
    SANDSTONE: 6,
    GRAVEL: 7,
    LOG: 8,
    LEAVES: 9,
    PLANKS: 10,
    GLASS: 11,
    BRICK: 12,
    WATER: 13,
    SNOWGRASS: 14,
    BEDROCK: 15,
    COAL_ORE: 16,
    IRON_ORE: 17,
    GOLD_ORE: 18,
    DIAMOND_ORE: 19,
    CACTUS: 20,
    GLOWSTONE: 21,
    OBSIDIAN: 22,
    TORCH: 23,
    CRAFTING_TABLE: 24,
    FURNACE: 25,
    FURNACE_LIT: 26,
    CHEST: 27,
    WOOL: 28,
    BED: 29,
    FARMLAND: 30,
    WHEAT0: 31,
    WHEAT1: 32,
    WHEAT2: 33,
    WHEAT3: 34,
    BREWING_STAND: 35,
    BOOKSHELF: 36,
    TALL_GRASS: 37,
    BEACON: 38,
    SPAWNER: 39,
    TNT: 40,
    TNT_ACTIVE: 41,
    DOOR: 42,
    DOOR_UPPER: 43,
    DOOR_OPEN: 44,
    DOOR_OPEN_UPPER: 45,
    FENCE: 46,
    SLAB: 47,
    STAIRS_N: 48,
    STAIRS_E: 49,
    STAIRS_S: 50,
    STAIRS_W: 51,
    HOPPER: 52,
    DOOR_E: 53,
    DOOR_S: 54,
    DOOR_W: 55,
    DOOR_E_UPPER: 56,
    DOOR_S_UPPER: 57,
    DOOR_W_UPPER: 58,
    DOOR_E_OPEN: 59,
    DOOR_S_OPEN: 60,
    DOOR_W_OPEN: 61,
    DOOR_E_OPEN_UPPER: 62,
    DOOR_S_OPEN_UPPER: 63,
    DOOR_W_OPEN_UPPER: 64,
    PLATE: 65,
    REDSTONE_ORE: 66,
    WIRE: 67,
    WIRE_ON: 68,
    LEVER: 69,
    LEVER_ON: 70,
    BUTTON: 71,
    BUTTON_ON: 72,
    REDSTONE_TORCH: 73,
    REDSTONE_BLOCK: 74,
    LAMP: 75,
    LAMP_ON: 76,
    REPEATER_N: 77,
    REPEATER_E: 78,
    REPEATER_S: 79,
    REPEATER_W: 80,
    REPEATER_ON_N: 81,
    REPEATER_ON_E: 82,
    REPEATER_ON_S: 83,
    REPEATER_ON_W: 84,
    RAIL_X: 85,
    RAIL_Z: 86,
    POWERED_RAIL_X: 87,
    POWERED_RAIL_Z: 88,
    POWERED_RAIL_X_ON: 89,
    POWERED_RAIL_Z_ON: 90,
    ENCHANT_TABLE: 91,
    ANVIL: 92,
    NETHERRACK: 93,
    SOUL_SAND: 94,
    PORTAL: 95,
    LAVA: 96,
    NETHER_BRICK: 97,
    END_STONE: 98,
    END_PORTAL: 99
  };

  var LIST = [];

  function reg(id, name, opts) {
    opts = opts || {};
    var tex = opts.tex == null ? 0 : opts.tex;
    if (typeof tex === 'number') tex = [tex, tex, tex];
    LIST[id] = {
      id: id,
      name: name,
      tex: tex, // [顶, 底, 侧]
      solid: opts.solid !== false,
      opaque: opts.opaque !== false,     // 不透明: 遮挡相邻面 & 参与 AO
      liquid: !!opts.liquid,
      transparent: !!opts.transparent,   // 放入半透明渲染通道
      cross: !!opts.cross,               // 十字交叉方块 (火把等)
      door: !!opts.door,                 // 薄门板网格
      open: !!opts.open,                 // 门是否打开
      fence: !!opts.fence,               // 栅栏立柱+横杆网格
      slab: !!opts.slab,                 // 半砖 (下半)
      stairs: !!opts.stairs,             // 楼梯
      hopper: !!opts.hopper,             // 漏斗 (非实体, 自动传输)
      plate: !!opts.plate,               // 压力板
      wire: !!opts.wire,                 // 红石线
      lever: !!opts.lever,               // 拉杆
      button: !!opts.button,             // 按钮
      redstone: !!opts.redstone,         // 参与红石更新
      lamp: !!opts.lamp,                 // 红石灯 (被供电时点亮)
      repeater: !!opts.repeater,         // 红石中继器 (单向放大)
      rail: !!opts.rail,                 // 铁轨
      poweredRail: !!opts.poweredRail,   // 动力铁轨
      portal: !!opts.portal,             // 下界传送门
      orient: opts.orient || 'n',        // 门/楼梯/中继器朝向
      light: opts.light || 0,
      color: opts.color || '#808080',
      hardness: opts.hardness == null ? 1 : opts.hardness
    };
  }

  reg(ID.AIR, '空气', { solid: false, opaque: false, tex: 0 });
  reg(ID.GRASS, '草方块', { tex: [0, 2, 1], color: '#7cb34a' });
  reg(ID.DIRT, '泥土', { tex: 2, color: '#8a5f3c' });
  reg(ID.STONE, '石头', { tex: 3, color: '#8a8a8a' });
  reg(ID.COBBLESTONE, '圆石', { tex: 4, color: '#7a7a7a' });
  reg(ID.SAND, '沙子', { tex: 5, color: '#e0d3a0' });
  reg(ID.SANDSTONE, '砂岩', { tex: 6, color: '#d8c894' });
  reg(ID.GRAVEL, '砂砾', { tex: 7, color: '#8d8782' });
  reg(ID.LOG, '橡木原木', { tex: [9, 9, 8], color: '#6b4d2f' });
  reg(ID.LEAVES, '树叶', { tex: 10, color: '#3f8f3a' });
  reg(ID.PLANKS, '木板', { tex: 11, color: '#b08350' });
  reg(ID.GLASS, '玻璃', { tex: 12, opaque: false, transparent: true, color: '#bfe8f5' });
  reg(ID.BRICK, '砖块', { tex: 13, color: '#9a4a3e' });
  reg(ID.WATER, '水', { tex: 14, solid: false, opaque: false, transparent: true, liquid: true, color: '#3a6fd0' });
  reg(ID.SNOWGRASS, '雪地草块', { tex: [15, 2, 16], color: '#e8f2f8' });
  reg(ID.BEDROCK, '基岩', { tex: 17, color: '#3c3c40', hardness: -1 });
  reg(ID.COAL_ORE, '煤矿石', { tex: 18, color: '#5f5f5f' });
  reg(ID.IRON_ORE, '铁矿石', { tex: 19, color: '#7a6a5a' });
  reg(ID.GOLD_ORE, '金矿石', { tex: 20, color: '#8a7a3a' });
  reg(ID.DIAMOND_ORE, '钻石矿石', { tex: 21, color: '#5fa8a8' });
  reg(ID.CACTUS, '仙人掌', { tex: [23, 23, 22], color: '#4f8f3f' });
  reg(ID.GLOWSTONE, '萤石', { tex: 24, light: 1, color: '#e8c86a' });
  reg(ID.OBSIDIAN, '黑曜石', { tex: 25, color: '#241c33', hardness: 3 });
  reg(ID.TORCH, '火把', {
    tex: 48, solid: false, opaque: false, cross: true,
    light: 1, color: '#e8b34a', hardness: 0.05
  });
  reg(ID.CRAFTING_TABLE, '工作台', { tex: [53, 54, 54], color: '#b08350', hardness: 2 });
  reg(ID.FURNACE, '熔炉', { tex: [56, 56, 57], color: '#7a7a80', hardness: 3 });
  reg(ID.FURNACE_LIT, '燃烧的熔炉', { tex: [56, 56, 58], light: 1, color: '#c08040', hardness: 3 });
  reg(ID.CHEST, '箱子', { tex: [68, 68, 67], color: '#a8783e', hardness: 2.5 });
  reg(ID.WOOL, '羊毛', { tex: 76, color: '#ececec', hardness: 0.8 });
  reg(ID.BED, '床', { tex: [88, 89, 89], color: '#c23c48', hardness: 0.2 });
  reg(ID.FARMLAND, '耕地', { tex: [77, 2, 2], color: '#6b4a2f', hardness: 0.6 });
  reg(ID.WHEAT0, '小麦幼苗', { tex: 78, solid: false, opaque: false, cross: true, hardness: 0 });
  reg(ID.WHEAT1, '小麦', { tex: 79, solid: false, opaque: false, cross: true, hardness: 0 });
  reg(ID.WHEAT2, '小麦', { tex: 80, solid: false, opaque: false, cross: true, hardness: 0 });
  reg(ID.WHEAT3, '成熟小麦', { tex: 81, solid: false, opaque: false, cross: true, hardness: 0 });
  reg(ID.BREWING_STAND, '酿造台', { tex: 180, solid: true, opaque: true, light: 1, hardness: 2.5, color: '#8a5a2a' });
  reg(ID.BOOKSHELF, '书架', { tex: 183, solid: true, opaque: true, hardness: 1.5, color: '#8a6a3a' });
  reg(ID.TALL_GRASS, '高草', { tex: 92, solid: false, opaque: false, cross: true, hardness: 0 });
  reg(ID.BEACON, '信标', { tex: 179, solid: true, opaque: true, light: 1, hardness: 3, color: '#4ff0d8' });
  reg(ID.SPAWNER, '刷怪笼', { tex: 94, color: '#2a2a2e', hardness: 3 });
  reg(ID.TNT, 'TNT', { tex: [96, 96, 95], color: '#c83c30', hardness: 0.3 });
  reg(ID.TNT_ACTIVE, '点燃的 TNT', { tex: [96, 96, 97], light: 1, color: '#e8e0c0', hardness: 0.3 });
  reg(ID.DOOR, '木门', { tex: [98, 98, 98], solid: true, opaque: false, door: true, orient: 'n', hardness: 3, color: '#b08350' });
  reg(ID.DOOR_UPPER, '木门', { tex: [99, 99, 99], solid: true, opaque: false, door: true, orient: 'n', hardness: 3, color: '#b08350' });
  reg(ID.DOOR_OPEN, '打开的木门', { tex: [98, 98, 98], solid: false, opaque: false, door: true, orient: 'n', open: true, hardness: 3, color: '#b08350' });
  reg(ID.DOOR_OPEN_UPPER, '打开的木门', { tex: [99, 99, 99], solid: false, opaque: false, door: true, orient: 'n', open: true, hardness: 3, color: '#b08350' });

  // 四向木门变体
  var DOOR_LAYOUT = {
    n: { lower: 42, upper: 43, openLower: 44, openUpper: 45 },
    e: { lower: 53, upper: 56, openLower: 59, openUpper: 62 },
    s: { lower: 54, upper: 57, openLower: 60, openUpper: 63 },
    w: { lower: 55, upper: 58, openLower: 61, openUpper: 64 }
  };
  ['e', 's', 'w'].forEach(function (ori) {
    var L = DOOR_LAYOUT[ori];
    reg(L.lower, '木门', { tex: [98, 98, 98], solid: true, opaque: false, door: true, orient: ori, hardness: 3, color: '#b08350' });
    reg(L.upper, '木门', { tex: [99, 99, 99], solid: true, opaque: false, door: true, orient: ori, hardness: 3, color: '#b08350' });
    reg(L.openLower, '打开的木门', { tex: [98, 98, 98], solid: false, opaque: false, door: true, orient: ori, open: true, hardness: 3, color: '#b08350' });
    reg(L.openUpper, '打开的木门', { tex: [99, 99, 99], solid: false, opaque: false, door: true, orient: ori, open: true, hardness: 3, color: '#b08350' });
  });
  reg(ID.PLATE, '木质压力板', { tex: 104, solid: false, opaque: false, plate: true, hardness: 0.5, color: '#b08350' });
  reg(ID.REDSTONE_ORE, '红石矿石', { tex: 105, hardness: 3, color: '#8a4a4a' });
  reg(ID.WIRE, '红石线', { tex: 106, solid: false, opaque: false, wire: true, redstone: true, hardness: 0, color: '#8a2a2a' });
  reg(ID.WIRE_ON, '红石线 (通电)', { tex: 107, solid: false, opaque: false, wire: true, redstone: true, hardness: 0, color: '#e04040' });
  reg(ID.LEVER, '拉杆', { tex: 108, solid: false, opaque: false, lever: true, redstone: true, hardness: 0.5, color: '#a08060' });
  reg(ID.LEVER_ON, '拉杆 (开)', { tex: 109, solid: false, opaque: false, lever: true, redstone: true, hardness: 0.5, color: '#e0c060' });
  reg(ID.BUTTON, '按钮', { tex: 110, solid: false, opaque: false, button: true, redstone: true, hardness: 0.5, color: '#a08060' });
  reg(ID.BUTTON_ON, '按钮 (按下)', { tex: 111, solid: false, opaque: false, button: true, redstone: true, hardness: 0.5, color: '#e0c060' });
  reg(ID.REDSTONE_TORCH, '红石火把', { tex: 112, solid: false, opaque: false, cross: true, redstone: true, light: 1, hardness: 0, color: '#c04040' });
  reg(ID.REDSTONE_BLOCK, '红石块', { tex: 113, redstone: true, hardness: 1, color: '#b03838' });
  reg(ID.LAMP, '红石灯', { tex: 114, solid: true, opaque: true, lamp: true, redstone: true, hardness: 0.3, color: '#8a5a30' });
  reg(ID.LAMP_ON, '红石灯 (亮)', { tex: 115, solid: true, opaque: true, lamp: true, redstone: true, light: 1, hardness: 0.3, color: '#ffd878' });

  var REPEATER_LAYOUT = {
    n: { off: 77, on: 81 },
    e: { off: 78, on: 82 },
    s: { off: 79, on: 83 },
    w: { off: 80, on: 84 }
  };
  ['n', 'e', 's', 'w'].forEach(function (ori) {
    var L = REPEATER_LAYOUT[ori];
    reg(L.off, '红石中继器', { tex: 116, solid: false, opaque: false, repeater: true, redstone: true, orient: ori, hardness: 0.5, color: '#8a6a50' });
    reg(L.on, '红石中继器 (通电)', { tex: 117, solid: false, opaque: false, repeater: true, redstone: true, orient: ori, hardness: 0.5, color: '#ff9060' });
  });
  reg(ID.RAIL_X, '铁轨', { tex: 118, solid: false, opaque: false, rail: true, orient: 'x', hardness: 0.7, color: '#8a8a90' });
  reg(ID.RAIL_Z, '铁轨', { tex: 118, solid: false, opaque: false, rail: true, orient: 'z', hardness: 0.7, color: '#8a8a90' });
  reg(ID.POWERED_RAIL_X, '动力铁轨', { tex: 123, solid: false, opaque: false, rail: true, poweredRail: true, redstone: true, orient: 'x', hardness: 0.7, color: '#d8b040' });
  reg(ID.POWERED_RAIL_Z, '动力铁轨', { tex: 123, solid: false, opaque: false, rail: true, poweredRail: true, redstone: true, orient: 'z', hardness: 0.7, color: '#d8b040' });
  reg(ID.POWERED_RAIL_X_ON, '动力铁轨 (通电)', { tex: 124, solid: false, opaque: false, rail: true, poweredRail: true, redstone: true, orient: 'x', hardness: 0.7, color: '#ffe060' });
  reg(ID.POWERED_RAIL_Z_ON, '动力铁轨 (通电)', { tex: 124, solid: false, opaque: false, rail: true, poweredRail: true, redstone: true, orient: 'z', hardness: 0.7, color: '#ffe060' });
  reg(ID.ENCHANT_TABLE, '附魔台', { tex: 125, solid: true, opaque: true, hardness: 3, color: '#6a4a8a' });
  reg(ID.ANVIL, '铁砧', { tex: 129, solid: true, opaque: true, hardness: 4, color: '#5a5a62' });
  reg(ID.NETHERRACK, '下界岩', { tex: 134, hardness: 0.4, color: '#7a2a2a' });
  reg(ID.SOUL_SAND, '灵魂沙', { tex: 135, hardness: 0.5, color: '#6a4a2a' });
  reg(ID.PORTAL, '下界传送门', { tex: 136, solid: false, opaque: false, transparent: true, light: 1, portal: true, hardness: 0.1, color: '#a05aff' });
  reg(ID.LAVA, '岩浆', { tex: 138, solid: false, opaque: false, transparent: true, liquid: true, light: 1, hardness: 100, color: '#ff6a1a' });
  reg(ID.NETHER_BRICK, '下界砖块', { tex: 148, hardness: 2, color: '#5a2a2a' });
  reg(ID.END_STONE, '末地石', { tex: 154, hardness: 3, color: '#d8d8a8' });
  reg(ID.END_PORTAL, '末地传送门', { tex: 155, solid: false, opaque: false, transparent: true, light: 1, portal: true, hardness: 0.1, color: '#201030' });
  reg(ID.FENCE, '木栅栏', { tex: 100, solid: true, opaque: false, fence: true, hardness: 1.5, color: '#b08350' });
  reg(ID.SLAB, '木台阶', { tex: 101, solid: true, opaque: false, slab: true, hardness: 2, color: '#b08350' });
  reg(ID.STAIRS_N, '木楼梯', { tex: 101, solid: true, opaque: false, stairs: true, orient: 'n', hardness: 2, color: '#b08350' });
  reg(ID.STAIRS_E, '木楼梯', { tex: 101, solid: true, opaque: false, stairs: true, orient: 'e', hardness: 2, color: '#b08350' });
  reg(ID.STAIRS_S, '木楼梯', { tex: 101, solid: true, opaque: false, stairs: true, orient: 's', hardness: 2, color: '#b08350' });
  reg(ID.STAIRS_W, '木楼梯', { tex: 101, solid: true, opaque: false, stairs: true, orient: 'w', hardness: 2, color: '#b08350' });
  reg(ID.HOPPER, '漏斗', { tex: [103, 102, 102], solid: false, opaque: false, hopper: true, hardness: 3, color: '#5a5a60' });

  var Blocks = VC.Blocks = {
    ID: ID,
    LIST: LIST,
    get: function (id) { return LIST[id] || LIST[0]; },
    isSolid: function (id) { var d = LIST[id]; return !!(d && d.solid); },
    isOpaque: function (id) { var d = LIST[id]; return !!(d && d.opaque); },
    isLiquid: function (id) { var d = LIST[id]; return !!(d && d.liquid); },
    isTransparent: function (id) { var d = LIST[id]; return !!(d && d.transparent); },
    isReplaceable: function (id) { return id === ID.AIR || id === ID.WATER; },
    // 玩家碰撞盒 (局部坐标); 非实体方块返回 null
    collisionBoxes: function (id) {
      var d = LIST[id];
      if (!d || !d.solid) return null;
      if (d.slab) return [[0, 0, 0, 1, 0.5, 1]];
      if (d.stairs) {
        var boxes = [[0, 0, 0, 1, 0.5, 1]];
        if (d.orient === 'n') boxes.push([0, 0.5, 0, 1, 1, 0.5]);
        else if (d.orient === 'e') boxes.push([0.5, 0.5, 0, 1, 1, 1]);
        else if (d.orient === 's') boxes.push([0, 0.5, 0.5, 1, 1, 1]);
        else boxes.push([0, 0.5, 0, 0.5, 1, 1]);
        return boxes;
      }
      return [[0, 0, 0, 1, 1, 1]];
    },
    stairsForYaw: function (yaw) {
      var sx = Math.sin(yaw), cz = Math.cos(yaw);
      if (Math.abs(sx) > Math.abs(cz)) return sx > 0 ? ID.STAIRS_E : ID.STAIRS_W;
      return cz < 0 ? ID.STAIRS_S : ID.STAIRS_N;
    },
    doorLayout: DOOR_LAYOUT,
    doorForYaw: function (yaw) {
      var sx = Math.sin(yaw), cz = Math.cos(yaw);
      if (Math.abs(sx) > Math.abs(cz)) return sx > 0 ? 'e' : 'w';
      return cz < 0 ? 's' : 'n';
    },
    doorInfo: function (id) {
      for (var ori in DOOR_LAYOUT) {
        if (!Object.prototype.hasOwnProperty.call(DOOR_LAYOUT, ori)) continue;
        var L = DOOR_LAYOUT[ori];
        if (id === L.lower) return { orient: ori, upper: false, open: false };
        if (id === L.upper) return { orient: ori, upper: true, open: false };
        if (id === L.openLower) return { orient: ori, upper: false, open: true };
        if (id === L.openUpper) return { orient: ori, upper: true, open: true };
      }
      return null;
    },
    doorVariantIds: function (orient, open) {
      var L = DOOR_LAYOUT[orient] || DOOR_LAYOUT.n;
      return open ? [L.openLower, L.openUpper] : [L.lower, L.upper];
    },
    repeaterLayout: REPEATER_LAYOUT,
    repeaterForYaw: function (yaw) {
      var sx = Math.sin(yaw), cz = Math.cos(yaw);
      if (Math.abs(sx) > Math.abs(cz)) return sx > 0 ? 'e' : 'w';
      return cz < 0 ? 's' : 'n';
    },
    repeaterIds: function (orient, on) {
      var L = REPEATER_LAYOUT[orient] || REPEATER_LAYOUT.n;
      return on ? L.on : L.off;
    },
    repeaterInfo: function (id) {
      for (var ori in REPEATER_LAYOUT) {
        if (!Object.prototype.hasOwnProperty.call(REPEATER_LAYOUT, ori)) continue;
        var L = REPEATER_LAYOUT[ori];
        if (id === L.off) return { orient: ori, on: false };
        if (id === L.on) return { orient: ori, on: true };
      }
      return null;
    },
    repeaterDir: function (orient) {
      if (orient === 'n') return { x: 0, z: -1 };
      if (orient === 'e') return { x: 1, z: 0 };
      if (orient === 's') return { x: 0, z: 1 };
      return { x: -1, z: 0 };
    },
    placeable: function () {
      var out = [];
      for (var i = 1; i < LIST.length; i++) {
        if (i === ID.AIR || i === ID.BEDROCK || i === ID.FURNACE_LIT || i === ID.TNT_ACTIVE) continue;
        if (i === ID.WIRE_ON || i === ID.LEVER_ON || i === ID.BUTTON_ON) continue;
        if (i === ID.LAMP_ON) continue;
        if (i >= ID.REPEATER_ON_N && i <= ID.REPEATER_ON_W) continue;
        if (i >= ID.REPEATER_E && i <= ID.REPEATER_W) continue;
        if (i === ID.RAIL_Z) continue;
        if (i === ID.POWERED_RAIL_Z || i === ID.POWERED_RAIL_X_ON || i === ID.POWERED_RAIL_Z_ON) continue;
        if (i === ID.PORTAL || i === ID.LAVA || i === ID.END_PORTAL) continue;
        if (LIST[i] && LIST[i].door && i !== ID.DOOR) continue;
        if (i >= ID.STAIRS_E && i <= ID.STAIRS_W) continue;
        if (i >= ID.WHEAT0 && i <= ID.WHEAT3) continue;
        if (LIST[i]) out.push(i);
      }
      return out;
    },
    tileOf: function (id, face) {
      // face: 0 顶 / 1 底 / 2 侧
      var d = LIST[id] || LIST[0];
      return d.tex[face];
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
