/* VoxelCraft - world.js
 * 区块、地形生成、方块读写、射线拾取。不依赖 DOM。
 */
(function (root) {
  'use strict';
  var VC = root.VC;
  var B = VC.Blocks;
  var U = VC.Util;

  var CS = 16, CH = 96, SEA = 42;
  VC.CS = CS; VC.CH = CH; VC.SEA = SEA;

  var ID = B.ID;
  var AIR = ID.AIR, WATER = ID.WATER, STONE = ID.STONE, DIRT = ID.DIRT,
    GRASS = ID.GRASS, SAND = ID.SAND, SANDSTONE = ID.SANDSTONE,
    SNOWGRASS = ID.SNOWGRASS, BEDROCK = ID.BEDROCK, GRAVEL = ID.GRAVEL,
    CACTUS = ID.CACTUS, LOG = ID.LOG, LEAVES = ID.LEAVES,
    PLANKS = ID.PLANKS, COBBLE = ID.COBBLESTONE, GLASS = ID.GLASS,
    TORCH = ID.TORCH, CHEST = ID.CHEST, FURNACE = ID.FURNACE,
    CRAFTING = ID.CRAFTING_TABLE, BED = ID.BED,
    TALL_GRASS = ID.TALL_GRASS,
    MOSSY = ID.COBBLESTONE, SPAWNER = ID.SPAWNER,
    DOOR = ID.DOOR, DOOR_UPPER = ID.DOOR_UPPER,
    COAL = ID.COAL_ORE, IRON = ID.IRON_ORE, GOLD = ID.GOLD_ORE, DIAMOND = ID.DIAMOND_ORE,
    REDSTONE = ID.REDSTONE_ORE;

  function chunkKey(cx, cz) { return (cx + 32768) * 65536 + (cz + 32768); }
  function keyCx(k) { return Math.floor(k / 65536) - 32768; }
  function keyCz(k) { return (k % 65536) - 32768; }
  // 遮挡天空光的方块（树叶允许阳光透过, 保持林下明亮）
  function skyBlocking(id) { return B.isOpaque(id) && id !== LEAVES; }

  // ---------------- Chunk ----------------
  function Chunk(cx, cz) {
    this.cx = cx;
    this.cz = cz;
    this.key = chunkKey(cx, cz);
    this.blocks = new Uint8Array(CS * CS * CH);
    this.heightMap = new Uint8Array(CS * CS); // 每列最高遮光方块 (天空光)
    this.light = null; // 由 LightEngine 惰性创建的方块光照
    this.generated = false;
    this.meshDirty = true;
    this.mesh = null; // {opaque: Float32Array, water: Float32Array}
    this.gpu = null;
  }
  Chunk.prototype.get = function (x, y, z) {
    return this.blocks[x + z * CS + y * CS * CS];
  };
  Chunk.prototype.set = function (x, y, z, id) {
    this.blocks[x + z * CS + y * CS * CS] = id;
  };
  VC.Chunk = Chunk;

  // ---------------- World ----------------
  function World(seed, dimension) {
    this.seed = ((seed >>> 0) || 1) >>> 0;
    this.dimension = dimension || 'overworld';
    this.chunks = new Map();
    this.edits = new Map(); // chunkKey -> Map(index -> id)
    this.modified = false;
    this.structureCount = 0;
    this.lootChests = new Map(); // "x,y,z" -> [{slot,id,count}]
    this.villageSpawns = [];     // 村庄居民出生点
    this.desertTemples = [];     // 沙漠神殿
    this.outposts = [];          // 掠夺者前哨站
    this.igloos = [];            // 雪屋
    this.mansions = [];          // 林地府邸
    this.templeCount = 0;
    this.spawnerPositions = [];  // 刷怪笼坐标
    this.spawnerKeys = new Set();
    this.dungeonCount = 0;
    this.mineshaftCount = 0;
    this.redstoneBlocks = new Set();
    this.light = VC.LightEngine ? new VC.LightEngine(this) : null;
    var s = this.seed;
    this.n = {
      base: new VC.Perlin(s ^ 0x1a2b3c4d),
      hills: new VC.Perlin(s ^ 0x2b3c4d5e),
      mountain: new VC.Perlin(s ^ 0x3c4d5e6f),
      mask: new VC.Perlin(s ^ 0x4d5e6f70),
      temp: new VC.Perlin(s ^ 0x5e6f7081),
      moist: new VC.Perlin(s ^ 0x6f708192),
      dry: new VC.Perlin(s ^ 0x93a4b5c6),
      cave: new VC.Perlin(s ^ 0x708192a3),
      cave2: new VC.Perlin(s ^ 0x8192a3b4)
    };
  }
  VC.World = World;

  World.prototype.key = chunkKey;
  World.prototype.getChunk = function (cx, cz) {
    return this.chunks.get(chunkKey(cx, cz)) || null;
  };

  World.prototype.ensureChunk = function (cx, cz) {
    var k = chunkKey(cx, cz);
    var ch = this.chunks.get(k);
    if (!ch) {
      ch = new Chunk(cx, cz);
      this.chunks.set(k, ch);
    }
    if (!ch.generated) this.generateChunk(ch);
    return ch;
  };

  World.prototype.removeChunk = function (cx, cz) {
    var k = chunkKey(cx, cz);
    var ch = this.chunks.get(k);
    if (!ch) return null;
    this.chunks.delete(k);
    return ch;
  };

  // 地形高度
  World.prototype.terrainHeight = function (wx, wz) {
    var n = this.n;
    var base = n.base.fbm2(wx * 0.0016, wz * 0.0016, 4, 2.0, 0.5);
    var hills = n.hills.fbm2(wx * 0.012, wz * 0.012, 3, 2.0, 0.5);
    var ridge = 1.0 - Math.abs(n.mountain.fbm2(wx * 0.0042, wz * 0.0042, 3, 2.0, 0.5));
    var mask = U.smooth(-0.15, 0.5, n.mask.fbm2(wx * 0.0011 + 41.7, wz * 0.0011 - 73.3, 2, 2.0, 0.5));
    var mountain = Math.pow(Math.max(0, ridge - 0.2) / 0.8, 2.0) * mask * 46;
    var h = SEA + 2 + base * 34 + hills * 7 + mountain;
    if (h < 1) h = 1;
    if (h > CH - 5) h = CH - 5;
    return h | 0;
  };

  // 列信息: 高度/温度/湿度/表层方块
  World.prototype.columnInfo = function (wx, wz) {
    var n = this.n;
    var h = this.terrainHeight(wx, wz);
    var t = n.temp.fbm2(wx * 0.0021 + 311.7, wz * 0.0021 - 512.3, 2, 2.0, 0.5);
    var m = n.moist.fbm2(wx * 0.0027 - 717.1, wz * 0.0027 + 913.9, 2, 2.0, 0.5);
    var dry = n.dry.fbm2(wx * 0.0019 + 137.3, wz * 0.0019 - 251.7, 3, 2.0, 0.5);
    var dither = U.hash01(wx, 7, wz, this.seed + 0x313) - 0.5;
    var top, sub, beach = false, gravel = false;
    if (h <= SEA + 1) {
      top = SAND; sub = SAND; beach = true;
      if (h < SEA - 6 && U.hash201(wx, wz, this.seed + 0x9911) < 0.18) { top = GRAVEL; sub = GRAVEL; }
    } else if (dry + dither * 0.05 > 0.28 && h < 67) {
      top = SAND; sub = SANDSTONE;
    } else if (h > 68 + dither * 2.0) {
      top = SNOWGRASS; sub = DIRT;
    } else {
      top = GRASS; sub = DIRT;
    }
    return { h: h, t: t, m: m, top: top, sub: sub, beach: beach, dry: dry };
  };

  World.prototype.setLocal = function (ch, wx, wy, wz, id, onlyAir) {
    var lx = wx - ch.cx * CS, lz = wz - ch.cz * CS;
    if (lx < 0 || lx >= CS || lz < 0 || lz >= CS || wy < 0 || wy >= CH) return;
    var idx = lx + lz * CS + wy * CS * CS;
    if (onlyAir && ch.blocks[idx] !== AIR) return;
    ch.blocks[idx] = id;
  };

  World.prototype.placeTree = function (ch, wx, wz, groundY) {
    var rnd = U.mulberry32(U.hash2(wx, wz, this.seed + 0x51ED));
    var trunk = 4 + Math.floor(rnd() * 3);
    var top = groundY + trunk;
    for (var t = 1; t <= trunk; t++) this.setLocal(ch, wx, groundY + t, wz, LOG, false);
    for (var ly = top - 2; ly <= top; ly++) {
      var r = (ly === top) ? 1 : 2;
      for (var lz = -r; lz <= r; lz++) {
        for (var lx = -r; lx <= r; lx++) {
          if (Math.abs(lx) === r && Math.abs(lz) === r) {
            if (ly === top || rnd() < 0.65) continue;
          }
          this.setLocal(ch, wx + lx, ly, wz + lz, LEAVES, true);
        }
      }
    }
    this.setLocal(ch, wx, top + 1, wz, LEAVES, true);
  };

  World.prototype.placeCactus = function (ch, wx, wz, groundY) {
    var rnd = U.mulberry32(U.hash2(wx, wz, this.seed + 0xCAC7));
    var h = 1 + Math.floor(rnd() * 3);
    for (var i = 1; i <= h; i++) this.setLocal(ch, wx, groundY + i, wz, CACTUS, true);
  };

  // ---------------- 村庄房屋结构 ----------------
  // 判断 7x7 区域是否可以建房 (返回地面高度)
  World.prototype.canHouseAt = function (wx, wz) {
    var minY = 999, maxY = -1;
    for (var dx = 0; dx < 7; dx++) {
      for (var dz = 0; dz < 7; dz++) {
        var top = null;
        for (var y = CH - 1; y >= 0; y--) {
          var id = this.getBlock(wx + dx, y, wz + dz);
          if (id !== AIR) { top = { y: y, id: id }; break; }
        }
        if (!top) return null;
        var okTop = (top.id === GRASS || top.id === DIRT || top.id === SNOWGRASS ||
          top.id === SAND || top.id === SANDSTONE);
        if (!okTop) return null;
        if (top.y <= SEA + 2 || top.y >= CH - 14) return null;
        if (top.y < minY) minY = top.y;
        if (top.y > maxY) maxY = top.y;
      }
    }
    if (maxY - minY > 1) return null;
    return maxY;
  };

  World.prototype._makeLoot = function (wx, wy, wz) {
    var rnd = U.mulberry32(U.hash2(wx * 31 + 7, wz * 17 + wy * 13, this.seed + 0xB007));
    var pool = [
      { id: 149, min: 1, max: 2 }, // 面包
      { id: 148, min: 2, max: 4 }, // 小麦
      { id: 103, min: 1, max: 3 }, // 铁锭
      { id: 104, min: 1, max: 2 }, // 金锭
      { id: 102, min: 2, max: 5 }, // 煤炭
      { id: 23, min: 1, max: 4 },  // 火把
      { id: 101, min: 1, max: 3 }, // 苹果
      { id: 141, min: 1, max: 2 }, // 皮革
      { id: 142, min: 1, max: 3 }, // 线
      { id: 144, min: 1, max: 4 }  // 小麦种子
    ];
    var slots = [];
    var used = {};
    var n = 3 + Math.floor(rnd() * 3);
    for (var k = 0; k < n; k++) {
      var e = pool[Math.floor(rnd() * pool.length)];
      var slot = Math.floor(rnd() * 27);
      if (used[slot]) continue;
      used[slot] = true;
      var count = e.min + Math.floor(rnd() * (e.max - e.min + 1));
      slots.push({ slot: slot, id: e.id, count: count });
    }
    if (rnd() < 0.15) {
      var ds = Math.floor(rnd() * 27);
      if (!used[ds]) slots.push({ slot: ds, id: 105, count: 1 });
    }
    return slots;
  };

  World.prototype.takeLoot = function (wx, wy, wz) {
    var key = wx + ',' + wy + ',' + wz;
    var loot = this.lootChests.get(key) || null;
    if (loot) this.lootChests.delete(key);
    return loot;
  };

  // 建造 7x7 小屋; useSetBlock=true 用于调试建造 (记录编辑并刷新光照/网格)
  World.prototype._buildHouse = function (wx, wz, baseY, useSetBlock) {
    var cx = Math.floor(wx / CS), cz = Math.floor(wz / CS);
    var ch = this.chunks.get(chunkKey(cx, cz)) || this.ensureChunk(cx, cz);
    var self = this;
    function put(x, y, z, id) {
      if (useSetBlock) self.setBlock(x, y, z, id);
      else self.setLocal(ch, x, y, z, id, false);
    }
    var dx, dz, y;
    for (dx = 0; dx < 7; dx++) {
      for (dz = 0; dz < 7; dz++) {
        put(wx + dx, baseY, wz + dz, PLANKS);
        for (y = baseY + 1; y <= baseY + 6; y++) put(wx + dx, y, wz + dz, AIR);
      }
    }
    for (y = baseY + 1; y <= baseY + 3; y++) {
      for (dx = 0; dx < 7; dx++) {
        for (dz = 0; dz < 7; dz++) {
          var edge = (dx === 0 || dx === 6 || dz === 0 || dz === 6);
          if (!edge) continue;
          var corner = (dx === 0 || dx === 6) && (dz === 0 || dz === 6);
          var id = corner ? LOG : PLANKS;
          if (y === baseY + 2 && !corner) {
            if ((dx === 0 || dx === 6) && dz % 3 === 2) id = GLASS;
            else if ((dz === 0 || dz === 6) && dx % 3 === 2) id = GLASS;
          }
          if (dz === 0 && dx === 3 && y <= baseY + 2) id = AIR;
          put(wx + dx, y, wz + dz, id);
        }
      }
    }
    // 木门
    put(wx + 3, baseY + 1, wz, DOOR);
    put(wx + 3, baseY + 2, wz, DOOR_UPPER);
    for (dx = 0; dx < 7; dx++) {
      for (dz = 0; dz < 7; dz++) put(wx + dx, baseY + 4, wz + dz, PLANKS);
    }
    for (dx = -1; dx <= 7; dx++) {
      for (dz = -1; dz <= 7; dz++) {
        for (y = baseY + 5; y <= baseY + 7; y++) put(wx + dx, y, wz + dz, AIR);
      }
    }
    var chestPos = { x: wx + 2, y: baseY + 1, z: wz + 2 };
    put(chestPos.x, chestPos.y, chestPos.z, CHEST);
    put(wx + 4, baseY + 1, wz + 2, FURNACE);
    put(wx + 2, baseY + 1, wz + 4, CRAFTING);
    put(wx + 4, baseY + 1, wz + 4, BED);
    put(wx + 3, baseY + 1, wz + 3, TORCH);
    for (dz = -1; dz >= -3; dz--) put(wx + 3, baseY, wz + dz, COBBLE);
    var loot = this._makeLoot(chestPos.x, chestPos.y, chestPos.z);
    this.lootChests.set(chestPos.x + ',' + chestPos.y + ',' + chestPos.z, loot);
    if (this.villageSpawns.length < 64) {
      this.villageSpawns.push({ x: wx + 3.5, y: baseY + 1.001, z: wz - 2.5 });
    }
    this.structureCount++;
    return {
      x: wx, z: wz, baseY: baseY,
      chest: chestPos,
      furnace: { x: wx + 4, y: baseY + 1, z: wz + 2 },
      crafting: { x: wx + 2, y: baseY + 1, z: wz + 4 },
      bed: { x: wx + 4, y: baseY + 1, z: wz + 4 },
      door: { x: wx + 3, y: baseY + 1, z: wz }
    };
  };

  World.prototype.buildHouseNear = function (px, pz, maxR) {
    var R = maxR || 20;
    for (var r = 0; r <= R; r++) {
      for (var dx = -r; dx <= r; dx++) {
        for (var dz = -r; dz <= r; dz++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          var wx = Math.round(px) + dx, wz = Math.round(pz) + dz;
          var baseY = this.canHouseAt(wx, wz);
          if (baseY == null) continue;
          return this._buildHouse(wx, wz, baseY, true);
        }
      }
    }
    return null;
  };

  // ---------------- 地下城 (刷怪笼 + 宝箱) ----------------
  World.prototype._makeDungeonLoot = function (wx, wy, wz) {
    var rnd = U.mulberry32(U.hash2(wx * 13 + 3, wz * 29 + wy * 7, this.seed + 0xD00D));
    var slots = [];
    var used = {};
    function add(id, min, max) {
      var slot = Math.floor(rnd() * 27);
      if (used[slot]) return;
      used[slot] = true;
      slots.push({ slot: slot, id: id, count: min + Math.floor(rnd() * (max - min + 1)) });
    }
    add(103, 1, 4);              // 铁锭
    add(104, 1, 3);              // 金锭
    add(149, 1, 3);              // 面包
    add(148, 2, 5);              // 小麦
    add(102, 3, 6);              // 煤炭
    add(23, 2, 4);               // 火把
    if (rnd() < 0.4) add(129, 1, 1); // 铁头盔
    if (rnd() < 0.4) add(132, 1, 1); // 铁靴子
    if (rnd() < 0.35) add(105, 1, 1); // 钻石
    if (rnd() < 0.5) add(141, 1, 3);  // 皮革
    return slots;
  };

  World.prototype.registerSpawner = function (x, y, z) {
    var key = x + ',' + y + ',' + z;
    if (this.spawnerKeys.has(key)) return;
    this.spawnerKeys.add(key);
    this.spawnerPositions.push({ x: x, y: y, z: z });
  };

  World.prototype._buildDungeon = function (wx, wz, y, useSetBlock) {
    var cx = Math.floor(wx / CS), cz = Math.floor(wz / CS);
    var ch = this.chunks.get(chunkKey(cx, cz)) || this.ensureChunk(cx, cz);
    var self = this;
    function put(x, yy, z, id) {
      if (useSetBlock) self.setBlock(x, yy, z, id);
      else self.setLocal(ch, x, yy, z, id, false);
    }
    var rnd = U.mulberry32(U.hash2(wx, wz, this.seed + 0xD06E));
    var dx, dz, yy;
    // 地板 / 墙体 / 天花板
    for (dx = 0; dx < 7; dx++) {
      for (dz = 0; dz < 7; dz++) {
        put(wx + dx, y, wz + dz, COBBLE);
        for (yy = y + 1; yy <= y + 3; yy++) {
          var edge = (dx === 0 || dx === 6 || dz === 0 || dz === 6);
          if (edge) put(wx + dx, yy, wz + dz, rnd() < 0.35 ? MOSSY : COBBLE);
          else put(wx + dx, yy, wz + dz, AIR);
        }
        put(wx + dx, y + 4, wz + dz, COBBLE);
      }
    }
    // 刷怪笼与火把
    var spawner = { x: wx + 3, y: y + 1, z: wz + 3 };
    put(spawner.x, spawner.y, spawner.z, SPAWNER);
    put(wx + 1, y + 1, wz + 3, TORCH);
    put(wx + 5, y + 1, wz + 3, TORCH);
    // 两个宝箱
    var chest1 = { x: wx + 1, y: y + 1, z: wz + 1 };
    var chest2 = { x: wx + 5, y: y + 1, z: wz + 5 };
    put(chest1.x, chest1.y, chest1.z, CHEST);
    put(chest2.x, chest2.y, chest2.z, CHEST);
    this.lootChests.set(chest1.x + ',' + chest1.y + ',' + chest1.z, this._makeDungeonLoot(chest1.x, chest1.y, chest1.z));
    this.lootChests.set(chest2.x + ',' + chest2.y + ',' + chest2.z, this._makeDungeonLoot(chest2.x, chest2.y, chest2.z));
    this.registerSpawner(spawner.x, spawner.y, spawner.z);
    this.dungeonCount++;
    this.structureCount++;
    return {
      x: wx, y: y, z: wz,
      spawner: spawner,
      chests: [chest1, chest2],
      center: { x: wx + 3, y: y + 1, z: wz + 3 }
    };
  };

  World.prototype.buildDungeonNear = function (px, pz) {
    var wx = Math.round(px) + 8, wz = Math.round(pz);
    return this._buildDungeon(wx, wz, 22, true);
  };

  World.prototype.generateDungeons = function (ch, ox, oz) {
    var rnd = U.mulberry32(U.hash2(ch.cx, ch.cz, this.seed + 0xD111));
    if (rnd() > 0.10) return false;
    var lx0 = 1 + Math.floor(rnd() * 8), lz0 = 1 + Math.floor(rnd() * 8);
    var top = null;
    for (var ty = CH - 1; ty >= 0; ty--) {
      if (this.getBlock(ox + lx0 + 3, ty, oz + lz0 + 3) !== AIR) { top = ty; break; }
    }
    if (top == null) return false;
    var maxY = Math.min(40, top - 8);
    if (maxY < 12) return false;
    var y = 10 + Math.floor(rnd() * (maxY - 10));
    this._buildDungeon(ox + lx0, oz + lz0, y, false);
    return true;
  };

  // ---------------- 废弃矿井 ----------------
  World.prototype._makeMineshaftLoot = function (wx, wy, wz) {
    var rnd = U.mulberry32(U.hash2(wx * 17 + 5, wz * 23 + wy * 11, this.seed + 0xA11));
    var pool = [
      { id: 102, min: 3, max: 8 },  // 煤
      { id: 103, min: 1, max: 5 },  // 铁
      { id: 104, min: 1, max: 3 },  // 金
      { id: 149, min: 1, max: 3 },  // 面包
      { id: 23, min: 2, max: 5 },   // 火把
      { id: 148, min: 1, max: 4 }   // 小麦
    ];
    var slots = [], used = {};
    for (var i = 0; i < 5; i++) {
      var p = pool[Math.floor(rnd() * pool.length)];
      var slot = Math.floor(rnd() * 27);
      if (used[slot]) continue;
      used[slot] = true;
      slots.push({ slot: slot, id: p.id, count: p.min + Math.floor(rnd() * (p.max - p.min + 1)) });
    }
    if (rnd() < 0.3) {
      slots.push({ slot: 26, id: 105, count: 1 }); // 钻石
    }
    return slots;
  };

  World.prototype._buildMineshaftAt = function (wx, wz, baseY, useSetBlock, chArg, halfLen) {
    var self = this;
    var cx = Math.floor(wx / CS), cz = Math.floor(wz / CS);
    var ch = chArg || this.chunks.get(chunkKey(cx, cz)) || this.ensureChunk(cx, cz);
    var H = halfLen || 14;
    function put(x, y, z, id) {
      if (useSetBlock) self.setBlock(x, y, z, id);
      else self.setLocal(ch, x, y, z, id, false);
    }
    function carve(horizontal, half) {
      for (var t = -half; t <= half; t++) {
        var x = horizontal ? wx + t : wx;
        var z = horizontal ? wz : wz + t;
        for (var w = -2; w <= 2; w++) {
          var fx = horizontal ? x : wx + w;
          var fz = horizontal ? wz + w : z;
          put(fx, baseY - 1, fz, PLANKS);
          put(fx, baseY, fz, AIR);
          put(fx, baseY + 1, fz, AIR);
          put(fx, baseY + 2, fz, AIR);
          put(fx, baseY + 3, fz, PLANKS);
        }
      }
    }
    function decorate(horizontal, half) {
      for (var t = -half; t <= half; t++) {
        var x = horizontal ? wx + t : wx;
        var z = horizontal ? wz : wz + t;
        var inCross = horizontal ? Math.abs(x - wx) <= 2 : Math.abs(z - wz) <= 2;
        if (t % 6 === 0 && !inCross) {
          var e1x = horizontal ? x : wx - 2, e1z = horizontal ? wz - 2 : z;
          var e2x = horizontal ? x : wx + 2, e2z = horizontal ? wz + 2 : z;
          for (var py = 0; py < 3; py++) {
            put(e1x, baseY + py, e1z, LOG);
            put(e2x, baseY + py, e2z, LOG);
          }
          for (var bw = -2; bw <= 2; bw++) {
            put(horizontal ? x : wx + bw, baseY + 3, horizontal ? wz + bw : z, LOG);
          }
        }
        if (t % 6 === 0 && !inCross) {
          put(horizontal ? x : wx, baseY, horizontal ? wz : z, TORCH);
        }
      }
    }
    carve(true, H);
    carve(false, H);
    decorate(true, H);
    decorate(false, H);
    var chests = [
      { x: wx - H, y: baseY, z: wz },
      { x: wx + H, y: baseY, z: wz },
      { x: wx, y: baseY, z: wz - H },
      { x: wx, y: baseY, z: wz + H }
    ];
    for (var ci = 0; ci < chests.length; ci++) {
      var c = chests[ci];
      put(c.x, c.y, c.z, CHEST);
      this.lootChests.set(c.x + ',' + c.y + ',' + c.z, this._makeMineshaftLoot(c.x, c.y, c.z));
    }
    return { x: wx, z: wz, y: baseY, chests: chests };
  };

  World.prototype.buildMineshaftNear = function (px, pz) {
    var info = this._buildMineshaftAt(Math.round(px), Math.round(pz), 22, true, null, 10);
    this.mineshaftCount++;
    this.structureCount++;
    return info;
  };

  World.prototype.generateMineshafts = function (ch, ox, oz) {
    var rx = Math.floor(ch.cx / 3), rz = Math.floor(ch.cz / 3);
    var rnd = U.mulberry32(U.hash2(rx, rz, this.seed + 0x5A17));
    if (rnd() > 0.3) return false;
    var centerX = rx * 48 + 24, centerZ = rz * 48 + 24;
    var baseY = 14 + Math.floor(rnd() * 18);
    this._buildMineshaftAt(centerX, centerZ, baseY, false, ch, 14);
    if (ch.cx === Math.floor(centerX / CS) && ch.cz === Math.floor(centerZ / CS)) {
      this.mineshaftCount++;
      this.structureCount++;
    }
    return true;
  };

  World.prototype.canDesertTempleAt = function (wx, wz) {
    var minY = 999, maxY = -1;
    for (var dx = 0; dx < 7; dx++) {
      for (var dz = 0; dz < 7; dz++) {
        var top = null;
        for (var y = CH - 1; y >= 0; y--) {
          var id = this.getBlock(wx + dx, y, wz + dz);
          if (id !== AIR) { top = { y: y, id: id }; break; }
        }
        if (!top) return null;
        if (top.id !== SAND && top.id !== SANDSTONE) return null;
        if (top.y <= SEA + 2 || top.y >= CH - 16) return null;
        if (top.y < minY) minY = top.y;
        if (top.y > maxY) maxY = top.y;
      }
    }
    if (maxY - minY > 4) return null;
    return maxY;
  };

  World.prototype._buildDesertTemple = function (wx, wz, baseY, useSetBlock, chArg) {
    var cx = Math.floor(wx / CS), cz = Math.floor(wz / CS);
    var ch = chArg || this.chunks.get(chunkKey(cx, cz)) || this.ensureChunk(cx, cz);
    var self = this;
    function put(x, y, z, id) {
      if (useSetBlock) self.setBlock(x, y, z, id);
      else self.setLocal(ch, x, y, z, id, false);
    }
    for (var dx = 0; dx < 7; dx++) {
      for (var dz = 0; dz < 7; dz++) {
        for (var y = baseY + 1; y <= baseY + 7; y++) put(wx + dx, y, wz + dz, AIR);
        put(wx + dx, baseY, wz + dz, SANDSTONE);
        var edge = dx === 0 || dx === 6 || dz === 0 || dz === 6;
        if (edge) {
          for (var wy = baseY + 1; wy <= baseY + 4; wy++) put(wx + dx, wy, wz + dz, SANDSTONE);
          put(wx + dx, baseY + 5, wz + dz, SANDSTONE);
        } else {
          put(wx + dx, baseY + 5, wz + dz, SANDSTONE);
        }
      }
    }
    // 入口
    for (var ex = 2; ex <= 4; ex++) {
      put(wx + ex, baseY + 1, wz + 6, AIR);
      put(wx + ex, baseY + 2, wz + 6, AIR);
    }
    // 内部装饰与宝箱
    put(wx + 2, baseY + 1, wz + 2, B.ID.TNT);
    put(wx + 4, baseY + 1, wz + 2, B.ID.TNT);
    put(wx + 3, baseY + 1, wz + 3, B.ID.CHEST);
    put(wx + 1, baseY + 4, wz + 1, B.ID.GLOWSTONE);
    put(wx + 5, baseY + 4, wz + 5, B.ID.GLOWSTONE);
    var lootKey = (wx + 3) + ',' + (baseY + 1) + ',' + (wz + 3);
    this.lootChests.set(lootKey, this._makeDungeonLoot(wx + 3, baseY + 1, wz + 3));
    this.templeCount++;
    this.structureCount++;
    var info = { x: wx + 3.5, y: baseY + 1.001, z: wz + 3.5, baseY: baseY, chest: { x: wx + 3, y: baseY + 1, z: wz + 3 } };
    this.desertTemples.push(info);
    return info;
  };

  World.prototype.buildDesertTempleNear = function (px, pz) {
    var wx = Math.round(px) + 10, wz = Math.round(pz) + 10;
    var baseY = this.canDesertTempleAt(wx, wz);
    if (baseY == null) baseY = 50;
    return this._buildDesertTemple(wx, wz, baseY, true);
  };

  World.prototype._buildMansion = function (wx, wz, baseY, useSetBlock) {
    var self = this;
    function put(x, y, z, id) { if (useSetBlock) self.setBlock(x, y, z, id); }
    var W = 15, D = 11, H = 7;
    // 地基与清空
    for (var dx = 0; dx < W; dx++) {
      for (var dz = 0; dz < D; dz++) {
        put(wx + dx, baseY, wz + dz, B.ID.COBBLESTONE);
        for (var cy = baseY + 1; cy <= baseY + H + 2; cy++) put(wx + dx, cy, wz + dz, B.ID.AIR);
        put(wx + dx, baseY + 1, wz + dz, B.ID.PLANKS);
      }
    }
    // 外墙(原木柱 + 木板墙)
    for (var fy = 2; fy <= H; fy++) {
      for (var ex = 0; ex < W; ex++) {
        put(wx + ex, baseY + fy, wz, B.ID.PLANKS);
        put(wx + ex, baseY + fy, wz + D - 1, B.ID.PLANKS);
      }
      for (var ez = 0; ez < D; ez++) {
        put(wx, baseY + fy, wz + ez, B.ID.PLANKS);
        put(wx + W - 1, baseY + fy, wz + ez, B.ID.PLANKS);
      }
    }
    var corners = [[0, 0], [0, D - 1], [W - 1, 0], [W - 1, D - 1]];
    for (var c = 0; c < corners.length; c++) {
      for (var cy2 = 2; cy2 <= H; cy2++) put(wx + corners[c][0], baseY + cy2, wz + corners[c][1], B.ID.LOG);
    }
    // 楼层与楼梯空间
    for (var fl = 1; fl <= 2; fl++) {
      var fy2 = baseY + 1 + fl * 2;
      for (var fx = 2; fx < W - 2; fx++) for (var fz = 2; fz < D - 2; fz++) put(wx + fx, fy2, wz + fz, B.ID.PLANKS);
      put(wx + 3, fy2, wz + 3, B.ID.AIR);
      put(wx + 4, fy2, wz + 3, B.ID.AIR);
    }
    // 楼梯与入口
    put(wx + 7, baseY + 2, wz + D - 1, B.ID.AIR);
    put(wx + 7, baseY + 3, wz + D - 1, B.ID.AIR);
    // 内墙分隔
    for (var wy = 2; wy <= H; wy++) {
      for (var wzz = 3; wzz < D - 3; wzz++) { if (wzz !== 5) put(wx + 5, baseY + wy, wz + wzz, B.ID.PLANKS); }
      for (var wzz2 = 3; wzz2 < D - 3; wzz2++) { if (wzz2 !== 5) put(wx + 10, baseY + wy, wz + wzz2, B.ID.PLANKS); }
    }
    // 火把
    var torches = [[2, 2], [12, 2], [2, D - 3], [12, D - 3], [3, 5], [11, 5]];
    for (var t = 0; t < torches.length; t++) put(wx + torches[t][0], baseY + 4, wz + torches[t][1], B.ID.TORCH);
    // 宝箱 x2
    var chests = [[2, 6], [12, 8]];
    for (var ch = 0; ch < chests.length; ch++) {
      var cx = wx + chests[ch][0], cz = wz + chests[ch][1];
      put(cx, baseY + 2, cz, B.ID.CHEST);
      this.lootChests.set(cx + ',' + (baseY + 2) + ',' + cz, this._makeDungeonLoot(cx, baseY + 2, cz));
    }
    // 窗户
    for (var wxp = 2; wxp < W - 2; wxp += 2) {
      if (wxp === 7) continue;
      put(wx + wxp, baseY + 4, wz, B.ID.GLASS);
      put(wx + wxp, baseY + 4, wz + D - 1, B.ID.GLASS);
    }
    for (var wzp = 3; wzp < D - 2; wzp += 2) {
      put(wx, baseY + 4, wz + wzp, B.ID.GLASS);
      put(wx + W - 1, baseY + 4, wz + wzp, B.ID.GLASS);
    }
    // 屋顶(带出檐)
    for (var rx = -1; rx <= W; rx++) {
      for (var rz = -1; rz <= D; rz++) {
        var roofId = (rx === -1 || rx === W || rz === -1 || rz === D) ? B.ID.LOG : B.ID.PLANKS;
        put(wx + rx, baseY + H + 1, wz + rz, roofId);
      }
    }
    for (var rx2 = 2; rx2 <= W - 3; rx2++) {
      for (var rz2 = 2; rz2 <= D - 3; rz2++) put(wx + rx2, baseY + H + 2, wz + rz2, B.ID.PLANKS);
    }
    // 门廊
    for (var pd = 0; pd < 3; pd++) put(wx + 7, baseY + 1, wz + D - 1 + pd, B.ID.COBBLESTONE);
    var info = { x: wx + 7.5, y: baseY + 1.001, z: wz + 5.5, baseY: baseY, chest: { x: wx + 2, y: baseY + 2, z: wz + 6 } };
    this.mansions.push(info);
    this.structureCount++;
    return info;
  };

  World.prototype.buildMansionNear = function (px, pz, y) {
    return this._buildMansion(Math.round(px), Math.round(pz), Math.round(y == null ? 50 : y), true);
  };

  World.prototype._buildIgloo = function (wx, wz, baseY, useSetBlock) {
    var self = this;
    function put(x, y, z, id) { if (useSetBlock) self.setBlock(x, y, z, id); }
    for (var dx = 0; dx < 7; dx++) {
      for (var dz = 0; dz < 7; dz++) {
        put(wx + dx, baseY, wz + dz, B.ID.SNOWGRASS);
        for (var cy = baseY + 1; cy <= baseY + 6; cy++) put(wx + dx, cy, wz + dz, B.ID.AIR);
      }
    }
    for (var wx2 = 0; wx2 < 7; wx2++) {
      for (var wz2 = 0; wz2 < 7; wz2++) {
        var edge = wx2 === 0 || wx2 === 6 || wz2 === 0 || wz2 === 6;
        if (!edge) continue;
        for (var h = 1; h <= 3; h++) put(wx + wx2, baseY + h, wz + wz2, B.ID.WOOL);
        put(wx + wx2, baseY + 4, wz + wz2, B.ID.WOOL);
      }
    }
    for (var rx = 0; rx < 7; rx++) for (var rz = 0; rz < 7; rz++) put(wx + rx, baseY + 5, wz + rz, B.ID.WOOL);
    // 入口
    for (var ex = 2; ex <= 4; ex++) { put(wx + ex, baseY + 1, wz + 6, B.ID.AIR); put(wx + ex, baseY + 2, wz + 6, B.ID.AIR); }
    // 地下室入口与宝箱
    put(wx + 3, baseY + 1, wz + 5, B.ID.AIR);
    put(wx + 3, baseY + 1, wz + 3, B.ID.CHEST);
    put(wx + 1, baseY + 3, wz + 1, B.ID.GLOWSTONE);
    put(wx + 5, baseY + 3, wz + 5, B.ID.GLOWSTONE);
    this.lootChests.set((wx + 3) + ',' + (baseY + 1) + ',' + (wz + 3), this._makeDungeonLoot(wx + 3, baseY + 1, wz + 3));
    var info = { x: wx + 3.5, y: baseY + 1.001, z: wz + 3.5, baseY: baseY, chest: { x: wx + 3, y: baseY + 1, z: wz + 3 } };
    this.igloos.push(info);
    this.structureCount++;
    return info;
  };

  World.prototype.buildIglooNear = function (px, pz, y) {
    return this._buildIgloo(Math.round(px), Math.round(pz), Math.round(y == null ? 50 : y), true);
  };

  World.prototype._buildPillagerOutpost = function (wx, wz, baseY, useSetBlock) {
    var self = this;
    function put(x, y, z, id) { if (useSetBlock) self.setBlock(x, y, z, id); }
    // 平台
    for (var dx = 0; dx < 7; dx++) {
      for (var dz = 0; dz < 7; dz++) {
        put(wx + dx, baseY, wz + dz, B.ID.COBBLESTONE);
        for (var cy = baseY + 1; cy <= baseY + 10; cy++) put(wx + dx, cy, wz + dz, B.ID.AIR);
      }
    }
    // 四角木柱 + 围墙
    var corners = [[0,0],[0,6],[6,0],[6,6]];
    for (var c = 0; c < corners.length; c++) {
      for (var h = 1; h <= 6; h++) put(wx + corners[c][0], baseY + h, wz + corners[c][1], B.ID.LOG);
    }
    for (var ex = 0; ex < 7; ex++) {
      put(wx + ex, baseY + 6, wz, B.ID.PLANKS);
      put(wx + ex, baseY + 6, wz + 6, B.ID.PLANKS);
    }
    for (var ez = 0; ez < 7; ez++) {
      put(wx, baseY + 6, wz + ez, B.ID.PLANKS);
      put(wx + 6, baseY + 6, wz + ez, B.ID.PLANKS);
    }
    for (var rx = 0; rx < 7; rx++) for (var rz = 0; rz < 7; rz++) put(wx + rx, baseY + 7, wz + rz, B.ID.PLANKS);
    // 楼梯/入口缺口
    put(wx + 3, baseY + 1, wz + 6, B.ID.AIR);
    put(wx + 3, baseY + 2, wz + 6, B.ID.AIR);
    // 顶层宝箱与火把
    put(wx + 3, baseY + 1, wz + 3, B.ID.CHEST);
    this.lootChests.set((wx + 3) + ',' + (baseY + 1) + ',' + (wz + 3), this._makeDungeonLoot(wx + 3, baseY + 1, wz + 3));
    put(wx + 1, baseY + 3, wz + 1, B.ID.TORCH);
    put(wx + 5, baseY + 3, wz + 5, B.ID.TORCH);
    var info = { x: wx + 3.5, y: baseY + 1.001, z: wz + 3.5, baseY: baseY, chest: { x: wx + 3, y: baseY + 1, z: wz + 3 } };
    this.outposts.push(info);
    this.structureCount++;
    return info;
  };

  World.prototype.buildPillagerOutpostNear = function (px, pz, y) {
    return this._buildPillagerOutpost(Math.round(px), Math.round(pz), Math.round(y == null ? 50 : y), true);
  };

  World.prototype.generateDesertTemples = function (ch, ox, oz) {
    var rnd = U.mulberry32(U.hash2(ch.cx, ch.cz, this.seed + 0x7E311));
    if (rnd() > 0.08) return false;
    var lx = 2 + Math.floor(rnd() * 7), lz = 2 + Math.floor(rnd() * 7);
    var baseY = this.canDesertTempleAt(ox + lx, oz + lz);
    if (baseY == null) return false;
    this._buildDesertTemple(ox + lx, oz + lz, baseY, false, ch);
    return true;
  };

  World.prototype.generateStructures = function (ch, ox, oz) {    var rnd = U.mulberry32(U.hash2(ch.cx, ch.cz, this.seed + 0x40A5E));
    if (rnd() > 0.10) return false;
    var lx0 = 1 + Math.floor(rnd() * 8);
    var lz0 = 1 + Math.floor(rnd() * 8);
    var baseY = this.canHouseAt(ox + lx0, oz + lz0);
    if (baseY == null) return false;
    this._buildHouse(ox + lx0, oz + lz0, baseY, false);
    return true;
  };

  // ---------------- 村庄广场 (井 + 小屋 + 路灯 + 花草) ----------------
  World.prototype.canVillageAt = function (wx, wz) {
    var minY = 999, maxY = -1;
    for (var dx = 0; dx < 13; dx++) {
      for (var dz = 0; dz < 13; dz++) {
        var top = null;
        for (var y = CH - 1; y >= 0; y--) {
          var id = this.getBlock(wx + dx, y, wz + dz);
          if (id !== AIR) { top = { y: y, id: id }; break; }
        }
        if (!top) return null;
        if (top.id === WATER) return null;
        if (top.y <= SEA + 2 || top.y >= CH - 16) return null;
        if (top.y < minY) minY = top.y;
        if (top.y > maxY) maxY = top.y;
      }
    }
    if (maxY - minY > 8) return null;
    return maxY;
  };

  World.prototype._buildVillage = function (wx, wz, baseY, useSetBlock) {
    var cx = Math.floor(wx / CS), cz = Math.floor(wz / CS);
    var ch = this.chunks.get(chunkKey(cx, cz)) || this.ensureChunk(cx, cz);
    var self = this;
    function put(x, y, z, id) {
      if (useSetBlock) self.setBlock(x, y, z, id);
      else self.setLocal(ch, x, y, z, id, false);
    }
    var dx, dz, y;
    // 平整地基
    for (dx = 0; dx < 13; dx++) {
      for (dz = 0; dz < 13; dz++) {
        for (y = baseY - 1; y >= baseY - 10; y--) {
          if (this.getBlock(wx + dx, y, wz + dz) !== AIR) break;
          put(wx + dx, y, wz + dz, DIRT);
        }
        put(wx + dx, baseY, wz + dz, GRASS);
        for (y = baseY + 1; y <= baseY + 8; y++) put(wx + dx, y, wz + dz, AIR);
      }
    }
    // 主屋
    var house = this._buildHouse(wx + 1, wz + 1, baseY, useSetBlock);
    // 水井 (3x3, 中间水)
    var wellX = wx + 9, wellZ = wz + 2;
    for (dx = 0; dx < 3; dx++) {
      for (dz = 0; dz < 3; dz++) {
        var edge = (dx === 0 || dx === 2 || dz === 0 || dz === 2);
        put(wellX + dx, baseY, wellZ + dz, edge ? COBBLE : WATER);
        if (edge) {
          put(wellX + dx, baseY + 1, wellZ + dz, COBBLE);
        } else {
          put(wellX + dx, baseY + 1, wellZ + dz, AIR);
        }
      }
    }
    // 石板路: 门 -> 广场
    for (dx = 3; dx <= 9; dx++) put(wx + dx, baseY, wz + 1, COBBLE);
    for (dz = 1; dz <= 3; dz++) put(wx + 9, baseY, wz + dz, COBBLE);
    // 路灯 (石柱 + 火把)
    var lamps = [[wx + 1, wz + 11], [wx + 11, wz + 11], [wx + 11, wz + 1]];
    for (var li = 0; li < lamps.length; li++) {
      put(lamps[li][0], baseY + 1, lamps[li][1], COBBLE);
      put(lamps[li][0], baseY + 2, lamps[li][1], TORCH);
    }
    // 花草点缀
    var rnd = U.mulberry32(U.hash2(wx, wz, this.seed + 0xF10A));
    for (var fi = 0; fi < 26; fi++) {
      var fx = 1 + Math.floor(rnd() * 11);
      var fz = 1 + Math.floor(rnd() * 11);
      var fwx = wx + fx, fwz = wz + fz;
      if (this.getBlock(fwx, baseY + 1, fwz) !== AIR) continue;
      if (this.getBlock(fwx, baseY, fwz) !== GRASS) continue;
      var r = rnd();
      var fid = TALL_GRASS;
      put(fwx, baseY + 1, fwz, fid);
    }
    // 村庄村民出生点
    var spawns = [
      { x: wx + 3.5, y: baseY + 1.001, z: wz + 9.5 },
      { x: wx + 9.5, y: baseY + 1.001, z: wz + 9.5 },
      { x: wx + 6.5, y: baseY + 1.001, z: wz + 11.5 }
    ];
    for (var si = 0; si < spawns.length; si++) {
      if (this.villageSpawns.length < 64) this.villageSpawns.push(spawns[si]);
    }
    this.structureCount++;
    return {
      x: wx, z: wz, baseY: baseY,
      house: house,
      well: { x: wellX, z: wellZ },
      center: { x: wx + 6, z: wz + 6 }
    };
  };

  World.prototype.buildVillageNear = function (px, pz, maxR) {
    var R = maxR || 20;
    for (var r = 0; r <= R; r++) {
      for (var dx = -r; dx <= r; dx++) {
        for (var dz = -r; dz <= r; dz++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          var wx = Math.round(px) + dx, wz = Math.round(pz) + dz;
          var baseY = this.canVillageAt(wx, wz);
          if (baseY == null) continue;
          return this._buildVillage(wx, wz, baseY, true);
        }
      }
    }
    // 调试退路: 在地形起伏较大处强制平整
    var cx = Math.round(px), cz = Math.round(pz), maxY = -1;
    for (var dx2 = 0; dx2 < 13; dx2++) {
      for (var dz2 = 0; dz2 < 13; dz2++) {
        for (var y = CH - 1; y >= 0; y--) {
          if (this.getBlock(cx + dx2, y, cz + dz2) !== AIR) {
            if (y > maxY) maxY = y;
            break;
          }
        }
      }
    }
    if (maxY > SEA + 2) return this._buildVillage(cx, cz, maxY, true);
    return null;
  };

  World.prototype.generateVillages = function (ch, ox, oz) {
    var rnd = U.mulberry32(U.hash2(ch.cx, ch.cz, this.seed + 0x7111A));
    if (rnd() > 0.06) return false;
    var lx0 = 1, lz0 = 1;
    var baseY = this.canVillageAt(ox + lx0, oz + lz0);
    if (baseY == null) return false;
    this._buildVillage(ox + lx0, oz + lz0, baseY, false);
    return true;
  };

  // 生成一个区块
  World.prototype.generateChunk = function (ch) {
    if (this.dimension === 'nether') { this.generateNetherChunk(ch); return; }
    if (this.dimension === 'end') { this.generateEndChunk(ch); return; }
    var ox = ch.cx * CS, oz = ch.cz * CS;
    var blocks = ch.blocks, seed = this.seed;
    var colCache = new Array(CS * CS);
    var lx, lz, y;

    for (lz = 0; lz < CS; lz++) {
      for (lx = 0; lx < CS; lx++) {
        var wx = ox + lx, wz = oz + lz;
        var info = this.columnInfo(wx, wz);
        colCache[lz * CS + lx] = info;
        var h = info.h;
        var base = lx + lz * CS;

        // 基础填充
        for (y = 0; y <= h; y++) {
          var id = STONE;
          if (y === 0) id = BEDROCK;
          else if (y < 3 && U.hash01(wx, y, wz, seed + 11) < 0.5) id = BEDROCK;
          blocks[base + y * CS * CS] = id;
        }
        // 表层
        blocks[base + h * CS * CS] = info.top;
        for (var d = 1; d <= 3; d++) {
          if (h - d > 0) blocks[base + (h - d) * CS * CS] = info.sub;
        }
        // 矿石
        for (y = 4; y < h - 3; y++) {
          var bi = base + y * CS * CS;
          if (blocks[bi] !== STONE) continue;
          var r = U.hash01(wx, y, wz, seed + 101);
          if (r > 0.99975 && y < 14) blocks[bi] = DIAMOND;
          else if (r > 0.9988 && y < 26) blocks[bi] = GOLD;
          else if (r > 0.994 && y < 44) blocks[bi] = IRON;
          else if (r > 0.982 && y < 20) blocks[bi] = REDSTONE;
          else if (r < 0.012 && y < 64) blocks[bi] = COAL;
        }
        // 洞穴 (Y 方向隔点采样, 每次挖两层以降低噪声开销)
        var maxY = h - 4;
        for (y = 4; y <= maxY; y += 2) {
          var cv = this.n.cave.noise3(wx * 0.045, y * 0.062, wz * 0.045);
          var cv2 = y < 40 ? this.n.cave2.noise3(wx * 0.018 + 3.1, y * 0.04, wz * 0.018 - 7.7) : 0;
          if (cv > 0.52 || cv2 > 0.61) {
            blocks[base + y * CS * CS] = AIR;
            if (y + 1 <= maxY) blocks[base + (y + 1) * CS * CS] = AIR;
          }
        }
        // 水
        if (h < SEA) {
          for (y = h + 1; y <= SEA; y++) blocks[base + y * CS * CS] = WATER;
        }
      }
    }

    // 植被 (含跨区块边界裁剪; 先做廉价哈希预筛, 避免大量噪声采样)
    for (var dz = -2; dz < CS + 2; dz++) {
      for (var dx = -2; dx < CS + 2; dx++) {
        var wx2 = ox + dx, wz2 = oz + dz;
        var r2 = U.hash201(wx2, wz2, seed + 0x7E55);
        if (r2 > 0.07) continue;
        var inChunk = dx >= 0 && dx < CS && dz >= 0 && dz < CS;
        var ci = inChunk ? colCache[dz * CS + dx] : this.columnInfo(wx2, wz2);
        if (ci.h <= SEA + 1) continue;
        if (ci.top === SAND) {
          if (!ci.beach && r2 < 0.004) this.placeCactus(ch, wx2, wz2, ci.h);
        } else if (ci.top === GRASS) {
          var dens = 0.008 + U.smooth(-0.35, 0.45, ci.m) * 0.05;
          if (ci.t < -0.35) dens *= 0.35;
          if (r2 < dens) this.placeTree(ch, wx2, wz2, ci.h);
        } else if (ci.top === SNOWGRASS) {
          if (r2 < 0.012) this.placeTree(ch, wx2, wz2, ci.h);
        }
      }
    }

    // 村庄广场 (优先) / 单栋小屋 (在植被之后、玩家改动之前)
    if (!this.generateVillages(ch, ox, oz)) {
      this.generateStructures(ch, ox, oz);
    }
    this.generateDesertTemples(ch, ox, oz);
    this.generateDungeons(ch, ox, oz);
    this.generateMineshafts(ch, ox, oz);

    // 玩家修改回放
    var em = this.edits.get(ch.key);
    if (em) {
      em.forEach(function (id2, idx) { blocks[idx] = id2; });
    }

    ch.generated = true;
    ch.meshDirty = true;
    // 高度图 (天空光遮挡) + 方块光照初始化
    var hm = ch.heightMap;
    for (var hz = 0; hz < CS; hz++) {
      for (var hx = 0; hx < CS; hx++) {
        var hh = 0;
        for (var hy = CH - 1; hy >= 0; hy--) {
          if (skyBlocking(blocks[hx + hz * CS + hy * CS * CS])) { hh = hy; break; }
        }
        hm[hz * CS + hx] = hh;
      }
    }
    if (this.light) {
      this.light.onChunkGenerated(ch);
      this.applyLightDirty();
    }
  };

  World.prototype.generateNetherChunk = function (ch) {
    var ox = ch.cx * CS, oz = ch.cz * CS;
    var blocks = ch.blocks, seed = this.seed;
    var NR = B.ID.NETHERRACK, SS = B.ID.SOUL_SAND, GS = B.ID.GLOWSTONE, AIR = B.ID.AIR;
    for (var lx = 0; lx < CS; lx++) {
      for (var lz = 0; lz < CS; lz++) {
        var wx = ox + lx, wz = oz + lz;
        var floorY = 24 + Math.floor(VC.Util.hash201(wx, wz, seed) * 10);
        var ceilY = 62 + Math.floor(VC.Util.hash201(wx + 91, wz + 17, seed ^ 0x51ed270b) * 7);
        for (var y = 0; y < CH; y++) {
          var id = AIR;
          if (y <= floorY) id = NR;
          else if (y >= ceilY) id = NR;
          if (id === AIR && y >= ceilY - 2 && VC.Util.hash01(wx, y, wz, seed ^ 0x13579bdf) > 0.965) id = GS;
          blocks[lx + lz * CS + y * CS * CS] = id;
        }
        if (VC.Util.hash01(wx, floorY + 1, wz, seed ^ 0x2468ace0) > 0.90) {
          blocks[lx + lz * CS + floorY * CS * CS] = SS;
        }
        for (var ly = floorY + 1; ly <= 28; ly++) {
          if (blocks[lx + lz * CS + ly * CS * CS] === AIR) blocks[lx + lz * CS + ly * CS * CS] = B.ID.LAVA;
        }
        if (VC.Util.hash201(wx, wz, seed ^ 0x7fffffff) > 0.88 && floorY + 1 < CH) {
          blocks[lx + lz * CS + (floorY + 1) * CS * CS] = NR;
          blocks[lx + lz * CS + (floorY + 2) * CS * CS] = NR;
        }
      }
    }
    ch.generated = true;
    ch.meshDirty = true;
    var hm = ch.heightMap;
    for (var hz = 0; hz < CS; hz++) {
      for (var hx = 0; hx < CS; hx++) {
        var hh = 0;
        for (var hy = CH - 1; hy >= 0; hy--) {
          if (skyBlocking(blocks[hx + hz * CS + hy * CS * CS])) { hh = hy; break; }
        }
        hm[hz * CS + hx] = hh;
      }
    }
    if (this.light) {
      this.light.onChunkGenerated(ch);
      this.applyLightDirty();
    }
  };

  World.prototype.generateEndChunk = function (ch) {
    var ox = ch.cx * CS, oz = ch.cz * CS;
    var blocks = ch.blocks, seed = this.seed;
    var ES = B.ID.END_STONE, AIR = B.ID.AIR, OB = B.ID.OBSIDIAN;
    for (var lx = 0; lx < CS; lx++) {
      for (var lz = 0; lz < CS; lz++) {
        var wx = ox + lx, wz = oz + lz;
        var dist = Math.sqrt(wx * wx + wz * wz);
        var edge = 44 + VC.Util.hash201(wx, wz, seed ^ 0x1f2e3d4c) * 10;
        for (var y = 0; y < CH; y++) blocks[lx + lz * CS + y * CS * CS] = AIR;
        if (dist < edge) {
          var top = 50 + Math.floor(VC.Util.hash201(wx, wz, seed ^ 0x5a5a5a5a) * 5);
          for (var yy = top - 3; yy <= top; yy++) {
            if (yy >= 0 && yy < CH) blocks[lx + lz * CS + yy * CS * CS] = ES;
          }
          if (dist < 12 && VC.Util.hash201(wx, wz, seed ^ 0x77aa77aa) > 0.86) {
            for (var p = top + 1; p <= top + 12; p++) {
              if (p < CH) blocks[lx + lz * CS + p * CS * CS] = OB;
            }
          }
        }
      }
    }
    ch.generated = true;
    ch.meshDirty = true;
    var hm = ch.heightMap;
    for (var hz = 0; hz < CS; hz++) {
      for (var hx = 0; hx < CS; hx++) {
        var hh = 0;
        for (var hy = CH - 1; hy >= 0; hy--) {
          if (skyBlocking(blocks[hx + hz * CS + hy * CS * CS])) { hh = hy; break; }
        }
        hm[hz * CS + hx] = hh;
      }
    }
    if (this.light) {
      this.light.onChunkGenerated(ch);
      this.applyLightDirty();
    }
  };
  World.prototype.opaqueHeight = function (wx, wz) {
    var cx = Math.floor(wx / CS), cz = Math.floor(wz / CS);
    var ch = this.chunks.get(chunkKey(cx, cz));
    if (!ch || !ch.generated) return -1;
    return ch.heightMap[(wz - cz * CS) * CS + (wx - cx * CS)];
  };

  World.prototype.isSkyLit = function (wx, wy, wz) {
    return wy > this.opaqueHeight(wx, wz);
  };

  World.prototype.applyLightDirty = function () {
    if (!this.light) return;
    var dirty = this.light.takeDirty();
    if (!dirty || !dirty.size) return;
    var self = this;
    dirty.forEach(function (key) {
      var ch = self.chunks.get(key);
      if (ch) ch.meshDirty = true;
    });
  };

  World.prototype.getBlock = function (wx, wy, wz) {
    if (wy < 0 || wy >= CH) return AIR;
    var cx = Math.floor(wx / CS), cz = Math.floor(wz / CS);
    var ch = this.chunks.get(chunkKey(cx, cz));
    if (!ch) return AIR;
    var lx = wx - cx * CS, lz = wz - cz * CS;
    return ch.blocks[lx + lz * CS + wy * CS * CS];
  };

  World.prototype.markMeshDirty = function (cx, cz) {
    var ch = this.chunks.get(chunkKey(cx, cz));
    if (ch) ch.meshDirty = true;
  };

  World.prototype.setBlock = function (wx, wy, wz, id, record) {
    if (wy < 0 || wy >= CH) return false;
    var cx = Math.floor(wx / CS), cz = Math.floor(wz / CS);
    var ch = this.ensureChunk(cx, cz);
    var lx = wx - cx * CS, lz = wz - cz * CS;
    var idx = lx + lz * CS + wy * CS * CS;
    var oldId = ch.blocks[idx];
    if (oldId === id) return false;
    ch.blocks[idx] = id;
    var rk = wx + ',' + wy + ',' + wz;
    var od = B.get(oldId), nd = B.get(id);
    if (od && od.redstone) this.redstoneBlocks.delete(rk);
    if (nd && nd.redstone) this.redstoneBlocks.add(rk);
    ch.meshDirty = true;
    this._updateHeight(ch, lx, wy, lz, oldId, id);
    if (record !== false) {
      var k = chunkKey(cx, cz);
      var em = this.edits.get(k);
      if (!em) { em = new Map(); this.edits.set(k, em); }
      em.set(idx, id);
      this.modified = true;
    }
    // 边界方块会影响邻块的面剔除与 AO, 标记周围区块重建网格
    if (lx === 0 || lx === CS - 1 || lz === 0 || lz === CS - 1) {
      for (var i = -1; i <= 1; i++) {
        for (var j = -1; j <= 1; j++) this.markMeshDirty(cx + i, cz + j);
      }
    }
    // 更新方块光照 (火把/遮挡)
    if (this.light) {
      this.light.updateBlock(wx, wy, wz, oldId, id);
      this.applyLightDirty();
    }
    return true;
  };

  World.prototype._updateHeight = function (ch, lx, y, lz, oldId, newId) {
    var col = lz * CS + lx;
    var h = ch.heightMap[col];
    var oldBlock = skyBlocking(oldId);
    var newBlock = skyBlocking(newId);
    if (newBlock) {
      if (y > h) ch.heightMap[col] = y;
    } else if (oldBlock && y === h) {
      var nh = 0;
      for (var yy = y; yy >= 0; yy--) {
        if (skyBlocking(ch.blocks[lx + lz * CS + yy * CS * CS])) { nh = yy; break; }
      }
      ch.heightMap[col] = nh;
    }
  };

  // 找到一块陆地作为出生点
  World.prototype.findSpawn = function () {
    for (var r = 0; r <= 128; r += 4) {
      var steps = r === 0 ? 1 : Math.max(8, Math.floor(r * 1.5));
      for (var i = 0; i < steps; i++) {
        var a = (i / steps) * Math.PI * 2;
        var wx = Math.round(Math.cos(a) * r), wz = Math.round(Math.sin(a) * r);
        var info = this.columnInfo(wx, wz);
        if (info.h > SEA + 2 && info.h < CH - 12 && info.top === GRASS) {
          return { x: wx + 0.5, y: info.h + 1.05, z: wz + 0.5, h: info.h };
        }
      }
    }
    return { x: 0.5, y: 66, z: 0.5, h: 64 };
  };

  // 在已生成区块中寻找一个头顶开阔、脚下实地的出生点 (避开树冠)
  World.prototype.findClearSpawn = function (x, z, maxR) {
    maxR = maxR || 24;
    var bx = Math.round(x), bz = Math.round(z);
    for (var r = 0; r <= maxR; r += 2) {
      var steps = Math.max(1, Math.floor(r * 8));
      for (var i = 0; i < steps; i++) {
        var a = (i / steps) * Math.PI * 2;
        var wx = bx + Math.round(Math.cos(a) * r);
        var wz = bz + Math.round(Math.sin(a) * r);
        var ch = this.getChunk(Math.floor(wx / CS), Math.floor(wz / CS));
        if (!ch || !ch.generated) continue;
        var gy = -1;
        for (var y = CH - 1; y >= 0; y--) {
          if (B.isSolid(this.getBlock(wx, y, wz))) { gy = y; break; }
        }
        if (gy < SEA + 1 || gy >= CH - 8) continue;
        var topId = this.getBlock(wx, gy, wz);
        if (topId === LEAVES || topId === LOG || topId === CACTUS || topId === WATER) continue;
        var clear = true;
        for (var k = 1; k <= 3; k++) {
          if (B.isSolid(this.getBlock(wx, gy + k, wz))) { clear = false; break; }
        }
        if (!clear) continue;
        for (var k2 = 1; k2 <= 7; k2++) {
          if (this.getBlock(wx, gy + k2, wz) === LEAVES) { clear = false; break; }
        }
        if (!clear) continue;
        // 周围 7x7 范围内不要紧贴树冠, 避免出生就被树叶糊脸
        outer:
        for (var ox2 = -3; ox2 <= 3; ox2++) {
          for (var oz2 = -3; oz2 <= 3; oz2++) {
            for (var oy2 = 1; oy2 <= 6; oy2++) {
              if (this.getBlock(wx + ox2, gy + oy2, wz + oz2) === LEAVES) {
                clear = false;
                break outer;
              }
            }
          }
        }
        if (!clear) continue;
        return { x: wx + 0.5, y: gy + 1.001, z: wz + 0.5, h: gy };
      }
    }
    return null;
  };

  World.prototype.exportEdits = function () {
    var out = {};
    this.edits.forEach(function (m, k) {
      if (!m.size) return;
      var arr = [];
      m.forEach(function (id, idx) { arr.push(idx, id); });
      out[String(k)] = arr;
    });
    return out;
  };

  World.prototype.importEdits = function (obj) {
    if (!obj) return;
    for (var k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      var arr = obj[k];
      var m = new Map();
      for (var i = 0; i + 1 < arr.length; i += 2) m.set(arr[i], arr[i + 1]);
      var key = Number(k);
      if (key >= 0) this.edits.set(key, m);
    }
    this.modified = true;
  };

  World.prototype.keyCx = keyCx;
  World.prototype.keyCz = keyCz;

  // ---------------- 射线拾取 (DDA) ----------------
  VC.raycast = function (world, origin, dir, maxDist) {
    var ox = origin[0], oy = origin[1], oz = origin[2];
    var dx = dir[0], dy = dir[1], dz = dir[2];
    var x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    var sx = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
    var sy = dy > 0 ? 1 : (dy < 0 ? -1 : 0);
    var sz = dz > 0 ? 1 : (dz < 0 ? -1 : 0);
    var tdx = sx ? Math.abs(1 / dx) : Infinity;
    var tdy = sy ? Math.abs(1 / dy) : Infinity;
    var tdz = sz ? Math.abs(1 / dz) : Infinity;
    var tmx = sx ? (sx > 0 ? (x + 1 - ox) / dx : (x - ox) / dx) : Infinity;
    var tmy = sy ? (sy > 0 ? (y + 1 - oy) / dy : (y - oy) / dy) : Infinity;
    var tmz = sz ? (sz > 0 ? (z + 1 - oz) / dz : (z - oz) / dz) : Infinity;
    var nx = 0, ny = 0, nz = 0, t = 0;
    for (var i = 0; i < 512; i++) {
      var id = world.getBlock(x, y, z);
      if (id !== AIR && !B.isLiquid(id)) {
        return { x: x, y: y, z: z, id: id, nx: nx, ny: ny, nz: nz, dist: t };
      }
      if (tmx < tmy && tmx < tmz) {
        x += sx; t = tmx; tmx += tdx; nx = -sx; ny = 0; nz = 0;
      } else if (tmy < tmz) {
        y += sy; t = tmy; tmy += tdy; nx = 0; ny = -sy; nz = 0;
      } else {
        z += sz; t = tmz; tmz += tdz; nx = 0; ny = 0; nz = -sz;
      }
      if (t > maxDist) break;
    }
    return null;
  };
})(typeof window !== 'undefined' ? window : globalThis);
