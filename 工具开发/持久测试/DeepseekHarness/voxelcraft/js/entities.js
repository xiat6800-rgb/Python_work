/* VoxelCraft - entities.js
 * 掉落物实体 & 粒子系统 (纯逻辑, 不依赖 DOM)
 */
(function (root) {
  'use strict';
  var VC = root.VC;
  var B = VC.Blocks;
  var U = VC.Util;

  var GRAVITY = 20;
  var MAX_FALL = 40;

  function blockOverlap(world, x, y, z, half, height) {
    var x0 = Math.floor(x - half), x1 = Math.floor(x + half);
    var y0 = Math.floor(y), y1 = Math.floor(y + height);
    var z0 = Math.floor(z - half), z1 = Math.floor(z + half);
    for (var bx = x0; bx <= x1; bx++) {
      for (var by = y0; by <= y1; by++) {
        for (var bz = z0; bz <= z1; bz++) {
          if (B.isSolid(world.getBlock(bx, by, bz))) return true;
        }
      }
    }
    return false;
  }

  // 掉落物: 位置为实体底面中心
  function ItemEntity(x, y, z, id, count, vx, vy, vz) {
    this.kind = 'item';
    this.x = x; this.y = y; this.z = z;
    this.vx = vx || 0; this.vy = vy || 0; this.vz = vz || 0;
    this.id = id;
    this.count = count;
    this.half = 0.14;
    this.height = 0.28;
    this.age = 0;
    this.pickupDelay = 0.45;
    this.onGround = false;
    this.dead = false;
    this.bob = 0;
  }
  VC.ItemEntity = ItemEntity;

  ItemEntity.prototype.update = function (dt, world) {
    this.age += dt;
    this.pickupDelay = Math.max(0, this.pickupDelay - dt);
    var inWater = world.getBlock(Math.floor(this.x), Math.floor(this.y + 0.15), Math.floor(this.z)) === B.ID.WATER;
    if (inWater) {
      this.vy += 26 * dt;
      this.vx *= Math.max(0, 1 - 2.5 * dt);
      this.vz *= Math.max(0, 1 - 2.5 * dt);
      if (this.vy > 1.6) this.vy = 1.6;
    } else {
      this.vy -= GRAVITY * dt;
    }
    if (this.vy < -MAX_FALL) this.vy = -MAX_FALL;

    // 分轴移动 + 简易碰撞
    var nx = this.x + this.vx * dt;
    if (blockOverlap(world, nx, this.y, this.z, this.half, this.height)) this.vx = 0;
    else this.x = nx;

    var nz = this.z + this.vz * dt;
    if (blockOverlap(world, this.x, this.y, nz, this.half, this.height)) this.vz = 0;
    else this.z = nz;

    var ny = this.y + this.vy * dt;
    this.onGround = false;
    if (blockOverlap(world, this.x, ny, this.z, this.half, this.height)) {
      if (this.vy < 0) this.onGround = true;
      this.vy = 0;
    } else {
      this.y = ny;
    }
    if (this.onGround) {
      var f = Math.pow(0.03, dt);
      this.vx *= f;
      this.vz *= f;
    }
    this.bob = Math.sin((this.age + this.x * 0.7 + this.z * 1.3) * 3.2) * 0.05;
    if (this.age > 300 || this.y < -32) this.dead = true;
  };

  // 粒子
  function Particle(x, y, z, vx, vy, vz, tile, life, size, color) {
    this.x = x; this.y = y; this.z = z;
    this.vx = vx; this.vy = vy; this.vz = vz;
    this.tile = tile;
    this.life = life;
    this.maxLife = life;
    this.size = size || 0.14;
    this.color = color || null;
    this.dead = false;
  }

  Particle.prototype.update = function (dt, world) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    this.vy -= 16 * dt;
    var nx = this.x + this.vx * dt;
    var ny = this.y + this.vy * dt;
    var nz = this.z + this.vz * dt;
    if (B.isSolid(world.getBlock(Math.floor(nx), Math.floor(this.y), Math.floor(this.z)))) this.vx = 0;
    else this.x = nx;
    if (B.isSolid(world.getBlock(Math.floor(this.x), Math.floor(this.y), Math.floor(nz)))) this.vz = 0;
    else this.z = nz;
    if (B.isSolid(world.getBlock(Math.floor(this.x), Math.floor(ny), Math.floor(this.z)))) {
      if (this.vy < 0) { this.vy = 0; this.vx *= 0.6; this.vz *= 0.6; }
    } else {
      this.y = ny;
    }
  };

  // 实体管理器
  function EntityManager(world) {
    this.world = world;
    this.items = [];
    this.particles = [];
  }
  VC.EntityManager = EntityManager;

  EntityManager.prototype.clear = function () {
    this.items = [];
    this.particles = [];
  };

  EntityManager.prototype.spawnItem = function (x, y, z, id, count, opts) {
    opts = opts || {};
    var vx = opts.vx != null ? opts.vx : (Math.random() - 0.5) * 2.2;
    var vy = opts.vy != null ? opts.vy : 2.2 + Math.random() * 1.6;
    var vz = opts.vz != null ? opts.vz : (Math.random() - 0.5) * 2.2;
    var e = new ItemEntity(x, y, z, id, count, vx, vy, vz);
    this.items.push(e);
    return e;
  };

  EntityManager.prototype.spawnBlockBreak = function (bx, by, bz, blockId, count) {
    var tile = B.get(blockId).tex[0];
    var n = count || 10;
    for (var i = 0; i < n; i++) {
      this.particles.push(new Particle(
        bx + 0.2 + Math.random() * 0.6,
        by + 0.2 + Math.random() * 0.6,
        bz + 0.2 + Math.random() * 0.6,
        (Math.random() - 0.5) * 3.2,
        1.5 + Math.random() * 2.2,
        (Math.random() - 0.5) * 3.2,
        tile,
        0.45 + Math.random() * 0.55,
        0.10 + Math.random() * 0.09
      ));
    }
  };

  // 通用粒子 (可带颜色, 用于生物受伤/燃烧等)
  EntityManager.prototype.spawnParticles = function (x, y, z, tile, count, opts) {
    opts = opts || {};
    var n = count || 8;
    var size = opts.size || 0.12;
    var color = opts.color || null;
    for (var i = 0; i < n; i++) {
      this.particles.push(new Particle(
        x + (Math.random() - 0.5) * 0.6,
        y + (Math.random() - 0.5) * 0.5,
        z + (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 2.6,
        1.2 + Math.random() * 2.0,
        (Math.random() - 0.5) * 2.6,
        tile,
        0.4 + Math.random() * 0.5,
        size * (0.8 + Math.random() * 0.5),
        color
      ));
    }
  };

  // 每帧更新; 返回本帧拾取到的 [{id,count}]
  EntityManager.prototype.update = function (dt, player, inventory, onPickup) {
    var pickups = [];
    var px = player.pos.x, py = player.pos.y + player.height * 0.5, pz = player.pos.z;
    for (var i = 0; i < this.items.length; i++) {
      var e = this.items[i];
      e.update(dt, this.world);
      if (e.dead) continue;
      var dx = e.x - px, dy = e.y + 0.15 - py, dz = e.z - pz;
      if (e.pickupDelay <= 0 && dx * dx + dy * dy + dz * dz < 1.9 * 1.9) {
        var left = inventory.add(e.id, e.count);
        var got = e.count - left;
        if (got > 0) {
          pickups.push({ id: e.id, count: got });
          if (onPickup) onPickup(e.id, got);
        }
        e.count = left;
        if (left <= 0) e.dead = true;
      }
    }
    for (var j = 0; j < this.particles.length; j++) {
      this.particles[j].update(dt, this.world);
    }
    // 清理
    var alive = [];
    for (var k = 0; k < this.items.length; k++) if (!this.items[k].dead) alive.push(this.items[k]);
    this.items = alive;
    var aliveP = [];
    for (var m = 0; m < this.particles.length; m++) if (!this.particles[m].dead) aliveP.push(this.particles[m]);
    this.particles = aliveP;
    return pickups;
  };

  // 生成渲染用 sprite 列表
  EntityManager.prototype.collectSprites = function (out) {
    var Items = VC.Items;
    for (var i = 0; i < this.items.length; i++) {
      var e = this.items[i];
      var isBlock = Items ? Items.isBlock(e.id) : false;
      out.push({
        x: e.x, y: e.y + 0.24 + e.bob, z: e.z,
        size: isBlock ? 0.34 : 0.38,
        blockId: isBlock ? e.id : 0,
        tile: Items ? Items.iconTile(e.id) : 0,
        light: 1.0
      });
    }
    for (var j = 0; j < this.particles.length; j++) {
      var p = this.particles[j];
      var fade = Math.max(0, p.life / p.maxLife);
      out.push({
        x: p.x, y: p.y, z: p.z,
        size: p.size * (0.6 + 0.4 * fade),
        blockId: 0,
        tile: p.tile,
        color: p.color || null,
        light: 0.7 + 0.3 * fade
      });
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
