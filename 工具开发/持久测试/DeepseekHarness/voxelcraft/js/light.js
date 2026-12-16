/* VoxelCraft - light.js
 * 方块光照（火把 / 萤石）传播引擎
 * - 6 邻域 BFS 传播, 每格衰减 1, 光照范围 0..15
 * - 标准“移除光源 + 重新传播”算法, 只清除由被移除光源提供的光
 * - 可跨区块读写; 每个区块惰性创建 Uint8Array(16*16*96) 的 light 数组
 * 本文件不依赖 DOM, 可在 Node 中加载测试。
 */
(function (root) {
  'use strict';

  var VC = root.VC = root.VC || {};
  var B = VC.Blocks;

  // 光照上限
  var MAX_LIGHT = 15;

  // 区块尺寸: 由 world.js 设置 (VC.CS / VC.CH), 单独加载时兜底
  var CS = typeof VC.CS === 'number' ? VC.CS : 16;
  var CH = typeof VC.CH === 'number' ? VC.CH : 96;
  var CS2 = CS * CS;
  var VOL = CS2 * CH; // 16*16*96

  // 六邻域: +X / -X / +Y / -Y / +Z / -Z
  var DIRS = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1]
  ];

  // 水平四个区块邻居
  var HORIZ = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  // 萤石 ID (blocks.js 已注册, 兜底 21)
  var GLOWSTONE = (B && B.ID && typeof B.ID.GLOWSTONE === 'number') ? B.ID.GLOWSTONE : 21;

  // 火把 ID: blocks.js 本轮才加入 TORCH, 未定义时回退 23, 保证测试可独立运行
  function torchId() {
    var id = (B && B.ID) ? B.ID.TORCH : undefined;
    return typeof id === 'number' ? id : 23;
  }

  // 燃烧中的熔炉 ID (光源, 13 级)
  function furnaceLitId() {
    var id = (B && B.ID) ? B.ID.FURNACE_LIT : undefined;
    return typeof id === 'number' ? id : 26;
  }

  // 红石火把 ID (光源, 7 级)
  function redstoneTorchId() {
    var id = (B && B.ID) ? B.ID.REDSTONE_TORCH : undefined;
    return typeof id === 'number' ? id : 73;
  }

  // 红石灯 (亮) ID (光源, 15 级)
  function lampOnId() {
    var id = (B && B.ID) ? B.ID.LAMP_ON : undefined;
    return typeof id === 'number' ? id : 76;
  }

  // 点燃的 TNT ID (光源, 10 级)
  function tntActiveId() {
    var id = (B && B.ID) ? B.ID.TNT_ACTIVE : undefined;
    return typeof id === 'number' ? id : 41;
  }

  // 方块自身的光源等级: 非光源返回 0
  // 显式映射: 火把 -> 14, 萤石 -> 15, 燃烧熔炉 -> 13
  function sourceLevelOf(id) {
    if (id === torchId()) return 14;
    if (id === GLOWSTONE) return 15;
    if (id === furnaceLitId()) return 13;
    if (id === tntActiveId()) return 10;
    if (id === redstoneTorchId()) return 7;
    if (id === lampOnId()) return 15;
    return 0;
  }

  // 是否阻挡光照: 使用方块注册表的 opaque 标记 (空气/玻璃/水/火把均可穿透)
  function isOpaqueId(id) {
    return !!(B && typeof B.isOpaque === 'function' && B.isOpaque(id));
  }

  // 与 world.js 完全一致的区块数字 key
  function chunkKey(cx, cz) { return (cx + 32768) * 65536 + (cz + 32768); }

  // 区块内索引: x + z*CS + y*CS*CS
  function idxOf(lx, y, lz) { return lx + lz * CS + y * CS2; }

  function clampLevel(v) {
    v = v | 0;
    if (v < 0) return 0;
    if (v > MAX_LIGHT) return MAX_LIGHT;
    return v;
  }

  // ---------------- LightEngine ----------------
  // world 需要提供 getBlock(x,y,z) / getChunk(cx,cz)
  function LightEngine(world) {
    this.world = world || null;
    // BFS 队列: 元素 {x, y, z, level}; 使用可 grow 的普通数组, 所有操作同步完成
    this.addQueue = [];
    this.removeQueue = [];
    // 脏区块 key 集合 (数字), 供渲染层重建网格
    this.dirty = new Set();
  }
  LightEngine.MAX_LIGHT = MAX_LIGHT;
  VC.LightEngine = LightEngine;

  // 区块 key: 优先复用 world.world.key (与存档/区块表一致)
  LightEngine.prototype._key = function (cx, cz) {
    var w = this.world;
    if (w && typeof w.key === 'function') return w.key(cx, cz);
    return chunkKey(cx, cz);
  };

  // 确保 chunk.light 存在 (长度不符时重建), 返回光照数组
  LightEngine.prototype.ensureChunk = function (chunk) {
    if (!chunk) return null;
    if (!chunk.light || typeof chunk.light.length !== 'number' ||
      chunk.light.length !== VOL) {
      chunk.light = new Uint8Array(VOL);
    }
    return chunk.light;
  };

  // 读取光照: 区块不存在 / 未生成 / 无 light 数组时返回 0
  LightEngine.prototype.getBlockLight = function (x, y, z) {
    if (!this.world || y < 0 || y >= CH) return 0;
    var cx = Math.floor(x / CS), cz = Math.floor(z / CS);
    var ch = this.world.getChunk(cx, cz);
    if (!ch || !ch.generated) return 0;
    var light = ch.light;
    if (!light || light.length !== VOL) return 0;
    var lx = x - cx * CS, lz = z - cz * CS;
    if (lx < 0 || lx >= CS || lz < 0 || lz >= CS) return 0;
    return light[idxOf(lx, y, lz)];
  };

  // 区块光照值变化后标记脏区块;
  // 位于区块边界 (lx==0/CS-1 或 lz==0/CS-1) 时, 相邻区块也需要重建网格
  LightEngine.prototype._markDirty = function (ch, lx, lz) {
    this.dirty.add(typeof ch.key === 'number' ? ch.key : this._key(ch.cx, ch.cz));
    if (lx === 0) this.dirty.add(this._key(ch.cx - 1, ch.cz));
    else if (lx === CS - 1) this.dirty.add(this._key(ch.cx + 1, ch.cz));
    if (lz === 0) this.dirty.add(this._key(ch.cx, ch.cz - 1));
    else if (lz === CS - 1) this.dirty.add(this._key(ch.cx, ch.cz + 1));
  };

  // 取得目标区块并检查可写 (存在且已生成), 不可用时返回 null
  LightEngine.prototype._writableChunk = function (x, z) {
    if (!this.world) return null;
    var ch = this.world.getChunk(Math.floor(x / CS), Math.floor(z / CS));
    if (!ch || !ch.generated) return null;
    return ch;
  };

  // ---------------- 光照增加 (BFS 传播) ----------------
  LightEngine.prototype._flushAdd = function () {
    var queue = this.addQueue;
    var i = 0;
    while (i < queue.length) {
      var e = queue[i++];
      var level = e.level;
      if (level <= 1) continue; // 继续传播也只会是 0, 不需要展开
      var nl = level - 1;
      for (var d = 0; d < 6; d++) {
        var dir = DIRS[d];
        var nx = e.x + dir[0], ny = e.y + dir[1], nz = e.z + dir[2];
        if (ny < 0 || ny >= CH) continue;
        var ch = this._writableChunk(nx, nz);
        if (!ch) continue; // 目标区块未生成 / 未加载: 停止传播
        var cx = Math.floor(nx / CS), cz = Math.floor(nz / CS);
        var lx = nx - cx * CS, lz = nz - cz * CS;
        var p = idxOf(lx, ny, lz);
        // 不透明方块阻挡光照 (空气/玻璃/水/火把均可穿透)
        if (isOpaqueId(ch.blocks[p])) continue;
        var light = ch.light;
        if (!light || light.length !== VOL) light = this.ensureChunk(ch);
        if (light[p] >= nl) continue;
        light[p] = nl;
        this._markDirty(ch, lx, lz);
        queue.push({ x: nx, y: ny, z: nz, level: nl });
      }
    }
    queue.length = 0;
  };

  // 在指定格设置光源并传播 (level 1..15)
  LightEngine.prototype.addSource = function (x, y, z, level) {
    level = clampLevel(level);
    if (level <= 0) return; // 非正等级不产生光照
    if (y < 0 || y >= CH) return;
    var ch = this._writableChunk(x, z);
    if (!ch) return;
    var light = this.ensureChunk(ch);
    var cx = Math.floor(x / CS), cz = Math.floor(z / CS);
    var lx = x - cx * CS, lz = z - cz * CS;
    var p = idxOf(lx, y, lz);
    if (light[p] >= level) {
      // 该格已有同等 / 更强的光: 以现有值作为种子重新传播, 保证一致性
      this.addQueue.push({ x: x, y: y, z: z, level: light[p] });
      this._flushAdd();
      return;
    }
    light[p] = level;
    this._markDirty(ch, lx, lz);
    this.addQueue.push({ x: x, y: y, z: z, level: level });
    this._flushAdd();
  };

  // ---------------- 光照移除 (标准移除 + 重新传播) ----------------
  LightEngine.prototype._flushRemove = function () {
    var queue = this.removeQueue;
    var i = 0;
    while (i < queue.length) {
      var e = queue[i++];
      var level = e.level;
      if (level <= 0) continue;
      for (var d = 0; d < 6; d++) {
        var dir = DIRS[d];
        var nx = e.x + dir[0], ny = e.y + dir[1], nz = e.z + dir[2];
        if (ny < 0 || ny >= CH) continue;
        var ch = this._writableChunk(nx, nz);
        if (!ch) continue;
        var light = ch.light;
        if (!light || light.length !== VOL) continue;
        var cx = Math.floor(nx / CS), cz = Math.floor(nz / CS);
        var lx = nx - cx * CS, lz = nz - cz * CS;
        var p = idxOf(lx, ny, lz);
        var nl = light[p];
        if (nl === 0) continue;
        if (nl < level) {
          // 该格的光只可能来自被移除的光源: 清空并继续向四周扩散移除
          light[p] = 0;
          this._markDirty(ch, lx, lz);
          queue.push({ x: nx, y: ny, z: nz, level: nl });
        } else {
          // 该格的光来自其它光源 (等级不降): 稍后作为种子重新传播
          this.addQueue.push({ x: nx, y: ny, z: nz, level: nl });
        }
      }
    }
    queue.length = 0;
    this._flushAdd();
  };

  // 清除某格光照并执行移除算法 (内部使用)
  LightEngine.prototype._removeLightAt = function (x, y, z) {
    if (y < 0 || y >= CH) return;
    var ch = this._writableChunk(x, z);
    if (!ch) return;
    var light = ch.light;
    if (!light || light.length !== VOL) return;
    var cx = Math.floor(x / CS), cz = Math.floor(z / CS);
    var lx = x - cx * CS, lz = z - cz * CS;
    var p = idxOf(lx, y, lz);
    var old = light[p];
    if (old === 0) return;
    light[p] = 0;
    this._markDirty(ch, lx, lz);
    this.removeQueue.push({ x: x, y: y, z: z, level: old });
    this._flushRemove();
  };

  // 删除光源并做“光照移除 + 重新传播”
  LightEngine.prototype.removeSource = function (x, y, z) {
    this._removeLightAt(x, y, z);
  };

  // 旧方块不透明 -> 新方块透明: 从六邻域当前光照值把光引入新打通的空间
  LightEngine.prototype._seedFromNeighbors = function (x, y, z) {
    for (var d = 0; d < 6; d++) {
      var dir = DIRS[d];
      var nx = x + dir[0], ny = y + dir[1], nz = z + dir[2];
      if (ny < 0 || ny >= CH) continue;
      var ch = this._writableChunk(nx, nz);
      if (!ch) continue;
      var light = ch.light;
      if (!light || light.length !== VOL) continue;
      var cx = Math.floor(nx / CS), cz = Math.floor(nz / CS);
      var lx = nx - cx * CS, lz = nz - cz * CS;
      var nl = light[idxOf(lx, ny, lz)];
      if (nl > 1) this.addQueue.push({ x: nx, y: ny, z: nz, level: nl });
    }
    this._flushAdd();
  };

  // 方块变化时调用 (世界方块已经更新后)
  // 顺序: 旧光源移除 -> 新方块阻挡处理 / 打通重新播种 -> 新光源播种
  LightEngine.prototype.updateBlock = function (x, y, z, oldId, newId) {
    if (oldId === newId) return;
    if (y < 0 || y >= CH) return;

    // 1) 旧方块是光源: 先移除它的光照
    if (sourceLevelOf(oldId) > 0) this.removeSource(x, y, z);

    var opaqueNew = isOpaqueId(newId);
    var opaqueOld = isOpaqueId(oldId);

    if (opaqueNew) {
      // 2a) 新方块不透明: 清除该格光照, 光线被挡住, 执行移除算法
      this._removeLightAt(x, y, z);
    } else if (opaqueOld) {
      // 2b) 旧方块不透明且新方块透明: 从六邻域重新向该格 BFS, 让光流入
      this._seedFromNeighbors(x, y, z);
    }

    // 3) 新方块是光源: 在完成阻挡处理后再播种 (光源格自身 light=level)
    var srcLevel = sourceLevelOf(newId);
    if (srcLevel > 0) this.addSource(x, y, z, srcLevel);
  };

  // ---------------- 区块生成 ----------------
  // 区块生成后调用:
  // 1. 确保 light 数组存在
  // 2. 扫描本区块内的光源方块并播种
  // 3. 把相邻已生成区块边界上的光照 (>1) 加入队列, 使其流入新区块
  LightEngine.prototype.onChunkGenerated = function (chunk) {
    if (!chunk) return;
    var light = this.ensureChunk(chunk);
    var blocks = chunk.blocks;
    var ox = chunk.cx * CS, oz = chunk.cz * CS;
    var y, lx, lz, p;

    // 扫描本区块内的光源方块 (火把 / 萤石)
    for (y = 0; y < CH; y++) {
      for (lz = 0; lz < CS; lz++) {
        for (lx = 0; lx < CS; lx++) {
          p = idxOf(lx, y, lz);
          var lvl = sourceLevelOf(blocks[p]);
          if (lvl <= 0) continue;
          if (lvl > light[p]) {
            light[p] = lvl;
            this._markDirty(chunk, lx, lz);
            this.addQueue.push({ x: ox + lx, y: y, z: oz + lz, level: lvl });
          } else {
            // 已存在相等 / 更强的光: 以现有值播种, 保证向邻居传播
            this.addQueue.push({ x: ox + lx, y: y, z: oz + lz, level: light[p] });
          }
        }
      }
    }

    // 相邻已生成区块边界上的光照流入新区块
    for (var h = 0; h < HORIZ.length; h++) {
      var hd = HORIZ[h];
      var ncx = chunk.cx + hd[0], ncz = chunk.cz + hd[1];
      var nch = this.world.getChunk(ncx, ncz);
      if (!nch || !nch.generated) continue;
      var nlight = nch.light;
      if (!nlight || nlight.length !== VOL) continue;
      var nox = ncx * CS, noz = ncz * CS;
      for (var ny = 0; ny < CH; ny++) {
        for (var k = 0; k < CS; k++) {
          var bxx, bzz;
          if (hd[0] !== 0) {
            // 邻块在 X 方向: 取它靠近本区块的那一列 (x = 0 或 CS-1)
            bxx = hd[0] < 0 ? CS - 1 : 0;
            bzz = k;
          } else {
            bxx = k;
            bzz = hd[1] < 0 ? CS - 1 : 0;
          }
          var np = idxOf(bxx, ny, bzz);
          var nv = nlight[np];
          if (nv > 1) {
            this.addQueue.push({ x: nox + bxx, y: ny, z: noz + bzz, level: nv });
          }
        }
      }
    }

    this._flushAdd();
  };

  // 取出并清空 dirty 集合 (Set<number>, 数字为区块 key)
  LightEngine.prototype.takeDirty = function () {
    var out = this.dirty;
    this.dirty = new Set();
    return out;
  };

  // 清空队列与 dirty
  LightEngine.prototype.clear = function () {
    this.addQueue.length = 0;
    this.removeQueue.length = 0;
    this.dirty = new Set();
  };
})(typeof window !== 'undefined' ? window : globalThis);
