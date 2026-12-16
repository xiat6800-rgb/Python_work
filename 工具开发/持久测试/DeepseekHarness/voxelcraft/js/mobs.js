/* VoxelCraft - mobs.js
 * 生物: 猪(被动) / 僵尸(夜间敌对) —— AI、物理、受伤、掉落、生成。
 * 纯逻辑模块，不依赖 DOM；渲染由 renderer 根据 collectSprites 输出的彩色方块绘制。
 */
(function (root) {
  'use strict';
  var VC = root.VC;
  var B = VC.Blocks;
  var Items = VC.Items;
  var U = VC.Util;

  var GRAVITY = 24;
  var MAX_FALL = 40;

  var TYPES = {
    pig: { width: 0.9, height: 0.9, maxHealth: 10, speed: 1.35, fleeSpeed: 2.3 },
    zombie: { width: 0.62, height: 1.9, maxHealth: 20, speed: 2.15, damage: 3 },
    sheep: { width: 0.9, height: 1.15, maxHealth: 8, speed: 1.1, fleeSpeed: 2.2 },
    cow: { width: 0.95, height: 1.2, maxHealth: 10, speed: 1.2, fleeSpeed: 2.2 },
    spider: { width: 1.25, height: 0.85, maxHealth: 16, speed: 2.6, damage: 2 },
    creeper: { width: 0.62, height: 1.7, maxHealth: 20, speed: 2.3, damage: 0 },
    skeleton: { width: 0.6, height: 1.9, maxHealth: 20, speed: 2.0, damage: 0 },
    pigman: { width: 0.62, height: 1.8, maxHealth: 20, speed: 2.0, damage: 3 },
    blaze: { width: 0.7, height: 1.8, maxHealth: 20, speed: 1.2, damage: 0 },
    enderman: { width: 0.6, height: 2.4, maxHealth: 40, speed: 2.2, damage: 5 },
    wolf: { width: 0.6, height: 0.85, maxHealth: 20, speed: 2.6, damage: 3 },
    shulker: { width: 0.8, height: 1.0, maxHealth: 30, speed: 0, damage: 0 },
    slime: { width: 1.1, height: 1.1, maxHealth: 16, speed: 1.6, damage: 2 },
    witch: { width: 0.7, height: 1.9, maxHealth: 26, speed: 1.6, damage: 0 },
    ghast: { width: 2.8, height: 3.4, maxHealth: 10, speed: 1.2, damage: 0 },
    golem: { width: 1.3, height: 2.7, maxHealth: 100, speed: 1.8, damage: 7 },
    horse: { width: 1.2, height: 1.7, maxHealth: 30, speed: 2.4, damage: 0 },
    cat: { width: 0.6, height: 0.7, maxHealth: 10, speed: 2.6, damage: 0 },
    witherSkeleton: { width: 0.6, height: 1.95, maxHealth: 20, speed: 2.0, damage: 5 },
    pillager: { width: 0.7, height: 1.95, maxHealth: 24, speed: 2.0, damage: 0 },
    trader: { width: 0.7, height: 1.95, maxHealth: 20, speed: 1.8, damage: 0 },
    vindicator: { width: 0.7, height: 1.95, maxHealth: 24, speed: 2.2, damage: 7 },
    evoker: { width: 0.7, height: 1.95, maxHealth: 24, speed: 1.6, damage: 0 },
    vex: { width: 0.5, height: 0.9, maxHealth: 14, speed: 3.2, damage: 4 },
    bat: { width: 0.5, height: 0.5, maxHealth: 6, speed: 2.0, damage: 0 },
    squid: { width: 0.8, height: 0.8, maxHealth: 10, speed: 1.2, damage: 0 },
    chicken: { width: 0.4, height: 0.7, maxHealth: 4, speed: 1.4, damage: 0 },
    villager: { width: 0.6, height: 1.9, maxHealth: 20, speed: 0.9, fleeSpeed: 1.6 }
  };

  var LOOT = {
    pig: [{ id: 123, min: 1, max: 2, chance: 1 }],
    zombie: [{ id: 124, min: 0, max: 2, chance: 0.8 }],
    sheep: [
      { id: 28, min: 1, max: 3, chance: 1 },   // 羊毛
      { id: 137, min: 1, max: 2, chance: 1 }   // 生羊肉
    ],
    cow: [
      { id: 139, min: 1, max: 3, chance: 1 },  // 生牛肉
      { id: 141, min: 0, max: 2, chance: 0.75 } // 皮革
    ],
    spider: [{ id: 142, min: 0, max: 2, chance: 0.85 }],
    creeper: [{ id: 143, min: 1, max: 2, chance: 1 }],
    skeleton: [{ id: 152, min: 1, max: 2, chance: 1 }, { id: 100, min: 0, max: 1, chance: 0.5 }, { id: 177, min: 0, max: 2, chance: 1 }],
    shulker: [{ id: 180, min: 1, max: 1, chance: 1 }],
    slime: [{ id: 189, min: 1, max: 2, chance: 1 }],
    witch: [{ id: 172, min: 0, max: 2, chance: 1 }, { id: 171, min: 0, max: 1, chance: 0.7 }],
    ghast: [{ id: 190, min: 0, max: 1, chance: 1 }],
    golem: [{ id: 103, min: 3, max: 5, chance: 1 }],
    horse: [{ id: 141, min: 1, max: 2, chance: 1 }],
    witherSkeleton: [{ id: 102, min: 0, max: 1, chance: 1 }, { id: 177, min: 1, max: 2, chance: 1 }, { id: 194, min: 0, max: 1, chance: 0.3 }],
    squid: [{ id: 196, min: 1, max: 2, chance: 1 }],
    pillager: [{ id: 152, min: 0, max: 3, chance: 1 }, { id: 200, min: 0, max: 2, chance: 0.7 }],
    vindicator: [{ id: 200, min: 0, max: 2, chance: 1 }, { id: 116, min: 0, max: 1, chance: 0.25 }],
    evoker: [{ id: 204, min: 1, max: 1, chance: 1 }, { id: 200, min: 0, max: 3, chance: 1 }],
    vex: [],
    chicken: [{ id: 157, min: 0, max: 2, chance: 1 }, { id: 158, min: 1, max: 1, chance: 1 }],
    pigman: [{ id: 104, min: 1, max: 1, chance: 1 }, { id: 124, min: 0, max: 2, chance: 1 }],
    blaze: [{ id: 162, min: 0, max: 1, chance: 1 }],
    enderman: [{ id: 175, min: 0, max: 1, chance: 1 }],
    villager: []
  };

  // ---------------- 模型 (相对脚底中心, 局部坐标) ----------------
  function pigParts(mob) {
    var pink = [0.93, 0.62, 0.68];
    var dark = [0.78, 0.44, 0.51];
    var legs = [0.84, 0.52, 0.58];
    var black = [0.06, 0.06, 0.06];
    var parts = [
      { ox: 0, oy: 0.55, oz: 0, hx: 0.42, hy: 0.28, hz: 0.52, c: pink },     // 身体
      { ox: 0, oy: 0.64, oz: -0.56, hx: 0.27, hy: 0.27, hz: 0.27, c: pink }, // 头
      { ox: 0, oy: 0.56, oz: -0.82, hx: 0.13, hy: 0.1, hz: 0.08, c: dark },  // 鼻子
      { ox: -0.11, oy: 0.72, oz: -0.84, hx: 0.045, hy: 0.045, hz: 0.03, c: black },
      { ox: 0.11, oy: 0.72, oz: -0.84, hx: 0.045, hy: 0.045, hz: 0.03, c: black }
    ];
    var lx = [0.23, -0.23], lz = [0.28, -0.3];
    for (var i = 0; i < 2; i++) {
      for (var j = 0; j < 2; j++) {
        parts.push({ ox: lx[i], oy: 0.18, oz: lz[j], hx: 0.11, hy: 0.18, hz: 0.11, c: legs });
      }
    }
    return parts;
  }

  function zombieParts(mob) {
    var skin = [0.35, 0.53, 0.31];
    var shirt = [0.18, 0.52, 0.5];
    var pants = [0.22, 0.26, 0.42];
    var dark = [0.54, 0.4, 0.25];
    var black = [0.04, 0.07, 0.04];
    var parts = [
      { ox: 0, oy: 1.14, oz: 0, hx: 0.24, hy: 0.3, hz: 0.14, c: shirt },      // 身体
      { ox: 0, oy: 1.7, oz: 0, hx: 0.23, hy: 0.23, hz: 0.23, c: skin },       // 头
      { ox: -0.09, oy: 1.75, oz: -0.235, hx: 0.055, hy: 0.045, hz: 0.02, c: black },
      { ox: 0.09, oy: 1.75, oz: -0.235, hx: 0.055, hy: 0.045, hz: 0.02, c: black },
      { ox: -0.36, oy: 1.18, oz: -0.3, hx: 0.09, hy: 0.09, hz: 0.3, c: skin }, // 前伸的手臂
      { ox: 0.36, oy: 1.18, oz: -0.3, hx: 0.09, hy: 0.09, hz: 0.3, c: skin },
      { ox: 0, oy: 1.62, oz: -0.24, hx: 0.22, hy: 0.035, hz: 0.02, c: dark },  // 嘴
      { ox: -0.13, oy: 0.45, oz: 0, hx: 0.11, hy: 0.45, hz: 0.11, c: pants },
      { ox: 0.13, oy: 0.45, oz: 0, hx: 0.11, hy: 0.45, hz: 0.11, c: pants }
    ];
    return parts;
  }

  function sheepParts(mob) {
    var wool = [0.9, 0.9, 0.86];
    var face = [0.86, 0.78, 0.68];
    var hoof = [0.5, 0.48, 0.44];
    var black = [0.08, 0.08, 0.08];
    var parts = [
      { ox: 0, oy: 0.78, oz: 0, hx: 0.38, hy: 0.3, hz: 0.52, c: wool },       // 羊毛身体
      { ox: 0, oy: 0.88, oz: -0.58, hx: 0.22, hy: 0.2, hz: 0.22, c: wool },    // 头
      { ox: 0, oy: 0.8, oz: -0.8, hx: 0.12, hy: 0.11, hz: 0.08, c: face },     // 口鼻
      { ox: -0.1, oy: 0.93, oz: -0.76, hx: 0.04, hy: 0.04, hz: 0.03, c: black },
      { ox: 0.1, oy: 0.93, oz: -0.76, hx: 0.04, hy: 0.04, hz: 0.03, c: black },
      { ox: -0.24, oy: 0.88, oz: -0.42, hx: 0.06, hy: 0.1, hz: 0.05, c: wool }, // 耳
      { ox: 0.24, oy: 0.88, oz: -0.42, hx: 0.06, hy: 0.1, hz: 0.05, c: wool }
    ];
    var lx = [0.22, -0.22], lz = [0.28, -0.3];
    for (var i = 0; i < 2; i++) {
      for (var j = 0; j < 2; j++) {
        parts.push({ ox: lx[i], oy: 0.2, oz: lz[j], hx: 0.1, hy: 0.2, hz: 0.1, c: face });
        parts.push({ ox: lx[i], oy: 0.04, oz: lz[j], hx: 0.1, hy: 0.05, hz: 0.1, c: hoof });
      }
    }
    return parts;
  }

  function cowParts(mob) {
    var hide = [0.35, 0.23, 0.16];
    var patch = [0.93, 0.9, 0.84];
    var horn = [0.82, 0.8, 0.7];
    var hoof = [0.2, 0.15, 0.12];
    var black = [0.05, 0.05, 0.05];
    var parts = [
      { ox: 0, oy: 0.82, oz: 0, hx: 0.4, hy: 0.32, hz: 0.55, c: hide },       // 身体
      { ox: 0.2, oy: 0.95, oz: 0.1, hx: 0.21, hy: 0.24, hz: 0.35, c: patch }, // 白斑
      { ox: 0, oy: 1.02, oz: -0.64, hx: 0.25, hy: 0.24, hz: 0.22, c: hide },  // 头
      { ox: 0, oy: 0.92, oz: -0.88, hx: 0.18, hy: 0.14, hz: 0.08, c: patch }, // 口鼻
      { ox: -0.1, oy: 1.13, oz: -0.82, hx: 0.04, hy: 0.04, hz: 0.03, c: black },
      { ox: 0.1, oy: 1.13, oz: -0.82, hx: 0.04, hy: 0.04, hz: 0.03, c: black },
      { ox: -0.22, oy: 1.24, oz: -0.58, hx: 0.05, hy: 0.12, hz: 0.05, c: horn },
      { ox: 0.22, oy: 1.24, oz: -0.58, hx: 0.05, hy: 0.12, hz: 0.05, c: horn }
    ];
    var lx = [0.26, -0.26], lz = [0.3, -0.32];
    for (var i = 0; i < 2; i++) {
      for (var j = 0; j < 2; j++) {
        parts.push({ ox: lx[i], oy: 0.24, oz: lz[j], hx: 0.11, hy: 0.24, hz: 0.11, c: hide });
        parts.push({ ox: lx[i], oy: 0.05, oz: lz[j], hx: 0.11, hy: 0.05, hz: 0.11, c: hoof });
      }
    }
    return parts;
  }

  function spiderParts(mob) {
    var body = [0.16, 0.13, 0.13];
    var leg = [0.1, 0.08, 0.08];
    var red = [0.85, 0.1, 0.1];
    var parts = [
      { ox: 0, oy: 0.45, oz: 0.18, hx: 0.34, hy: 0.26, hz: 0.42, c: body },   // 腹部
      { ox: 0, oy: 0.48, oz: -0.42, hx: 0.24, hy: 0.22, hz: 0.24, c: body },  // 头
      { ox: -0.09, oy: 0.55, oz: -0.64, hx: 0.05, hy: 0.05, hz: 0.03, c: red },
      { ox: 0.09, oy: 0.55, oz: -0.64, hx: 0.05, hy: 0.05, hz: 0.03, c: red },
      { ox: -0.05, oy: 0.51, oz: -0.66, hx: 0.035, hy: 0.035, hz: 0.02, c: red },
      { ox: 0.05, oy: 0.51, oz: -0.66, hx: 0.035, hy: 0.035, hz: 0.02, c: red }
    ];
    for (var s = 0; s < 2; s++) {
      var sx = s === 0 ? -1 : 1;
      for (var i = 0; i < 4; i++) {
        var oz = -0.32 + i * 0.22;
        parts.push({ ox: sx * 0.48, oy: 0.32, oz: oz, hx: 0.22, hy: 0.035, hz: 0.035, c: leg });
        parts.push({ ox: sx * 0.68, oy: 0.14, oz: oz, hx: 0.035, hy: 0.18, hz: 0.035, c: leg });
      }
    }
    return parts;
  }

  function creeperParts(mob) {
    var green = [0.28, 0.62, 0.28];
    var dark = [0.18, 0.44, 0.2];
    var black = [0.03, 0.05, 0.03];
    var parts = [
      { ox: 0, oy: 0.72, oz: 0, hx: 0.26, hy: 0.45, hz: 0.18, c: green },     // 身体
      { ox: 0, oy: 1.34, oz: -0.02, hx: 0.23, hy: 0.22, hz: 0.23, c: green }, // 头
      { ox: -0.09, oy: 1.4, oz: -0.24, hx: 0.06, hy: 0.06, hz: 0.02, c: black },
      { ox: 0.09, oy: 1.4, oz: -0.24, hx: 0.06, hy: 0.06, hz: 0.02, c: black },
      { ox: 0, oy: 1.27, oz: -0.25, hx: 0.06, hy: 0.08, hz: 0.02, c: black },
      { ox: 0, oy: 1.18, oz: -0.25, hx: 0.13, hy: 0.03, hz: 0.02, c: black }
    ];
    var lx = [0.15, -0.15], lz = [0.22, -0.22];
    for (var i = 0; i < 2; i++) {
      for (var j = 0; j < 2; j++) {
        parts.push({ ox: lx[i], oy: 0.28, oz: lz[j], hx: 0.1, hy: 0.28, hz: 0.1, c: dark });
      }
    }
    return parts;
  }

  function slimeParts(mob) {
    var g = [0.35, 0.75, 0.3];
    var light = [0.55, 0.9, 0.45];
    var eye = [0.1, 0.25, 0.1];
    return [
      { ox: 0, oy: 0.5, oz: 0, hx: 0.5, hy: 0.5, hz: 0.5, c: g },
      { ox: 0, oy: 1.0, oz: 0, hx: 0.32, hy: 0.12, hz: 0.32, c: light },
      { ox: -0.16, oy: 0.7, oz: -0.5, hx: 0.08, hy: 0.1, hz: 0.05, c: eye },
      { ox: 0.16, oy: 0.7, oz: -0.5, hx: 0.08, hy: 0.1, hz: 0.05, c: eye },
      { ox: 0, oy: 1.12, oz: 0, hx: 0.18, hy: 0.06, hz: 0.18, c: light }
    ];
  }

  function batParts(mob) {
    var dark = [0.2, 0.18, 0.22];
    var wing = [0.3, 0.26, 0.32];
    return [
      { ox: 0, oy: 0.3, oz: 0, hx: 0.16, hy: 0.14, hz: 0.2, c: dark },
      { ox: -0.28, oy: 0.32, oz: 0, hx: 0.22, hy: 0.04, hz: 0.12, c: wing },
      { ox: 0.28, oy: 0.32, oz: 0, hx: 0.22, hy: 0.04, hz: 0.12, c: wing },
      { ox: -0.06, oy: 0.33, oz: -0.18, hx: 0.03, hy: 0.03, hz: 0.02, c: [0.8, 0.2, 0.2] },
      { ox: 0.06, oy: 0.33, oz: -0.18, hx: 0.03, hy: 0.03, hz: 0.02, c: [0.8, 0.2, 0.2] }
    ];
  }

  function traderParts(mob) {
    var robe = [0.2, 0.3, 0.62];
    var skin = [0.65, 0.55, 0.45];
    var dark = [0.12, 0.15, 0.3];
    return [
      { ox: 0, oy: 0.9, oz: 0, hx: 0.28, hy: 0.5, hz: 0.22, c: robe },
      { ox: 0, oy: 1.55, oz: 0, hx: 0.22, hy: 0.22, hz: 0.2, c: skin },
      { ox: 0, oy: 1.82, oz: 0, hx: 0.26, hy: 0.08, hz: 0.26, c: dark },
      { ox: 0, oy: 1.92, oz: 0, hx: 0.18, hy: 0.1, hz: 0.18, c: dark },
      { ox: -0.38, oy: 1.0, oz: 0, hx: 0.06, hy: 0.4, hz: 0.06, c: robe },
      { ox: 0.38, oy: 1.0, oz: 0, hx: 0.06, hy: 0.4, hz: 0.06, c: robe },
      { ox: -0.12, oy: 0.35, oz: 0, hx: 0.07, hy: 0.35, hz: 0.07, c: dark },
      { ox: 0.12, oy: 0.35, oz: 0, hx: 0.07, hy: 0.35, hz: 0.07, c: dark }
    ];
  }

  function vexParts(mob) {
    var blue = [0.42, 0.62, 0.95];
    var pale = [0.78, 0.86, 0.95];
    return [
      { ox: 0, oy: 0.45, oz: 0, hx: 0.18, hy: 0.22, hz: 0.18, c: blue },
      { ox: 0, oy: 0.72, oz: 0, hx: 0.14, hy: 0.14, hz: 0.14, c: pale },
      { ox: 0, oy: 0.9, oz: 0, hx: 0.12, hy: 0.04, hz: 0.12, c: [0.3, 0.4, 0.6] },
      { ox: -0.3, oy: 0.5, oz: 0, hx: 0.18, hy: 0.22, hz: 0.02, c: [0.7, 0.8, 1.0] },
      { ox: 0.3, oy: 0.5, oz: 0, hx: 0.18, hy: 0.22, hz: 0.02, c: [0.7, 0.8, 1.0] },
      { ox: -0.1, oy: 0.2, oz: 0, hx: 0.05, hy: 0.16, hz: 0.05, c: blue },
      { ox: 0.1, oy: 0.2, oz: 0, hx: 0.05, hy: 0.16, hz: 0.05, c: blue },
      { ox: 0, oy: 0.78, oz: -0.14, hx: 0.04, hy: 0.04, hz: 0.03, c: [0.9, 0.3, 0.3] }
    ];
  }

  function evokerParts(mob) {
    var robe = [0.32, 0.24, 0.36];
    var skin = [0.58, 0.55, 0.55];
    var dark = [0.18, 0.14, 0.22];
    return [
      { ox: 0, oy: 0.9, oz: 0, hx: 0.28, hy: 0.5, hz: 0.22, c: robe },
      { ox: 0, oy: 1.55, oz: 0, hx: 0.22, hy: 0.22, hz: 0.2, c: skin },
      { ox: 0, oy: 1.52, oz: -0.22, hx: 0.08, hy: 0.14, hz: 0.08, c: skin },
      { ox: 0, oy: 1.78, oz: 0, hx: 0.2, hy: 0.12, hz: 0.2, c: dark },
      { ox: -0.38, oy: 1.0, oz: 0, hx: 0.06, hy: 0.4, hz: 0.06, c: robe },
      { ox: 0.38, oy: 1.0, oz: 0, hx: 0.06, hy: 0.4, hz: 0.06, c: robe },
      { ox: 0.42, oy: 1.3, oz: -0.15, hx: 0.04, hy: 0.28, hz: 0.04, c: [0.7, 0.6, 0.3] },
      { ox: -0.12, oy: 0.35, oz: 0, hx: 0.07, hy: 0.35, hz: 0.07, c: dark },
      { ox: 0.12, oy: 0.35, oz: 0, hx: 0.07, hy: 0.35, hz: 0.07, c: dark }
    ];
  }

  function vindicatorParts(mob) {
    var robe = [0.28, 0.3, 0.36];
    var skin = [0.55, 0.62, 0.55];
    var dark = [0.16, 0.16, 0.2];
    return [
      { ox: 0, oy: 0.9, oz: 0, hx: 0.28, hy: 0.5, hz: 0.22, c: robe },
      { ox: 0, oy: 1.55, oz: 0, hx: 0.22, hy: 0.22, hz: 0.2, c: skin },
      { ox: 0, oy: 1.52, oz: -0.22, hx: 0.08, hy: 0.14, hz: 0.08, c: skin },
      { ox: 0, oy: 1.7, oz: 0, hx: 0.24, hy: 0.07, hz: 0.22, c: dark },
      { ox: -0.38, oy: 1.0, oz: 0, hx: 0.06, hy: 0.4, hz: 0.06, c: robe },
      { ox: 0.38, oy: 1.0, oz: 0, hx: 0.06, hy: 0.4, hz: 0.06, c: robe },
      { ox: 0.46, oy: 1.15, oz: -0.2, hx: 0.06, hy: 0.06, hz: 0.36, c: [0.55, 0.55, 0.6] },
      { ox: -0.12, oy: 0.35, oz: 0, hx: 0.07, hy: 0.35, hz: 0.07, c: dark },
      { ox: 0.12, oy: 0.35, oz: 0, hx: 0.07, hy: 0.35, hz: 0.07, c: dark }
    ];
  }

  function pillagerParts(mob) {
    var robe = [0.35, 0.36, 0.4];
    var skin = [0.55, 0.62, 0.55];
    var dark = [0.2, 0.2, 0.24];
    return [
      { ox: 0, oy: 0.9, oz: 0, hx: 0.28, hy: 0.5, hz: 0.22, c: robe },
      { ox: 0, oy: 1.55, oz: 0, hx: 0.22, hy: 0.22, hz: 0.2, c: skin },
      { ox: 0, oy: 1.52, oz: -0.22, hx: 0.08, hy: 0.14, hz: 0.08, c: skin },
      { ox: -0.06, oy: 1.62, oz: -0.2, hx: 0.03, hy: 0.03, hz: 0.02, c: dark },
      { ox: -0.38, oy: 1.0, oz: 0, hx: 0.06, hy: 0.4, hz: 0.06, c: robe },
      { ox: 0.38, oy: 1.0, oz: 0, hx: 0.06, hy: 0.4, hz: 0.06, c: robe },
      { ox: 0.48, oy: 1.05, oz: -0.15, hx: 0.05, hy: 0.08, hz: 0.4, c: [0.55, 0.42, 0.25] },
      { ox: -0.12, oy: 0.35, oz: 0, hx: 0.07, hy: 0.35, hz: 0.07, c: dark },
      { ox: 0.12, oy: 0.35, oz: 0, hx: 0.07, hy: 0.35, hz: 0.07, c: dark }
    ];
  }

  function squidParts(mob) {
    var body = [0.35, 0.45, 0.6];
    var light = [0.55, 0.65, 0.8];
    var out = [
      { ox: 0, oy: 0.55, oz: 0, hx: 0.28, hy: 0.35, hz: 0.28, c: body },
      { ox: 0, oy: 0.86, oz: 0, hx: 0.2, hy: 0.12, hz: 0.2, c: light }
    ];
    for (var t = 0; t < 8; t++) {
      var a = (t / 8) * Math.PI * 2;
      out.push({ ox: Math.cos(a) * 0.14, oy: 0.2, oz: Math.sin(a) * 0.14, hx: 0.05, hy: 0.28, hz: 0.05, c: body });
    }
    return out;
  }

  function witherSkeletonParts(mob) {
    var black = [0.12, 0.12, 0.14];
    var dark = [0.22, 0.22, 0.26];
    var sword = [0.55, 0.55, 0.6];
    return [
      { ox: 0, oy: 1.1, oz: 0, hx: 0.16, hy: 0.4, hz: 0.12, c: black },
      { ox: 0, oy: 1.65, oz: 0, hx: 0.2, hy: 0.2, hz: 0.2, c: dark },
      { ox: -0.06, oy: 1.7, oz: -0.2, hx: 0.04, hy: 0.04, hz: 0.02, c: [0.7, 0.1, 0.1] },
      { ox: 0.06, oy: 1.7, oz: -0.2, hx: 0.04, hy: 0.04, hz: 0.02, c: [0.7, 0.1, 0.1] },
      { ox: -0.28, oy: 1.0, oz: 0, hx: 0.05, hy: 0.4, hz: 0.05, c: black },
      { ox: 0.28, oy: 1.0, oz: 0, hx: 0.05, hy: 0.4, hz: 0.05, c: black },
      { ox: -0.12, oy: 0.35, oz: 0, hx: 0.07, hy: 0.35, hz: 0.07, c: black },
      { ox: 0.12, oy: 0.35, oz: 0, hx: 0.07, hy: 0.35, hz: 0.07, c: black },
      { ox: 0.38, oy: 0.9, oz: -0.15, hx: 0.04, hy: 0.5, hz: 0.04, c: sword }
    ];
  }

  function catParts(mob) {
    var fur = [0.9, 0.78, 0.58];
    var white = [0.96, 0.94, 0.9];
    var dark = [0.3, 0.22, 0.16];
    return [
      { ox: 0, oy: 0.4, oz: 0, hx: 0.15, hy: 0.15, hz: 0.3, c: fur },
      { ox: 0, oy: 0.55, oz: -0.32, hx: 0.14, hy: 0.14, hz: 0.14, c: fur },
      { ox: -0.05, oy: 0.6, oz: -0.44, hx: 0.03, hy: 0.04, hz: 0.02, c: dark },
      { ox: 0.05, oy: 0.6, oz: -0.44, hx: 0.03, hy: 0.04, hz: 0.02, c: dark },
      { ox: 0, oy: 0.45, oz: 0.02, hx: 0.16, hy: 0.1, hz: 0.2, c: white },
      { ox: -0.08, oy: 0.68, oz: -0.4, hx: 0.05, hy: 0.08, hz: 0.04, c: fur },
      { ox: 0.08, oy: 0.68, oz: -0.4, hx: 0.05, hy: 0.08, hz: 0.04, c: fur },
      { ox: 0, oy: 0.54, oz: -0.47, hx: 0.06, hy: 0.05, hz: 0.02, c: white },
      { ox: 0, oy: 0.35, oz: 0.35, hx: 0.04, hy: 0.04, hz: 0.22, c: fur },
      { ox: -0.1, oy: 0.18, oz: -0.16, hx: 0.05, hy: 0.18, hz: 0.05, c: fur },
      { ox: 0.1, oy: 0.18, oz: -0.16, hx: 0.05, hy: 0.18, hz: 0.05, c: fur },
      { ox: -0.1, oy: 0.18, oz: 0.16, hx: 0.05, hy: 0.18, hz: 0.05, c: fur },
      { ox: 0.1, oy: 0.18, oz: 0.16, hx: 0.05, hy: 0.18, hz: 0.05, c: fur }
    ];
  }

  function horseParts(mob) {
    var coat = [0.48, 0.3, 0.18];
    var mane = [0.25, 0.15, 0.1];
    var hoof = [0.3, 0.3, 0.32];
    var out = [
      { ox: 0, oy: 0.95, oz: 0, hx: 0.3, hy: 0.3, hz: 0.7, c: coat },
      { ox: 0, oy: 1.45, oz: -0.6, hx: 0.2, hy: 0.28, hz: 0.25, c: coat },
      { ox: 0, oy: 1.62, oz: -0.82, hx: 0.16, hy: 0.16, hz: 0.18, c: coat },
      { ox: 0, oy: 1.3, oz: -0.45, hx: 0.08, hy: 0.3, hz: 0.2, c: mane },
      { ox: 0, oy: 1.25, oz: 0.7, hx: 0.05, hy: 0.35, hz: 0.05, c: mane },
      { ox: -0.2, oy: 0.45, oz: -0.45, hx: 0.08, hy: 0.45, hz: 0.08, c: coat },
      { ox: 0.2, oy: 0.45, oz: -0.45, hx: 0.08, hy: 0.45, hz: 0.08, c: coat },
      { ox: -0.2, oy: 0.45, oz: 0.45, hx: 0.08, hy: 0.45, hz: 0.08, c: coat },
      { ox: 0.2, oy: 0.45, oz: 0.45, hx: 0.08, hy: 0.45, hz: 0.08, c: coat },
      { ox: -0.2, oy: 0.06, oz: 0.45, hx: 0.09, hy: 0.08, hz: 0.09, c: hoof },
      { ox: 0.2, oy: 0.06, oz: 0.45, hx: 0.09, hy: 0.08, hz: 0.09, c: hoof }
    ];
    if (mob && mob.saddled) out.push({ ox: 0, oy: 1.28, oz: -0.1, hx: 0.33, hy: 0.08, hz: 0.28, c: [0.2, 0.1, 0.05] });
    return out;
  }

  function golemParts(mob) {
    var iron = [0.78, 0.79, 0.82];
    var dark = [0.55, 0.56, 0.6];
    var vine = [0.35, 0.45, 0.28];
    return [
      { ox: 0, oy: 1.55, oz: 0, hx: 0.42, hy: 0.6, hz: 0.32, c: iron },
      { ox: 0, oy: 2.35, oz: 0, hx: 0.32, hy: 0.34, hz: 0.3, c: iron },
      { ox: 0, oy: 2.5, oz: -0.32, hx: 0.22, hy: 0.1, hz: 0.04, c: dark },
      { ox: -0.55, oy: 1.45, oz: 0, hx: 0.14, hy: 0.75, hz: 0.14, c: dark },
      { ox: 0.55, oy: 1.45, oz: 0, hx: 0.14, hy: 0.75, hz: 0.14, c: dark },
      { ox: -0.2, oy: 0.55, oz: 0, hx: 0.16, hy: 0.55, hz: 0.16, c: iron },
      { ox: 0.2, oy: 0.55, oz: 0, hx: 0.16, hy: 0.55, hz: 0.16, c: iron },
      { ox: -0.25, oy: 1.7, oz: -0.2, hx: 0.06, hy: 0.15, hz: 0.04, c: vine },
      { ox: 0.3, oy: 1.3, oz: -0.2, hx: 0.06, hy: 0.18, hz: 0.04, c: vine }
    ];
  }

  function ghastParts(mob) {
    var white = [0.88, 0.88, 0.9];
    var gray = [0.7, 0.7, 0.74];
    var face = [0.25, 0.25, 0.28];
    var out = [
      { ox: 0, oy: 2.2, oz: 0, hx: 1.1, hy: 1.1, hz: 1.1, c: white },
      { ox: -0.35, oy: 2.5, oz: -1.1, hx: 0.18, hy: 0.22, hz: 0.05, c: face },
      { ox: 0.35, oy: 2.5, oz: -1.1, hx: 0.18, hy: 0.22, hz: 0.05, c: face },
      { ox: 0, oy: 2.0, oz: -1.1, hx: 0.25, hy: 0.18, hz: 0.05, c: face },
      { ox: 0, oy: 0.35, oz: 0, hx: 0.25, hy: 0.6, hz: 0.25, c: gray }
    ];
    for (var t = 0; t < 8; t++) {
      var a = (t / 8) * Math.PI * 2;
      out.push({ ox: Math.cos(a) * 0.7, oy: 0.5, oz: Math.sin(a) * 0.7, hx: 0.16, hy: 0.7, hz: 0.16, c: white });
    }
    return out;
  }

  function witchParts(mob) {
    var robe = [0.25, 0.12, 0.3];
    var skin = [0.45, 0.65, 0.35];
    var hat = [0.15, 0.08, 0.2];
    return [
      { ox: 0, oy: 0.85, oz: 0, hx: 0.3, hy: 0.55, hz: 0.24, c: robe },
      { ox: 0, oy: 1.55, oz: 0, hx: 0.22, hy: 0.22, hz: 0.2, c: skin },
      { ox: 0, oy: 1.82, oz: 0, hx: 0.3, hy: 0.1, hz: 0.3, c: hat },
      { ox: 0, oy: 1.98, oz: 0, hx: 0.18, hy: 0.12, hz: 0.18, c: hat },
      { ox: 0, oy: 1.55, oz: -0.2, hx: 0.16, hy: 0.06, hz: 0.02, c: [0.9, 0.9, 0.3] },
      { ox: -0.42, oy: 1.0, oz: 0, hx: 0.08, hy: 0.4, hz: 0.08, c: robe },
      { ox: 0.42, oy: 1.0, oz: 0, hx: 0.08, hy: 0.4, hz: 0.08, c: robe },
      { ox: 0, oy: 0.25, oz: 0, hx: 0.3, hy: 0.25, hz: 0.24, c: robe }
    ];
  }

  function shulkerParts(mob) {
    var shell = [0.55, 0.3, 0.62];
    var dark = [0.32, 0.16, 0.4];
    var face = [0.85, 0.65, 0.95];
    return [
      { ox: 0, oy: 0.45, oz: 0, hx: 0.38, hy: 0.35, hz: 0.38, c: shell },
      { ox: 0, oy: 0.82, oz: 0, hx: 0.3, hy: 0.1, hz: 0.3, c: dark },
      { ox: 0, oy: 0.5, oz: -0.38, hx: 0.16, hy: 0.12, hz: 0.02, c: face },
      { ox: 0, oy: 0.3, oz: 0, hx: 0.4, hy: 0.08, hz: 0.4, c: dark }
    ];
  }

  function wolfParts(mob) {
    var fur = [0.72, 0.72, 0.74];
    var dark = [0.5, 0.5, 0.54];
    var collar = mob && mob.tamed ? [0.9, 0.15, 0.15] : [0.6, 0.2, 0.2];
    return [
      { ox: 0, oy: 0.52, oz: 0, hx: 0.18, hy: 0.2, hz: 0.36, c: fur },
      { ox: 0, oy: 0.66, oz: -0.4, hx: 0.16, hy: 0.16, hz: 0.16, c: fur },
      { ox: 0, oy: 0.66, oz: -0.56, hx: 0.08, hy: 0.08, hz: 0.1, c: dark },
      { ox: -0.08, oy: 0.7, oz: -0.5, hx: 0.04, hy: 0.04, hz: 0.02, c: [0.1, 0.1, 0.1] },
      { ox: 0.08, oy: 0.7, oz: -0.5, hx: 0.04, hy: 0.04, hz: 0.02, c: [0.1, 0.1, 0.1] },
      { ox: 0, oy: 0.68, oz: -0.28, hx: 0.19, hy: 0.06, hz: 0.06, c: collar },
      { ox: -0.12, oy: 0.24, oz: -0.22, hx: 0.06, hy: 0.24, hz: 0.06, c: fur },
      { ox: 0.12, oy: 0.24, oz: -0.22, hx: 0.06, hy: 0.24, hz: 0.06, c: fur },
      { ox: -0.12, oy: 0.24, oz: 0.24, hx: 0.06, hy: 0.24, hz: 0.06, c: fur },
      { ox: 0.12, oy: 0.24, oz: 0.24, hx: 0.06, hy: 0.24, hz: 0.06, c: fur },
      { ox: 0, oy: 0.55, oz: 0.42, hx: 0.06, hy: 0.06, hz: 0.16, c: dark }
    ];
  }

  function endermanParts(mob) {
    var black = [0.06, 0.06, 0.09];
    var dark = [0.1, 0.1, 0.14];
    var purple = [0.75, 0.35, 1.0];
    return [
      { ox: 0, oy: 1.55, oz: 0, hx: 0.18, hy: 0.42, hz: 0.12, c: black },
      { ox: 0, oy: 2.15, oz: -0.02, hx: 0.24, hy: 0.26, hz: 0.24, c: black },
      { ox: -0.09, oy: 2.2, oz: -0.24, hx: 0.06, hy: 0.05, hz: 0.02, c: purple },
      { ox: 0.09, oy: 2.2, oz: -0.24, hx: 0.06, hy: 0.05, hz: 0.02, c: purple },
      { ox: -0.42, oy: 1.62, oz: 0, hx: 0.06, hy: 0.55, hz: 0.06, c: dark },
      { ox: 0.42, oy: 1.62, oz: 0, hx: 0.06, hy: 0.55, hz: 0.06, c: dark },
      { ox: -0.1, oy: 0.55, oz: 0, hx: 0.07, hy: 0.55, hz: 0.07, c: black },
      { ox: 0.1, oy: 0.55, oz: 0, hx: 0.07, hy: 0.55, hz: 0.07, c: black }
    ];
  }

  function blazeParts(mob) {
    var core = [255 / 255, 214 / 255, 60 / 255];
    var rod = [240 / 255, 160 / 255, 30 / 255];
    var hot = [255 / 255, 240 / 255, 150 / 255];
    return [
      { ox: 0, oy: 1.25, oz: 0, hx: 0.18, hy: 0.2, hz: 0.18, c: hot },
      { ox: -0.2, oy: 1.25, oz: 0, hx: 0.08, hy: 0.12, hz: 0.08, c: core },
      { ox: 0.2, oy: 1.25, oz: 0, hx: 0.08, hy: 0.12, hz: 0.08, c: core },
      { ox: 0, oy: 1.05, oz: -0.2, hx: 0.08, hy: 0.12, hz: 0.08, c: core },
      { ox: 0, oy: 1.05, oz: 0.2, hx: 0.08, hy: 0.12, hz: 0.08, c: core },
      { ox: -0.24, oy: 0.9, oz: 0.1, hx: 0.06, hy: 0.32, hz: 0.06, c: rod },
      { ox: 0.24, oy: 0.9, oz: -0.1, hx: 0.06, hy: 0.32, hz: 0.06, c: rod },
      { ox: 0, oy: 0.7, oz: 0, hx: 0.12, hy: 0.12, hz: 0.12, c: rod }
    ];
  }

  function pigmanParts(mob) {
    var skin = [0.88, 0.52, 0.52];
    var snout = [0.95, 0.62, 0.62];
    var cloth = [0.36, 0.28, 0.24];
    var gold = [0.85, 0.68, 0.24];
    return [
      { ox: 0, oy: 1.12, oz: 0, hx: 0.3, hy: 0.36, hz: 0.16, c: cloth },
      { ox: 0, oy: 1.68, oz: -0.02, hx: 0.26, hy: 0.26, hz: 0.26, c: skin },
      { ox: 0, oy: 1.64, oz: -0.28, hx: 0.1, hy: 0.08, hz: 0.06, c: snout },
      { ox: -0.1, oy: 1.72, oz: -0.26, hx: 0.04, hy: 0.04, hz: 0.02, c: [0.08, 0.08, 0.08] },
      { ox: 0.1, oy: 1.72, oz: -0.26, hx: 0.04, hy: 0.04, hz: 0.02, c: [0.08, 0.08, 0.08] },
      { ox: 0, oy: 1.18, oz: -0.16, hx: 0.26, hy: 0.06, hz: 0.04, c: gold },
      { ox: -0.34, oy: 1.2, oz: 0, hx: 0.07, hy: 0.28, hz: 0.07, c: skin },
      { ox: 0.34, oy: 1.2, oz: 0, hx: 0.07, hy: 0.28, hz: 0.07, c: skin },
      { ox: -0.14, oy: 0.4, oz: 0, hx: 0.09, hy: 0.4, hz: 0.09, c: cloth },
      { ox: 0.14, oy: 0.4, oz: 0, hx: 0.09, hy: 0.4, hz: 0.09, c: cloth }
    ];
  }

  function chickenParts(mob) {
    var white = [0.94, 0.94, 0.9];
    var red = [0.82, 0.18, 0.12];
    var yellow = [0.92, 0.72, 0.2];
    var orange = [0.8, 0.48, 0.16];
    var parts = [
      { ox: 0, oy: 0.42, oz: 0, hx: 0.18, hy: 0.2, hz: 0.24, c: white },
      { ox: 0, oy: 0.62, oz: -0.24, hx: 0.13, hy: 0.14, hz: 0.13, c: white },
      { ox: 0, oy: 0.64, oz: -0.38, hx: 0.04, hy: 0.03, hz: 0.06, c: yellow },
      { ox: 0, oy: 0.74, oz: -0.24, hx: 0.05, hy: 0.05, hz: 0.05, c: red },
      { ox: 0, oy: 0.56, oz: -0.36, hx: 0.03, hy: 0.04, hz: 0.02, c: red },
      { ox: -0.08, oy: 0.2, oz: 0.03, hx: 0.03, hy: 0.2, hz: 0.03, c: orange },
      { ox: 0.08, oy: 0.2, oz: 0.03, hx: 0.03, hy: 0.2, hz: 0.03, c: orange },
      { ox: -0.16, oy: 0.42, oz: 0, hx: 0.03, hy: 0.12, hz: 0.16, c: white },
      { ox: 0.16, oy: 0.42, oz: 0, hx: 0.03, hy: 0.12, hz: 0.16, c: white }
    ];
    return parts;
  }

  function skeletonParts(mob) {
    var bone = [0.82, 0.82, 0.78];
    var boneDark = [0.55, 0.55, 0.52];
    var black = [0.05, 0.05, 0.05];
    var bow = [0.3, 0.22, 0.12];
    var parts = [
      { ox: 0, oy: 1.12, oz: 0, hx: 0.22, hy: 0.34, hz: 0.12, c: bone },
      { ox: 0, oy: 1.66, oz: -0.02, hx: 0.22, hy: 0.22, hz: 0.22, c: bone },
      { ox: -0.09, oy: 1.7, oz: -0.23, hx: 0.06, hy: 0.05, hz: 0.02, c: black },
      { ox: 0.09, oy: 1.7, oz: -0.23, hx: 0.06, hy: 0.05, hz: 0.02, c: black },
      { ox: 0, oy: 1.22, oz: -0.1, hx: 0.18, hy: 0.22, hz: 0.04, c: boneDark },
      { ox: -0.32, oy: 1.22, oz: -0.2, hx: 0.06, hy: 0.28, hz: 0.06, c: bone },
      { ox: 0.32, oy: 1.22, oz: -0.2, hx: 0.06, hy: 0.28, hz: 0.06, c: bone },
      { ox: 0.38, oy: 1.26, oz: -0.34, hx: 0.05, hy: 0.05, hz: 0.28, c: bow },
      { ox: -0.13, oy: 0.38, oz: 0, hx: 0.08, hy: 0.38, hz: 0.08, c: bone },
      { ox: 0.13, oy: 0.38, oz: 0, hx: 0.08, hy: 0.38, hz: 0.08, c: bone }
    ];
    return parts;
  }

  function villagerParts(mob) {
    var prof = (mob && mob.profession) || 'farmer';
    var robe = prof === 'librarian' ? [0.3, 0.34, 0.52] : (prof === 'blacksmith' ? [0.35, 0.28, 0.24] : [0.46, 0.38, 0.22]);
    var robeDark = [0.34, 0.24, 0.16];
    var skin = [0.82, 0.65, 0.5];
    var nose = [0.78, 0.6, 0.46];
    var black = [0.06, 0.06, 0.06];
    var parts = [
      { ox: 0, oy: 1.05, oz: 0, hx: 0.24, hy: 0.38, hz: 0.16, c: robe },      // 长袍
      { ox: 0, oy: 1.62, oz: -0.02, hx: 0.22, hy: 0.22, hz: 0.22, c: skin },  // 头
      { ox: 0, oy: 1.58, oz: -0.24, hx: 0.055, hy: 0.1, hz: 0.05, c: nose },  // 大鼻子
      { ox: -0.09, oy: 1.68, oz: -0.22, hx: 0.035, hy: 0.04, hz: 0.02, c: black },
      { ox: 0.09, oy: 1.68, oz: -0.22, hx: 0.035, hy: 0.04, hz: 0.02, c: black },
      { ox: 0, oy: 1.72, oz: -0.23, hx: 0.2, hy: 0.05, hz: 0.02, c: [0.5, 0.42, 0.32] }, // 眉毛
      { ox: -0.3, oy: 1.2, oz: -0.12, hx: 0.08, hy: 0.26, hz: 0.08, c: robe }, // 手臂
      { ox: 0.3, oy: 1.2, oz: -0.12, hx: 0.08, hy: 0.26, hz: 0.08, c: robe },
      { ox: -0.13, oy: 0.38, oz: 0, hx: 0.1, hy: 0.38, hz: 0.1, c: robeDark }, // 腿
      { ox: 0.13, oy: 0.38, oz: 0, hx: 0.1, hy: 0.38, hz: 0.1, c: robeDark }
    ];
    return parts;
  }

  var PART_BUILDERS = {
    pig: pigParts,
    zombie: zombieParts,
    sheep: sheepParts,
    cow: cowParts,
    spider: spiderParts,
    creeper: creeperParts,
    skeleton: skeletonParts,
    pigman: pigmanParts,
    blaze: blazeParts,
    enderman: endermanParts,
    wolf: wolfParts,
    shulker: shulkerParts,
    slime: slimeParts,
    witch: witchParts,
    ghast: ghastParts,
    golem: golemParts,
    horse: horseParts,
    cat: catParts,
    witherSkeleton: witherSkeletonParts,
    bat: batParts,
    squid: squidParts,
    pillager: pillagerParts,
    vindicator: vindicatorParts,
    evoker: evokerParts,
    vex: vexParts,
    trader: traderParts,

    chicken: chickenParts,
    villager: villagerParts
  };

  function mobParts(m) {
    var fn = PART_BUILDERS[m.kind] || pigParts;
    return fn(m);
  }

  // ---------------- 物理工具 ----------------
  function solidAt(world, x, y, z) {
    return B.isSolid(world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)));
  }

  function collides(world, m, x, y, z) {
    var hw = m.width / 2;
    var x0 = Math.floor(x - hw), x1 = Math.floor(x + hw);
    var y0 = Math.floor(y), y1 = Math.floor(y + m.height);
    var z0 = Math.floor(z - hw), z1 = Math.floor(z + hw);
    for (var bx = x0; bx <= x1; bx++) {
      for (var by = y0; by <= y1; by++) {
        for (var bz = z0; bz <= z1; bz++) {
          if (B.isSolid(world.getBlock(bx, by, bz))) return true;
        }
      }
    }
    return false;
  }

  function moveAxis(world, m, axis, amount) {
    if (amount === 0) return false;
    var steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.2));
    var step = amount / steps;
    for (var i = 0; i < steps; i++) {
      m.pos[axis] += step;
      if (collides(world, m, m.pos.x, m.pos.y, m.pos.z)) {
        m.pos[axis] -= step;
        if (axis === 'y') {
          if (step < 0) m.onGround = true;
          m.vel.y = 0;
        } else {
          m.vel[axis] = 0;
        }
        return true;
      }
    }
    return false;
  }

  // ---------------- Mob ----------------
  function Mob(kind, x, y, z) {
    var def = TYPES[kind];
    this.kind = kind;
    this.pos = { x: x, y: y, z: z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.width = def.width;
    this.height = def.height;
    this.maxHealth = def.maxHealth;
    this.health = def.maxHealth;
    this.yaw = Math.random() * Math.PI * 2;
    this.onGround = false;
    this.age = 0;
    this.hurtTime = 0;
    this.attackCd = 0;
    this.aiTimer = 0;
    this.aiMode = 'idle';
    this.wanderYaw = this.yaw;
    this.fleeTimer = 0;
    this.burnTimer = 0;
    this.fuse = 0;       // 苦力怕引信
    this.baby = false;
    this.scale = 1;
    this.growTimer = 0;
    this.loveTimer = 0;
    this.breedCd = 0;
    this.angryTimer = 0;
    this.tamed = false;
    this.fireTicks = 0;
    this.fireTickTimer = 0;
    this.saddled = false;
    this.captain = false;
    this.sitting = false;
    this.ridden = false;
    this.jumpCd = 1 + Math.random();
    this.teleportCd = 3 + Math.random() * 3;
    this.dead = false;
    this.id = 0;
  }
  VC.Mob = Mob;

  Mob.prototype.distanceTo = function (p) {
    var dx = this.pos.x - p.pos.x;
    var dy = this.pos.y - p.pos.y;
    var dz = this.pos.z - p.pos.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  };

  // ---------------- 管理器 ----------------
  function MobManager(world) {
    this.world = world;
    this.mobs = [];
    this.spawnTimer = 2.0;
    this.initialized = false;
    this.nextId = 1;
    this.caps = { pig: 8, zombie: 7, sheep: 6, cow: 6, spider: 5, creeper: 4, skeleton: 4, chicken: 8, pigman: 6, blaze: 2, enderman: 2, wolf: 4, shulker: 2, slime: 3, witch: 2, ghast: 1, golem: 1, horse: 2, cat: 2, witherSkeleton: 3, bat: 3, squid: 2, pillager: 2, trader: 1, vindicator: 2, evoker: 1, vex: 4 };
    this.totalCap = 20;
  }
  VC.MobManager = MobManager;

  MobManager.prototype.clear = function () {
    this.mobs = [];
    this.initialized = false;
    this.spawnTimer = 2.0;
  };

  MobManager.prototype.count = function (kind) {
    var n = 0;
    for (var i = 0; i < this.mobs.length; i++) {
      if (!this.mobs[i].dead && (!kind || this.mobs[i].kind === kind)) n++;
    }
    return n;
  };

  MobManager.prototype.spawn = function (kind, x, y, z, baby) {
    if (!TYPES[kind]) return null;
    var m = new Mob(kind, x, y, z);
    m.id = this.nextId++;
    if (kind === 'villager') {
      m.profession = ['farmer', 'librarian', 'blacksmith'][m.id % 3];
      m.level = 1;
      m.tradeCount = 0;
    }
    if (kind === 'trader') {
      m.profession = 'trader';
      m.level = 2;
      m.tradeCount = 0;
    }
    if (baby && (kind === 'pig' || kind === 'sheep' || kind === 'cow' || kind === 'villager' || kind === 'chicken')) {
      m.baby = true;
      m.scale = 0.5;
      m.width *= 0.5;
      m.height *= 0.5;
      m.maxHealth = Math.max(2, Math.ceil(m.maxHealth * 0.5));
      m.health = m.maxHealth;
      m.growTimer = 90;
    }
    this.mobs.push(m);
    return m;
  };

  // 喂食繁殖: 返回 { ok, baby }
  MobManager.prototype.feed = function (m) {
    if (!m || m.dead || m.baby) return { ok: false };
    if (m.kind !== 'pig' && m.kind !== 'sheep' && m.kind !== 'cow' && m.kind !== 'villager' && m.kind !== 'chicken') return { ok: false };
    if (m.breedCd > 0) return { ok: false };
    m.loveTimer = 30;
    m.breedCd = 60;
    var partner = null;
    for (var i = 0; i < this.mobs.length; i++) {
      var o = this.mobs[i];
      if (o === m || o.dead || o.baby || o.kind !== m.kind || o.loveTimer <= 0) continue;
      var dx = o.pos.x - m.pos.x, dz = o.pos.z - m.pos.z;
      if (dx * dx + dz * dz <= 16) { partner = o; break; }
    }
    if (!partner) return { ok: true, baby: null };
    var bx = (m.pos.x + partner.pos.x) / 2;
    var bz = (m.pos.z + partner.pos.z) / 2;
    var by = Math.max(m.pos.y, partner.pos.y);
    var baby = this.spawn(m.kind, bx, by, bz, true);
    m.loveTimer = 0; m.breedCd = 60;
    partner.loveTimer = 0; partner.breedCd = 60;
    return { ok: true, baby: baby };
  };

  MobManager.prototype.ageMobs = function (seconds) {
    var n = seconds || 1;
    for (var i = 0; i < this.mobs.length; i++) {
      var m = this.mobs[i];
      if (m.dead || !m.baby) continue;
      m.growTimer -= n;
      if (m.growTimer <= 0) this.growUp(m);
    }
  };

  MobManager.prototype.growUp = function (m) {
    if (!m || !m.baby) return;
    var def = TYPES[m.kind] || TYPES.pig;
    m.baby = false;
    m.scale = 1;
    m.width = def.width;
    m.height = def.height;
    m.maxHealth = def.maxHealth;
    m.health = def.maxHealth;
    m.growTimer = 0;
  };

  MobManager.prototype.findSpawnY = function (x, z, kind, ctx) {
    var cx = Math.floor(x / 16), cz = Math.floor(z / 16);
    var ch = this.world.getChunk(cx, cz);
    if (!ch || !ch.generated) return null;
    var bx = Math.floor(x), bz = Math.floor(z);
    if (this.world.dimension === 'end') {
      for (var ey = 64; ey > 8; ey--) {
        var eid = this.world.getBlock(bx, ey, bz);
        if (eid === B.ID.END_STONE) {
          if (this.world.getBlock(bx, ey + 1, bz) !== 0) return null;
          if (this.world.getBlock(bx, ey + 2, bz) !== 0) return null;
          if (ctx && ctx.player) {
            var edx = bx - ctx.player.pos.x, edz = bz - ctx.player.pos.z;
            if (edx * edx + edz * edz < 8 * 8) return null;
          }
          return ey;
        }
      }
      return null;
    }
    if (this.world.dimension === 'nether') {
      for (var ny = 52; ny > 4; ny--) {
        var nid = this.world.getBlock(bx, ny, bz);
        if (nid === B.ID.NETHERRACK || nid === B.ID.SOUL_SAND) {
          if (this.world.getBlock(bx, ny + 1, bz) !== 0) return null;
          if (this.world.getBlock(bx, ny + 2, bz) !== 0) return null;
          if (ctx && ctx.player) {
            var ndx = bx - ctx.player.pos.x, ndz = bz - ctx.player.pos.z;
            if (ndx * ndx + ndz * ndz < 8 * 8) return null;
          }
          return ny;
        }
      }
      return null;
    }
    for (var y = VC.CH - 1; y > 0; y--) {
      var id = this.world.getBlock(bx, y, bz);
      if (!id) continue;
      if (y < VC.SEA + 1) return null; // 不在水下生成
      var ok;
      var passive = (kind === 'pig' || kind === 'sheep' || kind === 'cow');
      if (passive) ok = (id === B.ID.GRASS || id === B.ID.SNOWGRASS);
      else ok = (id === B.ID.GRASS || id === B.ID.SNOWGRASS || id === B.ID.SAND || id === B.ID.STONE);
      if (!ok) return null;
      if (this.world.getBlock(bx, y + 1, bz) !== 0) return null;
      if (this.world.getBlock(bx, y + 2, bz) !== 0) return null;
      if (ctx && ctx.player) {
        var dx = bx - ctx.player.pos.x, dz = bz - ctx.player.pos.z;
        if (dx * dx + dz * dz < 8 * 8) return null;
      }
      return y;
    }
    return null;
  };

  MobManager.prototype.trySpawn = function (kind, ctx, near) {
    if (!ctx || !ctx.player) return null;
    var p = ctx.player;
    for (var attempt = 0; attempt < 10; attempt++) {
      var a = Math.random() * Math.PI * 2;
      var d = near ? (10 + Math.random() * 12) : (18 + Math.random() * 26);
      var x = p.pos.x + Math.cos(a) * d;
      var z = p.pos.z + Math.sin(a) * d;
      var y = this.findSpawnY(x, z, kind, ctx);
      if (y == null) continue;
      return this.spawn(kind, x + 0.5, y + (kind === 'ghast' ? 12 : 1.001), z + 0.5);
    }
    return null;
  };

  MobManager.prototype.spawnInitial = function (ctx) {
    if (this.initialized) return;
    this.initialized = true;
    for (var i = 0; i < 4; i++) this.trySpawn('pig', ctx, true);
    for (var j = 0; j < 2; j++) this.trySpawn('sheep', ctx, true);
    for (var k = 0; k < 2; k++) this.trySpawn('cow', ctx, true);
    for (var ch = 0; ch < 2; ch++) this.trySpawn('chicken', ctx, true);
    for (var wf = 0; wf < 2; wf++) this.trySpawn('wolf', ctx, true);
  };

  // ---------------- AI ----------------
  function pickWander(m) {
    var r = Math.random();
    if (r < 0.45) {
      m.aiMode = 'idle';
      m.aiTimer = 2 + Math.random() * 4;
    } else {
      m.aiMode = 'walk';
      m.aiTimer = 1.5 + Math.random() * 3.5;
      m.wanderYaw = Math.random() * Math.PI * 2;
    }
  }

  MobManager.prototype.ai = function (m, dt, ctx, events) {
    var p = ctx.player;
    var dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z;
    var dist = Math.hypot(dx, dz);

    if (m.aiTimer <= 0) pickWander(m);
    m.aiTimer -= dt;
    if (m.fleeTimer > 0) m.fleeTimer = Math.max(0, m.fleeTimer - dt);
    if (m.attackCd > 0) m.attackCd = Math.max(0, m.attackCd - dt);

    var moveX = 0, moveZ = 0, speed = 0;

    if (m.kind === 'pig' || m.kind === 'sheep' || m.kind === 'cow' || m.kind === 'villager' || m.kind === 'chicken' || m.kind === 'horse' || m.kind === 'trader') {
      var def = TYPES[m.kind];
      if (m.fleeTimer > 0 && !p.dead) {
        var fl = Math.hypot(dx, dz) || 1;
        moveX = -dx / fl;
        moveZ = -dz / fl;
        speed = def.fleeSpeed;
      } else if (m.aiMode === 'walk') {
        moveX = Math.sin(m.wanderYaw);
        moveZ = -Math.cos(m.wanderYaw);
        speed = def.speed;
      }
      if (Math.random() < dt * 0.04 && dist < 24) events.push({ type: m.kind + 'Ambient', mob: m });
      if (m.kind === 'chicken' && !m.baby && dist < 18 && Math.random() < dt / 36) {
        events.push({ type: 'chickenEgg', mob: m });
      }
    } else if (m.kind === 'zombie') {
      // 白天燃烧
      if (ctx.dayLight > 0.55) {
        m.burnTimer += dt;
        if (m.burnTimer > 1.0) {
          m.burnTimer = 0;
          m.health -= 1;
          m.hurtTime = 0.15;
          events.push({ type: 'zombieBurn', mob: m });
        }
      }
      var chasing = !p.dead && dist < 28;
      if (chasing) {
        var l = Math.hypot(dx, dz) || 1;
        moveX = dx / l;
        moveZ = dz / l;
        speed = TYPES.zombie.speed;
        if (dist < 1.55) {
          if (m.attackCd <= 0) {
            m.attackCd = 1.15;
            if (playerDamage(p, TYPES.zombie.damage, 'zombie')) {
              p.vel.x += moveX * 4.5;
              p.vel.z += moveZ * 4.5;
              p.vel.y = Math.max(p.vel.y, 3.0);
              events.push({ type: 'zombieAttack', mob: m });
            }
          }
        }
        if (Math.random() < dt * 0.03 && dist < 18) events.push({ type: 'zombieAmbient', mob: m });
      } else if (m.aiMode === 'walk') {
        moveX = Math.sin(m.wanderYaw);
        moveZ = -Math.cos(m.wanderYaw);
        speed = 1.0;
      }
    } else if (m.kind === 'bat') {
      m.vel.y = Math.sin(m.age * 3) * 0.6;
      m.vel.x = Math.sin(m.age * 1.3 + m.id) * 1.2;
      m.vel.z = Math.cos(m.age * 1.1 + m.id) * 1.2;
    } else if (m.kind === 'squid') {
      if (m.pos.y > 40) m.vel.y = -0.3;
      if (Math.random() < dt * 0.4) { m.wanderYaw = Math.random() * Math.PI * 2; }
      m.vel.x = Math.sin(m.wanderYaw) * 0.9;
      m.vel.z = -Math.cos(m.wanderYaw) * 0.9;
    } else if (m.kind === 'vex') {
      if (!p.dead && dist < 30) {
        var vdx2 = p.pos.x - m.pos.x, vdz2 = p.pos.z - m.pos.z;
        var vdy2 = (p.pos.y + 1.0) - m.pos.y;
        var vl2 = Math.hypot(vdx2, vdz2) || 1;
        m.vel.x = (vdx2 / vl2) * 3.2;
        m.vel.z = (vdz2 / vl2) * 3.2;
        m.vel.y = Math.max(-2, Math.min(2, vdy2 * 1.5));
        if (dist < 1.2 && m.attackCd <= 0) {
          m.attackCd = 1.0;
          if (playerDamage(p, 4, 'vex')) events.push({ type: 'vexAttack', mob: m });
        }
      } else {
        if (Math.random() < dt * 0.5) { m.wanderYaw = Math.random() * Math.PI * 2; }
        m.vel.x = Math.sin(m.wanderYaw) * 1.2;
        m.vel.z = -Math.cos(m.wanderYaw) * 1.2;
        m.vel.y = Math.sin(m.age * 2) * 0.4;
      }
    } else if (m.kind === 'evoker') {
      if (!p.dead && dist < 22) {
        var edx2 = p.pos.x - m.pos.x, edz2 = p.pos.z - m.pos.z;
        var el2 = Math.hypot(edx2, edz2) || 1;
        if (dist > 10) { moveX = edx2 / el2; moveZ = edz2 / el2; speed = 1.6; }
        else if (dist < 5) { moveX = -edx2 / el2; moveZ = -edz2 / el2; speed = 1.5; }
        if (m.attackCd <= 0) {
          m.attackCd = 3.2;
          events.push({ type: 'evokerCast', mob: m });
        }
        m.summonCd = (m.summonCd || 8) - dt;
        if (m.summonCd <= 0) { m.summonCd = 9; events.push({ type: 'evokerSummon', mob: m }); }
      }
    } else if (m.kind === 'vindicator') {
      if (!p.dead && dist < 28) {
        var vl = Math.hypot(dx, dz) || 1;
        moveX = dx / vl; moveZ = dz / vl; speed = 2.2;
        if (dist < 1.6 && m.attackCd <= 0) {
          m.attackCd = 1.2;
          if (playerDamage(p, 7, 'vindicator')) events.push({ type: 'vindicatorAttack', mob: m });
        }
      } else if (m.aiMode === 'walk') {
        moveX = Math.sin(m.wanderYaw); moveZ = -Math.cos(m.wanderYaw); speed = 1.0;
      }
    } else if (m.kind === 'pillager') {
      if (!p.dead && dist < 20) {
        var pdx = p.pos.x - m.pos.x, pdz = p.pos.z - m.pos.z;
        var pl = Math.hypot(pdx, pdz) || 1;
        if (dist > 12) { moveX = pdx / pl; moveZ = pdz / pl; speed = 2.0; }
        else if (dist < 7) { moveX = -pdx / pl; moveZ = -pdz / pl; speed = 1.6; }
        if (m.attackCd <= 0) {
          m.attackCd = 2.6;
          events.push({ type: 'pillagerShoot', mob: m });
        }
      }
    } else if (m.kind === 'witherSkeleton') {
      if (!p.dead && dist < 24) {
        var wdx = p.pos.x - m.pos.x, wdz = p.pos.z - m.pos.z;
        var wl = Math.hypot(wdx, wdz) || 1;
        moveX = wdx / wl; moveZ = wdz / wl; speed = 2.0;
        if (dist < 1.6 && m.attackCd <= 0) {
          m.attackCd = 1.1;
          if (playerDamage(p, 5, 'witherSkeleton')) events.push({ type: 'witherAttack', mob: m });
        }
      }
    } else if (m.kind === 'cat') {
      if (m.tamed) {
        if (!m.sitting && dist > 4) {
          var cdx = p.pos.x - m.pos.x, cdz = p.pos.z - m.pos.z;
          var cl = Math.hypot(cdx, cdz) || 1;
          moveX = cdx / cl; moveZ = cdz / cl; speed = 2.6;
        }
      } else if (m.aiMode === 'walk') {
        moveX = Math.sin(m.wanderYaw); moveZ = -Math.cos(m.wanderYaw); speed = 1.6;
      }
    } else if (m.kind === 'golem') {
      var gt = null, gbest = 100;
      for (var gi = 0; gi < this.mobs.length; gi++) {
        var go = this.mobs[gi];
        if (go.dead || go === m) continue;
        if (go.kind !== 'zombie' && go.kind !== 'skeleton' && go.kind !== 'spider' && go.kind !== 'creeper') continue;
        var gdx2 = go.pos.x - m.pos.x, gdz2 = go.pos.z - m.pos.z;
        var gd2 = gdx2 * gdx2 + gdz2 * gdz2;
        if (gd2 < 16 * 16 && gd2 < gbest) { gbest = gd2; gt = go; }
      }
      if (gt) {
        var gtx = gt.pos.x - m.pos.x, gtz = gt.pos.z - m.pos.z;
        var gtl = Math.hypot(gtx, gtz) || 1;
        moveX = gtx / gtl; moveZ = gtz / gtl; speed = 1.8;
        if (gtl < 3.2 && m.attackCd <= 0) {
          m.attackCd = 1.2;
          this.damageMob(gt, 7, m.pos.x, m.pos.z, ctx);
          events.push({ type: 'golemAttack', mob: m });
        }
      } else if (m.aiMode === 'walk') {
        moveX = Math.sin(m.wanderYaw); moveZ = -Math.cos(m.wanderYaw); speed = 0.9;
      }
    } else if (m.kind === 'ghast') {
      if (!p.dead) {
        var gdx = p.pos.x - m.pos.x, gdz = p.pos.z - m.pos.z;
        var gl = Math.hypot(gdx, gdz) || 1;
        if (gl > 12) { moveX = gdx / gl; moveZ = gdz / gl; speed = 1.2; }
        else if (gl < 6) { moveX = -gdx / gl; moveZ = -gdz / gl; speed = 1.0; }
        if (m.attackCd <= 0) {
          m.attackCd = 3.2;
          events.push({ type: 'ghastShoot', mob: m });
        }
      }
    } else if (m.kind === 'slime') {
      if (m.jumpCd > 0) m.jumpCd -= dt;
      if (m.onGround && m.jumpCd <= 0) {
        m.jumpCd = 1.0 + Math.random() * 0.8;
        var sdx = p.pos.x - m.pos.x, sdz = p.pos.z - m.pos.z;
        var sl = Math.hypot(sdx, sdz) || 1;
        m.vel.x = (sdx / sl) * 3.2; m.vel.z = (sdz / sl) * 3.2; m.vel.y = 5.2;
        events.push({ type: 'slimeJump', mob: m });
      }
      if (!p.dead && dist < 1.7 && m.attackCd <= 0) {
        m.attackCd = 1.0;
        if (playerDamage(p, 2, 'slime')) events.push({ type: 'slimeAttack', mob: m });
      }
    } else if (m.kind === 'witch') {
      if (!p.dead && dist < 20) {
        var wdx = p.pos.x - m.pos.x, wdz = p.pos.z - m.pos.z;
        var wl = Math.hypot(wdx, wdz) || 1;
        if (dist > 8) { moveX = wdx / wl; moveZ = wdz / wl; speed = 1.6; }
        else if (dist < 4) { moveX = -wdx / wl; moveZ = -wdz / wl; speed = 1.4; }
        if (m.attackCd <= 0) {
          m.attackCd = 2.6;
          events.push({ type: 'witchThrow', mob: m });
        }
      }
    } else if (m.kind === 'shulker') {
      if (!p.dead && dist < 16) {
        if (m.attackCd <= 0) {
          m.attackCd = 2.0;
          events.push({ type: 'shulkerShoot', mob: m });
        }
      }
    } else if (m.kind === 'wolf') {
      if (m.tamed) {
        var target = null, best = 100;
        for (var wi = 0; wi < this.mobs.length; wi++) {
          var o = this.mobs[wi];
          if (o.dead || o === m) continue;
          if (o.kind !== 'zombie' && o.kind !== 'skeleton' && o.kind !== 'spider') continue;
          var odx = o.pos.x - p.pos.x, odz = o.pos.z - p.pos.z;
          var pd = odx * odx + odz * odz;
          if (pd < 12 * 12 && pd < best) { best = pd; target = o; }
        }
        if (target) {
          var tx2 = target.pos.x - m.pos.x, tz2 = target.pos.z - m.pos.z;
          var tl = Math.hypot(tx2, tz2) || 1;
          moveX = tx2 / tl; moveZ = tz2 / tl; speed = 2.6;
          if (tl < 1.6 && m.attackCd <= 0) {
            m.attackCd = 0.9;
            this.damageMob(target, 3, m.pos.x, m.pos.z, ctx);
            events.push({ type: 'wolfAttack', mob: m });
          }
        } else if (dist > 4) {
          var pl = Math.hypot(dx, dz) || 1;
          moveX = dx / pl; moveZ = dz / pl; speed = 2.6;
          if (dist > 16) {
            m.pos.x = p.pos.x + 1.5; m.pos.z = p.pos.z + 0.5;
            m.pos.y = p.pos.y; m.vel.y = 0;
          }
        }
      } else if (m.aiMode === 'walk') {
        moveX = Math.sin(m.wanderYaw); moveZ = -Math.cos(m.wanderYaw); speed = 1.6;
      }
    } else if (m.kind === 'enderman') {
      if (m.teleportCd > 0) m.teleportCd -= dt;
      if (m.angryTimer > 0) {
        m.angryTimer -= dt;
        if (!p.dead && dist < 30) {
          var el = Math.hypot(dx, dz) || 1;
          moveX = dx / el; moveZ = dz / el; speed = 2.2;
          if (dist < 1.9 && m.attackCd <= 0) {
            m.attackCd = 1.2;
            if (playerDamage(p, 5, 'enderman')) {
              p.vel.x += moveX * 4.2; p.vel.z += moveZ * 4.2;
              events.push({ type: 'endermanAttack', mob: m });
            }
          }
        }
      } else if (m.aiMode === 'walk') {
        moveX = Math.sin(m.wanderYaw); moveZ = -Math.cos(m.wanderYaw); speed = 1.0;
      }
      if (m.teleportCd <= 0) {
        m.teleportCd = 5 + Math.random() * 5;
        var ang = Math.random() * Math.PI * 2;
        var rad = 4 + Math.random() * 6;
        var tx = m.pos.x + Math.cos(ang) * rad, tz = m.pos.z + Math.sin(ang) * rad;
        var ty = this.findSpawnY(tx, tz, 'enderman', ctx);
        if (ty != null) {
          events.push({ type: 'endermanTeleport', mob: m });
          m.pos.x = tx + 0.5; m.pos.y = ty + 1.001; m.pos.z = tz + 0.5;
          m.vel.x = m.vel.y = m.vel.z = 0;
        }
      }
    } else if (m.kind === 'blaze') {
      if (!p.dead && dist < 20) {
        m.yaw = Math.atan2(dx, -dz);
        var bl = Math.hypot(dx, dz) || 1;
        if (dist > 10) { moveX = dx / bl; moveZ = dz / bl; speed = 1.2; }
        else if (dist < 4) { moveX = -dx / bl; moveZ = -dz / bl; speed = 1.0; }
        if (m.attackCd <= 0 && dist > 2) {
          m.attackCd = 2.2;
          events.push({ type: 'blazeShoot', mob: m });
        }
      }
    } else if (m.kind === 'pigman') {
      if (m.angryTimer > 0) {
        m.angryTimer -= dt;
        if (!p.dead && dist < 30) {
          var pl = Math.hypot(dx, dz) || 1;
          moveX = dx / pl;
          moveZ = dz / pl;
          speed = TYPES.pigman.speed;
          if (dist < 1.7 && m.attackCd <= 0) {
            m.attackCd = 1.1;
            if (playerDamage(p, TYPES.pigman.damage, 'pigman')) {
              p.vel.x += moveX * 4.2;
              p.vel.z += moveZ * 4.2;
              events.push({ type: 'pigmanAttack', mob: m });
            }
          }
        }
      } else if (m.aiMode === 'walk') {
        moveX = Math.sin(m.wanderYaw);
        moveZ = -Math.cos(m.wanderYaw);
        speed = 1.0;
      }
    } else if (m.kind === 'skeleton') {
      if (!p.dead && dist < 20) {
        var skl = Math.hypot(dx, dz) || 1;
        m.yaw = Math.atan2(dx, -dz);
        if (dist < 5) {
          moveX = -dx / skl;
          moveZ = -dz / skl;
          speed = 1.6;
        } else if (dist > 11) {
          moveX = dx / skl;
          moveZ = dz / skl;
          speed = 1.3;
        }
        if (m.attackCd <= 0 && dist > 2) {
          m.attackCd = 2.2;
          events.push({ type: 'skeletonShoot', mob: m });
        }
      } else if (m.aiMode === 'walk') {
        moveX = Math.sin(m.wanderYaw);
        moveZ = -Math.cos(m.wanderYaw);
        speed = 1.0;
      }
    } else if (m.kind === 'spider') {
      var spChase = !p.dead && dist < 26;
      if (spChase) {
        var sl = Math.hypot(dx, dz) || 1;
        moveX = dx / sl;
        moveZ = dz / sl;
        speed = TYPES.spider.speed;
        if (dist < 1.6 && m.attackCd <= 0) {
          m.attackCd = 1.0;
          if (playerDamage(p, TYPES.spider.damage, 'spider')) {
            p.vel.x += moveX * 3.5;
            p.vel.z += moveZ * 3.5;
            events.push({ type: 'spiderAttack', mob: m });
          }
        }
        if (Math.random() < dt * 0.02 && dist < 18) events.push({ type: 'spiderAmbient', mob: m });
      } else if (m.aiMode === 'walk') {
        moveX = Math.sin(m.wanderYaw);
        moveZ = -Math.cos(m.wanderYaw);
        speed = 1.3;
      }
    } else if (m.kind === 'creeper') {
      var crChase = !p.dead && dist < 26;
      if (crChase) {
        var cl = Math.hypot(dx, dz) || 1;
        moveX = dx / cl;
        moveZ = dz / cl;
        speed = TYPES.creeper.speed;
        if (dist < 2.9) {
          m.fuse += dt;
          if (Math.random() < dt * 3) events.push({ type: 'creeperHiss', mob: m });
          if (m.fuse >= 1.4) {
            m.fuse = 0;
            m.dead = true;
            events.push({
              type: 'creeperExplode', mob: m,
              x: m.pos.x, y: m.pos.y + 0.6, z: m.pos.z
            });
          }
        } else {
          m.fuse = Math.max(0, m.fuse - dt * 2);
        }
      } else {
        m.fuse = Math.max(0, m.fuse - dt * 2);
        if (m.aiMode === 'walk') {
          moveX = Math.sin(m.wanderYaw);
          moveZ = -Math.cos(m.wanderYaw);
          speed = 1.1;
        }
      }
    }

    if (speed > 0.01) {
      m.yaw = Math.atan2(moveX, -moveZ);
    }
    var accel = m.onGround ? 10 : 4;
    var k = Math.min(1, accel * dt);
    m.vel.x += (moveX * speed - m.vel.x) * k;
    m.vel.z += (moveZ * speed - m.vel.z) * k;
  };

  function playerDamage(p, amount, cause) {
    if (!p || p.dead) return false;
    var before = p.health;
    if (typeof p.damage === 'function') {
      p.damage(amount, cause);
    } else {
      p.health -= amount;
    }
    return p.health < before;
  }

  // ---------------- 物理 ----------------
  MobManager.prototype.physics = function (m, dt) {
    m.age += dt;
    m.onGround = false;
    if (m.hurtTime > 0) m.hurtTime = Math.max(0, m.hurtTime - dt);
    var inWater = this.world.getBlock(Math.floor(m.pos.x), Math.floor(m.pos.y + 0.2), Math.floor(m.pos.z)) === B.ID.WATER;
    if (inWater) {
      m.vel.y += 34 * dt;
      if (m.vel.y > 3) m.vel.y = 3;
      m.vel.x *= Math.max(0, 1 - 2 * dt);
      m.vel.z *= Math.max(0, 1 - 2 * dt);
    } else {
      if (m.kind === 'ghast' || m.kind === 'bat') { m.vel.y = 0; } else if (m.kind === 'squid') {
        m.vel.y = Math.min(0.8, m.vel.y + 2 * dt);
      } else {
        m.vel.y -= GRAVITY * dt;
        if (m.vel.y < -MAX_FALL) m.vel.y = -MAX_FALL;
      }
    }
    var blockedX = moveAxis(this.world, m, 'x', m.vel.x * dt);
    var blockedZ = moveAxis(this.world, m, 'z', m.vel.z * dt);
    moveAxis(this.world, m, 'y', m.vel.y * dt);
    // 被挡住且在地面上时尝试跳跃翻越 1 格
    var wantMove = Math.hypot(m.vel.x, m.vel.z) > 0.2;
    if ((blockedX || blockedZ) && m.onGround && wantMove &&
      (m.kind === 'zombie' || m.kind === 'spider' || m.kind === 'creeper')) {
      m.vel.y = 7.2;
    }
  };

  // ---------------- 伤害 / 死亡 ----------------
  MobManager.prototype.damageMob = function (m, amount, fromX, fromZ, ctx) {
    if (!m || m.dead) return { died: false, mob: m };
    m.health -= amount;
    m.hurtTime = 0.35;
    var dx = m.pos.x - fromX, dz = m.pos.z - fromZ;
    var l = Math.hypot(dx, dz) || 1;
    m.vel.x += (dx / l) * 5.5;
    m.vel.z += (dz / l) * 5.5;
    m.vel.y = 3.2;
    if (m.kind === 'pig' || m.kind === 'sheep' || m.kind === 'cow' || m.kind === 'villager') m.fleeTimer = 3;
    if (m.kind === 'pigman' || m.kind === 'enderman') m.angryTimer = 25;
    if (m.health <= 0) {
      this.kill(m, ctx);
      return { died: true, mob: m };
    }
    return { died: false, mob: m };
  };

  MobManager.prototype.tameMob = function (m) {
    if (!m || (m.kind !== 'wolf' && m.kind !== 'cat') || m.tamed) return false;
    m.tamed = true;
    m.hurtTime = 0.1;
    return true;
  };

  MobManager.prototype.kill = function (m, ctx) {
    if (!m || m.dead) return [];
    m.dead = true;
    var drops = [];
    var table = LOOT[m.kind] || [];
    for (var i = 0; i < table.length; i++) {
      var d = table[i];
      if (d.chance != null && Math.random() > d.chance) continue;
      var min = d.min == null ? 1 : d.min;
      var max = d.max == null ? min : d.max;
      var n = min + Math.floor(Math.random() * (max - min + 1));
      if (n <= 0) continue;
      drops.push({ id: d.id, count: n });
      if (ctx && ctx.looting > 0 && Math.random() < 0.5) {
        var bonus = 1 + Math.floor(Math.random() * ctx.looting);
        drops.push({ id: d.id, count: bonus });
        if (ctx.entities) ctx.entities.spawnItem(m.pos.x, m.pos.y + m.height * 0.5, m.pos.z, d.id, bonus);
      }
      if (ctx && ctx.entities) {
        ctx.entities.spawnItem(m.pos.x, m.pos.y + m.height * 0.5, m.pos.z, d.id, n);
      }
    }
    if (ctx && ctx.entities) {
      var COLORS = {
        pig: [0.9, 0.35, 0.4], zombie: [0.35, 0.6, 0.3],
        sheep: [0.85, 0.85, 0.82], cow: [0.42, 0.3, 0.22],
        spider: [0.22, 0.18, 0.18], creeper: [0.3, 0.65, 0.32],
        villager: [0.5, 0.38, 0.26]
      };
      var pcol = COLORS[m.kind] || [0.6, 0.6, 0.6];
      ctx.entities.spawnParticles(m.pos.x, m.pos.y + m.height * 0.5, m.pos.z, 45, 10, {
        color: pcol, size: 0.14
      });
    }
    return drops;
  };

  // 射线与生物 AABB 相交（用于玩家攻击）
  MobManager.prototype.rayHit = function (ox, oy, oz, dx, dy, dz, maxDist) {
    var best = null;
    for (var i = 0; i < this.mobs.length; i++) {
      var m = this.mobs[i];
      if (m.dead) continue;
      var hw = m.width / 2;
      var minx = m.pos.x - hw, maxx = m.pos.x + hw;
      var miny = m.pos.y, maxy = m.pos.y + m.height;
      var minz = m.pos.z - hw, maxz = m.pos.z + hw;
      var tmin = 0, tmax = maxDist;
      // slab 检测
      if (Math.abs(dx) < 1e-8) {
        if (ox < minx || ox > maxx) continue;
      } else {
        var t1 = (minx - ox) / dx, t2 = (maxx - ox) / dx;
        if (t1 > t2) { var tt = t1; t1 = t2; t2 = tt; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }
      if (Math.abs(dy) < 1e-8) {
        if (oy < miny || oy > maxy) continue;
      } else {
        var u1 = (miny - oy) / dy, u2 = (maxy - oy) / dy;
        if (u1 > u2) { var uu = u1; u1 = u2; u2 = uu; }
        if (u1 > tmin) tmin = u1;
        if (u2 < tmax) tmax = u2;
        if (tmin > tmax) continue;
      }
      if (Math.abs(dz) < 1e-8) {
        if (oz < minz || oz > maxz) continue;
      } else {
        var v1 = (minz - oz) / dz, v2 = (maxz - oz) / dz;
        if (v1 > v2) { var vv = v1; v1 = v2; v2 = vv; }
        if (v1 > tmin) tmin = v1;
        if (v2 < tmax) tmax = v2;
        if (tmin > tmax) continue;
      }
      if (tmin >= 0 && tmin <= maxDist && (!best || tmin < best.dist)) {
        best = { mob: m, dist: tmin };
      }
    }
    return best;
  };

  // ---------------- 每帧更新 ----------------
  MobManager.prototype.update = function (dt, ctx) {
    var events = [];
    var p = ctx.player;
    if (!p) return events;

    if (this.initialized) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 2.5 + Math.random() * 3;
        if (this.mobs.length < this.totalCap) {
          if (this.world.dimension === 'end') {
            if (this.count('enderman') < 4) this.trySpawn('enderman', ctx);
            return events;
          }
if (this.world.dimension === 'nether') {
            if (this.count('pigman') < this.caps.pigman) this.trySpawn('pigman', ctx);
            if (this.count('blaze') < this.caps.blaze) this.trySpawn('blaze', ctx);
            return events;
          }
          if (this.count('villager') > 0 && this.count('golem') < 1 && Math.random() < 0.25) this.trySpawn('golem', ctx, true);
          if (this.count('trader') < 1 && Math.random() < 0.04) this.trySpawn('trader', ctx, true);
          if (ctx.dayLight > 0.3) {
            if (this.count('pig') < this.caps.pig) this.trySpawn('pig', ctx);
            if (this.count('sheep') < this.caps.sheep) this.trySpawn('sheep', ctx);
            if (this.count('cow') < this.caps.cow) this.trySpawn('cow', ctx);
            if (this.count('horse') < this.caps.horse) this.trySpawn('horse', ctx);
            if (this.count('cat') < this.caps.cat && this.count('villager') > 0) this.trySpawn('cat', ctx, true);
            if (this.count('slime') < this.caps.slime && Math.random() < 0.3) this.trySpawn('slime', ctx);
          }
          if (ctx.dayLight < 0.4) {
            if (this.count('zombie') < this.caps.zombie) this.trySpawn('zombie', ctx);
            if (this.count('spider') < this.caps.spider) this.trySpawn('spider', ctx);
            if (this.count('witch') < this.caps.witch) this.trySpawn('witch', ctx);
            if (this.count('pillager') < this.caps.pillager) this.trySpawn('pillager', ctx);
            if (this.count('creeper') < this.caps.creeper) this.trySpawn('creeper', ctx);
            if (this.count('skeleton') < this.caps.skeleton) this.trySpawn('skeleton', ctx);
            if (this.count('enderman') < this.caps.enderman) this.trySpawn('enderman', ctx);
          }
        }
      }
    }

    for (var i = 0; i < this.mobs.length; i++) {
      var m = this.mobs[i];
      if (m.dead) continue;
      m.age += dt;
      if (m.fireTicks > 0) {
        m.fireTicks -= dt;
        m.fireTickTimer = (m.fireTickTimer || 0) + dt;
        if (m.fireTickTimer >= 1) {
          m.fireTickTimer -= 1;
          m.health -= 1;
          m.hurtTime = 0.2;
          if (m.health <= 0) { this.kill(m, ctx); continue; }
        }
      }
      if (m.loveTimer > 0) m.loveTimer -= dt;
      if (m.breedCd > 0) m.breedCd -= dt;
      if (m.baby) {
        m.growTimer -= dt;
        if (m.growTimer <= 0) { this.growUp(m); events.push({ type: 'mobGrow', mob: m }); }
      }
      if (!ctx.frozen) this.ai(m, dt, ctx, events);
      this.physics(m, dt);
      if (m.health <= 0) {
        this.kill(m, ctx);
        events.push({ type: 'mobDeath', mob: m });
        continue;
      }
      var dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z;
      if (dx * dx + dz * dz > 90 * 90 || m.pos.y < -20) {
        m.dead = true;
      }
    }
    // 清理死亡
    var alive = [];
    for (var j = 0; j < this.mobs.length; j++) {
      if (!this.mobs[j].dead) alive.push(this.mobs[j]);
    }
    this.mobs = alive;
    return events;
  };

  // ---------------- 渲染数据 ----------------
  MobManager.prototype.collectSprites = function (out) {
    for (var i = 0; i < this.mobs.length; i++) {
      var m = this.mobs[i];
      if (m.dead) continue;
      var parts = mobParts(m);
      var ca = Math.cos(m.yaw), sa = Math.sin(m.yaw);
      var hurt = m.hurtTime > 0;
      for (var j = 0; j < parts.length; j++) {
        var pt = parts[j];
        var sc = m.scale || 1;
        var wx = m.pos.x + (pt.ox * ca - pt.oz * sa) * sc;
        var wz = m.pos.z + (pt.ox * sa + pt.oz * ca) * sc;
        var col = hurt ? [0.95, 0.3, 0.28] : pt.c;
        out.push({
          x: wx,
          y: m.pos.y + pt.oy * (m.scale || 1),
          z: wz,
          box: [pt.hx * (m.scale || 1), pt.hy * (m.scale || 1), pt.hz * (m.scale || 1)],
          yaw: m.yaw,
          color: col,
          light: 1.0
        });
      }
      if (m.captain) {
        out.push({ x: m.pos.x, y: m.pos.y + 1.9, z: m.pos.z, box: [0.3, 0.5, 0.04], yaw: m.yaw, color: [0.75, 0.1, 0.1], light: 1.0 });
      }
      if (m.fireTicks > 0) {
        for (var fq = 0; fq < 3; fq++) {
          out.push({ x: m.pos.x + (Math.random() - 0.5) * 0.5, y: m.pos.y + 0.2 + fq * 0.35, z: m.pos.z + (Math.random() - 0.5) * 0.5, box: [0.1, 0.18, 0.1], yaw: 0, color: [1.0, 0.45 + fq * 0.12, 0.08], light: 1.0 });
        }
      }
    }
  };

  MobManager.prototype.summary = function () {
    var out = [];
    for (var i = 0; i < this.mobs.length; i++) {
      var m = this.mobs[i];
      if (m.dead) continue;
      out.push({
        id: m.id,
        kind: m.kind,
        tamed: (m.kind === 'wolf' || m.kind === 'cat') ? !!m.tamed : undefined,
        x: Number(m.pos.x.toFixed(2)),
        y: Number(m.pos.y.toFixed(2)),
        z: Number(m.pos.z.toFixed(2)),
        health: m.health,
        baby: !!m.baby,
        profession: m.kind === 'villager' ? (m.profession || 'farmer') : undefined,
        level: m.kind === 'villager' ? (m.level || 1) : undefined,
        trades: m.kind === 'villager' ? (m.tradeCount || 0) : undefined,
        scale: m.scale || 1,
        grow: Number((m.growTimer || 0).toFixed(1)),
        yaw: Number(m.yaw.toFixed(2)),
        fuse: m.kind === 'creeper' ? Number((m.fuse || 0).toFixed(2)) : undefined
      });
    }
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
