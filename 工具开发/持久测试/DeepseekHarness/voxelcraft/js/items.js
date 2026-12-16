/* VoxelCraft - items.js
 * 物品注册表 / 背包(Inventory) / 3x3 合成(Crafting) / 挖掘规则(Mining)
 * 纯逻辑模块：不依赖 DOM，也不依赖 renderer / ui / main，可在 Node 中加载测试。
 * 依赖: blocks.js（方块表）。加载顺序应位于 blocks.js 之后。
 */
(function (root) {
  'use strict';
  var VC = root.VC = root.VC || {};
  var B = VC.Blocks || {};
  var BID = B.ID || {};

  // ===============================================================
  // 1. 物品注册表
  // ===============================================================

  // 非方块物品 ID（方块物品直接复用方块 ID 1..22）
  var ID = {
    STICK: 100,
    APPLE: 101,
    COAL: 102,
    IRON_INGOT: 103,
    GOLD_INGOT: 104,
    DIAMOND: 105,
    RAW_PORKCHOP: 123,
    ROTTEN_FLESH: 124,
    RAW_IRON: 125,
    RAW_GOLD: 126,
    COOKED_PORKCHOP: 127,
    CHARCOAL: 128,

    WOOD_PICKAXE: 110,
    STONE_PICKAXE: 111,
    IRON_PICKAXE: 112,
    DIAMOND_PICKAXE: 113,

    WOOD_AXE: 114,
    STONE_AXE: 115,
    IRON_AXE: 116,

    WOOD_SWORD: 117,
    STONE_SWORD: 118,
    IRON_SWORD: 119,

    WOOD_SHOVEL: 120,
    STONE_SHOVEL: 121,
    IRON_SHOVEL: 122,

    IRON_HELMET: 129,
    IRON_CHESTPLATE: 130,
    IRON_LEGGINGS: 131,
    IRON_BOOTS: 132,
    DIAMOND_HELMET: 133,
    DIAMOND_CHESTPLATE: 134,
    DIAMOND_LEGGINGS: 135,
    DIAMOND_BOOTS: 136,

    MUTTON: 137,
    COOKED_MUTTON: 138,
    BEEF: 139,
    COOKED_BEEF: 140,
    LEATHER: 141,
    STRING: 142,
    GUNPOWDER: 143,
    SEEDS: 144,
    WOOD_HOE: 145,
    STONE_HOE: 146,
    IRON_HOE: 147,
    WHEAT: 148,
    BREAD: 149,
    MINECART: 150,
    FLINT: 151,
    ARROW: 152,
    BOW: 153,
    FISHING_ROD: 154,
    RAW_FISH: 155,
    COOKED_FISH: 156,
    FEATHER: 157,
    RAW_CHICKEN: 158,
    COOKED_CHICKEN: 159,
    EGG: 160,
    FLINT_STEEL: 161,
    BLAZE_ROD: 162,
    GLASS_BOTTLE: 163,
    WATER_BOTTLE: 164,
    FIRE_POTION: 165,
    HEAL_POTION: 166,
    BLAZE_POWDER: 167,
    BUCKET: 168,
    WATER_BUCKET: 169,
    LAVA_BUCKET: 170,
    SUGAR: 171,
    GLOWSTONE_DUST: 172,
    SPEED_POTION: 173,
    STRENGTH_POTION: 174,
    ENDER_PEARL: 175,
    ENDER_EYE: 176,
    BONE: 177,
    ELYTRA: 178,
    DRAGON_EGG: 179,
    SHULKER_SHELL: 180,
    SHULKER_BOX: 181,
    BOAT: 182,
    CROSSBOW: 183,
    SHIELD: 184,
    SPIDER_EYE: 185,
    FERMENTED_SPIDER_EYE: 186,
    POISON_POTION: 187,
    SLOWNESS_POTION: 188,
    SLIME_BALL: 189,
    GHAST_TEAR: 190,
    GOLDEN_APPLE: 191,
    REGEN_POTION: 192,
    SADDLE: 193,
    WITHER_SKULL: 194,
    NETHER_STAR: 195,
    INK_SAC: 196,
    ARMOR_STAND: 197,
    TRIDENT: 198,
    ITEM_FRAME: 199,
    EMERALD: 200,
    COMPASS: 201,
    CLOCK: 202,
    FIREWORK_ROCKET: 203,
    TOTEM_OF_UNDYING: 204
  };

  // 非方块物品定义表: id -> { id, name, kind, tex, stack, hunger?, tool? }
  var defs = {};

  function def(id, name, kind, tex, stack, extra) {
    var d = { id: id, name: name, kind: kind, tex: tex, stack: stack };
    if (extra) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) d[k] = extra[k];
      }
    }
    defs[id] = d;
    return d;
  }

  function toolDef(id, name, tex, kind, tier, speed) {
    def(id, name, 'tool', tex, 1, {
      tool: { kind: kind, tier: tier, speed: speed }
    });
  }

  // 材料 / 食物
  def(ID.STICK, '木棍', 'material', 26, 64);
  def(ID.APPLE, '苹果', 'food', 27, 64, { hunger: 4 });
  def(ID.COAL, '煤炭', 'material', 28, 64);
  def(ID.IRON_INGOT, '铁锭', 'material', 29, 64);
  def(ID.GOLD_INGOT, '金锭', 'material', 30, 64);
  def(ID.DIAMOND, '钻石', 'material', 31, 64);
  def(ID.RAW_PORKCHOP, '生猪排', 'food', 46, 64, { hunger: 3 });
  def(ID.ROTTEN_FLESH, '腐肉', 'food', 47, 64, { hunger: 1 });
  def(ID.RAW_IRON, '粗铁', 'material', 49, 64);
  def(ID.RAW_GOLD, '粗金', 'material', 50, 64);
  def(ID.COOKED_PORKCHOP, '熟猪排', 'food', 51, 64, { hunger: 8 });
  def(ID.CHARCOAL, '木炭', 'material', 52, 64);

  // 镐: tier 1/2/3/4, speed 2/4/6/8
  toolDef(ID.WOOD_PICKAXE, '木镐', 32, 'pickaxe', 1, 2);
  toolDef(ID.STONE_PICKAXE, '石镐', 33, 'pickaxe', 2, 4);
  toolDef(ID.IRON_PICKAXE, '铁镐', 34, 'pickaxe', 3, 6);
  toolDef(ID.DIAMOND_PICKAXE, '钻石镐', 35, 'pickaxe', 4, 8);

  // 斧
  toolDef(ID.WOOD_AXE, '木斧', 36, 'axe', 1, 2);
  toolDef(ID.STONE_AXE, '石斧', 37, 'axe', 2, 4);
  toolDef(ID.IRON_AXE, '铁斧', 38, 'axe', 3, 6);

  // 剑
  toolDef(ID.WOOD_SWORD, '木剑', 39, 'sword', 1, 2);
  toolDef(ID.STONE_SWORD, '石剑', 40, 'sword', 2, 4);
  toolDef(ID.IRON_SWORD, '铁剑', 41, 'sword', 3, 6);

  // 锹
  toolDef(ID.WOOD_SHOVEL, '木锹', 42, 'shovel', 1, 2);
  toolDef(ID.STONE_SHOVEL, '石锹', 43, 'shovel', 2, 4);
  toolDef(ID.IRON_SHOVEL, '铁锹', 44, 'shovel', 3, 6);

  // 工具耐久（按材质 tier）
  var TOOL_DUR = [0, 60, 132, 251, 1562];
  Object.keys(defs).forEach(function (k) {
    var d = defs[k];
    if (d.tool) d.durability = TOOL_DUR[d.tool.tier] || 60;
  });

  // 盔甲: slot = head / chest / legs / feet
  function armorDef(id, name, tex, slot, defense, durability) {
    def(id, name, 'armor', tex, 1, {
      armor: { slot: slot, defense: defense },
      durability: durability
    });
  }
  armorDef(ID.IRON_HELMET, '铁头盔', 59, 'head', 2, 240);
  armorDef(ID.IRON_CHESTPLATE, '铁胸甲', 60, 'chest', 6, 240);
  armorDef(ID.IRON_LEGGINGS, '铁护腿', 61, 'legs', 5, 240);
  armorDef(ID.IRON_BOOTS, '铁靴子', 62, 'feet', 2, 240);
  armorDef(ID.DIAMOND_HELMET, '钻石头盔', 63, 'head', 3, 528);
  armorDef(ID.DIAMOND_CHESTPLATE, '钻石胸甲', 64, 'chest', 8, 528);
  armorDef(ID.DIAMOND_LEGGINGS, '钻石护腿', 65, 'legs', 6, 528);
  armorDef(ID.DIAMOND_BOOTS, '钻石靴子', 66, 'feet', 3, 528);

  // 动物掉落 / 材料
  def(ID.MUTTON, '生羊肉', 'food', 69, 64, { hunger: 2 });
  def(ID.COOKED_MUTTON, '熟羊肉', 'food', 70, 64, { hunger: 6 });
  def(ID.BEEF, '生牛肉', 'food', 71, 64, { hunger: 3 });
  def(ID.COOKED_BEEF, '熟牛肉', 'food', 72, 64, { hunger: 8 });
  def(ID.LEATHER, '皮革', 'material', 73, 64);
  def(ID.STRING, '线', 'material', 74, 64);
  def(ID.GUNPOWDER, '火药', 'material', 75, 64);

  // 农业
  toolDef(ID.WOOD_HOE, '木锄', 82, 'hoe', 1, 2);
  toolDef(ID.STONE_HOE, '石锄', 83, 'hoe', 2, 4);
  toolDef(ID.IRON_HOE, '铁锄', 84, 'hoe', 3, 6);
  defs[ID.WOOD_HOE].durability = 60;
  defs[ID.STONE_HOE].durability = 132;
  defs[ID.IRON_HOE].durability = 251;
  def(ID.SEEDS, '小麦种子', 'material', 85, 64);
  def(ID.WHEAT, '小麦', 'material', 86, 64);
  def(ID.BREAD, '面包', 'food', 87, 64, { hunger: 5 });
  def(ID.MINECART, '矿车', 'material', 119, 1);
  def(ID.FLINT, '燧石', 'material', 120, 64);
  def(ID.ARROW, '箭', 'material', 121, 64);
  def(ID.BOW, '弓', 'tool', 122, 1, { bow: true });
  def(ID.FISHING_ROD, '钓鱼竿', 'tool', 126, 1, { durability: 64 });
  def(ID.RAW_FISH, '生鱼', 'food', 127, 64, { hunger: 2 });
  def(ID.COOKED_FISH, '熟鱼', 'food', 128, 64, { hunger: 5 });
  def(ID.FEATHER, '羽毛', 'material', 130, 64);
  def(ID.RAW_CHICKEN, '生鸡肉', 'food', 131, 64, { hunger: 2 });
  def(ID.COOKED_CHICKEN, '熟鸡肉', 'food', 132, 64, { hunger: 6 });
  def(ID.EGG, '鸡蛋', 'material', 133, 16);
  def(ID.FLINT_STEEL, '打火石', 'tool', 137, 1, { durability: 64 });
  def(ID.BLAZE_ROD, '烈焰棒', 'material', 139, 64);
  def(ID.GLASS_BOTTLE, '玻璃瓶', 'material', 140, 16);
  def(ID.WATER_BOTTLE, '水瓶', 'material', 141, 1);
  def(ID.FIRE_POTION, '抗火药水', 'material', 142, 1, { potion: 'fire' });
  def(ID.HEAL_POTION, '治疗药水', 'material', 143, 1, { potion: 'heal' });
  def(ID.BLAZE_POWDER, '烈焰粉', 'material', 144, 64);
  def(ID.BUCKET, '铁桶', 'material', 145, 1);
  def(ID.WATER_BUCKET, '水桶', 'material', 146, 1);
  def(ID.LAVA_BUCKET, '岩浆桶', 'material', 147, 1);
  def(ID.SUGAR, '糖', 'material', 149, 64);
  def(ID.GLOWSTONE_DUST, '萤石粉', 'material', 150, 64);
  def(ID.SPEED_POTION, '迅捷药水', 'material', 151, 1, { potion: 'speed' });
  def(ID.STRENGTH_POTION, '力量药水', 'material', 152, 1, { potion: 'strength' });
  def(ID.ENDER_PEARL, '末影珍珠', 'material', 153, 16);
  def(ID.ENDER_EYE, '末影之眼', 'material', 156, 16);
  def(ID.BONE, '骨头', 'material', 157, 64);
  def(ID.ELYTRA, '鞘翅', 'armor', 159, 1, { armor: { slot: 'chest', defense: 0 }, durability: 432, elytra: true });
  def(ID.DRAGON_EGG, '龙蛋', 'material', 160, 1);
  def(ID.SHULKER_SHELL, '潜影壳', 'material', 161, 64);
  def(ID.SHULKER_BOX, '潜影盒', 'material', 162, 1, { shulkerBox: true });
  def(ID.BOAT, '船', 'material', 163, 1);
  def(ID.CROSSBOW, '弩', 'tool', 164, 1, { crossbow: true });
  def(ID.SHIELD, '盾牌', 'tool', 165, 1, { shield: true, durability: 336 });
  def(ID.SPIDER_EYE, '蜘蛛眼', 'material', 166, 64);
  def(ID.FERMENTED_SPIDER_EYE, '发酵蜘蛛眼', 'material', 167, 64);
  def(ID.POISON_POTION, '剧毒药水', 'material', 168, 1, { potion: 'poison' });
  def(ID.SLOWNESS_POTION, '迟缓药水', 'material', 169, 1, { potion: 'slowness' });
  def(ID.SLIME_BALL, '黏液球', 'material', 170, 64);
  def(ID.GHAST_TEAR, '恶魂之泪', 'material', 171, 64);
  def(ID.GOLDEN_APPLE, '金苹果', 'food', 172, 1, { goldenApple: true, food: 4 });
  def(ID.REGEN_POTION, '再生药水', 'material', 173, 1, { potion: 'regen' });
  def(ID.SADDLE, '鞍', 'material', 174, 1);
  def(ID.WITHER_SKULL, '凋灵骷髅头', 'material', 175, 64);
  def(ID.NETHER_STAR, '下界之星', 'material', 176, 1);
  def(ID.INK_SAC, '墨囊', 'material', 177, 64);
  def(ID.ARMOR_STAND, '盔甲架', 'material', 178, 1);
  def(ID.TRIDENT, '三叉戟', 'tool', 181, 1, { tool: { kind: 'sword', damage: 9 }, durability: 250 });
  def(ID.ITEM_FRAME, '物品展示框', 'material', 182, 64);
  def(ID.EMERALD, '绿宝石', 'material', 184, 64);
  def(ID.COMPASS, '指南针', 'tool', 185, 1, { compass: true });
  def(ID.CLOCK, '时钟', 'tool', 186, 1, { clock: true });
  def(ID.FIREWORK_ROCKET, '烟花火箭', 'material', 187, 64, { firework: true });
  def(ID.TOTEM_OF_UNDYING, '不死图腾', 'material', 188, 1);

  // 创造模式物品列表顺序（方块在前，非方块物品按此顺序追加）
  var ORDER = [
    ID.STICK, ID.APPLE, ID.COAL, ID.IRON_INGOT, ID.GOLD_INGOT, ID.DIAMOND,
    ID.RAW_PORKCHOP, ID.ROTTEN_FLESH,
    ID.RAW_IRON, ID.RAW_GOLD, ID.COOKED_PORKCHOP, ID.CHARCOAL,
    ID.WOOD_PICKAXE, ID.STONE_PICKAXE, ID.IRON_PICKAXE, ID.DIAMOND_PICKAXE,
    ID.WOOD_AXE, ID.STONE_AXE, ID.IRON_AXE,
    ID.WOOD_SWORD, ID.STONE_SWORD, ID.IRON_SWORD,
    ID.WOOD_SHOVEL, ID.STONE_SHOVEL, ID.IRON_SHOVEL,
    ID.IRON_HELMET, ID.IRON_CHESTPLATE, ID.IRON_LEGGINGS, ID.IRON_BOOTS,
    ID.DIAMOND_HELMET, ID.DIAMOND_CHESTPLATE, ID.DIAMOND_LEGGINGS, ID.DIAMOND_BOOTS,
    ID.MUTTON, ID.COOKED_MUTTON, ID.BEEF, ID.COOKED_BEEF,
    ID.LEATHER, ID.STRING, ID.GUNPOWDER,
    ID.WOOD_HOE, ID.STONE_HOE, ID.IRON_HOE,
    ID.SEEDS, ID.WHEAT, ID.BREAD, ID.MINECART, ID.FLINT, ID.ARROW, ID.BOW,
    ID.FISHING_ROD, ID.RAW_FISH, ID.COOKED_FISH, ID.FEATHER, ID.RAW_CHICKEN, ID.COOKED_CHICKEN, ID.EGG, ID.FLINT_STEEL, ID.BLAZE_ROD,
    ID.GLASS_BOTTLE, ID.WATER_BOTTLE, ID.FIRE_POTION, ID.HEAL_POTION, ID.BLAZE_POWDER,
    ID.BUCKET, ID.WATER_BUCKET, ID.LAVA_BUCKET, ID.SUGAR, ID.GLOWSTONE_DUST, ID.SPEED_POTION, ID.STRENGTH_POTION, ID.ENDER_PEARL, ID.ENDER_EYE, ID.BONE, ID.ELYTRA, ID.DRAGON_EGG, ID.SHULKER_SHELL, ID.SHULKER_BOX, ID.BOAT, ID.CROSSBOW, ID.SHIELD, ID.SPIDER_EYE, ID.FERMENTED_SPIDER_EYE, ID.POISON_POTION, ID.SLOWNESS_POTION, ID.SLIME_BALL, ID.GHAST_TEAR, ID.GOLDEN_APPLE, ID.REGEN_POTION, ID.SADDLE, ID.WITHER_SKULL, ID.NETHER_STAR, ID.INK_SAC, ID.ARMOR_STAND, ID.TRIDENT, ID.ITEM_FRAME, ID.EMERALD, ID.COMPASS, ID.CLOCK, ID.FIREWORK_ROCKET, ID.TOTEM_OF_UNDYING
  ];

  function isBlock(id) {
    id = id | 0;
    return id > 0 && !!B.LIST && id < B.LIST.length && !!B.LIST[id];
  }

  var Items = VC.Items = {
    ID: ID,
    defs: defs,

    // 统一获取物品描述: id=0 返回 null；方块 ID 返回动态方块物品；物品 ID 返回定义
    get: function (id) {
      id = id | 0;
      if (id === 0) return null;
      if (isBlock(id)) {
        var bd = B.LIST[id];
        return {
          id: id,
          name: bd.name,
          kind: 'block',
          blockId: id,
          tex: bd.tex[2],
          stack: 64
        };
      }
      return defs[id] || null;
    },

    // 图集 tile 编号：方块取侧面纹理，物品取定义中的 tex
    iconTile: function (id) {
      id = id | 0;
      if (isBlock(id)) return B.LIST[id].tex[2];
      var d = defs[id];
      return d ? d.tex : 0;
    },

    isBlock: isBlock,

    isFood: function (id) {
      var d = defs[id | 0];
      return !!d && d.kind === 'food';
    },

    isTool: function (id) {
      var d = defs[id | 0];
      return !!d && d.kind === 'tool';
    },

    name: function (id) {
      var d = Items.get(id);
      return d ? d.name : '';
    },

    maxStack: function (id) {
      var d = Items.get(id);
      return d ? d.stack : 0;
    },

    // 耐久的最大点数 (0 表示无耐久)
    maxDurability: function (id) {
      var d = defs[id | 0];
      return d && d.durability > 0 ? d.durability : 0;
    },

    // 盔甲信息 { slot, defense } (非盔甲返回 null)
    armorInfo: function (id) {
      var d = defs[id | 0];
      return d && d.armor ? d.armor : null;
    },

    // 创建物品堆 (工具/盔甲自动带满耐久)
    makeStack: function (id, count) {
      id = id | 0;
      var n = Math.max(1, Math.floor(count || 1));
      var st = { id: id, count: n };
      var dur = Items.maxDurability(id);
      if (dur > 0) st.dur = dur;
      return st;
    },

    stackDurability: function (stack) {
      if (!stack) return 0;
      var max = Items.maxDurability(stack.id);
      if (max <= 0) return 0;
      if (stack.dur == null || stack.dur > max) return max;
      return Math.max(0, stack.dur | 0);
    },

    // 消耗耐久, 返回 true 表示物品损坏
    wearStack: function (stack, amount) {
      if (!stack) return false;
      var max = Items.maxDurability(stack.id);
      if (max <= 0) return false;
      if (stack.dur == null || stack.dur > max) stack.dur = max;
      stack.dur = Math.max(0, stack.dur - (amount == null ? 1 : Math.max(1, amount | 0)));
      return stack.dur <= 0;
    },

    // 手持物品的近战攻击伤害（空手 1）
    attackDamage: function (id) {
      var d = defs[id | 0];
      if (!d || !d.tool) return 1;
      var t = d.tool;
      if (t.kind === 'sword') return 3 + t.tier;    // 4 / 5 / 6
      if (t.kind === 'axe') return 2 + t.tier;      // 3 / 4 / 5
      if (t.kind === 'pickaxe') return 1 + t.tier;  // 2 / 3 / 4
      if (t.kind === 'shovel') return 1 + t.tier;   // 2 / 3 / 4
      return 1;
    },

    // 创造模式物品栏: 全部可放置方块 + 全部非方块物品
    creativeList: function () {
      var out = [];
      var blocks = typeof B.placeable === 'function' ? B.placeable() : [];
      for (var i = 0; i < blocks.length; i++) out.push(blocks[i]);
      for (var j = 0; j < ORDER.length; j++) out.push(ORDER[j]);
      return out;
    }
  };

  // 工具信息查询（供挖掘规则与外部使用）
  function toolOf(itemId) {
    var d = defs[itemId | 0];
    return d && d.tool ? d.tool : null;
  }

  // ===============================================================
  // 2. 背包 Inventory（36 格，前 9 格为快捷栏）
  // ===============================================================

  function Inventory(size) {
    size = (size | 0) > 0 ? (size | 0) : 36;
    this.slots = [];
    for (var i = 0; i < size; i++) this.slots.push(null);
    this.size = this.slots.length;
  }
  VC.Inventory = Inventory;

  // 放入物品: 先堆叠到已有同 id 未满槽位，再放入空槽
  // 返回未能放入的剩余数量（0 表示全部放入）
  Inventory.prototype.add = function (id, count) {
    if (count == null) count = 1;
    count = Math.floor(count);
    if (!(count > 0)) return 0;
    id = id | 0;
    var max = Items.maxStack(id);
    if (max <= 0) return count; // 未知物品 / 空气

    var i, s, n;
    // 第一轮：堆叠到已有同 id 槽位
    for (i = 0; i < this.slots.length && count > 0; i++) {
      s = this.slots[i];
      if (!s || s.id !== id) continue;
      n = max - s.count;
      if (n <= 0) continue;
      if (n > count) n = count;
      s.count += n;
      count -= n;
    }
    // 第二轮：放入空槽（按 0..size-1）
    for (i = 0; i < this.slots.length && count > 0; i++) {
      if (this.slots[i]) continue;
      n = count > max ? max : count;
      var stNew = Items.makeStack(id, n);
      this.slots[i] = stNew;
      count -= n;
    }
    return count;
  };

  // 从指定槽位移除 count 个，返回实际移除数量
  Inventory.prototype.removeAt = function (index, count) {
    if (count == null) count = 1;
    count = Math.floor(count);
    if (!(count > 0)) return 0;
    var s = this.slots[index];
    if (!s) return 0;
    var n = s.count < count ? s.count : count;
    s.count -= n;
    if (s.count <= 0) this.slots[index] = null;
    return n;
  };

  // 统计某种物品总数
  Inventory.prototype.countOf = function (id) {
    id = id | 0;
    var total = 0;
    for (var i = 0; i < this.slots.length; i++) {
      var s = this.slots[i];
      if (s && s.id === id) total += s.count;
    }
    return total;
  };

  // 从任意槽位移除 count 个，返回实际移除数量
  Inventory.prototype.remove = function (id, count) {
    if (count == null) count = 1;
    count = Math.floor(count);
    if (!(count > 0)) return 0;
    id = id | 0;
    var removed = 0;
    for (var i = 0; i < this.slots.length && removed < count; i++) {
      var s = this.slots[i];
      if (!s || s.id !== id) continue;
      var n = count - removed;
      if (n > s.count) n = s.count;
      s.count -= n;
      removed += n;
      if (s.count <= 0) this.slots[i] = null;
    }
    return removed;
  };

  Inventory.prototype.get = function (index) {
    var s = this.slots[index];
    return s || null;
  };

  // 设置槽位：stack 为 null 清除；count <= 0 自动清除
  Inventory.prototype.set = function (index, stack) {
    if (index < 0 || index >= this.slots.length) return this;
    if (!stack || stack.id == null || !(stack.count > 0)) {
      this.slots[index] = null;
      return this;
    }
    var st = Items.makeStack(stack.id, Math.floor(stack.count));
    var max = Items.maxDurability(st.id);
    if (max > 0 && stack.dur != null) {
      st.dur = Math.max(0, Math.min(max, stack.dur | 0));
      if (st.dur <= 0) { this.slots[index] = null; return this; }
    }
    if (stack.ench) st.ench = stack.ench;
    if (stack.shulker) st.shulker = stack.shulker;
    this.slots[index] = st;
    return this;
  };

  Inventory.prototype.firstEmpty = function () {
    for (var i = 0; i < this.slots.length; i++) {
      if (!this.slots[i]) return i;
    }
    return -1;
  };

  // 序列化: 长度 size 的数组，元素为 null 或 { id, count, dur? }
  Inventory.prototype.toJSON = function () {
    var out = [];
    for (var i = 0; i < this.slots.length; i++) {
      var s = this.slots[i];
      if (!s) { out.push(null); continue; }
      var e = { id: s.id, count: s.count };
      if (s.dur != null) e.dur = s.dur;
      if (s.ench) e.ench = s.ench;
      if (s.shulker) e.shulker = s.shulker;
      out.push(e);
    }
    return out;
  };

  // 反序列化（兼容 null / undefined 元素；旧存档工具自动补满耐久）
  Inventory.prototype.fromJSON = function (arr) {
    for (var i = 0; i < this.slots.length; i++) {
      var e = arr ? arr[i] : null;
      if (e && e.id != null && e.count > 0) {
        var st = Items.makeStack(e.id, Math.floor(e.count));
        var max = Items.maxDurability(st.id);
        if (max > 0) {
          st.dur = (e.dur != null && e.dur > 0) ? Math.min(max, e.dur | 0) : max;
          if (st.dur <= 0) { this.slots[i] = null; continue; }
        }
        if (e.ench) st.ench = e.ench;
        if (e.shulker) st.shulker = e.shulker;
        this.slots[i] = st;
      } else {
        this.slots[i] = null;
      }
    }
    return this;
  };

  Inventory.prototype.clone = function () {
    var inv = new Inventory(this.slots.length);
    inv.fromJSON(this.toJSON());
    return inv;
  };

  // ===============================================================
  // 3. 合成 Crafting（3x3 工作台规则）
  // ===============================================================

  function shaped(pattern, key, out) {
    return { type: 'shaped', pattern: pattern, key: key, out: out };
  }

  function shapeless(items, out) {
    return { type: 'shapeless', items: items, out: out };
  }

  var recipes = [
    // 原木 -> 木板（无序）
    shapeless([{ id: BID.LOG, count: 1 }], { id: BID.PLANKS, count: 4 }),

    // 木棍: 两块木板竖直
    shaped(['P', 'P'], { P: BID.PLANKS }, { id: ID.STICK, count: 4 }),

    // 火把: 煤 + 木棍 -> 4 个火把
    shaped(['C', 'S'], { C: ID.COAL, S: ID.STICK }, { id: BID.TORCH, count: 4 }),
    // 木炭也能做火把
    shaped(['C', 'S'], { C: ID.CHARCOAL, S: ID.STICK }, { id: BID.TORCH, count: 4 }),

    // 工作台: 4 块木板
    shaped(['PP', 'PP'], { P: BID.PLANKS }, { id: BID.CRAFTING_TABLE, count: 1 }),

    // 熔炉: 8 块圆石围成一圈
    shaped(['CCC', 'C.C', 'CCC'], { C: BID.COBBLESTONE }, { id: BID.FURNACE, count: 1 }),

    // 箱子: 8 块木板围成一圈
    shaped(['PPP', 'P.P', 'PPP'], { P: BID.PLANKS }, { id: BID.CHEST, count: 1 }),

    // TNT: 5 火药 + 4 沙子
    shaped(['GSG', 'SGS', 'GSG'], { G: ID.GUNPOWDER, S: BID.SAND }, { id: BID.TNT, count: 1 }),

    // 木门: 6 木板 -> 3 扇
    shaped(['PP', 'PP', 'PP'], { P: BID.PLANKS }, { id: BID.DOOR, count: 3 }),

    // 木栅栏: 4 木板 + 2 木棍 -> 3 个
    shaped(['PSP', 'PSP'], { P: BID.PLANKS, S: ID.STICK }, { id: BID.FENCE, count: 3 }),

    // 木台阶: 3 木板 -> 6 个
    shaped(['PPP'], { P: BID.PLANKS }, { id: BID.SLAB, count: 6 }),

    // 木楼梯: 6 木板 -> 4 个
    shaped(['P..', 'PP.', 'PPP'], { P: BID.PLANKS }, { id: BID.STAIRS_N, count: 4 }),

    // 红石中继器: 3 石头 + 2 红石火把
    shaped(['SSS', 'T.T'], { S: BID.STONE, T: BID.REDSTONE_TORCH }, { id: BID.REPEATER_N, count: 1 }),

    // 红石火把: 木棍 + 红石线
    shaped(['S', 'R'], { S: ID.STICK, R: BID.WIRE }, { id: BID.REDSTONE_TORCH, count: 1 }),

    // 红石块: 9 红石线
    shaped(['RRR', 'RRR', 'RRR'], { R: BID.WIRE }, { id: BID.REDSTONE_BLOCK, count: 1 }),

    // 红石灯: 4 红石线 + 1 荧石
    shaped([' R ', 'RGR', ' R '], { R: BID.WIRE, G: BID.GLOWSTONE }, { id: BID.LAMP, count: 1 }),

    // 拉杆: 木棍 + 圆石
    shaped(['S', 'C'], { S: ID.STICK, C: BID.COBBLESTONE }, { id: BID.LEVER, count: 1 }),

    // 按钮: 1 圆石
    shaped(['C'], { C: BID.COBBLESTONE }, { id: BID.BUTTON, count: 1 }),

    // 木质压力板: 2 木板 -> 1 个
    shaped(['PP'], { P: BID.PLANKS }, { id: BID.PLATE, count: 1 }),

    // 羽毛箭: 羽毛 + 燧石 + 木棍 -> 4 支
    shapeless([{ id: ID.FEATHER, count: 1 }, { id: ID.FLINT, count: 1 }, { id: ID.STICK, count: 1 }], { id: ID.ARROW, count: 4 }),

    // 糖: 1 小麦 -> 2 糖
    shapeless([{ id: ID.WHEAT, count: 1 }], { id: ID.SUGAR, count: 2 }),

    // 萤石: 4 萤石粉 -> 1 萤石块
    shapeless([{ id: ID.GLOWSTONE_DUST, count: 4 }], { id: BID.GLOWSTONE, count: 1 }),

    // 迅捷药水: 水瓶 + 糖
    shapeless([{ id: ID.WATER_BOTTLE, count: 1 }, { id: ID.SUGAR, count: 1 }], { id: ID.SPEED_POTION, count: 1 }),

    // 力量药水: 水瓶 + 烈焰粉 + 萤石粉
    shapeless([{ id: ID.WATER_BOTTLE, count: 1 }, { id: ID.BLAZE_POWDER, count: 1 }, { id: ID.GLOWSTONE_DUST, count: 1 }], { id: ID.STRENGTH_POTION, count: 1 }),

    // 发酵蜘蛛眼: 蜘蛛眼 + 糖
    shapeless([{ id: ID.SPIDER_EYE, count: 1 }, { id: ID.SUGAR, count: 1 }], { id: ID.FERMENTED_SPIDER_EYE, count: 1 }),
    // 剧毒药水: 水瓶 + 蜘蛛眼
    shapeless([{ id: ID.WATER_BOTTLE, count: 1 }, { id: ID.SPIDER_EYE, count: 1 }], { id: ID.POISON_POTION, count: 1 }),
    // 迟缓药水: 水瓶 + 发酵蜘蛛眼
    shapeless([{ id: ID.WATER_BOTTLE, count: 1 }, { id: ID.FERMENTED_SPIDER_EYE, count: 1 }], { id: ID.SLOWNESS_POTION, count: 1 }),

    // 书架: 6 木板 + 3 皮革
    shapeless([{ id: BID.PLANKS, count: 6 }, { id: ID.LEATHER, count: 3 }], { id: BID.BOOKSHELF, count: 1 }),

    // 烟花火箭: 2 火药 + 糖 + 煤炭
    shapeless([{ id: ID.GUNPOWDER, count: 2 }, { id: ID.SUGAR, count: 1 }, { id: ID.COAL, count: 1 }], { id: ID.FIREWORK_ROCKET, count: 2 }),

    // 指南针: 4 铁锭 + 1 煤炭
    shapeless([{ id: ID.IRON_INGOT, count: 4 }, { id: ID.COAL, count: 1 }], { id: ID.COMPASS, count: 1 }),
    // 时钟: 4 金锭 + 1 煤炭
    shapeless([{ id: ID.GOLD_INGOT, count: 4 }, { id: ID.COAL, count: 1 }], { id: ID.CLOCK, count: 1 }),

    // 物品展示框: 8 木棍 + 1 皮革
    shapeless([{ id: ID.STICK, count: 8 }, { id: ID.LEATHER, count: 1 }], { id: ID.ITEM_FRAME, count: 1 }),

    // 三叉戟: 4 铁锭 + 1 木棍
    shapeless([{ id: ID.IRON_INGOT, count: 4 }, { id: ID.STICK, count: 1 }], { id: ID.TRIDENT, count: 1 }),

    // 酿造台: 1 烈焰棒 + 3 圆石
    shapeless([{ id: ID.BLAZE_ROD, count: 1 }, { id: BID.COBBLESTONE, count: 3 }], { id: B.ID.BREWING_STAND, count: 1 }),

    // 信标: 8 玻璃 + 下界之星 + 3 黑曜石
    shaped(['GGG', 'GSG', 'OOO'], { G: BID.GLASS, S: ID.NETHER_STAR, O: BID.OBSIDIAN }, { id: B.ID.BEACON, count: 1 }),

    // 盔甲架: 6 木棍 + 1 石头
    shapeless([{ id: ID.STICK, count: 6 }, { id: BID.STONE, count: 1 }], { id: ID.ARMOR_STAND, count: 1 }),

    // 鞍: 3 铁锭 + 2 皮革
    shapeless([{ id: ID.IRON_INGOT, count: 3 }, { id: ID.LEATHER, count: 2 }], { id: ID.SADDLE, count: 1 }),

    // 金苹果: 8 金锭 + 苹果
    shaped(['GGG', 'GAG', 'GGG'], { G: ID.GOLD_INGOT, A: ID.APPLE }, { id: ID.GOLDEN_APPLE, count: 1 }),
    // 再生药水: 水瓶 + 恶魂之泪
    shapeless([{ id: ID.WATER_BOTTLE, count: 1 }, { id: ID.GHAST_TEAR, count: 1 }], { id: ID.REGEN_POTION, count: 1 }),

    // 盾牌: 6 木板 + 1 铁锭
    shaped(['PIP', 'PPP', ' P '], { P: BID.PLANKS, I: ID.IRON_INGOT }, { id: ID.SHIELD, count: 1 }),

    // 弩: 3 木棍 + 2 线 + 1 铁锭
    shapeless([{ id: ID.STICK, count: 3 }, { id: ID.STRING, count: 2 }, { id: ID.IRON_INGOT, count: 1 }], { id: ID.CROSSBOW, count: 1 }),

    // 船: 5 木板
    shapeless([{ id: BID.PLANKS, count: 5 }], { id: ID.BOAT, count: 1 }),

    // 潜影盒: 潜影壳 + 箱子
    shapeless([{ id: ID.SHULKER_SHELL, count: 1 }, { id: BID.CHEST, count: 1 }], { id: ID.SHULKER_BOX, count: 1 }),

    // 末影之眼: 末影珍珠 + 烈焰粉
    shapeless([{ id: ID.ENDER_PEARL, count: 1 }, { id: ID.BLAZE_POWDER, count: 1 }], { id: ID.ENDER_EYE, count: 1 }),

    // 铁桶: 3 铁锭 (V 形)
    shaped(['I I', ' I '], { I: ID.IRON_INGOT }, { id: ID.BUCKET, count: 1 }),

    // 玻璃瓶: 3 玻璃块 -> 3 瓶
    shapeless([{ id: BID.GLASS, count: 3 }], { id: ID.GLASS_BOTTLE, count: 3 }),

    // 烈焰粉: 烈焰棒 -> 2 粉
    shapeless([{ id: ID.BLAZE_ROD, count: 1 }], { id: ID.BLAZE_POWDER, count: 2 }),

    // 抗火药水: 水瓶 + 烈焰粉
    shapeless([{ id: ID.WATER_BOTTLE, count: 1 }, { id: ID.BLAZE_POWDER, count: 1 }], { id: ID.FIRE_POTION, count: 1 }),

    // 治疗药水: 水瓶 + 苹果
    shapeless([{ id: ID.WATER_BOTTLE, count: 1 }, { id: ID.APPLE, count: 1 }], { id: ID.HEAL_POTION, count: 1 }),

    // 打火石: 燧石 + 铁锭
    shapeless([{ id: ID.FLINT, count: 1 }, { id: ID.IRON_INGOT, count: 1 }], { id: ID.FLINT_STEEL, count: 1 }),

    // 钓鱼竿: 3 木棍 + 2 线
    shapeless([{ id: ID.STICK, count: 3 }, { id: ID.STRING, count: 2 }], { id: ID.FISHING_ROD, count: 1 }),

    // 铁砧: 3 铁块 + 4 铁锭
    shaped(['III', ' I ', 'III'], { I: ID.IRON_INGOT }, { id: BID.ANVIL, count: 1 }),

    // 附魔台: 4 黑曜石 + 3 钻石 + 1 皮革
    shaped(['ODO', 'DLD', 'ODO'], { O: BID.OBSIDIAN, D: ID.DIAMOND, L: ID.LEATHER }, { id: BID.ENCHANT_TABLE, count: 1 }),

    // 弓: 3 木棍 + 3 线
    shaped([' SR', 'S R', ' SR'], { S: ID.STICK, R: ID.STRING }, { id: ID.BOW, count: 1 }),

    // 箭: 燧石 + 木棍 + 线 -> 4 支
    shaped(['F', 'S', 'R'], { F: ID.FLINT, S: ID.STICK, R: ID.STRING }, { id: ID.ARROW, count: 4 }),

    // 动力铁轨: 6 金锭 + 1 木棍 + 1 红石线 -> 6 个
    shaped(['G G', 'GSG', 'GWG'], { G: ID.GOLD_INGOT, S: ID.STICK, W: BID.WIRE }, { id: BID.POWERED_RAIL_X, count: 6 }),

    // 铁轨: 6 铁锭 + 1 木棍 -> 8 个
    shaped(['I I', 'ISI', 'I I'], { I: ID.IRON_INGOT, S: ID.STICK }, { id: BID.RAIL_X, count: 8 }),

    // 矿车: 5 铁锭
    shaped(['I I', 'III'], { I: ID.IRON_INGOT }, { id: ID.MINECART, count: 1 }),

    // 漏斗: 5 铁锭 + 1 箱子
    shaped(['III', 'ICI'], { I: ID.IRON_INGOT, C: BID.CHEST }, { id: BID.HOPPER, count: 1 }),

    // 羊毛: 4 根线
    shapeless([{ id: ID.STRING, count: 4 }], { id: BID.WOOL, count: 1 }),

    // 床: 3 羊毛 + 3 木板
    shaped(['WWW', 'PPP'], { W: BID.WOOL, P: BID.PLANKS }, { id: BID.BED, count: 1 }),

    // 四种镐
    shaped(['PPP', '.S.', '.S.'], { P: BID.PLANKS, S: ID.STICK }, { id: ID.WOOD_PICKAXE, count: 1 }),
    shaped(['CCC', '.S.', '.S.'], { C: BID.COBBLESTONE, S: ID.STICK }, { id: ID.STONE_PICKAXE, count: 1 }),
    shaped(['III', '.S.', '.S.'], { I: ID.IRON_INGOT, S: ID.STICK }, { id: ID.IRON_PICKAXE, count: 1 }),
    shaped(['DDD', '.S.', '.S.'], { D: ID.DIAMOND, S: ID.STICK }, { id: ID.DIAMOND_PICKAXE, count: 1 }),

    // 三种斧
    shaped(['PP', 'PS', ' S'], { P: BID.PLANKS, S: ID.STICK }, { id: ID.WOOD_AXE, count: 1 }),
    shaped(['CC', 'CS', ' S'], { C: BID.COBBLESTONE, S: ID.STICK }, { id: ID.STONE_AXE, count: 1 }),
    shaped(['II', 'IS', ' S'], { I: ID.IRON_INGOT, S: ID.STICK }, { id: ID.IRON_AXE, count: 1 }),

    // 三种剑
    shaped(['P', 'P', 'S'], { P: BID.PLANKS, S: ID.STICK }, { id: ID.WOOD_SWORD, count: 1 }),
    shaped(['C', 'C', 'S'], { C: BID.COBBLESTONE, S: ID.STICK }, { id: ID.STONE_SWORD, count: 1 }),
    shaped(['I', 'I', 'S'], { I: ID.IRON_INGOT, S: ID.STICK }, { id: ID.IRON_SWORD, count: 1 }),

    // 三种锹
    shaped(['P', 'S', 'S'], { P: BID.PLANKS, S: ID.STICK }, { id: ID.WOOD_SHOVEL, count: 1 }),
    shaped(['C', 'S', 'S'], { C: BID.COBBLESTONE, S: ID.STICK }, { id: ID.STONE_SHOVEL, count: 1 }),
    shaped(['I', 'S', 'S'], { I: ID.IRON_INGOT, S: ID.STICK }, { id: ID.IRON_SHOVEL, count: 1 }),

    // 锄头
    shaped(['PP', '.S', '.S'], { P: BID.PLANKS, S: ID.STICK }, { id: ID.WOOD_HOE, count: 1 }),
    shaped(['CC', '.S', '.S'], { C: BID.COBBLESTONE, S: ID.STICK }, { id: ID.STONE_HOE, count: 1 }),
    shaped(['II', '.S', '.S'], { I: ID.IRON_INGOT, S: ID.STICK }, { id: ID.IRON_HOE, count: 1 }),

    // 面包
    shapeless([{ id: ID.WHEAT, count: 3 }], { id: ID.BREAD, count: 1 }),

    // 铁盔甲
    shaped(['III', 'I.I'], { I: ID.IRON_INGOT }, { id: ID.IRON_HELMET, count: 1 }),    shaped(['I.I', 'III', 'III'], { I: ID.IRON_INGOT }, { id: ID.IRON_CHESTPLATE, count: 1 }),
    shaped(['III', 'I.I', 'I.I'], { I: ID.IRON_INGOT }, { id: ID.IRON_LEGGINGS, count: 1 }),
    shaped(['I.I', 'I.I'], { I: ID.IRON_INGOT }, { id: ID.IRON_BOOTS, count: 1 }),

    // 钻石盔甲
    shaped(['DDD', 'D.D'], { D: ID.DIAMOND }, { id: ID.DIAMOND_HELMET, count: 1 }),
    shaped(['D.D', 'DDD', 'DDD'], { D: ID.DIAMOND }, { id: ID.DIAMOND_CHESTPLATE, count: 1 }),
    shaped(['DDD', 'D.D', 'D.D'], { D: ID.DIAMOND }, { id: ID.DIAMOND_LEGGINGS, count: 1 }),
    shaped(['D.D', 'D.D'], { D: ID.DIAMOND }, { id: ID.DIAMOND_BOOTS, count: 1 })
  ];

  // 收集非空格子（忽略空槽与 count<=0 的槽位）
  function collectCells(grid) {
    var cells = [];
    for (var i = 0; i < 9; i++) {
      var s = grid[i];
      if (!s || s.id == null || !(s.count > 0) || (s.id | 0) === 0) continue;
      cells.push({ r: (i / 3) | 0, c: i % 3, id: s.id | 0 });
    }
    return cells;
  }

  // 有序配方：按非空包围盒（去掉四周全空的行列）形状完全匹配
  function matchShaped(rec, cells) {
    var pattern = rec.pattern;
    var rows = pattern.length;
    var cols = pattern[0].length;
    var minR = 9, maxR = -1, minC = 9, maxC = -1;
    var i, cell, key;
    for (i = 0; i < cells.length; i++) {
      cell = cells[i];
      if (cell.r < minR) minR = cell.r;
      if (cell.r > maxR) maxR = cell.r;
      if (cell.c < minC) minC = cell.c;
      if (cell.c > maxC) maxC = cell.c;
    }
    if (maxR - minR + 1 !== rows || maxC - minC + 1 !== cols) return false;

    // 包围盒内每个位置最多一个非空物品
    var occ = [];
    for (i = 0; i < cells.length; i++) {
      cell = cells[i];
      key = (cell.r - minR) * cols + (cell.c - minC);
      if (occ[key]) return false;
      occ[key] = cell.id;
    }
    for (var r = 0; r < rows; r++) {
      var row = pattern[r];
      for (var c = 0; c < cols; c++) {
        var ch = row.charAt(c);
        var id = occ[r * cols + c] || 0;
        // '.' 或空格表示该位置为空（斧类配方用空格表示空位）
        if (ch === '.' || ch === ' ') {
          if (id !== 0) return false;
        } else {
          var want = rec.key[ch];
          if (want == null || id !== want) return false;
        }
      }
    }
    return true;
  }

  // 无序配方：格子中各 id 的数量与配方完全一致
  function matchShapeless(rec, cells) {
    var want = {}, have = {}, i, k;
    for (i = 0; i < rec.items.length; i++) {
      k = rec.items[i].id;
      want[k] = (want[k] || 0) + rec.items[i].count;
    }
    for (i = 0; i < cells.length; i++) {
      k = cells[i].id;
      have[k] = (have[k] || 0) + 1;
    }
    var kw = Object.keys(want);
    var kh = Object.keys(have);
    if (kw.length !== kh.length) return false;
    for (i = 0; i < kw.length; i++) {
      k = kw[i];
      if (have[k] !== want[k]) return false;
    }
    return true;
  }

  function cloneOut(out) {
    return { id: out.id, count: out.count };
  }

  var Crafting = VC.Crafting = {
    recipes: recipes,

    // 匹配 3x3 合成格（长度 9，元素为 null 或 { id, count }）
    // 返回 { id, count } 或 null
    match: function (grid) {
      if (!grid || typeof grid.length !== 'number') return null;
      var cells = collectCells(grid);
      if (!cells.length) return null;
      for (var i = 0; i < recipes.length; i++) {
        var rec = recipes[i];
        if (rec.type === 'shapeless') {
          if (matchShapeless(rec, cells)) return cloneOut(rec.out);
        } else if (rec.type === 'shaped') {
          if (matchShaped(rec, cells)) return cloneOut(rec.out);
        }
      }
      return null;
    }
  };

  // ===============================================================
  // 4. 挖掘规则 Mining
  // ===============================================================

  var HARDNESS = {};
  function setHard(name, value) {
    var id = BID[name];
    if (id != null) HARDNESS[id] = value;
  }

  setHard('AIR', Infinity);
  setHard('GRASS', 0.6);
  setHard('DIRT', 0.5);
  setHard('STONE', 1.5);
  setHard('COBBLESTONE', 2);
  setHard('SAND', 0.5);
  setHard('SANDSTONE', 0.8);
  setHard('GRAVEL', 0.6);
  setHard('LOG', 2);
  setHard('LEAVES', 0.2);
  setHard('PLANKS', 2);
  setHard('GLASS', 0.3);
  setHard('BRICK', 2);
  setHard('WATER', Infinity);
  setHard('SNOWGRASS', 0.5);
  setHard('BEDROCK', Infinity);
  setHard('COAL_ORE', 3);
  setHard('IRON_ORE', 3);
  setHard('GOLD_ORE', 3);
  setHard('DIAMOND_ORE', 3);
  setHard('CACTUS', 0.4);
  setHard('GLOWSTONE', 0.3);
  setHard('OBSIDIAN', 50);
  setHard('TORCH', 0.05);
  setHard('CRAFTING_TABLE', 2);
  setHard('FURNACE', 3);
  setHard('FURNACE_LIT', 3);
  setHard('CHEST', 2.5);
  setHard('SPAWNER', 3);
  setHard('TNT', 0.3);
  setHard('TNT_ACTIVE', 0.3);
  setHard('DOOR', 3);
  setHard('DOOR_UPPER', 3);
  setHard('DOOR_OPEN', 3);
  setHard('DOOR_OPEN_UPPER', 3);
  setHard('FENCE', 1.5);
  ['DOOR_E','DOOR_S','DOOR_W','DOOR_E_UPPER','DOOR_S_UPPER','DOOR_W_UPPER','DOOR_E_OPEN','DOOR_S_OPEN','DOOR_W_OPEN','DOOR_E_OPEN_UPPER','DOOR_S_OPEN_UPPER','DOOR_W_OPEN_UPPER'].forEach(function (n) { setHard(n, 3); });
  setHard('PLATE', 0.5);
  setHard('REDSTONE_ORE', 3);
  setHard('WIRE', 0);
  setHard('WIRE_ON', 0);
  setHard('LEVER', 0.5);
  setHard('LEVER_ON', 0.5);
  setHard('BUTTON', 0.5);
  setHard('BUTTON_ON', 0.5);
  setHard('REDSTONE_TORCH', 0);
  setHard('REDSTONE_BLOCK', 1);
  setHard('LAMP', 0.3);
  setHard('LAMP_ON', 0.3);
  setHard('REPEATER_N', 0.5);
  setHard('REPEATER_E', 0.5);
  setHard('REPEATER_S', 0.5);
  setHard('REPEATER_W', 0.5);
  setHard('REPEATER_ON_N', 0.5);
  setHard('REPEATER_ON_E', 0.5);
  setHard('REPEATER_ON_S', 0.5);
  setHard('REPEATER_ON_W', 0.5);
  setHard('ENCHANT_TABLE', 3);
  setHard('ANVIL', 4);
  setHard('NETHERRACK', 0.4);
  setHard('NETHER_BRICK', 2);
  setHard('SOUL_SAND', 0.5);
  setHard('PORTAL', 0.1);
  setHard('RAIL_X', 0.7);
  setHard('RAIL_Z', 0.7);
  ['POWERED_RAIL_X','POWERED_RAIL_Z','POWERED_RAIL_X_ON','POWERED_RAIL_Z_ON'].forEach(function (n) { setHard(n, 0.7); });
  setHard('SLAB', 2);
  setHard('STAIRS_N', 2);
  setHard('STAIRS_E', 2);
  setHard('STAIRS_S', 2);
  setHard('STAIRS_W', 2);
  setHard('HOPPER', 3);
  setHard('BED', 0.2);
  setHard('FARMLAND', 0.6);
  setHard('WHEAT0', 0);
  setHard('WHEAT1', 0);
  setHard('WHEAT2', 0);
  setHard('WHEAT3', 0);
  setHard('RED_FLOWER', 0);
  setHard('TALL_GRASS', 0);

  // 方块 -> 适合的工具类别
  var CATEGORY = {};
  function setCat(cat, names) {
    for (var i = 0; i < names.length; i++) {
      var id = BID[names[i]];
      if (id != null) CATEGORY[id] = cat;
    }
  }
  setCat('pickaxe', ['STONE', 'COBBLESTONE', 'SPAWNER', 'REDSTONE_ORE', 'SANDSTONE', 'BRICK',
    'COAL_ORE', 'IRON_ORE', 'GOLD_ORE', 'DIAMOND_ORE', 'OBSIDIAN', 'GLOWSTONE',
    'FURNACE', 'FURNACE_LIT']);
  setCat('axe', ['LOG', 'PLANKS', 'CRAFTING_TABLE', 'CHEST', 'DOOR', 'DOOR_UPPER', 'DOOR_OPEN', 'DOOR_OPEN_UPPER', 'FENCE', 'SLAB', 'STAIRS_N', 'STAIRS_E', 'STAIRS_S', 'STAIRS_W', 'HOPPER', 'PLATE', 'DOOR_E', 'DOOR_S', 'DOOR_W', 'DOOR_E_UPPER', 'DOOR_S_UPPER', 'DOOR_W_UPPER', 'DOOR_E_OPEN', 'DOOR_S_OPEN', 'DOOR_W_OPEN', 'DOOR_E_OPEN_UPPER', 'DOOR_S_OPEN_UPPER', 'DOOR_W_OPEN_UPPER']);
  setCat('shovel', ['GRASS', 'DIRT', 'SAND', 'GRAVEL', 'SNOWGRASS', 'FARMLAND']);

  // 方块 -> 掉落所需的最低镐等级（0 表示不需要镐）
  var REQUIRED_TIER = {};
  function setTier(tier, names) {
    for (var i = 0; i < names.length; i++) {
      var id = BID[names[i]];
      if (id != null) REQUIRED_TIER[id] = tier;
    }
  }
  setTier(1, ['STONE', 'COBBLESTONE', 'SPAWNER', 'HOPPER', 'REDSTONE_ORE', 'SANDSTONE', 'BRICK', 'COAL_ORE', 'FURNACE', 'FURNACE_LIT']);
  setTier(2, ['IRON_ORE', 'GOLD_ORE', 'DIAMOND_ORE']);
  setTier(4, ['OBSIDIAN']);

  // 特殊掉落表（未列出的可掉落方块掉自身）
  var DROP_TABLE = {};
  function setDrop(name, drops) {
    var id = BID[name];
    if (id != null) DROP_TABLE[id] = drops;
  }
  setDrop('GRASS', [{ id: BID.DIRT, count: 1 }, { id: ID.SEEDS, count: 1, chance: 0.35 }]);
  setDrop('SNOWGRASS', [{ id: BID.DIRT, count: 1 }]);
  setDrop('STONE', [{ id: BID.COBBLESTONE, count: 1 }]);
  setDrop('COAL_ORE', [{ id: ID.COAL, count: 1 }]);
  setDrop('IRON_ORE', [{ id: ID.RAW_IRON, count: 1 }]);
  setDrop('GOLD_ORE', [{ id: ID.RAW_GOLD, count: 1 }]);
  setDrop('DIAMOND_ORE', [{ id: ID.DIAMOND, count: 1 }]);
  setDrop('FURNACE_LIT', [{ id: BID.FURNACE, count: 1 }]);
  setDrop('SPAWNER', []);
  setDrop('TNT_ACTIVE', [{ id: BID.TNT, count: 1 }]);
  setDrop('DOOR_UPPER', [{ id: BID.DOOR, count: 1 }]);
  setDrop('DOOR_OPEN', [{ id: BID.DOOR, count: 1 }]);
  setDrop('DOOR_OPEN_UPPER', [{ id: BID.DOOR, count: 1 }]);
  setDrop('REDSTONE_ORE', [{ id: BID.WIRE, count: 4 }]);
  setDrop('LAMP_ON', [{ id: BID.LAMP, count: 1 }]);
  setDrop('RAIL_Z', [{ id: BID.RAIL_X, count: 1 }]);
  ['POWERED_RAIL_Z','POWERED_RAIL_X_ON','POWERED_RAIL_Z_ON'].forEach(function (n) { setDrop(n, [{ id: BID.POWERED_RAIL_X, count: 1 }]); });
  setDrop('GRAVEL', [{ id: BID.GRAVEL, count: 1 }, { id: ID.FLINT, count: 1, chance: 0.15 }]);
  setDrop('GLOWSTONE', [{ id: ID.GLOWSTONE_DUST, count: 3 }]);
  ['REPEATER_E','REPEATER_S','REPEATER_W','REPEATER_ON_N','REPEATER_ON_E','REPEATER_ON_S','REPEATER_ON_W'].forEach(function (n) { setDrop(n, [{ id: BID.REPEATER_N, count: 1 }]); });
  ['DOOR_E','DOOR_S','DOOR_W','DOOR_E_UPPER','DOOR_S_UPPER','DOOR_W_UPPER','DOOR_E_OPEN','DOOR_S_OPEN','DOOR_W_OPEN','DOOR_E_OPEN_UPPER','DOOR_S_OPEN_UPPER','DOOR_W_OPEN_UPPER'].forEach(function (n) { setDrop(n, [{ id: BID.DOOR, count: 1 }]); });
  setDrop('STAIRS_E', [{ id: BID.STAIRS_N, count: 1 }]);
  setDrop('STAIRS_S', [{ id: BID.STAIRS_N, count: 1 }]);
  setDrop('STAIRS_W', [{ id: BID.STAIRS_N, count: 1 }]);
  // 树叶: 12% 概率掉苹果（概率由调用方用 chance 掷骰，未命中则无掉落）
  setDrop('LEAVES', [{ id: ID.APPLE, count: 1, chance: 0.12 }, { id: ID.SEEDS, count: 1, chance: 0.12 }]);
  setDrop('FARMLAND', [{ id: BID.DIRT, count: 1 }]);
  setDrop('WHEAT0', [{ id: ID.SEEDS, count: 1 }]);
  setDrop('WHEAT1', [{ id: ID.SEEDS, count: 1 }]);
  setDrop('WHEAT2', [{ id: ID.SEEDS, count: 1 }]);
  setDrop('WHEAT3', [{ id: ID.WHEAT, count: 1 }, { id: ID.SEEDS, count: 1 }]);
  setDrop('TALL_GRASS', [{ id: ID.SEEDS, count: 1 }]);

  var Mining = VC.Mining = {
    // 基础硬度（秒）；基岩/水/空气/未知方块为 Infinity
    hardness: function (blockId) {
      var h = HARDNESS[blockId | 0];
      return h == null ? Infinity : h;
    },

    // 适合的工具类别，无则为 null
    category: function (blockId) {
      return CATEGORY[blockId | 0] || null;
    },

    // 掉落所需最低镐等级: 0..4
    requiredPickaxeTier: function (blockId) {
      return REQUIRED_TIER[blockId | 0] || 0;
    },

    // 破坏耗时（秒）: creative 或不可破坏方块的处理见注释
    breakTime: function (blockId, heldItemId, creative) {
      var h = Mining.hardness(blockId);
      if (!isFinite(h)) return Infinity; // 基岩/水/空气：创造模式也无法破坏
      if (creative) return 0;
      var cat = Mining.category(blockId);
      if (!cat) return h;

      var tool = toolOf(heldItemId);
      var okTool = !!(tool && tool.kind === cat);
      // 镐类还要求等级足够
      if (okTool && cat === 'pickaxe' && tool.tier < Mining.requiredPickaxeTier(blockId)) {
        okTool = false;
      }
      if (okTool) return h / tool.speed;
      // 镐类方块没有合格镐：可挖但慢 3 倍（且通常不掉落）
      if (cat === 'pickaxe') return h * 3;
      return h;
    },

    // 是否可掉落（需要镐的方块必须持有足够等级的镐）
    canDrop: function (blockId, heldItemId) {
      var tier = Mining.requiredPickaxeTier(blockId);
      if (tier <= 0) return true;
      var tool = toolOf(heldItemId);
      return !!(tool && tool.kind === 'pickaxe' && tool.tier >= tier);
    },

    // 方块掉落表: [{ id, count, chance? }]，chance 缺省为 1
    dropsFor: function (blockId) {
      var id = blockId | 0;
      var table = DROP_TABLE[id];
      if (table) {
        var out = [];
        for (var i = 0; i < table.length; i++) {
          var d = table[i];
          var drop = { id: d.id, count: d.count };
          if (d.chance != null) drop.chance = d.chance; // 缺省视为 1
          out.push(drop);
        }
        return out;
      }
      if (id <= 0) return [];
      if (id === BID.BEDROCK || id === BID.WATER) return [];
      if (!isBlock(id)) return [];
      return [{ id: id, count: 1 }]; // 其他可掉落方块掉自身
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
