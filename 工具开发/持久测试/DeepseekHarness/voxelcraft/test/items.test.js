/* VoxelCraft - 物品 / 背包 / 合成 / 挖掘 逻辑测试
 * 独立运行: node voxelcraft/test/items.test.js
 * 由 run.js 复用上下文调用: require('./items.test.js').run(VC)
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

// 独立加载: util.js / blocks.js / items.js（与 run.js 相同的 vm 方式）
function loadVC() {
  var ROOT = path.resolve(__dirname, '..');
  var ctx = vm.createContext({ console: console });
  ['util.js', 'blocks.js', 'items.js'].forEach(function (file) {
    var code = fs.readFileSync(path.join(ROOT, 'js', file), 'utf8');
    vm.runInContext(code, ctx, { filename: file });
  });
  return ctx.VC;
}

function run(existingVC) {
  var VC = existingVC || loadVC();
  var B = VC.Blocks;
  var Items = VC.Items;
  var Inventory = VC.Inventory;
  var Crafting = VC.Crafting;
  var Mining = VC.Mining;

  var passed = 0, failed = 0, failures = [];
  function ok(cond, name) {
    if (cond) { passed++; }
    else { failed++; failures.push(name); console.error('  FAIL: ' + name); }
  }
  function section(name) { console.log('\n== ' + name + ' =='); }
  function approx(a, b, eps) { return Math.abs(a - b) <= (eps == null ? 1e-9 : eps); }
  function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  // 构造 3x3 合成格: pairs 形如 { 槽位下标: [物品 id, 数量?] }
  function grid(pairs) {
    var arr = [];
    for (var i = 0; i < 9; i++) arr.push(null);
    if (pairs) {
      for (var k in pairs) {
        if (!Object.prototype.hasOwnProperty.call(pairs, k)) continue;
        var v = pairs[k];
        arr[Number(k)] = { id: v[0], count: v.length > 1 ? v[1] : 1 };
      }
    }
    return arr;
  }

  // =============================================================
  section('物品注册表');
  {
    ok(Items && typeof Items.get === 'function', 'VC.Items 已导出');
    ok(Items.get(0) === null, 'get(0) 返回 null');
    ok(Items.get(9999) === null, '未知道具返回 null');

    // 方块物品
    var dirt = Items.get(B.ID.DIRT);
    ok(dirt && dirt.kind === 'block' && dirt.blockId === B.ID.DIRT, '方块 ID 返回 kind=block');
    ok(dirt.name === '泥土' && dirt.stack === 64, '方块物品名称/堆叠正确');
    ok(dirt.tex === B.get(B.ID.DIRT).tex[2], '方块物品 tex 取侧面纹理');
    ok(Items.get(B.ID.GRASS).name === '草方块', '方块物品复用方块名');
    ok(Items.iconTile(B.ID.GRASS) === B.get(B.ID.GRASS).tex[2], '方块 iconTile 取 tex[2]');

    // 非方块材料 / 食物
    var materials = [
      [100, '木棍', 'material', 26, 64],
      [101, '苹果', 'food', 27, 64],
      [102, '煤炭', 'material', 28, 64],
      [103, '铁锭', 'material', 29, 64],
      [104, '金锭', 'material', 30, 64],
      [105, '钻石', 'material', 31, 64],
      [123, '生猪排', 'food', 46, 64],
      [124, '腐肉', 'food', 47, 64],
      [125, '粗铁', 'material', 49, 64],
      [126, '粗金', 'material', 50, 64],
      [127, '熟猪排', 'food', 51, 64],
      [128, '木炭', 'material', 52, 64]
    ];
    for (var m = 0; m < materials.length; m++) {
      var mid = materials[m][0], def = Items.get(mid);
      ok(def && def.name === materials[m][1], '物品 ' + mid + ' 名称=' + materials[m][1]);
      ok(def.kind === materials[m][2], '物品 ' + materials[m][1] + ' kind=' + materials[m][2]);
      ok(def.tex === materials[m][3], '物品 ' + materials[m][1] + ' 图集 tile=' + materials[m][3]);
      ok(def.stack === materials[m][4], '物品 ' + materials[m][1] + ' 堆叠=' + materials[m][4]);
    }
    ok(Items.isFood(101) && Items.get(101).hunger === 4, '苹果为食物且饥饿值 4');
    ok(!Items.isTool(101) && !Items.isFood(100), '材料不是食物/工具');
    ok(Items.maxStack(100) === 64 && Items.maxStack(101) === 64, '材料/食物最大堆叠 64');
    ok(Items.name(100) === '木棍' && Items.name(B.ID.STONE) === '石头', 'name() 查询');

    // 工具表: [id, 名称, kind, tier, speed, tex]
    var tools = [
      [110, '木镐', 'pickaxe', 1, 2, 32],
      [111, '石镐', 'pickaxe', 2, 4, 33],
      [112, '铁镐', 'pickaxe', 3, 6, 34],
      [113, '钻石镐', 'pickaxe', 4, 8, 35],
      [114, '木斧', 'axe', 1, 2, 36],
      [115, '石斧', 'axe', 2, 4, 37],
      [116, '铁斧', 'axe', 3, 6, 38],
      [117, '木剑', 'sword', 1, 2, 39],
      [118, '石剑', 'sword', 2, 4, 40],
      [119, '铁剑', 'sword', 3, 6, 41],
      [120, '木锹', 'shovel', 1, 2, 42],
      [121, '石锹', 'shovel', 2, 4, 43],
      [122, '铁锹', 'shovel', 3, 6, 44]
    ];
    for (var t = 0; t < tools.length; t++) {
      var row = tools[t], td = Items.get(row[0]);
      ok(td && td.kind === 'tool', row[1] + ' kind=tool');
      ok(td.name === row[1], row[1] + ' 名称正确');
      ok(td.stack === 1, row[1] + ' 不可堆叠 (stack=1)');
      ok(td.tex === row[5], row[1] + ' 图集 tile=' + row[5]);
      ok(td.tool && td.tool.kind === row[2], row[1] + ' 工具类别=' + row[2]);
      ok(td.tool.tier === row[3], row[1] + ' tier=' + row[3]);
      ok(td.tool.speed === row[4], row[1] + ' speed=' + row[4]);
      ok(Items.isTool(row[0]), row[1] + ' isTool');
      ok(Items.maxStack(row[0]) === 1, row[1] + ' maxStack=1');
      ok(Items.iconTile(row[0]) === row[5], row[1] + ' iconTile 一致');
    }
    ok(Items.iconTile(0) === 0, 'iconTile(0) 为 0');
    ok(Object.keys(Items.defs).length === 101, '非方块物品定义共 101 个');
    ok(!Items.isBlock(100) && !Items.isTool(B.ID.STONE) && !Items.isFood(B.ID.GRASS), '类型判断不串台');
    ok(Items.get(123).hunger === 3 && Items.get(124).hunger === 1, '生猪排/腐肉饥饿值');
    ok(Items.attackDamage(0) === 1 && Items.attackDamage(Items.ID.WOOD_SWORD) === 4, '攻击伤害: 空手 1 / 木剑 4');
    ok(Items.attackDamage(Items.ID.IRON_SWORD) === 6 && Items.attackDamage(Items.ID.WOOD_PICKAXE) === 2, '攻击伤害: 铁剑 6 / 木镐 2');
    ok(Items.attackDamage(Items.ID.STONE_AXE) === 4 && Items.attackDamage(Items.ID.APPLE) === 1, '攻击伤害: 石斧 4 / 食物 1');
  }

  // =============================================================
  section('背包 Inventory');
  {
    var inv = new Inventory();
    ok(inv.slots.length === 36, '默认 36 格');
    ok(inv.firstEmpty() === 0, '空背包 firstEmpty=0');
    ok(inv.size === 36, 'size 记录 36');

    // 堆叠
    var rest = inv.add(100, 10);
    ok(rest === 0 && inv.get(0).id === 100 && inv.get(0).count === 10, 'add 放入首格');
    rest = inv.add(100, 60);
    ok(rest === 0, 'add 返回剩余 0');
    ok(inv.get(0).count === 64 && inv.get(1).count === 6, '先堆满同 id 槽位再开新槽');
    ok(Items.get(0) === null && inv.add(0, 1) === 1, '空气/非法物品无法加入');

    // 跨槽 + 总数
    var inv2 = new Inventory();
    ok(inv2.add(B.ID.PLANKS, 100) === 0, 'add 100 木板无剩余');
    ok(inv2.get(0).count === 64 && inv2.get(1).count === 36, '自动跨槽 64+36');
    ok(inv2.countOf(B.ID.PLANKS) === 100, 'countOf 跨槽统计');

    // 工具不可堆叠
    var inv3 = new Inventory(4);
    ok(inv3.add(Items.ID.WOOD_PICKAXE, 2) === 0, '两把木镐放入');
    ok(inv3.get(0).count === 1 && inv3.get(1).count === 1, '工具每格 1 个');
    ok(inv3.add(Items.ID.WOOD_PICKAXE, 3) === 1, '空间不足返回剩余 1');

    // 溢出
    var inv4 = new Inventory(2);
    ok(inv4.add(Items.ID.WOOD_PICKAXE, 3) === 1, '满背包溢出返回剩余');
    ok(inv4.firstEmpty() === -1, '满背包 firstEmpty=-1');

    // removeAt
    var inv5 = new Inventory();
    inv5.add(B.ID.PLANKS, 5);
    ok(inv5.removeAt(0, 2) === 2 && inv5.get(0).count === 3, 'removeAt 部分移除');
    ok(inv5.removeAt(0, 5) === 3 && inv5.get(0) === null, 'removeAt 超过数量返回实际值并清空');
    ok(inv5.removeAt(5, 1) === 0, 'removeAt 空槽返回 0');
    ok(inv5.removeAt(0, 0) === 0, 'removeAt 0 个返回 0');

    // remove 跨槽
    var inv6 = new Inventory();
    inv6.add(B.ID.PLANKS, 100);
    ok(inv6.remove(B.ID.PLANKS, 70) === 70, 'remove 跨槽移除 70');
    ok(inv6.countOf(B.ID.PLANKS) === 30, 'remove 后剩余 30');
    ok(inv6.get(0) === null && inv6.get(1).count === 30, 'remove 先清空前面的槽位');
    ok(inv6.remove(B.ID.PLANKS, 999) === 30 && inv6.countOf(B.ID.PLANKS) === 0, 'remove 超出数量返回实际值');
    ok(inv6.remove(777, 1) === 0, 'remove 不存在物品返回 0');

    // get / set
    var inv7 = new Inventory(4);
    inv7.set(2, { id: B.ID.SAND, count: 7 });
    ok(inv7.get(2) && inv7.get(2).id === B.ID.SAND && inv7.get(2).count === 7, 'set/get 正常');
    inv7.set(2, null);
    ok(inv7.get(2) === null, 'set(null) 清除');
    inv7.set(3, { id: B.ID.SAND, count: 0 });
    ok(inv7.get(3) === null, 'set count<=0 自动清除');
    ok(inv7.set(99, { id: B.ID.SAND, count: 1 }) === inv7 && inv7.get(99) === null, '越界 set 安全忽略');
    ok(inv7.get(99) === null, '越界 get 返回 null');

    // toJSON / fromJSON / clone
    var inv8 = new Inventory(4);
    inv8.add(Items.ID.COAL, 5);
    inv8.set(3, { id: B.ID.GLASS, count: 2 });
    var json = inv8.toJSON();
    ok(Array.isArray(json) && json.length === 4, 'toJSON 为长度 size 的数组');
    ok(json[0] && json[0].id === 102 && json[0].count === 5 && json[1] === null, 'toJSON 内容正确');
    ok(json[3] && json[3].id === B.ID.GLASS && json[3].count === 2, 'toJSON 保留第 4 格');
    ok(JSON.stringify(json) === JSON.stringify(inv8.toJSON()), 'toJSON 输出稳定');

    var inv9 = new Inventory(4);
    inv9.fromJSON([null, { id: 100, count: 3 }, undefined, { id: B.ID.BRICK, count: 0 }]);
    ok(inv9.get(0) === null && inv9.get(1).count === 3, 'fromJSON 恢复槽位');
    ok(inv9.get(2) === null && inv9.get(3) === null, 'fromJSON 兼容 undefined / 非法数量');
    inv9.fromJSON(null);
    ok(inv9.countOf(100) === 0, 'fromJSON(null) 清空');

    var inv10 = inv8.clone();
    ok(JSON.stringify(inv10.toJSON()) === JSON.stringify(inv8.toJSON()), 'clone 内容一致');
    inv10.get(0).count = 1;
    ok(inv8.get(0).count === 5, 'clone 与原背包互相独立');
  }

  // =============================================================
  section('合成 Crafting');
  {
    ok(Array.isArray(Crafting.recipes) && Crafting.recipes.length >= 15, 'recipes 已导出');
    var hasShapeless = false, hasShaped = false;
    for (var ri = 0; ri < Crafting.recipes.length; ri++) {
      if (Crafting.recipes[ri].type === 'shapeless') hasShapeless = true;
      if (Crafting.recipes[ri].type === 'shaped') hasShaped = true;
    }
    ok(hasShapeless && hasShaped, 'recipes 同时包含有序/无序配方');

    // 原木 -> 4 木板（无序，任意位置）
    ok(eq(Crafting.match(grid({ 4: [B.ID.LOG] })), { id: B.ID.PLANKS, count: 4 }), '原木(中心) -> 4 木板');
    ok(eq(Crafting.match(grid({ 0: [B.ID.LOG] })), { id: B.ID.PLANKS, count: 4 }), '无序配方支持任意槽位');
    ok(Crafting.match(grid({ 0: [B.ID.LOG], 4: [B.ID.LOG] })) === null, '两个原木不匹配 1 原木配方');

    // 木板 -> 4 木棍（竖直 2 格，含 3x3 各偏移位置）
    ok(eq(Crafting.match(grid({ 0: [B.ID.PLANKS], 3: [B.ID.PLANKS] })), { id: 100, count: 4 }),
      '左列木板 -> 4 木棍');
    ok(eq(Crafting.match(grid({ 1: [B.ID.PLANKS], 4: [B.ID.PLANKS] })), { id: 100, count: 4 }),
      '中列木板 -> 4 木棍 (偏移)');
    ok(eq(Crafting.match(grid({ 2: [B.ID.PLANKS], 5: [B.ID.PLANKS] })), { id: 100, count: 4 }),
      '右列木板 -> 4 木棍 (偏移)');
    ok(eq(Crafting.match(grid({ 4: [B.ID.PLANKS], 7: [B.ID.PLANKS] })), { id: 100, count: 4 }),
      '下两行木板 -> 4 木棍 (偏移)');
    ok(eq(Crafting.match(grid({ 0: [B.ID.PLANKS], 1: [B.ID.PLANKS] })), { id: B.ID.PLATE, count: 1 }), '横向两块木板 -> 压力板');
    ok(Crafting.match(grid({ 4: [B.ID.PLANKS] })) === null, '单块木板不匹配任何配方');

    // 木镐
    ok(eq(Crafting.match(grid({
      0: [B.ID.PLANKS], 1: [B.ID.PLANKS], 2: [B.ID.PLANKS],
      4: [100], 7: [100]
    })), { id: 110, count: 1 }), '木板+木棍 -> 木镐');

    // 石镐
    ok(eq(Crafting.match(grid({
      0: [B.ID.COBBLESTONE], 1: [B.ID.COBBLESTONE], 2: [B.ID.COBBLESTONE],
      4: [100], 7: [100]
    })), { id: 111, count: 1 }), '圆石+木棍 -> 石镐');
    // 铁镐 / 钻石镐
    ok(eq(Crafting.match(grid({
      0: [103], 1: [103], 2: [103], 4: [100], 7: [100]
    })), { id: 112, count: 1 }), '铁锭+木棍 -> 铁镐');
    ok(eq(Crafting.match(grid({
      0: [105], 1: [105], 2: [105], 4: [100], 7: [100]
    })), { id: 113, count: 1 }), '钻石+木棍 -> 钻石镐');

    // 斧（2x3，可在 3x3 内左右偏移）
    ok(eq(Crafting.match(grid({
      0: [B.ID.PLANKS], 1: [B.ID.PLANKS], 3: [B.ID.PLANKS], 4: [100], 7: [100]
    })), { id: 114, count: 1 }), '木板+木棍 -> 木斧');
    ok(eq(Crafting.match(grid({
      1: [B.ID.PLANKS], 2: [B.ID.PLANKS], 4: [B.ID.PLANKS], 5: [100], 8: [100]
    })), { id: 114, count: 1 }), '木斧支持 3x3 横向偏移');
    ok(eq(Crafting.match(grid({
      0: [B.ID.COBBLESTONE], 1: [B.ID.COBBLESTONE], 3: [B.ID.COBBLESTONE], 4: [100], 7: [100]
    })), { id: 115, count: 1 }), '圆石+木棍 -> 石斧');
    ok(eq(Crafting.match(grid({
      0: [103], 1: [103], 3: [103], 4: [100], 7: [100]
    })), { id: 116, count: 1 }), '铁锭+木棍 -> 铁斧');

    // 剑（1x3，可左右偏移）
    ok(eq(Crafting.match(grid({ 0: [B.ID.PLANKS], 3: [B.ID.PLANKS], 6: [100] })),
      { id: 117, count: 1 }), '木板+木棍 -> 木剑');
    ok(eq(Crafting.match(grid({ 2: [B.ID.PLANKS], 5: [B.ID.PLANKS], 8: [100] })),
      { id: 117, count: 1 }), '木剑支持 3x3 偏移');
    ok(eq(Crafting.match(grid({ 0: [B.ID.COBBLESTONE], 3: [B.ID.COBBLESTONE], 6: [100] })),
      { id: 118, count: 1 }), '圆石+木棍 -> 石剑');
    ok(eq(Crafting.match(grid({ 0: [103], 3: [103], 6: [100] })),
      { id: 119, count: 1 }), '铁锭+木棍 -> 铁剑');

    // 锹（1x3，可左右偏移）
    ok(eq(Crafting.match(grid({ 0: [B.ID.PLANKS], 3: [100], 6: [100] })),
      { id: 120, count: 1 }), '木板+木棍 -> 木锹');
    ok(eq(Crafting.match(grid({ 2: [B.ID.PLANKS], 5: [100], 8: [100] })),
      { id: 120, count: 1 }), '木锹支持 3x3 偏移');
    ok(eq(Crafting.match(grid({ 0: [B.ID.COBBLESTONE], 3: [100], 6: [100] })),
      { id: 121, count: 1 }), '圆石+木棍 -> 石锹');
    ok(eq(Crafting.match(grid({ 0: [103], 3: [100], 6: [100] })),
      { id: 122, count: 1 }), '铁锭+木棍 -> 铁锹');

    // 火把
    ok(eq(Crafting.match(grid({ 0: [102], 3: [100] })),
      { id: B.ID.TORCH, count: 4 }), '煤炭+木棍 -> 4 个火把');
    ok(eq(Crafting.match(grid({ 1: [102], 4: [100] })),
      { id: B.ID.TORCH, count: 4 }), '火把配方支持 3x3 偏移');
    ok(eq(Crafting.match(grid({ 0: [128], 3: [100] })),
      { id: B.ID.TORCH, count: 4 }), '木炭+木棍 -> 4 个火把');

    // 工作台 / 熔炉
    ok(eq(Crafting.match(grid({ 0: [B.ID.PLANKS], 1: [B.ID.PLANKS], 3: [B.ID.PLANKS], 4: [B.ID.PLANKS] })),
      { id: B.ID.CRAFTING_TABLE, count: 1 }), '4 木板 -> 工作台');
    ok(eq(Crafting.match(grid({
      0: [B.ID.COBBLESTONE], 1: [B.ID.COBBLESTONE], 2: [B.ID.COBBLESTONE],
      3: [B.ID.COBBLESTONE], 5: [B.ID.COBBLESTONE],
      6: [B.ID.COBBLESTONE], 7: [B.ID.COBBLESTONE], 8: [B.ID.COBBLESTONE]
    })), { id: B.ID.FURNACE, count: 1 }), '8 圆石 -> 熔炉');
    ok(eq(Crafting.match(grid({
      0: [B.ID.PLANKS], 1: [B.ID.PLANKS], 2: [B.ID.PLANKS],
      3: [B.ID.PLANKS], 5: [B.ID.PLANKS],
      6: [B.ID.PLANKS], 7: [B.ID.PLANKS], 8: [B.ID.PLANKS]
    })), { id: B.ID.CHEST, count: 1 }), '8 木板 -> 箱子');
    ok(Crafting.match(grid({
      0: [B.ID.COBBLESTONE], 1: [B.ID.COBBLESTONE], 2: [B.ID.COBBLESTONE],
      3: [B.ID.COBBLESTONE], 4: [B.ID.COBBLESTONE], 5: [B.ID.COBBLESTONE],
      6: [B.ID.COBBLESTONE], 8: [B.ID.COBBLESTONE]
    })) === null, '熔炉中心不能有物品');

    // 错误配方
    ok(Crafting.match([]) === null, '空合成格返回 null');
    ok(Crafting.match(null) === null, 'null 合成格返回 null');
    ok(Crafting.match(grid({
      0: [B.ID.PLANKS], 1: [B.ID.PLANKS], 2: [B.ID.PLANKS], 4: [B.ID.COBBLESTONE], 7: [B.ID.COBBLESTONE]
    })) === null, '材料错误的镐返回 null');
    ok(Crafting.match(grid({
      0: [B.ID.PLANKS], 1: [B.ID.PLANKS], 2: [B.ID.PLANKS], 4: [100], 7: [100], 8: [B.ID.DIRT]
    })) === null, '多出物品的配方返回 null');
    ok(Crafting.match(grid({
      0: [B.ID.PLANKS], 1: [B.ID.PLANKS], 3: [B.ID.PLANKS], 4: [B.ID.PLANKS], 6: [100], 7: [100]
    })) === null, '形状错误的配方返回 null');

    // 返回的是拷贝，不污染配方表
    var r1 = Crafting.match(grid({ 4: [B.ID.LOG] }));
    r1.count = 999;
    var r2 = Crafting.match(grid({ 4: [B.ID.LOG] }));
    ok(r2.count === 4, 'match 返回独立对象');

    // 配方结构
    var woodPick = null, logPlanks = null;
    for (var rj = 0; rj < Crafting.recipes.length; rj++) {
      var rec = Crafting.recipes[rj];
      if (rec.type === 'shaped' && rec.out.id === 110) woodPick = rec;
      if (rec.type === 'shapeless' && rec.out.id === B.ID.PLANKS) logPlanks = rec;
    }
    ok(woodPick && eq(woodPick.pattern, ['PPP', '.S.', '.S.']), '木镐配方 pattern 正确');
    ok(woodPick && woodPick.key.P === B.ID.PLANKS && woodPick.key.S === 100, '木镐配方 key 正确');
    ok(logPlanks && logPlanks.items[0].id === B.ID.LOG && logPlanks.items[0].count === 1,
      '无序配方 items 正确');
  }

  // =============================================================
  section('挖掘 Mining');
  {
    // 硬度
    var hard = [
      [B.ID.GRASS, 0.6], [B.ID.DIRT, 0.5], [B.ID.STONE, 1.5], [B.ID.COBBLESTONE, 2],
      [B.ID.SAND, 0.5], [B.ID.SANDSTONE, 0.8], [B.ID.GRAVEL, 0.6], [B.ID.LOG, 2],
      [B.ID.LEAVES, 0.2], [B.ID.PLANKS, 2], [B.ID.GLASS, 0.3], [B.ID.BRICK, 2],
      [B.ID.SNOWGRASS, 0.5], [B.ID.COAL_ORE, 3], [B.ID.IRON_ORE, 3], [B.ID.GOLD_ORE, 3],
      [B.ID.CRAFTING_TABLE, 2], [B.ID.FURNACE, 3], [B.ID.FURNACE_LIT, 3], [B.ID.CHEST, 2.5],
      [B.ID.DIAMOND_ORE, 3], [B.ID.CACTUS, 0.4], [B.ID.GLOWSTONE, 0.3], [B.ID.OBSIDIAN, 50]
    ];
    for (var h = 0; h < hard.length; h++) {
      ok(Mining.hardness(hard[h][0]) === hard[h][1], B.get(hard[h][0]).name + ' 硬度=' + hard[h][1]);
    }
    ok(Mining.hardness(B.ID.BEDROCK) === Infinity, '基岩硬度 Infinity');
    ok(Mining.hardness(B.ID.WATER) === Infinity, '水硬度 Infinity');
    ok(Mining.hardness(B.ID.AIR) === Infinity, '空气硬度 Infinity');

    // 工具类别
    var catOf = [
      [B.ID.GRASS, 'shovel'], [B.ID.DIRT, 'shovel'], [B.ID.SAND, 'shovel'],
      [B.ID.GRAVEL, 'shovel'], [B.ID.SNOWGRASS, 'shovel'],
      [B.ID.STONE, 'pickaxe'], [B.ID.COBBLESTONE, 'pickaxe'], [B.ID.SANDSTONE, 'pickaxe'],
      [B.ID.BRICK, 'pickaxe'], [B.ID.COAL_ORE, 'pickaxe'], [B.ID.IRON_ORE, 'pickaxe'],
      [B.ID.GOLD_ORE, 'pickaxe'], [B.ID.DIAMOND_ORE, 'pickaxe'], [B.ID.OBSIDIAN, 'pickaxe'],
      [B.ID.GLOWSTONE, 'pickaxe'], [B.ID.FURNACE, 'pickaxe'], [B.ID.FURNACE_LIT, 'pickaxe'],
      [B.ID.LOG, 'axe'], [B.ID.PLANKS, 'axe'], [B.ID.CRAFTING_TABLE, 'axe'], [B.ID.CHEST, 'axe'],
      [B.ID.LEAVES, null], [B.ID.CACTUS, null], [B.ID.GLASS, null], [B.ID.WATER, null]
    ];
    for (var c = 0; c < catOf.length; c++) {
      ok(Mining.category(catOf[c][0]) === catOf[c][1],
        B.get(catOf[c][0]).name + ' 工具类别=' + catOf[c][1]);
    }

    // 掉落所需镐等级
    var tiers = [
      [B.ID.STONE, 1], [B.ID.COBBLESTONE, 1], [B.ID.SANDSTONE, 1], [B.ID.BRICK, 1],
      [B.ID.COAL_ORE, 1], [B.ID.FURNACE, 1], [B.ID.FURNACE_LIT, 1], [B.ID.IRON_ORE, 2], [B.ID.GOLD_ORE, 2],
      [B.ID.DIAMOND_ORE, 2], [B.ID.OBSIDIAN, 4], [B.ID.DIRT, 0], [B.ID.LEAVES, 0],
      [B.ID.GLOWSTONE, 0]
    ];
    for (var q = 0; q < tiers.length; q++) {
      ok(Mining.requiredPickaxeTier(tiers[q][0]) === tiers[q][1],
        B.get(tiers[q][0]).name + ' 所需镐等级=' + tiers[q][1]);
    }

    // 破坏耗时
    ok(approx(Mining.breakTime(B.ID.STONE, 0, false), 4.5), '石头徒手 4.5s');
    ok(approx(Mining.breakTime(B.ID.STONE, 110, false), 0.75), '石头+木镐 0.75s');
    ok(approx(Mining.breakTime(B.ID.STONE, 111, false), 0.375), '石头+石镐 0.375s');
    ok(approx(Mining.breakTime(B.ID.STONE, 112, false), 0.25), '石头+铁镐 0.25s');
    ok(approx(Mining.breakTime(B.ID.STONE, 113, false), 0.1875), '石头+钻石镐 0.1875s');
    ok(approx(Mining.breakTime(B.ID.STONE, 120, false), 4.5), '石头+锹仍按无合格镐 3 倍');
    ok(approx(Mining.breakTime(B.ID.OBSIDIAN, 113, false), 6.25), '黑曜石+钻石镐 6.25s');
    ok(approx(Mining.breakTime(B.ID.OBSIDIAN, 0, false), 150), '黑曜石徒手 150s (可挖不掉落)');
    ok(approx(Mining.breakTime(B.ID.OBSIDIAN, 112, false), 150), '黑曜石+铁镐 150s');
    ok(approx(Mining.breakTime(B.ID.IRON_ORE, 110, false), 9), '铁矿石+木镐(等级不足) 9s');
    ok(approx(Mining.breakTime(B.ID.IRON_ORE, 111, false), 0.75), '铁矿石+石镐(tier2 达标) 0.75s');
    ok(approx(Mining.breakTime(B.ID.IRON_ORE, 112, false), 0.5), '铁矿石+铁镐 0.5s');
    ok(approx(Mining.breakTime(B.ID.COAL_ORE, 110, false), 1.5), '煤矿石+木镐 1.5s');
    ok(approx(Mining.breakTime(B.ID.DIRT, 120, false), 0.25), '泥土+木锹 0.25s');
    ok(approx(Mining.breakTime(B.ID.DIRT, 0, false), 0.5), '泥土徒手 0.5s');
    ok(approx(Mining.breakTime(B.ID.LOG, 114, false), 1), '原木+木斧 1s');
    ok(approx(Mining.breakTime(B.ID.LOG, 0, false), 2), '原木徒手 2s');
    ok(approx(Mining.breakTime(B.ID.LOG, 110, false), 2), '原木+镐不享受加速');
    ok(approx(Mining.breakTime(B.ID.LEAVES, 0, false), 0.2), '树叶 0.2s');
    ok(approx(Mining.breakTime(B.ID.GLASS, 0, false), 0.3), '玻璃 0.3s');
    ok(approx(Mining.hardness(B.ID.TORCH), 0.05), '火把硬度 0.05');
    ok(Mining.category(B.ID.TORCH) === null, '火把无工具类别');
    ok(approx(Mining.breakTime(B.ID.TORCH, 0, false), 0.05), '火把徒手 0.05s');
    ok(Mining.canDrop(B.ID.TORCH, 0) === true, '火把可掉落');
    ok(Mining.breakTime(B.ID.BEDROCK, 0, false) === Infinity, '基岩不可破坏');
    ok(Mining.breakTime(B.ID.BEDROCK, 113, true) === Infinity, '创造模式也无法破坏基岩');
    ok(Mining.breakTime(B.ID.STONE, 0, true) === 0, '创造模式瞬破');
    ok(Mining.breakTime(B.ID.WATER, 0, false) === Infinity, '水不可破坏');

    // canDrop
    ok(Mining.canDrop(B.ID.STONE, 0) === false, '徒手挖石头无掉落');
    ok(Mining.canDrop(B.ID.STONE, 110) === true, '木镐挖石头可掉落');
    ok(Mining.canDrop(B.ID.STONE, 120) === false, '锹挖石头无掉落');
    ok(Mining.canDrop(B.ID.COAL_ORE, 110) === true, '木镐挖煤矿石可掉落');
    ok(Mining.canDrop(B.ID.IRON_ORE, 110) === false, '木镐挖铁矿石无掉落');
    ok(Mining.canDrop(B.ID.IRON_ORE, 111) === true, '石镐(tier2)挖铁矿石可掉落');
    ok(Mining.canDrop(B.ID.IRON_ORE, 112) === true, '铁镐挖铁矿石可掉落');
    ok(Mining.canDrop(B.ID.OBSIDIAN, 112) === false, '铁镐挖黑曜石无掉落');
    ok(Mining.canDrop(B.ID.OBSIDIAN, 113) === true, '钻石镐挖黑曜石可掉落');
    ok(Mining.canDrop(B.ID.DIRT, 0) === true, '徒手挖泥土可掉落');
    ok(Mining.canDrop(B.ID.LEAVES, 0) === true, '徒手挖树叶可掉落');

    // dropsFor
    var grassDrops = Mining.dropsFor(B.ID.GRASS);
    ok(grassDrops.length === 2 && grassDrops[0].id === B.ID.DIRT, '草方块掉泥土');
    ok(grassDrops[1].id === Items.ID.SEEDS && approx(grassDrops[1].chance, 0.35), '草方块有 35% 概率掉种子');
    ok(eq(Mining.dropsFor(B.ID.SNOWGRASS), [{ id: B.ID.DIRT, count: 1 }]), '雪地草掉泥土');
    ok(eq(Mining.dropsFor(B.ID.STONE), [{ id: B.ID.COBBLESTONE, count: 1 }]), '石头掉圆石');
    ok(eq(Mining.dropsFor(B.ID.COAL_ORE), [{ id: 102, count: 1 }]), '煤矿石掉煤炭');
    ok(eq(Mining.dropsFor(B.ID.IRON_ORE), [{ id: 125, count: 1 }]), '铁矿石掉粗铁');
    ok(eq(Mining.dropsFor(B.ID.GOLD_ORE), [{ id: 126, count: 1 }]), '金矿石掉粗金');
    ok(eq(Mining.dropsFor(B.ID.DIAMOND_ORE), [{ id: 105, count: 1 }]), '钻石矿石掉钻石');
    ok(eq(Mining.dropsFor(B.ID.SAND), [{ id: B.ID.SAND, count: 1 }]), '沙子掉自身');
    ok(eq(Mining.dropsFor(B.ID.PLANKS), [{ id: B.ID.PLANKS, count: 1 }]), '木板掉自身');
    ok(eq(Mining.dropsFor(B.ID.OBSIDIAN), [{ id: B.ID.OBSIDIAN, count: 1 }]), '黑曜石掉自身');
    ok(eq(Mining.dropsFor(B.ID.CACTUS), [{ id: B.ID.CACTUS, count: 1 }]), '仙人掌掉自身');
    ok(eq(Mining.dropsFor(B.ID.FURNACE_LIT), [{ id: B.ID.FURNACE, count: 1 }]), '燃烧熔炉掉普通熔炉');
    ok(eq(Mining.dropsFor(B.ID.BEDROCK), []), '基岩无掉落');
    ok(eq(Mining.dropsFor(B.ID.WATER), []), '水无掉落');
    ok(eq(Mining.dropsFor(B.ID.AIR), []), '空气无掉落');
    var leafDrops = Mining.dropsFor(B.ID.LEAVES);
    ok(leafDrops.length === 2 && leafDrops[0].id === 101 && leafDrops[0].count === 1,
      '树叶掉落苹果');
    ok(leafDrops[0].chance >= 0 && leafDrops[0].chance <= 1 && approx(leafDrops[0].chance, 0.12),
      '树叶苹果概率 12% 且在 [0,1]');
    ok(leafDrops[1].id === Items.ID.SEEDS && approx(leafDrops[1].chance, 0.12), '树叶也有概率掉种子');
    // 掉落表返回拷贝
    var d1 = Mining.dropsFor(B.ID.STONE);
    d1[0].id = 999;
    ok(Mining.dropsFor(B.ID.STONE)[0].id === B.ID.COBBLESTONE, 'dropsFor 返回独立数组');

    // 全方块健壮性
    var robust = true;
    for (var bid = 1; bid <= 22; bid++) {
      var t = Mining.breakTime(bid, 113, false);
      if (typeof t !== 'number' || t !== t) robust = false;
      if (!Array.isArray(Mining.dropsFor(bid))) robust = false;
    }
    ok(robust, '1..22 方块挖掘/掉落均返回合法值');
  }

  // =============================================================
  section('创造物品列表');
  {
    var list = Items.creativeList();
    var placeable = B.placeable();
    ok(list.length === placeable.length + 101, 'creativeList = 可放置方块 + 101 物品');
    var blocksFirst = true;
    for (var i = 0; i < placeable.length; i++) {
      if (list[i] !== placeable[i]) blocksFirst = false;
    }
    ok(blocksFirst, '方块部分在前且与 placeable 一致');
    var hasBlock = false, hasItem = false;
    for (var j = 0; j < list.length; j++) {
      var entry = Items.get(list[j]);
      if (entry && entry.kind === 'block') hasBlock = true;
      if (entry && entry.kind !== 'block') hasItem = true;
    }
    ok(hasBlock && hasItem, '列表同时包含方块与非方块物品');
    ok(list.indexOf(110) >= 0 && list.indexOf(113) >= 0 && list.indexOf(105) >= 0, '包含工具/材料');
    ok(Items.get(list[0]) && Items.get(list[0]).kind === 'block', '首项是方块');
    ok(list.indexOf(Items.ID.BREAD) >= 0 && list.indexOf(Items.ID.MINECART) >= 0, '包含食物与矿车物品');
  }

  // =============================================================
  section('TNT');
  {
    ok(eq(Crafting.match(grid({
      0: [143], 1: [B.ID.SAND], 2: [143],
      3: [B.ID.SAND], 4: [143], 5: [B.ID.SAND],
      6: [143], 7: [B.ID.SAND], 8: [143]
    })), { id: B.ID.TNT, count: 1 }), '5 火药 + 4 沙子 -> TNT');
    ok(Mining.hardness(B.ID.TNT) === 0.3, 'TNT 硬度 0.3');
    ok(eq(Mining.dropsFor(B.ID.TNT_ACTIVE), [{ id: B.ID.TNT, count: 1 }]), '点燃的 TNT 掉 TNT');
    ok(B.get(B.ID.TNT_ACTIVE).solid === true, '点燃 TNT 是实体方块');
  }

  // =============================================================
  section('木门与木栅栏');
  {
    ok(eq(Crafting.match(grid({
      0: [10], 1: [10],
      3: [10], 4: [10],
      6: [10], 7: [10]
    })), { id: B.ID.DOOR, count: 3 }), '6 木板 -> 3 木门');
    ok(eq(Crafting.match(grid({
      0: [10], 1: [100], 2: [10],
      3: [10], 4: [100], 5: [10]
    })), { id: B.ID.FENCE, count: 3 }), '4 木板 + 2 木棍 -> 3 木栅栏');
    ok(Mining.hardness(B.ID.DOOR) === 3 && Mining.hardness(B.ID.FENCE) === 1.5, '木门/栅栏硬度');
    ok(eq(Mining.dropsFor(B.ID.DOOR_UPPER), [{ id: B.ID.DOOR, count: 1 }]), '门上半掉落木门');
    ok(eq(Mining.dropsFor(B.ID.DOOR_OPEN), [{ id: B.ID.DOOR, count: 1 }]), '打开的门掉落木门');
    ok(B.get(B.ID.DOOR).solid === true && B.get(B.ID.DOOR_OPEN).solid === false, '门关闭实心 / 打开非实心');
    ok(B.get(B.ID.FENCE).fence === true && B.get(B.ID.DOOR).door === true, '门/栅栏特殊网格标记');
  }

  // =============================================================
  section('木台阶与木楼梯');
  {
    ok(eq(Crafting.match(grid({
      0: [10], 1: [10], 2: [10]
    })), { id: B.ID.SLAB, count: 6 }), '3 木板 -> 6 木台阶');
    ok(eq(Crafting.match(grid({
      0: [10],
      3: [10], 4: [10],
      6: [10], 7: [10], 8: [10]
    })), { id: B.ID.STAIRS_N, count: 4 }), '6 木板 -> 4 木楼梯');
    ok(Mining.hardness(B.ID.SLAB) === 2 && Mining.hardness(B.ID.STAIRS_N) === 2, '台阶/楼梯硬度');
    ok(eq(Mining.dropsFor(B.ID.STAIRS_E), [{ id: B.ID.STAIRS_N, count: 1 }]), '侧向楼梯掉落木楼梯');
    var slabBoxes = B.collisionBoxes(B.ID.SLAB);
    ok(slabBoxes && slabBoxes.length === 1 && slabBoxes[0][4] === 0.5, '台阶碰撞盒高度 0.5');
    var stairBoxes = B.collisionBoxes(B.ID.STAIRS_E);
    ok(stairBoxes && stairBoxes.length === 2 && stairBoxes[1][0] === 0.5, '楼梯两段碰撞盒与朝向');
    ok(B.stairsForYaw(0) === B.ID.STAIRS_N || B.stairsForYaw(0) === B.ID.STAIRS_S, '楼梯朝向映射有效');
  }

  // =============================================================
  section('弓与箭');
  {
    ok(eq(Crafting.match(grid({
      1: [100], 2: [142],
      3: [100], 5: [142],
      7: [100], 8: [142]
    })), { id: Items.ID.BOW, count: 1 }), '3 木棍 + 3 线 -> 弓');
    ok(eq(Crafting.match(grid({
      0: [151], 3: [100], 6: [142]
    })), { id: Items.ID.ARROW, count: 4 }), '燧石 + 木棍 + 线 -> 4 支箭');
    var gravelDrops = Mining.dropsFor(B.ID.GRAVEL);
    ok(gravelDrops.some(function (d) { return d.id === Items.ID.FLINT; }), '砂砾可掉落燧石');
    ok(Items.isTool(Items.ID.BOW) === true && Items.maxStack(Items.ID.ARROW) === 64, '弓为工具/箭可堆叠');
  }

  // =============================================================
  section('钓鱼');
  {
    ok(eq(Crafting.match(grid({ 0: [100], 1: [100], 2: [100], 3: [142], 4: [142] })),
      { id: Items.ID.FISHING_ROD, count: 1 }), '3 木棍 + 2 线 -> 钓鱼竿');
    ok(Items.get(Items.ID.RAW_FISH).hunger === 2 && Items.get(Items.ID.COOKED_FISH).hunger === 5, '生鱼/熟鱼饥饿值');
    ok(Items.maxDurability(Items.ID.FISHING_ROD) === 64, '钓鱼竿耐久 64');
  }

  // =============================================================
  section('附魔台');
  {
    ok(eq(Crafting.match(grid({
      0: [B.ID.OBSIDIAN], 1: [105], 2: [B.ID.OBSIDIAN],
      3: [105], 4: [141], 5: [105],
      6: [B.ID.OBSIDIAN], 7: [105], 8: [B.ID.OBSIDIAN]
    })), { id: B.ID.ENCHANT_TABLE, count: 1 }), '4 黑曜石 + 3 钻石 + 皮革 -> 附魔台');
    ok(B.get(B.ID.ENCHANT_TABLE).solid === true && Mining.hardness(B.ID.ENCHANT_TABLE) === 3, '附魔台硬度/实体');
  }

  // =============================================================
  // =============================================================
  // =============================================================
  section('铁桶');
  {
    ok(eq(Crafting.match(grid({ 0: [103], 2: [103], 4: [103] })), { id: Items.ID.BUCKET, count: 1 }), '3 铁锭 -> 铁桶');
    ok(Items.maxStack(Items.ID.BUCKET) === 1 && Items.maxStack(Items.ID.WATER_BUCKET) === 1, '桶不可堆叠');
  }


  // =============================================================
  // =============================================================
  section('船');
  {
    ok(eq(Crafting.match(grid({ 0: [10], 1: [10], 2: [10], 3: [10], 4: [10] })), { id: Items.ID.BOAT, count: 1 }), '5 木板 -> 船');
    ok(Items.maxStack(Items.ID.BOAT) === 1, '船不可堆叠');
    ok(eq(Crafting.match(grid({ 0: [100], 1: [100], 2: [100], 3: [142], 4: [142], 5: [103] })), { id: Items.ID.CROSSBOW, count: 1 }), '3 木棍 + 2 线 + 铁锭 -> 弩');
    ok(Items.get(Items.ID.CROSSBOW).crossbow === true, '弩标记');
    ok(eq(Crafting.match(grid({ 0: [10], 1: [103], 2: [10], 3: [10], 4: [10], 5: [10], 7: [10] })), { id: Items.ID.SHIELD, count: 1 }), '6 木板 + 铁锭 -> 盾牌');
    ok(Items.get(Items.ID.SHIELD).shield === true, '盾牌标记');
    ok(eq(Crafting.match(grid({ 0: [185], 1: [171] })), { id: Items.ID.FERMENTED_SPIDER_EYE, count: 1 }), '蜘蛛眼 + 糖 -> 发酵蜘蛛眼');
    ok(eq(Crafting.match(grid({ 0: [164], 1: [185] })), { id: Items.ID.POISON_POTION, count: 1 }), '水瓶 + 蜘蛛眼 -> 剧毒药水');
    ok(eq(Crafting.match(grid({ 0: [164], 1: [186] })), { id: Items.ID.SLOWNESS_POTION, count: 1 }), '水瓶 + 发酵蜘蛛眼 -> 迟缓药水');
    ok(Items.get(Items.ID.POISON_POTION).potion === 'poison' && Items.get(Items.ID.SLOWNESS_POTION).potion === 'slowness', '中毒/迟缓效果标记');
    ok(eq(Crafting.match(grid({ 0: [104], 1: [104], 2: [104], 3: [104], 4: [101], 5: [104], 6: [104], 7: [104], 8: [104] })), { id: Items.ID.GOLDEN_APPLE, count: 1 }), '8 金锭 + 苹果 -> 金苹果');
    ok(eq(Crafting.match(grid({ 0: [164], 1: [190] })), { id: Items.ID.REGEN_POTION, count: 1 }), '水瓶 + 恶魂之泪 -> 再生药水');
    ok(eq(Crafting.match(grid({ 0: [103], 1: [103], 2: [103], 3: [141], 4: [141] })), { id: Items.ID.SADDLE, count: 1 }), '3 铁锭 + 2 皮革 -> 鞍');
    ok(eq(Crafting.match(grid({ 0: [100], 1: [100], 2: [100], 3: [100], 4: [100], 5: [100], 6: [3] })), { id: Items.ID.ARMOR_STAND, count: 1 }), '6 木棍 + 石头 -> 盔甲架');
    ok(eq(Crafting.match(grid({ 0: [11], 1: [11], 2: [11], 3: [11], 4: [195], 5: [11], 6: [22], 7: [22], 8: [22] })), { id: B.ID.BEACON, count: 1 }), '8 玻璃 + 下界之星 + 3 黑曜石 -> 信标');
    ok(eq(Crafting.match(grid({ 0: [162], 1: [4], 2: [4], 3: [4] })), { id: B.ID.BREWING_STAND, count: 1 }), '烈焰棒 + 3 圆石 -> 酿造台');
    ok(eq(Crafting.match(grid({ 0: [103], 1: [103], 2: [103], 3: [103], 4: [100] })), { id: Items.ID.TRIDENT, count: 1 }), '4 铁锭 + 木棍 -> 三叉戟');
    ok(eq(Crafting.match(grid({ 0: [100], 1: [100], 2: [100], 3: [100], 4: [100], 5: [100], 6: [100], 7: [100], 8: [141] })), { id: Items.ID.ITEM_FRAME, count: 1 }), '8 木棍 + 皮革 -> 物品展示框');
    ok(eq(Crafting.match(grid({ 0: [10], 1: [10], 2: [10], 3: [10], 4: [10], 5: [10], 6: [141], 7: [141], 8: [141] })), { id: B.ID.BOOKSHELF, count: 1 }), '6 木板 + 3 皮革 -> 书架');
    ok(Items.maxStack(Items.ID.NETHER_STAR) === 1, '下界之星不可堆叠');
    ok(Items.maxStack(Items.ID.EMERALD) === 64, '绿宝石可堆叠 64');
    ok(eq(Crafting.match(grid({ 0: [103], 1: [103], 2: [103], 3: [103], 4: [102] })), { id: Items.ID.COMPASS, count: 1 }), '4 铁锭 + 煤炭 -> 指南针');
    ok(eq(Crafting.match(grid({ 0: [104], 1: [104], 2: [104], 3: [104], 4: [102] })), { id: Items.ID.CLOCK, count: 1 }), '4 金锭 + 煤炭 -> 时钟');
    ok(eq(Crafting.match(grid({ 0: [143], 1: [143], 2: [171], 3: [102] })), { id: Items.ID.FIREWORK_ROCKET, count: 2 }), '2 火药 + 糖 + 煤炭 -> 2 烟花火箭');
    ok(Items.get(Items.ID.FIREWORK_ROCKET).firework === true, '烟花火箭标记');
    ok(Items.maxStack(Items.ID.TOTEM_OF_UNDYING) === 1, '不死图腾不可堆叠');
  }


  section('潜影盒');
  {
    ok(eq(Crafting.match(grid({ 0: [180], 1: [B.ID.CHEST] })), { id: Items.ID.SHULKER_BOX, count: 1 }), '潜影壳 + 箱子 -> 潜影盒');
    var shellInv = new VC.Inventory(2);
    var shellSt = Items.makeStack(Items.ID.SHULKER_BOX, 1);
    shellSt.shulker = [{ id: 2, count: 5 }, null];
    shellInv.set(0, shellSt);
    var shellRound = new VC.Inventory(2);
    shellRound.fromJSON(shellInv.toJSON());
    ok(shellRound.slots[0] && shellRound.slots[0].shulker && shellRound.slots[0].shulker[0].id === 2, '潜影盒内容序列化往返');
  }


  section('药水');
  {
    ok(eq(Crafting.match(grid({ 0: [B.ID.GLASS], 1: [B.ID.GLASS], 2: [B.ID.GLASS] })),
      { id: Items.ID.GLASS_BOTTLE, count: 3 }), '3 玻璃块 -> 3 玻璃瓶');
    ok(eq(Crafting.match(grid({ 0: [162] })), { id: Items.ID.BLAZE_POWDER, count: 2 }), '烈焰棒 -> 2 烈焰粉');
    ok(eq(Crafting.match(grid({ 0: [164], 1: [167] })), { id: Items.ID.FIRE_POTION, count: 1 }), '水瓶 + 烈焰粉 -> 抗火药水');
    ok(eq(Crafting.match(grid({ 0: [164], 1: [101] })), { id: Items.ID.HEAL_POTION, count: 1 }), '水瓶 + 苹果 -> 治疗药水');
    ok(Items.get(Items.ID.FIRE_POTION).potion === 'fire' && Items.get(Items.ID.HEAL_POTION).potion === 'heal', '药水效果标记');
    ok(eq(Crafting.match(grid({ 0: [148] })), { id: Items.ID.SUGAR, count: 2 }), '小麦 -> 2 糖');
    ok(eq(Crafting.match(grid({ 0: [172], 1: [172], 2: [172], 3: [172] })), { id: B.ID.GLOWSTONE, count: 1 }), '4 萤石粉 -> 萤石块');
    ok(eq(Crafting.match(grid({ 0: [164], 1: [171] })), { id: Items.ID.SPEED_POTION, count: 1 }), '水瓶 + 糖 -> 迅捷药水');
    ok(eq(Crafting.match(grid({ 0: [164], 1: [167], 2: [172] })), { id: Items.ID.STRENGTH_POTION, count: 1 }), '水瓶 + 烈焰粉 + 萤石粉 -> 力量药水');
    ok(Items.get(Items.ID.SPEED_POTION).potion === 'speed' && Items.get(Items.ID.STRENGTH_POTION).potion === 'strength', '迅捷/力量效果标记');
    ok(Items.maxStack(Items.ID.ENDER_PEARL) === 16, '末影珍珠堆叠 16');
    ok(eq(Crafting.match(grid({ 0: [175], 1: [167] })), { id: Items.ID.ENDER_EYE, count: 1 }), '末影珍珠 + 烈焰粉 -> 末影之眼');
    ok(B.get(B.ID.END_STONE).hardness === 3 && B.get(B.ID.END_PORTAL).portal === true, '末地石/末地传送门');
  }


  section('铁轨与矿车');
  {
    ok(eq(Crafting.match(grid({
      0: [103], 2: [103],
      3: [103], 4: [100], 5: [103],
      6: [103], 8: [103]
    })), { id: B.ID.RAIL_X, count: 8 }), '6 铁锭 + 1 木棍 -> 8 铁轨');
    ok(eq(Crafting.match(grid({
      0: [103], 2: [103],
      3: [103], 4: [103], 5: [103]
    })), { id: Items.ID.MINECART, count: 1 }), '5 铁锭 -> 矿车');
    ok(Mining.hardness(B.ID.RAIL_X) === 0.7, '铁轨硬度');
    ok(eq(Mining.dropsFor(B.ID.RAIL_Z), [{ id: B.ID.RAIL_X, count: 1 }]), '南北铁轨掉落铁轨');
    ok(B.get(B.ID.RAIL_X).rail === true && B.get(B.ID.RAIL_Z).orient === 'z', '铁轨朝向标记');
    ok(eq(Crafting.match(grid({
      0: [104], 2: [104],
      3: [104], 4: [100], 5: [104],
      6: [104], 7: [67], 8: [104]
    })), { id: B.ID.POWERED_RAIL_X, count: 6 }), '6 金锭 + 木棍 + 红石线 -> 6 动力铁轨');
    ok(eq(Mining.dropsFor(B.ID.POWERED_RAIL_Z_ON), [{ id: B.ID.POWERED_RAIL_X, count: 1 }]), '通电动力铁轨掉落动力铁轨');
    ok(B.get(B.ID.POWERED_RAIL_X_ON).poweredRail === true && B.get(B.ID.POWERED_RAIL_X_ON).orient === 'x', '动力铁轨标记');
  }

  // =============================================================
  section('红石元件');
  {
    ok(eq(Crafting.match(grid({
      0: [100],
      3: [4]
    })), { id: B.ID.LEVER, count: 1 }), '木棍 + 圆石 -> 拉杆');
    ok(eq(Crafting.match(grid({ 4: [4] })), { id: B.ID.BUTTON, count: 1 }), '圆石 -> 按钮');
    ok(Mining.hardness(B.ID.REDSTONE_ORE) === 3, '红石矿石硬度 3');
    ok(eq(Mining.dropsFor(B.ID.REDSTONE_ORE), [{ id: B.ID.WIRE, count: 4 }]), '红石矿石掉红石线');
    ok(Mining.hardness(B.ID.WIRE) === 0 && Mining.hardness(B.ID.LEVER) === 0.5, '红石线/拉杆硬度');
    ok(B.get(B.ID.WIRE).wire === true && B.get(B.ID.LEVER).lever === true && B.get(B.ID.BUTTON).button === true, '红石元件标记');
  }

  // =============================================================
  section('红石火把/红石块/红石灯');
  {
    ok(eq(Crafting.match(grid({ 0: [100], 3: [67] })), { id: B.ID.REDSTONE_TORCH, count: 1 }), '木棍 + 红石线 -> 红石火把');
    ok(eq(Crafting.match(grid({
      0: [67], 1: [67], 2: [67],
      3: [67], 4: [67], 5: [67],
      6: [67], 7: [67], 8: [67]
    })), { id: B.ID.REDSTONE_BLOCK, count: 1 }), '9 红石线 -> 红石块');
    ok(eq(Crafting.match(grid({
      1: [67],
      3: [67], 4: [21], 5: [67],
      7: [67]
    })), { id: B.ID.LAMP, count: 1 }), '4 红石线 + 荧石 -> 红石灯');
    ok(Mining.hardness(B.ID.REDSTONE_TORCH) === 0 && Mining.hardness(B.ID.LAMP) === 0.3, '红石火把/灯硬度');
    ok(eq(Mining.dropsFor(B.ID.LAMP_ON), [{ id: B.ID.LAMP, count: 1 }]), '亮的红石灯掉落熄灭灯');
    ok(B.get(B.ID.LAMP).lamp === true && B.get(B.ID.REDSTONE_TORCH).light === 1, '灯/火把标记');
    ok(eq(Crafting.match(grid({
      0: [3], 1: [3], 2: [3],
      3: [73], 5: [73]
    })), { id: B.ID.REPEATER_N, count: 1 }), '3 石头 + 2 红石火把 -> 中继器');
    ok(Mining.hardness(B.ID.REPEATER_N) === 0.5, '中继器硬度');
    ok(eq(Mining.dropsFor(B.ID.REPEATER_ON_E), [{ id: B.ID.REPEATER_N, count: 1 }]), '通电中继器掉落中继器');
    ok(B.get(B.ID.REPEATER_N).repeater === true && B.repeaterInfo(B.ID.REPEATER_ON_S).orient === 's', '中继器变体信息');
  }

  // =============================================================
  section('四向门与压力板');
  {
    ok(eq(Crafting.match(grid({ 0: [10], 1: [10] })), { id: B.ID.PLATE, count: 1 }), '2 木板 -> 1 压力板');
    ok(Mining.hardness(B.ID.PLATE) === 0.5, '压力板硬度 0.5');
    ok(eq(Mining.dropsFor(B.ID.DOOR_E), [{ id: B.ID.DOOR, count: 1 }]), '东向门掉落木门');
    ok(eq(Mining.dropsFor(B.ID.DOOR_W_OPEN), [{ id: B.ID.DOOR, count: 1 }]), '西向打开门掉落木门');
    var info = B.doorInfo(B.ID.DOOR_S_UPPER);
    ok(info && info.orient === 's' && info.upper === true && info.open === false, '门变体信息 (南/上/关)');
    var ids = B.doorVariantIds('e', true);
    ok(ids[0] === B.ID.DOOR_E_OPEN && ids[1] === B.ID.DOOR_E_OPEN_UPPER, '东向开门变体 id');
    ok(B.doorForYaw(0) === 'n' && B.doorForYaw(Math.PI / 2) === 'e', '门朝向由 yaw 决定');
    ok(B.get(B.ID.PLATE).solid === false && B.get(B.ID.PLATE).plate === true, '压力板非实体');
  }

  // =============================================================
  section('漏斗');
  {
    ok(eq(Crafting.match(grid({
      0: [103], 1: [103], 2: [103],
      3: [103], 4: [27], 5: [103]
    })), { id: B.ID.HOPPER, count: 1 }), '5 铁锭 + 1 箱子 -> 漏斗');
    ok(Mining.hardness(B.ID.HOPPER) === 3, '漏斗硬度 3');
    ok(B.get(B.ID.HOPPER).solid === false && B.get(B.ID.HOPPER).hopper === true, '漏斗非实体且带传输标记');
  }

  // =============================================================
  section('农业: 锄头 / 小麦 / 面包');
  {
    ok(eq(Crafting.match(grid({ 0: [B.ID.WOOL], 1: [B.ID.WOOL], 2: [B.ID.WOOL], 3: [B.ID.PLANKS], 4: [B.ID.PLANKS], 5: [B.ID.PLANKS] })),
      { id: B.ID.BED, count: 1 }), '3 羊毛 + 3 木板 -> 床');
    ok(Mining.hardness(B.ID.BED) === 0.2, '床硬度 0.2');
    ok(eq(Mining.dropsFor(B.ID.BED), [{ id: B.ID.BED, count: 1 }]), '床掉自身');
    ok(Items.get(Items.ID.SEEDS).kind === 'material', '种子是材料');
    ok(Items.get(Items.ID.BREAD).hunger === 5, '面包 +5 饥饿');
    ok(Items.isTool(Items.ID.WOOD_HOE) && Items.defs[Items.ID.WOOD_HOE].tool.kind === 'hoe', '木锄是锄头工具');
    ok(Items.maxDurability(Items.ID.STONE_HOE) === 132, '石锄耐久 132');
    ok(B.get(B.ID.FARMLAND).name === '耕地' && B.get(B.ID.WHEAT3).cross === true, '耕地/小麦方块定义');
    ok(Mining.hardness(B.ID.WHEAT3) === 0, '小麦硬度 0');
    ok(eq(Mining.dropsFor(B.ID.WHEAT3), [{ id: Items.ID.WHEAT, count: 1 }, { id: Items.ID.SEEDS, count: 1 }]),
      '成熟小麦掉小麦和种子');
    ok(eq(Mining.dropsFor(B.ID.WHEAT0), [{ id: Items.ID.SEEDS, count: 1 }]), '幼苗只掉种子');
    ok(eq(Mining.dropsFor(B.ID.FARMLAND), [{ id: B.ID.DIRT, count: 1 }]), '耕地掉泥土');
    ok(eq(Crafting.match(grid({ 0: [B.ID.PLANKS], 1: [B.ID.PLANKS], 4: [100], 7: [100] })),
      { id: Items.ID.WOOD_HOE, count: 1 }), '木板+木棍 -> 木锄');
    ok(eq(Crafting.match(grid({ 0: [B.ID.COBBLESTONE], 1: [B.ID.COBBLESTONE], 4: [100], 7: [100] })),
      { id: Items.ID.STONE_HOE, count: 1 }), '圆石+木棍 -> 石锄');
    ok(eq(Crafting.match(grid({ 0: [103], 1: [103], 4: [100], 7: [100] })),
      { id: Items.ID.IRON_HOE, count: 1 }), '铁锭+木棍 -> 铁锄');
    ok(eq(Crafting.match(grid({ 0: [Items.ID.WHEAT], 1: [Items.ID.WHEAT], 2: [Items.ID.WHEAT] })),
      { id: Items.ID.BREAD, count: 1 }), '3 小麦 -> 面包');
  }

  // =============================================================
  section('耐久与盔甲');
  {
    ok(Items.maxDurability(Items.ID.WOOD_PICKAXE) === 60, '木镐耐久 60');
    ok(Items.maxDurability(Items.ID.DIAMOND_PICKAXE) === 1562, '钻石镐耐久 1562');
    ok(Items.maxDurability(Items.ID.STICK) === 0, '木棍无耐久');
    var pick = Items.makeStack(Items.ID.WOOD_PICKAXE, 1);
    ok(pick.dur === 60, 'makeStack 工具带满耐久');
    ok(Items.wearStack(pick, 1) === false && pick.dur === 59, '消耗 1 点耐久');
    pick.dur = 1;
    ok(Items.wearStack(pick, 5) === true && pick.dur === 0, '耐久耗尽返回损坏');
    var invD = new VC.Inventory(36);
    invD.add(Items.ID.STONE_PICKAXE, 1);
    ok(invD.get(0).dur === 132, '背包 add 工具自动带耐久');
    invD.set(1, { id: Items.ID.IRON_SWORD, count: 1, dur: 7 });
    ok(invD.get(1).dur === 7, '背包 set 保留耐久');
    var jsonD = invD.toJSON();
    ok(jsonD[1].dur === 7, 'toJSON 保存耐久');
    var invD2 = new VC.Inventory(36);
    invD2.fromJSON(jsonD);
    ok(invD2.get(1).dur === 7, 'fromJSON 恢复耐久');
    var invD3 = new VC.Inventory(36);
    invD3.fromJSON([{ id: Items.ID.WOOD_SWORD, count: 1 }]);
    ok(invD3.get(0).dur === 60, '旧存档工具补满耐久');

    var ironChest = Items.armorInfo(Items.ID.IRON_CHESTPLATE);
    ok(ironChest && ironChest.slot === 'chest' && ironChest.defense === 6, '铁胸甲 6 点防御');
    var diaHead = Items.armorInfo(Items.ID.DIAMOND_HELMET);
    ok(diaHead && diaHead.slot === 'head' && diaHead.defense === 3, '钻石头盔 3 点防御');
    ok(Items.maxDurability(Items.ID.IRON_HELMET) === 240, '铁头盔耐久 240');
    ok(Items.armorInfo(Items.ID.STICK) === null, '非盔甲 armorInfo 为 null');

    ok(eq(Crafting.match(grid({
      0: [103], 1: [103], 2: [103], 3: [103], 5: [103]
    })), { id: Items.ID.IRON_HELMET, count: 1 }), '5 铁锭 -> 铁头盔');
    ok(eq(Crafting.match(grid({
      0: [103], 2: [103], 3: [103], 4: [103], 5: [103], 6: [103], 7: [103], 8: [103]
    })), { id: Items.ID.IRON_CHESTPLATE, count: 1 }), '8 铁锭 -> 铁胸甲');
    ok(eq(Crafting.match(grid({
      0: [105], 1: [105], 2: [105], 3: [105], 5: [105], 6: [105], 8: [105]
    })), { id: Items.ID.DIAMOND_LEGGINGS, count: 1 }), '7 钻石 -> 钻石护腿');
    ok(eq(Crafting.match(grid({
      0: [103], 2: [103], 3: [103], 5: [103]
    })), { id: Items.ID.IRON_BOOTS, count: 1 }), '4 铁锭 -> 铁靴子');
  }

  // =============================================================
  return { passed: passed, failed: failed, failures: failures };
}

module.exports = { run: run, loadVC: loadVC };

// 直接执行: node voxelcraft/test/items.test.js
if (require.main === module) {
  var res = run();
  console.log('\n----------------------------------------');
  console.log('通过: ' + res.passed + ', 失败: ' + res.failed);
  if (res.failed) {
    console.log('失败用例:');
    res.failures.forEach(function (f) { console.log(' - ' + f); });
    process.exit(1);
  }
  console.log('全部物品/背包/合成/挖掘测试通过 ✅');
}
