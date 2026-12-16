/* VoxelCraft - player.js
 * 玩家物理: AABB 碰撞 / 重力 / 游泳 / 飞行。不依赖 DOM。
 */
(function (root) {
  'use strict';
  var VC = root.VC;
  var B = VC.Blocks;

  var GRAVITY = 26;
  var WATER_GRAVITY = 9;
  var JUMP = 8.6;
  var WATER_JUMP = 4.6;
  var MAX_FALL = 52;
  var WALK = 4.3;
  var SPRINT = 6.2;
  var FLY = 9.5;
  var FLY_SPRINT = 19;
  var WATER_SPEED = 3.2;

  function Player(world, x, y, z) {
    this.world = world;
    this.pos = { x: x, y: y, z: z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.fly = false;
    this.inWater = false;
    this.width = 0.6;
    this.height = 1.8;
    this.eyeHeight = 1.62;
    this.spawn = { x: x, y: y, z: z };
    this.walkDist = 0;
    this.sprinting = false;
    this.lastStep = 0;

    // 生存模式状态
    this.mode = 'creative';
    this.maxHealth = 20;
    this.health = 20;
    this.maxHunger = 20;
    this.hunger = 20;
    this.maxAir = 300;
    this.air = 300;
    this.xp = 0;
    this.xpLevel = 0;
    this.fireResistTimer = 0;
    this.speedTimer = 0;
    this.strengthTimer = 0;
    this.blocking = false;
    this.poisonTimer = 0;
    this.poisonTick = 0;
    this.slownessTimer = 0;
    this.featherFallMul = 1;
    this.potionRegenTimer = 0;
    this.badOmenTimer = 0;
    this.potionRegenTick = 0;
    this.dead = false;
    this.invuln = 0;
    this.hurtTime = 0;
    this.armorPoints = 0;   // 盔甲防御点数 (0..20)
    this.armorHit = false;  // 本次受伤是否触发盔甲耐久损耗
    this.hurtAmount = 0;
    this.hurtCause = '';
    this.hurtEvent = null;
    this.fallStartY = y;
    this.falling = false;
    this.regenTimer = 0;
    this.starveTimer = 0;
    this.drownTimer = 0;
    this.respirationLevel = 0;
    this.depthStriderLevel = 0;
    this.eatCooldown = 0;
    this.damageLog = [];
  }
  VC.Player = Player;

  Player.prototype.setMode = function (mode) {
    this.mode = mode === 'survival' ? 'survival' : 'creative';
    if (this.mode === 'survival') this.fly = false;
    return this.mode;
  };

  Player.prototype.damage = function (amount, cause) {
    if (this.mode !== 'survival' || this.dead) return false;
    if (this.invuln > 0) return false;
    cause = cause || 'hurt';
    var reducedByArmor = false;
    if (this.armorPoints > 0 && cause !== 'starve' && cause !== 'drown' && cause !== 'void') {
      var pts = Math.min(20, this.armorPoints);
      amount = amount * (1 - pts * 0.04);
      reducedByArmor = true;
    }
    this.armorHit = reducedByArmor;
    if (this.blocking) amount *= 0.2;
    if (cause === 'fall') amount *= this.featherFallMul;
    if (this.health - amount <= 0 && typeof this.onLethal === 'function' && this.onLethal()) {
      this.health = 10;
      this.invuln = 1.2;
      this.hurtTime = 0.32;
      this.hurtEvent = { amount: amount, cause: 'totem' };
      this.armorHit = false;
      return true;
    }
    this.health = Math.max(0, this.health - amount);
    this.invuln = 0.55;
    this.hurtTime = 0.32;
    this.hurtAmount = amount;
    this.hurtCause = cause;
    this.hurtEvent = { amount: amount, cause: this.hurtCause };
    if (this.damageLog) {
      this.damageLog.push({ amount: amount, cause: this.hurtCause, y: this.pos.y, t: Date.now() % 100000 });
      if (this.damageLog.length > 8) this.damageLog.shift();
    }
    if (this.health <= 0) {
      this.health = 0;
      this.dead = true;
    }
    return true;
  };

  Player.prototype.consumeHurt = function () {
    var e = this.hurtEvent;
    this.hurtEvent = null;
    return e;
  };

  Player.prototype.addXp = function (n) {
    this.xp = Math.max(0, (this.xp || 0) + (n || 0));
    this.xpLevel = Math.floor(this.xp / 20);
    return this.xpLevel;
  };

  Player.prototype.spendLevels = function (n) {
    n = Math.max(0, n | 0);
    if ((this.xpLevel || 0) < n) return false;
    this.xp = Math.max(0, this.xp - n * 20);
    this.xpLevel = Math.floor(this.xp / 20);
    return true;
  };

  Player.prototype.setArmor = function (points) {
    this.armorPoints = Math.max(0, Math.min(20, points || 0));
    return this.armorPoints;
  };

  // 返回本次受伤是否需要消耗盔甲耐久
  Player.prototype.consumeArmorHit = function () {
    var hit = this.armorHit;
    this.armorHit = false;
    return hit;
  };

  Player.prototype.heal = function (n) {
    this.health = Math.min(this.maxHealth, this.health + n);
    return this.health;
  };

  Player.prototype.eat = function (foodDef) {
    if (this.mode !== 'survival' || this.dead) return false;
    if (this.eatCooldown > 0) return false;
    if (this.hunger >= this.maxHunger) return false;
    this.hunger = Math.min(this.maxHunger, this.hunger + (foodDef.hunger || 2));
    this.eatCooldown = 0.9;
    return true;
  };

  Player.prototype.getEye = function () {
    return { x: this.pos.x, y: this.pos.y + this.eyeHeight, z: this.pos.z };
  };

  Player.prototype.getLook = function () {
    var cp = Math.cos(this.pitch);
    return { x: Math.sin(this.yaw) * cp, y: Math.sin(this.pitch), z: -Math.cos(this.yaw) * cp };
  };

  Player.prototype._collides = function () {
    var p = this.pos, hw = this.width / 2;
    var minX = p.x - hw, maxX = p.x + hw;
    var minY = p.y, maxY = p.y + this.height;
    var minZ = p.z - hw, maxZ = p.z + hw;
    var x0 = Math.floor(minX), x1 = Math.floor(maxX);
    var y0 = Math.floor(minY), y1 = Math.floor(maxY);
    var z0 = Math.floor(minZ), z1 = Math.floor(maxZ);
    var eps = 1e-7;
    for (var x = x0; x <= x1; x++) {
      for (var y = y0; y <= y1; y++) {
        for (var z = z0; z <= z1; z++) {
          var boxes = B.collisionBoxes(this.world.getBlock(x, y, z));
          if (!boxes) continue;
          for (var i = 0; i < boxes.length; i++) {
            var b = boxes[i];
            if (maxX > x + b[0] + eps && minX < x + b[3] - eps &&
              maxY > y + b[1] + eps && minY < y + b[4] - eps &&
              maxZ > z + b[2] + eps && minZ < z + b[5] - eps) return true;
          }
        }
      }
    }
    return false;
  };

  Player.prototype.fixSpawn = function () {
    for (var i = 0; i < 120; i++) {
      if (!this._collides()) return true;
      this.pos.y += 1;
    }
    return false;
  };

  Player.prototype.respawn = function () {
    this.pos.x = this.spawn.x;
    this.pos.y = this.spawn.y;
    this.pos.z = this.spawn.z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.fly = false;
    this.health = this.maxHealth;
    this.hunger = this.maxHunger;
    this.air = this.maxAir;
    this.dead = false;
    this.invuln = 1.0;
    this.armorHit = false;
    this.hurtTime = 0;
    this.hurtEvent = null;
    this.falling = false;
    this.fallStartY = this.pos.y;
    this.fixSpawn();
    this.fallStartY = this.pos.y;
  };

  Player.prototype._moveAxis = function (axis, amount) {
    if (amount === 0) return;
    var steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.2));
    var step = amount / steps;
    for (var i = 0; i < steps; i++) {
      this.pos[axis] += step;
      if (this._collides()) {
        // 水平自动跨越 0.5 格 (台阶/楼梯前半)
        if (axis !== 'y' && this.onGround) {
          var oldY = this.pos.y;
          this.pos.y += 0.55;
          if (!this._collides()) {
            this.onGround = true;
            return;
          }
          // 楼梯整格: 自动迈上 1 格 (类似自动跳跃)
          this.pos.y = oldY + 1.05;
          if (!this._collides()) {
            this.onGround = true;
            return;
          }
          this.pos.y = oldY;
        }
        this.pos[axis] -= step;
        this.vel[axis] = 0;
        if (axis === 'y' && step < 0) this.onGround = true;
        return;
      }
    }
  };

  Player.prototype.update = function (dt, inp) {
    dt = Math.min(dt, 0.05);
    inp = inp || {};
    var wasGround = this.onGround;
    this.onGround = false;
    this.sprinting = false;

    // 水检测
    var fx = Math.floor(this.pos.x), fz = Math.floor(this.pos.z);
    var feetWater = this.world.getBlock(fx, Math.floor(this.pos.y + 0.1), fz) === B.ID.WATER;
    var headWater = this.world.getBlock(fx, Math.floor(this.pos.y + this.eyeHeight), fz) === B.ID.WATER;
    this.inWater = feetWater || headWater;

    // 水平移动
    var f = inp.forward || 0, s = inp.strafe || 0;
    var len = Math.hypot(f, s);
    if (len > 1) { f /= len; s /= len; }
    var sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    var mx = sinY * f + cosY * s;
    var mz = -cosY * f + sinY * s;
    var sprint = !!inp.sprint && f > 0.1;
    var speed;
    if (this.fly) speed = sprint ? FLY_SPRINT : FLY;
    else if (this.inWater) speed = WATER_SPEED * (sprint ? 1.3 : 1) * (1 + 0.22 * this.depthStriderLevel);
    else speed = sprint ? SPRINT : WALK;
    if (this.speedTimer > 0) speed *= 1.4;
    if (this.slownessTimer > 0) speed *= 0.6;
    this.sprinting = sprint && !this.fly;
    var accel = this.fly ? 12 : (this.onGround ? 16 : (this.inWater ? 8 : 5));
    var k = Math.min(1, accel * dt);
    this.vel.x += (mx * speed - this.vel.x) * k;
    this.vel.z += (mz * speed - this.vel.z) * k;

    // 垂直移动
    if (this.fly) {
      var vy = 0;
      if (inp.jump) vy += 1;
      if (inp.descend) vy -= 1;
      this.vel.y = vy * (sprint ? FLY_SPRINT : FLY);
    } else {
      var g = this.inWater ? WATER_GRAVITY : GRAVITY;
      this.vel.y -= g * dt;
      if (this.inWater) {
        this.vel.y *= Math.max(0, 1 - 3.5 * dt);
        if (this.vel.y < -3) this.vel.y = -3;
        if (inp.jump) this.vel.y = WATER_JUMP;
      } else if (inp.jump && wasGround) {
        this.vel.y = JUMP;
      }
      if (this.vel.y < -MAX_FALL) this.vel.y = -MAX_FALL;
    }

    // 位移与碰撞
    this._moveAxis('x', this.vel.x * dt);
    this._moveAxis('z', this.vel.z * dt);
    this._moveAxis('y', this.vel.y * dt);

    // 步行距离 (用于脚步声)
    var hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > 0.5) this.walkDist += hs * dt;

    // 生存模式: 坠落/溺水/饥饿/仙人掌/回血
    this._updateSurvival(dt, wasGround);
  };

  Player.prototype._touchingBlock = function (blockId) {
    var p = this.pos, hw = this.width / 2;
    var x0 = Math.floor(p.x - hw), x1 = Math.floor(p.x + hw);
    var y0 = Math.floor(p.y + 0.05), y1 = Math.floor(p.y + this.height - 0.05);
    var z0 = Math.floor(p.z - hw), z1 = Math.floor(p.z + hw);
    for (var x = x0; x <= x1; x++) {
      for (var y = y0; y <= y1; y++) {
        for (var z = z0; z <= z1; z++) {
          if (this.world.getBlock(x, y, z) === blockId) return true;
        }
      }
    }
    return false;
  };

  Player.prototype._updateSurvival = function (dt, wasGround) {
    if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - dt);
    if (this.hurtTime > 0) this.hurtTime = Math.max(0, this.hurtTime - dt);
    if (this.eatCooldown > 0) this.eatCooldown = Math.max(0, this.eatCooldown - dt);

    if (this.mode !== 'survival') {
      this.health = this.maxHealth;
      this.hunger = this.maxHunger;
      this.air = this.maxAir;
      this.dead = false;
      return;
    }
    if (this.dead) return;

    // 坠落伤害
    if (this.onGround) {
      if (this.falling) {
        var dist = this.fallStartY - this.pos.y;
        if (dist > 3.2) this.damage(Math.floor(dist - 3), 'fall');
        this.falling = false;
      }
      // 落地后重置下落起点, 避免贴地时的微小位移触发二次伤害
      this.fallStartY = this.pos.y;
    } else if (!this.fly && !this.inWater) {
      if (!this.falling) {
        this.falling = true;
        this.fallStartY = this.pos.y;
      } else if (this.pos.y > this.fallStartY) {
        this.fallStartY = this.pos.y;
      }
    }
    if (this.fly || this.inWater) this.falling = false;

    // 溺水与氧气
    if (this.isUnderwater()) {
      this.air -= dt * Math.max(2, 20 - this.respirationLevel * 5);
      if (this.air <= 0) {
        this.air = 0;
        this.drownTimer -= dt;
        if (this.drownTimer <= 0) {
          this.drownTimer = 1.0;
          this.damage(2, 'drown');
        }
      }
    } else {
      this.air = Math.min(this.maxAir, this.air + dt * 90);
      this.drownTimer = 0;
    }

    // 仙人掌
    if (this._touchingBlock(B.ID.CACTUS)) this.damage(1, 'cactus');
    // 岩浆
    var lfx = Math.floor(this.pos.x), lfz = Math.floor(this.pos.z);
    if (this.fireResistTimer > 0) this.fireResistTimer = Math.max(0, this.fireResistTimer - dt);
    if (this.speedTimer > 0) this.speedTimer = Math.max(0, this.speedTimer - dt);
    if (this.poisonTimer > 0) {
      this.poisonTimer = Math.max(0, this.poisonTimer - dt);
      this.poisonTick += dt;
      if (this.poisonTick >= 2) {
        this.poisonTick -= 2;
        this.damage(1, 'poison');
      }
    } else { this.poisonTick = 0; }
    if (this.slownessTimer > 0) this.slownessTimer = Math.max(0, this.slownessTimer - dt);
    if (this.badOmenTimer > 0) this.badOmenTimer = Math.max(0, this.badOmenTimer - dt);
    if (this.potionRegenTimer > 0) {
      this.potionRegenTimer = Math.max(0, this.potionRegenTimer - dt);
      this.potionRegenTick += dt;
      if (this.potionRegenTick >= 1) { this.potionRegenTick -= 1; this.health = Math.min(this.maxHealth, this.health + 1); }
    } else { this.potionRegenTick = 0; }
    if (this.strengthTimer > 0) this.strengthTimer = Math.max(0, this.strengthTimer - dt);
    if (this.fireResistTimer <= 0 && (this.world.getBlock(lfx, Math.floor(this.pos.y + 0.2), lfz) === B.ID.LAVA ||
      this.world.getBlock(lfx, Math.floor(this.pos.y + 1.0), lfz) === B.ID.LAVA)) {
      this.damage(3, 'lava');
    }

    // 饥饿消耗
    var sp = this.speed();
    var drain = sp > 0.6 ? (this.sprinting ? 0.10 : 0.03) : 0.004;
    this.hunger = Math.max(0, this.hunger - drain * dt);
    if (this.hunger <= 0) {
      this.starveTimer += dt;
      if (this.starveTimer >= 4) {
        this.starveTimer = 0;
        this.damage(1, 'starve');
      }
    } else {
      this.starveTimer = 0;
    }

    // 自然回血
    if (this.hunger >= 18 && this.health < this.maxHealth) {
      this.regenTimer += dt;
      if (this.regenTimer >= 3.5) {
        this.regenTimer = 0;
        this.health = Math.min(this.maxHealth, this.health + 1);
        this.hunger = Math.max(0, this.hunger - 0.4);
      }
    } else {
      this.regenTimer = 0;
    }
  };

  Player.prototype.blockIntersects = function (bx, by, bz) {
    var hw = this.width / 2;
    return bx < this.pos.x + hw && bx + 1 > this.pos.x - hw &&
      by < this.pos.y + this.height && by + 1 > this.pos.y &&
      bz < this.pos.z + hw && bz + 1 > this.pos.z - hw;
  };

  Player.prototype.isUnderwater = function () {
    var e = this.getEye();
    return this.world.getBlock(Math.floor(e.x), Math.floor(e.y), Math.floor(e.z)) === B.ID.WATER;
  };

  Player.prototype.speed = function () {
    return Math.hypot(this.vel.x, this.vel.z);
  };

  Player.CONST = {
    GRAVITY: GRAVITY, JUMP: JUMP, WALK: WALK, SPRINT: SPRINT,
    FLY: FLY, FLY_SPRINT: FLY_SPRINT, WATER_SPEED: WATER_SPEED
  };
})(typeof window !== 'undefined' ? window : globalThis);
