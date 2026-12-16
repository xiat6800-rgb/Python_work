/* VoxelCraft - textures.js
 * 程序化生成 512x512 方块纹理图集 (无外部资源, 离线可用)。
 */
(function (root) {
  'use strict';
  var VC = root.VC;
  var AT = VC.Atlas;
  var T = VC.Textures = {};

  function newCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function clamp(v) { return v < 0 ? 0 : (v > 255 ? 255 : v | 0); }
  function shade(base, d) {
    return [clamp(base[0] + d), clamp(base[1] + d), clamp(base[2] + d)];
  }

  function tileCanvas(painter, seed) {
    var c = newCanvas(AT.TILE, AT.TILE);
    var ctx = c.getContext('2d');
    var img = ctx.createImageData(AT.TILE, AT.TILE);
    var d = img.data;
    var rng = new VC.RNG(seed);
    function put(x, y, r, g, b, a) {
      if (x < 0 || y < 0 || x >= AT.TILE || y >= AT.TILE) return;
      var i = (y * AT.TILE + x) * 4;
      d[i] = clamp(r); d[i + 1] = clamp(g); d[i + 2] = clamp(b);
      d[i + 3] = a == null ? 255 : clamp(a);
    }
    painter(put, rng);
    ctx.putImageData(img, 0, 0);
    return c;
  }

  // ---------------- 纹理绘制 ----------------
  var PAINTERS = [];

  PAINTERS[0] = function (put, rng) { // 草顶
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 26 + (rng.next() < 0.08 ? -18 : 0);
        if (rng.next() < 0.04) v += 14;
        put(x, y, 90 + v, 152 + v, 58 + v);
      }
    }
  };

  PAINTERS[1] = function (put, rng) { // 草侧
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 26;
        put(x, y, 124 + v, 88 + v, 58 + v);
      }
    }
    for (var x2 = 0; x2 < 32; x2++) {
      var depth = 7 + Math.floor(rng.next() * 6);
      for (var yy = 0; yy < depth; yy++) {
        var g = (rng.next() - 0.5) * 24;
        put(x2, yy, 88 + g, 148 + g, 56 + g);
      }
      var e = (rng.next() - 0.5) * 20;
      put(x2, depth, 78 + e, 132 + e, 50 + e);
    }
  };

  PAINTERS[2] = function (put, rng) { // 泥土
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 30;
        if (rng.next() < 0.06) v -= 20;
        put(x, y, 124 + v, 88 + v, 58 + v);
      }
    }
  };

  PAINTERS[3] = function (put, rng) { // 石头
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 24;
        put(x, y, 132 + v, 132 + v, 135 + v);
      }
    }
    for (var k = 0; k < 12; k++) {
      var sx = Math.floor(rng.next() * 32), sy = Math.floor(rng.next() * 32);
      var len = 2 + Math.floor(rng.next() * 6);
      for (var i = 0; i < len; i++) {
        put((sx + i) % 32, sy + (rng.next() < 0.3 ? 1 : 0), 100, 100, 104);
      }
    }
  };

  PAINTERS[4] = function (put, rng) { // 圆石
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var off = ((y / 8) | 0) % 2 === 0 ? 0 : 4;
        var cx = ((x + off) / 8) | 0, cy = (y / 8) | 0;
        var border = ((x + off) % 8 === 0) || (y % 8 === 0);
        var cell = ((cx * 7 + cy * 13) % 17) * 1.4;
        var v = (rng.next() - 0.5) * 22 + cell;
        if (border) v -= 38;
        put(x, y, 120 + v, 120 + v, 124 + v);
      }
    }
  };

  PAINTERS[5] = function (put, rng) { // 沙子
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 18;
        if (rng.next() < 0.03) v -= 16;
        put(x, y, 224 + v, 210 + v, 162 + v);
      }
    }
  };

  PAINTERS[6] = function (put, rng) { // 砂岩
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 12;
        if (y % 12 === 0 || y % 12 === 1) v -= 10;
        put(x, y, 216 + v, 202 + v, 152 + v);
      }
    }
  };

  PAINTERS[7] = function (put, rng) { // 砂砾
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 28;
        put(x, y, 132 + v, 127 + v, 122 + v);
      }
    }
    for (var k = 0; k < 34; k++) {
      var sx = Math.floor(rng.next() * 32), sy = Math.floor(rng.next() * 32);
      var s = rng.next() < 0.5 ? 1 : 2;
      var c = rng.next() < 0.5 ? -34 : 30;
      for (var yy = 0; yy < s; yy++) for (var xx = 0; xx < s; xx++) {
        put(sx + xx, sy + yy, 132 + c, 127 + c, 122 + c);
      }
    }
  };

  PAINTERS[8] = function (put, rng) { // 原木侧
    for (var x = 0; x < 32; x++) {
      var col = (rng.next() - 0.5) * 20 + Math.sin(x * 0.9) * 7;
      if (x % 11 === 0) col -= 18;
      for (var y = 0; y < 32; y++) {
        var v = col + (rng.next() - 0.5) * 12;
        put(x, y, 106 + v, 79 + v, 49 + v);
      }
    }
  };

  PAINTERS[9] = function (put, rng) { // 原木顶
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var dx = x - 15.5, dy = y - 15.5;
        var dist = Math.hypot(dx, dy);
        var ring = Math.sin(dist * 1.5) * 13;
        var v = ring + (rng.next() - 0.5) * 10;
        if (dist > 13.5) v -= 30;
        put(x, y, 166 + v, 136 + v, 92 + v);
      }
    }
  };

  PAINTERS[10] = function (put, rng) { // 树叶
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 34;
        var clump = Math.sin(x * 0.55) * Math.cos(y * 0.47) * 12;
        if (rng.next() < 0.13) v -= 26;
        put(x, y, 58 + v + clump, 112 + v + clump, 44 + v + clump);
      }
    }
  };

  PAINTERS[11] = function (put, rng) { // 木板
    for (var y = 0; y < 32; y++) {
      var band = (y / 8) | 0;
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 16;
        if (y % 8 === 0) v -= 34;
        var joint = (x + band * 11) % 32;
        if (joint === 0 || joint === 1) v -= 26;
        put(x, y, 174 + v, 133 + v, 80 + v);
      }
    }
  };

  PAINTERS[12] = function (put, rng) { // 玻璃
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var edge = x < 2 || y < 2 || x > 29 || y > 29;
        if (edge) put(x, y, 205, 232, 242, 210);
        else put(x, y, 0, 0, 0, 0);
      }
    }
    for (var i = 0; i < 14; i++) {
      put(5 + i, 6 + i, 225, 245, 252, 90);
      put(6 + i, 6 + i, 225, 245, 252, 70);
    }
  };

  PAINTERS[13] = function (put, rng) { // 砖块
    for (var y = 0; y < 32; y++) {
      var row = (y / 8) | 0;
      var off = (row % 2) * 8;
      for (var x = 0; x < 32; x++) {
        var mortar = (y % 8 === 0) || ((x + off) % 16 === 0);
        var v = (rng.next() - 0.5) * 14;
        if (mortar) put(x, y, 186 + v, 180 + v, 172 + v);
        else put(x, y, 152 + v, 70 + v, 58 + v);
      }
    }
  };

  PAINTERS[14] = function (put, rng) { // 水
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var w = Math.sin(x * 0.55 + y * 0.42) * 4 + (rng.next() - 0.5) * 7;
        if (rng.next() < 0.02) w += 9;
        put(x, y, 44 + w, 100 + w, 198 + w, 255);
      }
    }
  };

  PAINTERS[15] = function (put, rng) { // 雪
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 10;
        put(x, y, 244 + v, 248 + v, 254 + v);
      }
    }
  };

  PAINTERS[16] = function (put, rng) { // 雪侧
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 26;
        put(x, y, 124 + v, 88 + v, 58 + v);
      }
    }
    for (var x2 = 0; x2 < 32; x2++) {
      var depth = 8 + Math.floor(rng.next() * 5);
      for (var yy = 0; yy < depth; yy++) {
        var s = (rng.next() - 0.5) * 10;
        put(x2, yy, 244 + s, 248 + s, 254 + s);
      }
    }
  };

  PAINTERS[17] = function (put, rng) { // 基岩
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var bx = x >> 2, by = y >> 2;
        var cell = ((bx * 13 + by * 7) % 11) * 4;
        var v = cell + (rng.next() - 0.5) * 16;
        put(x, y, 54 + v, 54 + v, 60 + v);
      }
    }
  };

  function orePainter(color, dark) {
    return function (put, rng) {
      for (var y = 0; y < 32; y++) {
        for (var x = 0; x < 32; x++) {
          var v = (rng.next() - 0.5) * 24;
          put(x, y, 132 + v, 132 + v, 135 + v);
        }
      }
      for (var k = 0; k < 7; k++) {
        var cx = 4 + Math.floor(rng.next() * 24), cy = 4 + Math.floor(rng.next() * 24);
        var r = 1 + Math.floor(rng.next() * 2);
        for (var yy = -r; yy <= r; yy++) {
          for (var xx = -r; xx <= r; xx++) {
            if (xx * xx + yy * yy > r * r + 0.5) continue;
            var d = rng.next() * 22 - 11;
            put(cx + xx, cy + yy, color[0] + d, color[1] + d, color[2] + d);
          }
        }
        put(cx - r - 1, cy, dark[0], dark[1], dark[2], 200);
      }
    };
  }
  PAINTERS[18] = orePainter([34, 32, 30], [16, 15, 14]);
  PAINTERS[19] = orePainter([196, 164, 132], [120, 96, 76]);
  PAINTERS[20] = orePainter([234, 202, 72], [150, 120, 30]);
  PAINTERS[21] = orePainter([96, 224, 220], [40, 140, 140]);

  PAINTERS[22] = function (put, rng) { // 仙人掌侧
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 18;
        if (x % 7 === 0 || x === 31) v -= 24;
        put(x, y, 74 + v, 132 + v, 58 + v);
      }
    }
    for (var k = 0; k < 16; k++) {
      var sx = 2 + Math.floor(rng.next() * 27), sy = Math.floor(rng.next() * 30);
      put(sx, sy, 224, 238, 208, 220);
      put(sx + 1, sy, 224, 238, 208, 120);
    }
  };

  PAINTERS[23] = function (put, rng) { // 仙人掌顶
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var dx = x - 15.5, dy = y - 15.5;
        var d = Math.hypot(dx, dy);
        var v = (rng.next() - 0.5) * 16 + (d < 6 ? 18 : 0);
        put(x, y, 82 + v, 142 + v, 62 + v);
      }
    }
  };

  PAINTERS[24] = function (put, rng) { // 萤石
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 30;
        put(x, y, 214 + v, 182 + v, 96 + v);
      }
    }
    for (var k = 0; k < 26; k++) {
      var sx = Math.floor(rng.next() * 32), sy = Math.floor(rng.next() * 32);
      put(sx, sy, 255, 244, 186, 255);
      if (rng.next() < 0.5) put(sx + 1, sy, 250, 232, 160, 255);
    }
  };

  PAINTERS[25] = function (put, rng) { // 黑曜石
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 14;
        var streak = Math.sin((x + y) * 0.6) > 0.65 ? 26 : 0;
        put(x, y, 34 + v + streak, 27 + v + streak * 0.6, 52 + v + streak);
      }
    }
  };

  // ---------------- 物品图标 (tile 26..44) ----------------
  function tint(c, d) {
    return [clamp(c[0] + d), clamp(c[1] + d), clamp(c[2] + d)];
  }
  function pxLine(put, x0, y0, x1, y1, color, width) {
    var dx = x1 - x0, dy = y1 - y0;
    var steps = Math.max(1, Math.max(Math.abs(dx), Math.abs(dy)));
    var w = width || 1;
    var lo = -Math.floor((w - 1) / 2), hi = Math.floor(w / 2);
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var cx = Math.round(x0 + dx * t), cy = Math.round(y0 + dy * t);
      for (var oy = lo; oy <= hi; oy++) {
        for (var ox = lo; ox <= hi; ox++) {
          put(cx + ox, cy + oy, color[0], color[1], color[2], 255);
        }
      }
    }
  }
  function pxDisc(put, cx, cy, r, color) {
    for (var y = -r; y <= r; y++) {
      for (var x = -r; x <= r; x++) {
        if (x * x + y * y <= r * r + r * 0.5) put(cx + x, cy + y, color[0], color[1], color[2], 255);
      }
    }
  }

  var TOOL_COLORS = {
    1: [160, 118, 66],   // 木
    2: [140, 140, 146],  // 石
    3: [214, 218, 226],  // 铁
    4: [92, 222, 222]    // 钻石
  };
  var HANDLE_DARK = [96, 66, 38];
  var HANDLE_LIGHT = [146, 104, 58];

  function toolHandle(put) {
    pxLine(put, 8, 26, 22, 12, HANDLE_DARK, 3);
    pxLine(put, 9, 25, 21, 13, HANDLE_LIGHT, 1);
  }

  PAINTERS[26] = function (put) { // 木棍
    pxLine(put, 9, 26, 23, 9, HANDLE_DARK, 3);
    pxLine(put, 10, 25, 22, 10, HANDLE_LIGHT, 1);
  };

  PAINTERS[27] = function (put) { // 苹果
    pxDisc(put, 16, 19, 7, [188, 38, 38]);
    pxDisc(put, 14, 17, 2, [232, 84, 70]);
    put(15, 9, 88, 56, 30); put(16, 8, 88, 56, 30); put(17, 9, 88, 56, 30);
    put(16, 10, 70, 44, 22);
    put(18, 9, 70, 160, 54); put(19, 9, 70, 160, 54); put(19, 10, 60, 140, 46);
    put(11, 24, 150, 26, 26); put(21, 24, 140, 22, 22);
  };

  PAINTERS[28] = function (put) { // 煤炭
    pxDisc(put, 16, 17, 7, [42, 42, 46]);
    pxDisc(put, 13, 14, 3, [76, 76, 82]);
    pxDisc(put, 20, 20, 2, [60, 60, 64]);
  };

  function ingotPainter(base) {
    return function (put) {
      for (var y = 12; y <= 26; y++) {
        var inset = y <= 16 ? 8 : 10;
        var v = y <= 16 ? 26 : 0;
        if (y === 26) v = -24;
        for (var x = inset; x <= 32 - inset; x++) {
          put(x, y, base[0] + v, base[1] + v, base[2] + v, 255);
        }
      }
      for (var x2 = 10; x2 <= 20; x2++) {
        put(x2, 13, tint(base, 70)[0], tint(base, 70)[1], tint(base, 70)[2], 255);
      }
    };
  }
  PAINTERS[29] = ingotPainter([150, 158, 168]); // 铁锭
  PAINTERS[30] = ingotPainter([222, 186, 62]);  // 金锭

  PAINTERS[31] = function (put) { // 钻石
    for (var y = 6; y <= 26; y++) {
      var t = Math.abs(y - 16);
      var half = Math.max(0, 9 - Math.floor(t * 0.85));
      var v = y < 16 ? 30 : -12;
      for (var x = 16 - half; x <= 16 + half; x++) {
        var vv = v + (x < 16 ? 14 : 0);
        put(x, y, 62 + vv, 210 + vv, 214 + vv, 255);
      }
    }
    put(13, 11, 214, 255, 255); put(14, 11, 214, 255, 255); put(13, 12, 190, 255, 255);
  };

  function pickPainter(tier) {
    var c = TOOL_COLORS[tier];
    var d = tint(c, -50);
    return function (put) {
      toolHandle(put);
      pxLine(put, 11, 11, 17, 8, d, 3);
      pxLine(put, 17, 8, 23, 11, d, 3);
      pxLine(put, 12, 9, 17, 6, c, 2);
      pxLine(put, 17, 6, 22, 9, c, 2);
      pxLine(put, 13, 12, 17, 10, c, 1);
      pxLine(put, 17, 10, 21, 12, c, 1);
    };
  }
  PAINTERS[32] = pickPainter(1);
  PAINTERS[33] = pickPainter(2);
  PAINTERS[34] = pickPainter(3);
  PAINTERS[35] = pickPainter(4);

  function axePainter(tier) {
    var c = TOOL_COLORS[tier];
    var d = tint(c, -55);
    return function (put) {
      toolHandle(put);
      for (var y = 4; y <= 15; y++) {
        for (var x = 17; x <= 28; x++) {
          var dx = (x - 22) / 5.6, dy = (y - 9.5) / 5.6;
          if (dx * dx + dy * dy <= 1) {
            var v = (x > 24 ? -30 : 0) + (y < 8 ? 25 : 0);
            put(x, y, c[0] + v, c[1] + v, c[2] + v, 255);
          }
        }
      }
      put(27, 8, d[0], d[1], d[2]); put(26, 7, d[0], d[1], d[2]);
      put(18, 4, d[0], d[1], d[2]); put(19, 4, d[0], d[1], d[2]);
    };
  }
  PAINTERS[36] = axePainter(1);
  PAINTERS[37] = axePainter(2);
  PAINTERS[38] = axePainter(3);

  function swordPainter(tier) {
    var c = TOOL_COLORS[tier];
    return function (put) {
      pxLine(put, 13, 22, 25, 8, tint(c, -20), 3);
      pxLine(put, 14, 22, 25, 9, [245, 248, 252], 1);
      pxLine(put, 9, 23, 15, 17, [128, 96, 52], 2);
      pxLine(put, 9, 26, 13, 22, HANDLE_DARK, 3);
      put(8, 27, 90, 70, 40); put(7, 27, 70, 54, 30);
      put(26, 7, 255, 255, 255);
    };
  }
  PAINTERS[39] = swordPainter(1);
  PAINTERS[40] = swordPainter(2);
  PAINTERS[41] = swordPainter(3);

  function shovelPainter(tier) {
    var c = TOOL_COLORS[tier];
    return function (put) {
      toolHandle(put);
      for (var y = 4; y <= 13; y++) {
        for (var x = 18; x <= 28; x++) {
          var dx = (x - 23) / 5, dy = (y - 8.5) / 5;
          if (dx * dx + dy * dy <= 1) {
            var v = (x < 21 ? 28 : 0) + (y < 7 ? 18 : 0);
            put(x, y, c[0] + v, c[1] + v, c[2] + v, 255);
          }
        }
      }
      put(23, 4, tint(c, -40)[0], tint(c, -40)[1], tint(c, -40)[2]);
    };
  }
  PAINTERS[42] = shovelPainter(1);
  PAINTERS[43] = shovelPainter(2);
  PAINTERS[44] = shovelPainter(3);

  PAINTERS[45] = function (put, rng) { // 纯白 (生物着色用)
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 12;
        put(x, y, 248 + v, 248 + v, 248 + v, 255);
      }
    }
  };

  PAINTERS[46] = function (put, rng) { // 生猪排
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var dx = (x - 15) / 9.5, dy = (y - 18) / 7.5;
        if (dx * dx + dy * dy <= 1) {
          var v = (rng.next() - 0.5) * 18;
          put(x, y, 230 + v, 146 + v, 148 + v, 255);
        }
      }
    }
    for (var k = 0; k < 9; k++) {
      var sx = 8 + Math.floor(rng.next() * 14), sy = 13 + Math.floor(rng.next() * 10);
      put(sx, sy, 252, 196, 196, 230);
      put(sx + 1, sy, 250, 190, 190, 180);
    }
    pxLine(put, 7, 12, 20, 7, [238, 232, 220], 2);
    pxLine(put, 20, 7, 25, 10, [238, 232, 220], 2);
    pxLine(put, 8, 13, 20, 8, [200, 194, 182], 1);
  };

  PAINTERS[47] = function (put, rng) { // 腐肉
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var dx = (x - 16) / 8.5, dy = (y - 18) / 7;
        if (dx * dx + dy * dy <= 1) {
          var v = (rng.next() - 0.5) * 26;
          put(x, y, 118 + v, 132 + v, 74 + v, 255);
        }
      }
    }
    for (var k = 0; k < 12; k++) {
      var sx = 8 + Math.floor(rng.next() * 16), sy = 12 + Math.floor(rng.next() * 12);
      var c = rng.next() < 0.5 ? -30 : 24;
      put(sx, sy, 118 + c, 132 + c, 74 + c, 255);
      put(sx + 1, sy, 118 + c, 132 + c, 74 + c, 200);
    }
    pxLine(put, 13, 9, 24, 12, [190, 186, 160], 2);
  };

  PAINTERS[48] = function (put, rng) { // 火把 (透明背景)
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    }
    // 木棍
    for (var yy = 12; yy <= 30; yy++) {
      for (var xx = 14; xx <= 17; xx++) {
        var v = (rng.next() - 0.5) * 14;
        put(xx, yy, 116 + v, 82 + v, 46 + v, 255);
      }
    }
    put(15, 14, 150, 108, 62, 255); put(16, 18, 150, 108, 62, 255);
    // 火焰
    for (var fy = 3; fy <= 12; fy++) {
      var half = Math.max(0, Math.floor((fy - 3) * 0.45));
      for (var fx = 16 - half; fx <= 15 + half; fx++) {
        var heat = (12 - fy) * 9;
        var r = 240, g = 150 + heat, b = 40 + Math.floor(heat * 0.5);
        put(fx, fy, r, Math.min(255, g), Math.min(255, b), 255);
      }
    }
    put(15, 5, 255, 240, 160); put(16, 6, 255, 236, 140);
    put(15, 9, 255, 230, 110); put(16, 10, 255, 220, 90);
    put(13, 6, 250, 180, 60); put(18, 6, 250, 180, 60);
  };

  PAINTERS[49] = function (put, rng) { // 粗铁
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var dx = (x - 16) / 9, dy = (y - 17) / 8;
        if (dx * dx + dy * dy <= 1) {
          var v = (rng.next() - 0.5) * 26;
          put(x, y, 158 + v, 150 + v, 140 + v, 255);
        }
      }
    }
    for (var k = 0; k < 18; k++) {
      var sx = 9 + Math.floor(rng.next() * 14), sy = 11 + Math.floor(rng.next() * 12);
      var c = rng.next() < 0.5 ? 26 : -22;
      put(sx, sy, 190 + c, 140 + c, 100 + c, 255);
      if (rng.next() < 0.5) put(sx + 1, sy, 190 + c, 140 + c, 100 + c, 220);
    }
  };

  PAINTERS[50] = function (put, rng) { // 粗金
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var dx = (x - 16) / 9, dy = (y - 17) / 8;
        if (dx * dx + dy * dy <= 1) {
          var v = (rng.next() - 0.5) * 24;
          put(x, y, 210 + v, 176 + v, 84 + v, 255);
        }
      }
    }
    for (var k = 0; k < 16; k++) {
      var sx = 9 + Math.floor(rng.next() * 14), sy = 11 + Math.floor(rng.next() * 12);
      put(sx, sy, 246, 220, 130, 240);
    }
    put(11, 12, 255, 240, 170); put(12, 12, 255, 240, 170);
  };

  PAINTERS[51] = function (put, rng) { // 熟猪排
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var dx = (x - 15) / 9.5, dy = (y - 18) / 7.5;
        if (dx * dx + dy * dy <= 1) {
          var v = (rng.next() - 0.5) * 18;
          put(x, y, 150 + v, 96 + v, 56 + v, 255);
        }
      }
    }
    for (var k = 0; k < 12; k++) {
      var sx = 8 + Math.floor(rng.next() * 14), sy = 13 + Math.floor(rng.next() * 10);
      put(sx, sy, 96 + Math.floor(rng.next() * 30), 58, 32, 230);
    }
    pxLine(put, 7, 12, 20, 7, [238, 232, 220], 2);
    pxLine(put, 20, 7, 25, 10, [238, 232, 220], 2);
    pxLine(put, 8, 13, 20, 8, [205, 198, 185], 1);
  };

  PAINTERS[52] = function (put, rng) { // 木炭
    pxDisc(put, 16, 17, 7, [32, 30, 30]);
    for (var k = 0; k < 14; k++) {
      var sx = 10 + Math.floor(rng.next() * 12), sy = 11 + Math.floor(rng.next() * 12);
      var v = 30 + Math.floor(rng.next() * 30);
      put(sx, sy, v, v - 2, v - 2, 255);
    }
    put(12, 13, 90, 88, 86); put(13, 13, 90, 88, 86);
  };

  PAINTERS[53] = function (put, rng) { // 工作台顶
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 14;
        put(x, y, 170 + v, 130 + v, 80 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) {
      put(10, i, 120, 88, 52); put(21, i, 120, 88, 52);
      put(i, 10, 120, 88, 52); put(i, 21, 120, 88, 52);
    }
    for (var gx = 0; gx < 3; gx++) {
      for (var gz = 0; gz < 3; gz++) {
        put(10 + gx * 5 + 1, 10 + gz * 5 + 1, 200, 160, 104);
      }
    }
  };

  PAINTERS[54] = function (put, rng) { // 工作台侧
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 14;
        if (y < 6) put(x, y, 150 + v, 112 + v, 68 + v, 255);
        else put(x, y, 170 + v, 130 + v, 80 + v, 255);
      }
    }
    for (var i = 4; i < 32; i++) put(i, 6, 110, 80, 48);
    pxLine(put, 7, 26, 24, 12, [120, 88, 52], 2);
    pxLine(put, 20, 22, 26, 16, [200, 200, 205], 2);
  };

  PAINTERS[55] = function (put, rng) { // 熔炉侧
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 20;
        put(x, y, 118 + v, 118 + v, 122 + v, 255);
      }
    }
    for (var yy = 8; yy < 32; yy += 8) {
      for (var xx = 0; xx < 32; xx++) put(xx, yy, 92, 92, 96);
    }
    for (var x2 = 0; x2 < 32; x2 += 11) {
      for (var y2 = 0; y2 < 32; y2++) put(x2, y2, 96, 96, 100);
    }
  };

  PAINTERS[56] = function (put, rng) { // 熔炉顶
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 16;
        put(x, y, 126 + v, 126 + v, 130 + v, 255);
      }
    }
    for (var i = 8; i <= 23; i++) {
      put(i, 8, 88, 88, 92); put(i, 23, 88, 88, 92);
      put(8, i, 88, 88, 92); put(23, i, 88, 88, 92);
    }
    for (var y2 = 10; y2 <= 21; y2++) for (var x2 = 10; x2 <= 21; x2++) put(x2, y2, 98, 98, 102);
  };

  function furnaceFront(lit) {
    return function (put, rng) {
      for (var y = 0; y < 32; y++) {
        for (var x = 0; x < 32; x++) {
          var v = (rng.next() - 0.5) * 18;
          put(x, y, 118 + v, 118 + v, 122 + v, 255);
        }
      }
      for (var i = 0; i < 32; i++) { put(0, i, 92, 92, 96); put(31, i, 92, 92, 96); put(i, 0, 92, 92, 96); put(i, 31, 92, 92, 96); }
      for (var y2 = 9; y2 <= 26; y2++) {
        for (var x2 = 7; x2 <= 24; x2++) {
          if (lit) {
            var heat = Math.max(0, 1 - Math.abs(y2 - 24) / 14);
            var f = (rng.next() - 0.5) * 20;
            put(x2, y2, 220 + f, 100 + heat * 100 + f, 30 + f, 255);
          } else {
            put(x2, y2, 42, 40, 40, 255);
          }
        }
      }
      for (var g = 11; g <= 24; g += 4) {
        for (var gx = 9; gx <= 22; gx++) put(gx, g, lit ? 250 : 70, lit ? 170 : 70, lit ? 60 : 70);
      }
    };
  }
  PAINTERS[57] = furnaceFront(false);
  PAINTERS[58] = furnaceFront(true);

  // 盔甲图标 (32x32, 透明背景)
  function armorIcon(base, dark, kind) {
    return function (put, rng) {
      for (var y = 0; y < 32; y++) {
        for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
      }
      function rect(x0, y0, x1, y1, c, d) {
        for (var yy = y0; yy <= y1; yy++) {
          for (var xx = x0; xx <= x1; xx++) {
            var edge = (xx === x0 || xx === x1 || yy === y0 || yy === y1);
            var v = (rng.next() - 0.5) * 12;
            var cc = edge ? d : c;
            put(xx, yy, cc[0] + v, cc[1] + v, cc[2] + v, 255);
          }
        }
      }
      if (kind === 'head') {
        for (var y = 5; y <= 12; y++) {
          var half = 8 - Math.abs(y - 9);
          for (var x = 16 - half; x <= 15 + half; x++) {
            put(x, y, base[0], base[1], base[2], 255);
          }
          put(16 - half, y, dark[0], dark[1], dark[2], 255);
          put(15 + half, y, dark[0], dark[1], dark[2], 255);
        }
        rect(7, 12, 11, 22, base, dark);
        rect(20, 12, 24, 22, base, dark);
        rect(12, 14, 19, 22, [40, 40, 44], dark);
        for (var i = 8; i <= 23; i++) put(i, 23, dark[0], dark[1], dark[2], 255);
      } else if (kind === 'chest') {
        rect(6, 7, 25, 11, base, dark);
        rect(9, 11, 22, 23, base, dark);
        rect(6, 11, 8, 18, base, dark);
        rect(23, 11, 25, 18, base, dark);
        rect(13, 11, 18, 20, [46, 46, 52], dark);
        rect(9, 21, 22, 24, base, dark);
        for (var j = 10; j <= 21; j += 3) put(j, 14, dark[0], dark[1], dark[2], 255);
      } else if (kind === 'legs') {
        rect(9, 6, 22, 13, base, dark);
        rect(9, 13, 14, 27, base, dark);
        rect(17, 13, 22, 27, base, dark);
        for (var k = 14; k <= 26; k += 3) {
          put(11, k, dark[0], dark[1], dark[2], 255);
          put(20, k, dark[0], dark[1], dark[2], 255);
        }
        rect(15, 13, 16, 26, [30, 30, 34], dark);
      } else {
        rect(7, 11, 14, 24, base, dark);
        rect(18, 11, 25, 24, base, dark);
        rect(5, 21, 14, 26, base, dark);
        rect(18, 21, 27, 26, base, dark);
        rect(7, 11, 14, 13, [46, 46, 52], dark);
        rect(18, 11, 25, 13, [46, 46, 52], dark);
      }
    };
  }
  PAINTERS[59] = armorIcon([196, 196, 204], [116, 116, 128], 'head');
  PAINTERS[60] = armorIcon([196, 196, 204], [116, 116, 128], 'chest');
  PAINTERS[61] = armorIcon([196, 196, 204], [116, 116, 128], 'legs');
  PAINTERS[62] = armorIcon([196, 196, 204], [116, 116, 128], 'feet');
  PAINTERS[63] = armorIcon([110, 224, 224], [44, 156, 172], 'head');
  PAINTERS[64] = armorIcon([110, 224, 224], [44, 156, 172], 'chest');
  PAINTERS[65] = armorIcon([110, 224, 224], [44, 156, 172], 'legs');
  PAINTERS[66] = armorIcon([110, 224, 224], [44, 156, 172], 'feet');

  PAINTERS[67] = function (put, rng) { // 箱子侧面/正面
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 16;
        put(x, y, 150 + v, 106 + v, 58 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) {
      put(0, i, 92, 62, 32); put(31, i, 92, 62, 32);
      put(i, 0, 92, 62, 32); put(i, 31, 92, 62, 32);
    }
    for (var yy = 6; yy <= 26; yy += 9) {
      for (var xx = 2; xx <= 29; xx++) put(xx, yy, 108, 74, 40, 255);
    }
    // 金属锁扣
    for (var ly = 10; ly <= 20; ly++) {
      for (var lx = 13; lx <= 18; lx++) put(lx, ly, 190, 190, 196, 255);
    }
    for (var lx2 = 14; lx2 <= 17; lx2++) put(lx2, 15, 60, 60, 64, 255);
    put(15, 12, 240, 240, 244); put(16, 12, 240, 240, 244);
  };

  PAINTERS[68] = function (put, rng) { // 箱子顶
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 14;
        put(x, y, 158 + v, 114 + v, 64 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) {
      put(0, i, 96, 66, 34); put(31, i, 96, 66, 34);
      put(i, 0, 96, 66, 34); put(i, 31, 96, 66, 34);
    }
    for (var k = 4; k <= 27; k++) { put(k, 8, 120, 84, 46); put(k, 23, 120, 84, 46); }
  };

  function meatIcon(r, g, b, bone) {
    return function (put, rng) {
      for (var y = 0; y < 32; y++) {
        for (var x = 0; x < 32; x++) {
          var dx = (x - 16) / 9.5, dy = (y - 18) / 7.2;
          if (dx * dx + dy * dy <= 1) {
            var v = (rng.next() - 0.5) * 20;
            put(x, y, r + v, g + v, b + v, 255);
          }
        }
      }
      for (var k = 0; k < 10; k++) {
        var sx = 9 + Math.floor(rng.next() * 14), sy = 13 + Math.floor(rng.next() * 10);
        put(sx, sy, Math.max(0, r - 30), Math.max(0, g - 24), Math.max(0, b - 18), 220);
      }
      if (bone) {
        pxLine(put, 7, 12, 20, 7, [238, 232, 220], 2);
        pxLine(put, 20, 7, 25, 10, [238, 232, 220], 2);
      }
    };
  }
  PAINTERS[69] = meatIcon(196, 74, 78, false);
  PAINTERS[70] = meatIcon(150, 96, 56, true);
  PAINTERS[71] = meatIcon(178, 62, 62, false);
  PAINTERS[72] = meatIcon(126, 78, 44, false);

  PAINTERS[73] = function (put, rng) { // 皮革
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var edge = (x < 6 || x > 25 || y < 7 || y > 24);
        if (edge) continue;
        var v = (rng.next() - 0.5) * 16;
        put(x, y, 178 + v, 128 + v, 78 + v, 255);
      }
    }
    for (var i = 7; i <= 24; i++) { put(6, i, 130, 88, 48); put(25, i, 130, 88, 48); }
    for (var j = 7; j <= 25; j++) { put(j, 7, 130, 88, 48); put(j, 24, 130, 88, 48); }
    pxLine(put, 10, 12, 21, 20, [146, 100, 58], 1);
  };

  PAINTERS[74] = function (put, rng) { // 线
    var pts = [[8, 24], [13, 18], [9, 13], [18, 9], [23, 14], [18, 20], [23, 24]];
    for (var i = 0; i < pts.length - 1; i++) {
      pxLine(put, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], [228, 228, 232], 2);
    }
    put(8, 25, 170, 170, 176); put(23, 25, 170, 170, 176);
  };

  PAINTERS[75] = function (put, rng) { // 火药
    for (var k = 0; k < 90; k++) {
      var x = 6 + Math.floor(rng.next() * 20);
      var y = 12 + Math.floor(rng.next() * 16);
      var v = 50 + Math.floor(rng.next() * 70);
      put(x, y, v, v, v + 4, 240);
    }
    for (var k2 = 0; k2 < 12; k2++) {
      put(7 + Math.floor(rng.next() * 18), 11 + Math.floor(rng.next() * 6), 120, 120, 124);
    }
  };

  PAINTERS[76] = function (put, rng) { // 羊毛
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 10;
        put(x, y, 232 + v, 232 + v, 228 + v, 255);
      }
    }
    for (var i = 0; i < 24; i++) {
      var sx = Math.floor(rng.next() * 29), sy = Math.floor(rng.next() * 29);
      var c = rng.next() < 0.5 ? 24 : -18;
      put(sx, sy, 232 + c, 232 + c, 228 + c);
      put(sx + 1, sy, 232 + c, 232 + c, 228 + c);
      put(sx, sy + 1, 232 + c, 232 + c, 228 + c);
    }
  };

  PAINTERS[77] = function (put, rng) { // 耕地
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 18;
        var furrow = (y % 6 === 2 || y % 6 === 3) ? -14 : 0;
        put(x, y, 96 + v + furrow, 66 + v + furrow, 42 + v + furrow, 255);
      }
    }
    for (var k = 0; k < 18; k++) {
      var sx = Math.floor(rng.next() * 30), sy = Math.floor(rng.next() * 30);
      put(sx, sy, 128, 92, 58, 220);
    }
  };

  function wheatStage(stage) {
    return function (put, rng) {
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
      var green = stage >= 3 ? [206, 178, 74] : [74 + stage * 16, 140 + stage * 12, 58 + stage * 6];
      var dark = stage >= 3 ? [166, 132, 44] : [50 + stage * 12, 104 + stage * 10, 44];
      var h = 10 + stage * 6;
      for (var i = 0; i < 5; i++) {
        var bx = 6 + i * 5;
        for (var yy = 30; yy >= 30 - h; yy--) {
          put(bx, yy, green[0], green[1], green[2], 255);
          put(bx + 1, yy, dark[0], dark[1], dark[2], 255);
        }
        if (stage >= 2) {
          for (var g = 0; g < 3; g++) {
            put(bx + (g % 2), 30 - h - g * 2, green[0], green[1], green[2], 255);
            put(bx + 1, 30 - h - g * 2 - 1, dark[0], dark[1], dark[2], 255);
          }
        }
      }
    };
  }
  PAINTERS[78] = wheatStage(0);
  PAINTERS[79] = wheatStage(1);
  PAINTERS[80] = wheatStage(2);
  PAINTERS[81] = wheatStage(3);

  function hoeIcon(bladeColor) {
    return function (put, rng) {
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
      pxLine(put, 8, 29, 22, 9, [122, 86, 50], 3);
      pxLine(put, 9, 28, 22, 10, [154, 112, 66], 2);
      for (var x2 = 18; x2 <= 27; x2++) {
        for (var y2 = 5; y2 <= 9; y2++) put(x2, y2, bladeColor[0], bladeColor[1], bladeColor[2], 255);
      }
      for (var x3 = 18; x3 <= 22; x3++) put(x3, 10, bladeColor[0] - 30, bladeColor[1] - 30, bladeColor[2] - 30, 255);
    };
  }
  PAINTERS[82] = hoeIcon([186, 148, 92]);
  PAINTERS[83] = hoeIcon([156, 156, 160]);
  PAINTERS[84] = hoeIcon([214, 216, 222]);

  PAINTERS[85] = function (put, rng) { // 小麦种子
    for (var k = 0; k < 30; k++) {
      var x = 7 + Math.floor(rng.next() * 18);
      var y = 12 + Math.floor(rng.next() * 14);
      var c = rng.next() < 0.5 ? [154, 126, 70] : [110, 138, 62];
      put(x, y, c[0], c[1], c[2], 255);
      put(x + 1, y, c[0] - 20, c[1] - 20, c[2] - 16, 240);
    }
  };

  PAINTERS[86] = function (put, rng) { // 小麦
    for (var i = 0; i < 7; i++) {
      var bx = 7 + i * 3;
      for (var y = 28; y >= 8; y--) {
        put(bx, y, 206, 178, 74, 255);
        put(bx + 1, y, 166, 132, 44, 255);
      }
      for (var g = 0; g < 4; g++) {
        put(bx, 8 + g * 3, 232, 208, 112, 255);
        put(bx + 1, 9 + g * 3, 196, 162, 60, 255);
      }
    }
    for (var b = 2; b <= 29; b++) { put(b, 21, 150, 104, 52, 255); put(b, 22, 122, 82, 40, 255); }
  };

  PAINTERS[87] = function (put, rng) { // 面包
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var dx = (x - 16) / 10, dy = (y - 18) / 7;
        if (dx * dx + dy * dy <= 1) {
          var v = (rng.next() - 0.5) * 16;
          put(x, y, 186 + v, 132 + v, 68 + v, 255);
        }
      }
    }
    pxLine(put, 9, 15, 22, 13, [226, 178, 104], 3);
    pxLine(put, 10, 20, 22, 18, [210, 158, 88], 2);
    for (var k = 0; k < 3; k++) {
      var sx = 12 + k * 4;
      pxLine(put, sx, 13, sx + 2, 16, [150, 100, 52], 1);
    }
  };

  PAINTERS[88] = function (put, rng) { // 床 (顶面)
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 10;
        var frame = (x < 3 || x > 28 || y < 2 || y > 29);
        if (frame) put(x, y, 118 + v, 78 + v, 44 + v, 255);
        else if (y < 10) put(x, y, 238 + v, 238 + v, 234 + v, 255); // 枕头
        else put(x, y, 196 + v, 44 + v, 54 + v, 255);              // 红被子
      }
    }
    for (var i = 4; i < 28; i++) { put(i, 11, 238, 232, 232); put(i, 12, 168, 32, 40); }
    for (var k = 0; k < 16; k++) {
      var sx = 4 + Math.floor(rng.next() * 24), sy = 14 + Math.floor(rng.next() * 14);
      put(sx, sy, 214, 62, 70, 230);
    }
  };

  PAINTERS[89] = function (put, rng) { // 床 (侧面)
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 12;
        if (y < 14) put(x, y, 196 + v, 44 + v, 54 + v, 255);
        else put(x, y, 150 + v, 106 + v, 60 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) { put(i, 14, 238, 230, 226); put(i, 15, 168, 32, 40); }
    for (var yy = 18; yy <= 28; yy += 5) for (var xx = 0; xx < 32; xx++) put(xx, yy, 116, 78, 44);
    for (var x2 = 0; x2 < 32; x2 += 8) for (var y2 = 16; y2 < 32; y2++) put(x2, y2, 124, 84, 48);
  };

  function flowerIcon(petal, center) {
    return function (put, rng) {
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
      for (var s = 26; s >= 16; s--) put(15, s, 74, 134, 56, 255);
      put(13, 21, 84, 146, 62, 255); put(12, 20, 84, 146, 62, 255);
      put(17, 24, 84, 146, 62, 255); put(18, 23, 84, 146, 62, 255);
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * Math.PI * 2;
        var px = 16 + Math.cos(a) * 4, py = 14 + Math.sin(a) * 4;
        put(Math.round(px), Math.round(py), petal[0], petal[1], petal[2], 255);
        put(Math.round(px) + 1, Math.round(py), petal[0], petal[1], petal[2], 255);
      }
      put(15, 13, center[0], center[1], center[2]); put(16, 13, center[0], center[1], center[2]);
      put(15, 14, center[0], center[1], center[2]); put(16, 14, center[0], center[1], center[2]);
    };
  }
  PAINTERS[90] = flowerIcon([210, 52, 58], [248, 210, 90]);
  PAINTERS[91] = flowerIcon([244, 210, 62], [180, 120, 40]);

  PAINTERS[92] = function (put, rng) { // 高草
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 9; i++) {
      var bx = 5 + i * 3;
      var h = 12 + Math.floor(rng.next() * 14);
      for (var yy = 30; yy >= 30 - h; yy--) {
        var v = (rng.next() - 0.5) * 24;
        put(bx, yy, 74 + v, 138 + v, 56 + v, 255);
        if (rng.next() < 0.55) put(bx + 1, yy, 58 + v, 116 + v, 46 + v, 255);
      }
    }
  };

  PAINTERS[93] = function (put, rng) { // 苔石
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var cell = ((x >> 3) + (y >> 3) * 3) % 4;
        var v = (rng.next() - 0.5) * 22;
        put(x, y, 126 + v + cell * 4, 126 + v + cell * 4, 130 + v, 255);
      }
    }
    for (var k = 0; k < 30; k++) {
      var sx = 3 + Math.floor(rng.next() * 26), sy = 3 + Math.floor(rng.next() * 26);
      var g = 60 + Math.floor(rng.next() * 50);
      put(sx, sy, 58 + g * 0.2, 96 + g, 46 + g * 0.2, 230);
      if (rng.next() < 0.6) put(sx + 1, sy + 1, 54, 88, 42, 220);
    }
    for (var i = 0; i < 6; i++) {
      var bx = Math.floor(rng.next() * 28), by = Math.floor(rng.next() * 28);
      put(bx, by, 92, 92, 96); put(bx + 1, by, 92, 92, 96); put(bx, by + 1, 92, 92, 96);
    }
  };

  PAINTERS[94] = function (put, rng) { // 刷怪笼
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 8;
        put(x, y, 34 + v, 34 + v, 40 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) {
      put(i, 0, 12, 12, 16); put(i, 31, 12, 12, 16);
      put(0, i, 12, 12, 16); put(31, i, 12, 12, 16);
    }
    for (var b = 4; b < 32; b += 7) {
      for (var j = 0; j < 32; j++) {
        put(b, j, 90, 92, 100); put(j, b, 90, 92, 100);
      }
    }
    for (var k = 0; k < 10; k++) {
      put(8 + Math.floor(rng.next() * 16), 8 + Math.floor(rng.next() * 16), 210, 120, 40, 220);
    }
    for (var c = 10; c <= 21; c++) {
      put(c, 15, 140, 142, 150); put(c, 16, 140, 142, 150);
    }
  };

  PAINTERS[95] = function (put, rng) { // TNT 侧面
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 14;
        put(x, y, 198 + v, 54 + v, 46 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) {
      put(0, i, 120, 34, 30); put(31, i, 120, 34, 30);
      put(i, 0, 120, 34, 30); put(i, 31, 120, 34, 30);
    }
    for (var yy = 10; yy <= 22; yy++) {
      for (var xx = 2; xx <= 29; xx++) put(xx, yy, 232, 228, 214, 255);
    }
    // TNT 字样 (3x5 像素字)
    var letters = [
      [0, 1, 1, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0], // T
      [0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0]  // N? 简化
    ];
    var tx = [5, 14, 23];
    for (var li = 0; li < 3; li++) {
      var pat = li === 1 ? 1 : 0;
      for (var py = 0; py < 5; py++) {
        for (var px = 0; px < 5; px++) {
          if (letters[pat][py * 5 + px]) put(tx[li] + px, 14 + py, 52, 34, 28, 255);
        }
      }
    }
  };

  PAINTERS[96] = function (put, rng) { // TNT 顶
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 16;
        put(x, y, 178 + v, 48 + v, 42 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) { put(0, i, 112, 30, 26); put(31, i, 112, 30, 26); put(i, 0, 112, 30, 26); put(i, 31, 112, 30, 26); }
    for (var yy = 12; yy <= 19; yy++) {
      for (var xx = 12; xx <= 19; xx++) put(xx, yy, 92, 64, 34, 255);
    }
    for (var k = 0; k < 6; k++) put(15 + (k % 2), 9 + k, 150, 116, 70);
  };

  PAINTERS[97] = function (put, rng) { // 点燃 TNT (闪烁发白)
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 18;
        put(x, y, 244 + v, 236 + v, 220 + v, 255);
      }
    }
    for (var yy = 8; yy <= 24; yy++) {
      for (var xx = 2; xx <= 29; xx++) put(xx, yy, 250, 244, 230, 255);
    }
    for (var i = 0; i < 32; i++) {
      put(0, i, 150, 40, 30); put(31, i, 150, 40, 30);
      put(i, 0, 150, 40, 30); put(i, 31, 150, 40, 30);
    }
    for (var k = 0; k < 8; k++) {
      put(4 + Math.floor(rng.next() * 24), 10 + Math.floor(rng.next() * 12), 255, 140, 40, 255);
    }
  };

  PAINTERS[98] = function (put, rng) { // 木门下半
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 12;
        put(x, y, 164 + v, 120 + v, 70 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) {
      put(0, i, 104, 72, 40); put(31, i, 104, 72, 40);
      put(i, 2, 104, 72, 40); put(i, 29, 104, 72, 40);
    }
    for (var yy = 8; yy <= 25; yy++) {
      for (var xx = 5; xx <= 26; xx++) {
        if (xx === 5 || xx === 26 || yy === 8 || yy === 25) put(xx, yy, 116, 80, 44);
        else put(xx, yy, 146 + (rng.next() - 0.5) * 8, 104, 58, 255);
      }
    }
    for (var h = 14; h <= 18; h++) put(23, h, 60, 60, 66);
    put(22, 16, 220, 190, 80);
  };

  PAINTERS[99] = function (put, rng) { // 木门上半
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 12;
        put(x, y, 164 + v, 120 + v, 70 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) {
      put(0, i, 104, 72, 40); put(31, i, 104, 72, 40);
      put(i, 2, 104, 72, 40); put(i, 29, 104, 72, 40);
    }
    for (var yy = 5; yy <= 12; yy++) {
      for (var xx = 8; xx <= 23; xx++) {
        if (xx === 8 || xx === 23 || yy === 5 || yy === 12) put(xx, yy, 116, 80, 44);
        else put(xx, yy, 160, 214, 224, 255);
      }
    }
    for (var y2 = 17; y2 <= 25; y2++) {
      for (var x2 = 5; x2 <= 26; x2++) {
        if (x2 === 5 || x2 === 26 || y2 === 17 || y2 === 25) put(x2, y2, 116, 80, 44);
        else put(x2, y2, 146, 104, 58, 255);
      }
    }
  };

  PAINTERS[100] = function (put, rng) { // 木栅栏
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 14;
        put(x, y, 156 + v, 114 + v, 66 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) {
      put(0, i, 104, 72, 40); put(31, i, 104, 72, 40);
    }
    for (var k = 0; k < 6; k++) {
      var bx = 3 + k * 5;
      for (var yy2 = 0; yy2 < 32; yy2++) put(bx, yy2, 124, 86, 48);
    }
    for (var y3 = 6; y3 < 32; y3 += 9) {
      for (var x3 = 2; x3 < 30; x3++) put(x3, y3, 112, 78, 44);
    }
  };

  PAINTERS[101] = function (put, rng) { // 台阶/楼梯木板
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 12;
        put(x, y, 154 + v, 112 + v, 64 + v, 255);
      }
    }
    for (var row = 0; row < 4; row++) {
      var yy = row * 8;
      for (var xx = 0; xx < 32; xx++) put(xx, yy, 104, 72, 40);
    }
    for (var k = 0; k < 5; k++) {
      var gx = 5 + k * 6;
      for (var gy = 0; gy < 32; gy++) put(gx, gy, 126, 90, 50);
    }
  };

  PAINTERS[102] = function (put, rng) { // 漏斗侧面
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 14;
        put(x, y, 92 + v, 92 + v, 98 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) {
      put(0, i, 58, 58, 64); put(31, i, 58, 58, 64);
      put(i, 0, 132, 132, 140); put(i, 31, 48, 48, 54);
    }
    for (var yy = 6; yy <= 12; yy++) {
      for (var xx = 4; xx <= 27; xx++) put(xx, yy, 70, 70, 76, 255);
    }
    for (var yy2 = 13; yy2 <= 24; yy2++) {
      var inset = Math.floor((yy2 - 13) / 4);
      for (var x2 = 4 + inset; x2 <= 27 - inset; x2++) put(x2, yy2, 112, 112, 118, 255);
    }
    for (var k = 0; k < 5; k++) put(6 + k * 5, 17, 80, 80, 86);
  };

  PAINTERS[103] = function (put, rng) { // 漏斗顶面
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 10;
        put(x, y, 104 + v, 104 + v, 110 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) {
      put(0, i, 60, 60, 66); put(31, i, 60, 60, 66);
      put(i, 0, 60, 60, 66); put(i, 31, 60, 60, 66);
    }
    for (var yy = 8; yy <= 23; yy++) {
      for (var xx = 8; xx <= 23; xx++) put(xx, yy, 40, 40, 46, 255);
    }
    for (var y2 = 12; y2 <= 19; y2++) {
      for (var x2 = 12; x2 <= 19; x2++) put(x2, y2, 20, 20, 26, 255);
    }
  };

  PAINTERS[104] = function (put, rng) { // 木质压力板
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 12;
        put(x, y, 150 + v, 110 + v, 62 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) {
      put(0, i, 100, 70, 38); put(31, i, 100, 70, 38);
      put(i, 0, 100, 70, 38); put(i, 31, 100, 70, 38);
    }
    for (var yy = 4; yy <= 27; yy++) {
      for (var xx = 4; xx <= 27; xx++) {
        if (xx === 4 || xx === 27 || yy === 4 || yy === 27) put(xx, yy, 118, 84, 44);
      }
    }
    for (var k = 0; k < 6; k++) {
      for (var x2 = 6; x2 < 26; x2++) put(x2, 8 + k * 3, 132, 96, 52, 255);
    }
  };

  PAINTERS[105] = function (put, rng) { // 红石矿石
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 20;
        put(x, y, 122 + v, 122 + v, 126 + v, 255);
      }
    }
    for (var k = 0; k < 9; k++) {
      var cx = 3 + Math.floor(rng.next() * 26), cy = 3 + Math.floor(rng.next() * 26);
      for (var dy = -2; dy <= 2; dy++) {
        for (var dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > 2) continue;
          put(cx + dx, cy + dy, 196 + Math.floor(rng.next() * 30), 40, 42, 255);
        }
      }
    }
  };

  function wirePainter(bright) {
    return function (put, rng) {
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
      var c = bright ? [235, 64, 58] : [132, 32, 34];
      for (var i = 0; i < 32; i++) {
        put(i, 15, c[0], c[1], c[2], 255); put(i, 16, c[0], c[1], c[2], 255);
        put(15, i, c[0], c[1], c[2], 255); put(16, i, c[0], c[1], c[2], 255);
      }
      if (bright) {
        for (var k = 0; k < 12; k++) put(12 + Math.floor(rng.next() * 8), 12 + Math.floor(rng.next() * 8), 255, 160, 140, 255);
      }
    };
  }
  PAINTERS[106] = wirePainter(false);
  PAINTERS[107] = wirePainter(true);

  PAINTERS[108] = function (put, rng) { // 拉杆 (关)
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 0; yy <= 30; yy++) for (var xx = 12; xx <= 19; xx++) put(xx, yy, 122, 94, 58, 255);
    for (var i = 0; i < 32; i++) { put(12, i, 82, 62, 38); put(19, i, 82, 62, 38); }
    for (var bx = 8; bx <= 23; bx++) { put(bx, 29, 96, 72, 44); put(bx, 30, 96, 72, 44); }
  };
  PAINTERS[109] = function (put, rng) { // 拉杆 (开)
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 2; yy <= 30; yy++) for (var xx = 14; xx <= 21; xx++) put(xx, yy, 190, 150, 60, 255);
    for (var i = 0; i < 32; i++) { put(14, i, 120, 90, 40); put(21, i, 120, 90, 40); }
    for (var bx = 9; bx <= 24; bx++) { put(bx, 29, 110, 84, 48); put(bx, 30, 110, 84, 48); }
    for (var k = 0; k < 8; k++) put(17 + (k % 2), 28 - k * 3, 250, 200, 80, 255);
  };

  PAINTERS[110] = function (put, rng) { // 按钮 (未按)
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 8; yy <= 27; yy++) for (var xx = 8; xx <= 23; xx++) put(xx, yy, 152, 120, 76, 255);
    for (var i = 8; i <= 27; i++) { put(i, 8, 100, 76, 48); put(i, 27, 100, 76, 48); put(8, i, 100, 76, 48); put(23, i, 100, 76, 48); }
    for (var yy2 = 12; yy2 <= 23; yy2++) for (var xx2 = 12; xx2 <= 19; xx2++) put(xx2, yy2, 184, 148, 94, 255);
  };
  PAINTERS[111] = function (put, rng) { // 按钮 (按下)
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 10; yy <= 25; yy++) for (var xx = 10; xx <= 21; xx++) put(xx, yy, 110, 84, 52, 255);
    for (var i = 10; i <= 25; i++) { put(i, 10, 74, 56, 36); put(i, 25, 74, 56, 36); put(10, i, 74, 56, 36); put(21, i, 74, 56, 36); }
    for (var k = 0; k < 6; k++) put(13 + (k % 3), 18 + (k % 2), 230, 70, 60, 255);
  };

  PAINTERS[112] = function (put, rng) { // 红石火把
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 12; yy <= 30; yy++) for (var xx = 14; xx <= 18; xx++) put(xx, yy, 122, 92, 58, 255);
    for (var k = 0; k < 8; k++) put(12 + (k % 2), 8 - k, 230, 60, 50, 255);
    for (var b = 0; b < 4; b++) put(15 - b, 11 + b, 180, 40, 34, 220);
  };

  PAINTERS[113] = function (put, rng) { // 红石块
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 14;
        put(x, y, 180 + v, 44 + v, 42 + v, 255);
      }
    }
    for (var i = 0; i < 32; i++) { put(0, i, 110, 28, 28); put(31, i, 110, 28, 28); put(i, 0, 110, 28, 28); put(i, 31, 110, 28, 28); }
    for (var k = 0; k < 8; k++) {
      var cx = 4 + Math.floor(rng.next() * 24), cy = 4 + Math.floor(rng.next() * 24);
      put(cx, cy, 230, 70, 56); put(cx + 1, cy, 230, 70, 56); put(cx, cy + 1, 230, 70, 56);
    }
  };

  PAINTERS[114] = function (put, rng) { // 红石灯 (灭)
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 12;
        put(x, y, 122 + v, 82 + v, 50 + v, 255);
      }
    }
    for (var yy = 6; yy <= 25; yy++) for (var xx = 6; xx <= 25; xx++) put(xx, yy, 72, 50, 32, 255);
    for (var k = 0; k < 5; k++) {
      for (var i = 0; i < 6; i++) put(8 + i * 3, 10 + k * 3, 150, 110, 70, 255);
    }
  };

  PAINTERS[115] = function (put, rng) { // 红石灯 (亮)
    for (var y = 0; y < 32; y++) {
      for (var x = 0; x < 32; x++) {
        var v = (rng.next() - 0.5) * 10;
        put(x, y, 248 + v, 222 + v, 130 + v, 255);
      }
    }
    for (var yy = 5; yy <= 26; yy++) for (var xx = 5; xx <= 26; xx++) put(xx, yy, 255, 238, 168, 255);
    for (var k = 0; k < 6; k++) {
      for (var i = 0; i < 6; i++) put(8 + i * 3, 8 + k * 3, 255, 210, 90, 255);
    }
  };

  function repeaterPainter(bright) {
    return function (put, rng) {
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
      for (var yy = 6; yy <= 25; yy++) for (var xx = 3; xx <= 28; xx++) put(xx, yy, 118, 96, 72, 255);
      for (var i = 3; i <= 28; i++) { put(i, 6, 76, 60, 44); put(i, 25, 76, 60, 44); }
      for (var k = 0; k < 2; k++) {
        for (var t = 0; t < 7; t++) {
          var cx = 16, cy = 13 + k * 6;
          put(cx - t, cy + t, 68, 56, 44); put(cx + t, cy + t, 68, 56, 44);
        }
      }
      var col = bright ? [238, 76, 58] : [132, 42, 38];
      for (var a = 8; a <= 23; a++) { put(15, a, col[0], col[1], col[2]); put(16, a, col[0], col[1], col[2]); }
      for (var b = 0; b < 5; b++) { put(12 - b, 10 + b, col[0], col[1], col[2]); put(19 + b, 10 + b, col[0], col[1], col[2]); }
      if (bright) for (var q = 0; q < 8; q++) put(10 + Math.floor(rng.next() * 12), 8 + Math.floor(rng.next() * 16), 255, 190, 120, 255);
    };
  }
  PAINTERS[116] = repeaterPainter(false);
  PAINTERS[117] = repeaterPainter(true);

  PAINTERS[118] = function (put, rng) { // 铁轨
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 32; i++) {
      put(i, 13, 96, 76, 54, 255); put(i, 14, 96, 76, 54, 255);
      put(i, 19, 96, 76, 54, 255); put(i, 20, 96, 76, 54, 255);
    }
    for (var s2 = 2; s2 < 32; s2 += 5) {
      for (var j = 9; j <= 23; j++) put(s2, j, 70, 54, 38, 255);
    }
    for (var k = 0; k < 32; k++) {
      put(k, 12, 176, 178, 186); put(k, 15, 130, 132, 140);
      put(k, 18, 176, 178, 186); put(k, 21, 130, 132, 140);
    }
    for (var m = 0; m < 32; m++) put(m, 16, 176, 178, 186);
  };

  PAINTERS[119] = function (put, rng) { // 矿车物品图标
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 14; yy <= 24; yy++) for (var xx = 4; xx <= 27; xx++) put(xx, yy, 92, 96, 104, 255);
    for (var i = 0; i < 32; i++) { put(4, i, 52, 56, 62); put(27, i, 52, 56, 62); }
    for (var x2 = 6; x2 <= 25; x2++) { put(x2, 14, 150, 154, 162); put(x2, 24, 52, 56, 62); }
    for (var w = 0; w < 4; w++) {
      var cx = 8 + w * 5;
      for (var dy = 0; dy < 3; dy++) for (var dx = 0; dx < 3; dx++) put(cx + dx, 26 + dy, 30, 30, 34, 255);
    }
    for (var h = 0; h < 4; h++) put(12 + h, 10, 180, 182, 190, 255);
  };

  PAINTERS[120] = function (put, rng) { // 燧石
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 8; yy <= 25; yy++) {
      for (var xx = 8; xx <= 24; xx++) {
        if ((xx - 16) * (xx - 16) + (yy - 17) * (yy - 17) > 60) continue;
        var v = (rng.next() - 0.5) * 20;
        put(xx, yy, 52 + v, 52 + v, 58 + v, 255);
      }
    }
    for (var k = 0; k < 8; k++) put(11 + Math.floor(rng.next() * 10), 12 + Math.floor(rng.next() * 10), 96, 96, 104, 255);
  };

  PAINTERS[121] = function (put, rng) { // 箭
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 30; i++) { put(24 - i, 26 - i, 120, 88, 48, 255); put(23 - i, 26 - i, 150, 116, 70, 255); }
    for (var t = 0; t < 5; t++) { put(24 - t, 4 + t, 180, 184, 190); put(20 + t, 9 - t, 180, 184, 190); }
    for (var f = 0; f < 4; f++) put(2 + f, 20 + f, 220, 220, 226, 255);
  };

  PAINTERS[122] = function (put, rng) { // 弓
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 24; i++) {
      var x = 22 - Math.floor(i * 0.75);
      var yy = 4 + i;
      put(x, yy, 122, 86, 46, 255); put(x - 1, yy, 92, 64, 36, 255);
    }
    for (var j = 0; j < 22; j++) put(18, 6 + j, 220, 220, 220, 255);
    for (var k = 0; k < 5; k++) put(10 + k, 15 - k, 200, 200, 206, 255);
  };

  function poweredRailPainter(bright) {
    return function (put, rng) {
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
      for (var i = 0; i < 32; i++) {
        put(i, 13, 96, 76, 54, 255); put(i, 14, 96, 76, 54, 255);
        put(i, 19, 96, 76, 54, 255); put(i, 20, 96, 76, 54, 255);
      }
      for (var s2 = 2; s2 < 32; s2 += 5) for (var j = 9; j <= 23; j++) put(s2, j, 70, 54, 38, 255);
      var col = bright ? [255, 222, 90] : [168, 132, 52];
      for (var k = 0; k < 32; k++) {
        put(k, 12, col[0], col[1], col[2]); put(k, 15, col[0] * 0.7 | 0, col[1] * 0.7 | 0, col[2] * 0.7 | 0);
        put(k, 18, col[0], col[1], col[2]); put(k, 21, col[0] * 0.7 | 0, col[1] * 0.7 | 0, col[2] * 0.7 | 0);
        put(k, 16, col[0], col[1], col[2]);
      }
      if (bright) for (var q = 0; q < 12; q++) put(4 + Math.floor(rng.next() * 24), 8 + Math.floor(rng.next() * 16), 255, 240, 160, 255);
    };
  }
  PAINTERS[123] = poweredRailPainter(false);
  PAINTERS[124] = poweredRailPainter(true);

  PAINTERS[125] = function (put, rng) { // 附魔台
    var base = [[42, 28, 62], [58, 38, 82], [74, 50, 104]];
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) {
      var c = base[(y < 8 ? 2 : (y < 28 ? 1 : 0))];
      var v = (rng.next() - 0.5) * 10;
      put(x, y, c[0] + v, c[1] + v, c[2] + v, 255);
    }
    for (var i = 5; i <= 26; i++) { put(i, 5, 118, 90, 160); put(i, 26, 30, 20, 44); }
    for (var b = 0; b < 9; b++) put(15, 9 + b, 230, 222, 190, 255);
    for (var k = 0; k < 4; k++) put(10 + k, 20 - k, 230, 222, 190, 255);
    for (var q = 0; q < 14; q++) put(4 + Math.floor(rng.next() * 24), 8 + Math.floor(rng.next() * 18), 190, 150, 255, 255);
  };

  PAINTERS[126] = function (put, rng) { // 钓鱼竿
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 26; i++) { put(4 + i, 28 - i, 122, 86, 46); put(5 + i, 28 - i, 94, 64, 34); }
    for (var j = 0; j < 12; j++) { put(28, 6 + j, 210, 210, 214); put(27, 6 + j, 170, 170, 176); }
    for (var k = 0; k < 4; k++) put(24 + k, 18 + k, 220, 220, 224);
    for (var b = 0; b < 4; b++) put(25 + b, 17 + b, 180, 180, 186);
  };

  PAINTERS[127] = function (put, rng) { // 生鱼
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 18; i++) {
      var half = 7 - Math.floor(i / 3);
      for (var j = -half; j <= half; j++) {
        put(7 + j, 9 + i, 90, 150, 190, 255);
        put(8 + j, 9 + i, 120, 180, 210, 255);
      }
    }
    for (var t = 0; t < 5; t++) { put(23 + t, 12 + t, 90, 150, 190); put(23 + t, 16 + t, 90, 150, 190); }
    for (var e = 0; e < 4; e++) { put(5 + e, 11, 240, 240, 245); put(5 + e, 12, 40, 40, 46); }
    for (var g = 0; g < 6; g++) put(10 + g, 13, 220, 230, 240);
  };

  PAINTERS[128] = function (put, rng) { // 熟鱼
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 18; i++) {
      var half = 7 - Math.floor(i / 3);
      for (var j = -half; j <= half; j++) {
        put(7 + j, 9 + i, 170, 110, 54, 255);
        put(8 + j, 9 + i, 205, 150, 84, 255);
      }
    }
    for (var t = 0; t < 5; t++) { put(23 + t, 12 + t, 160, 100, 48); put(23 + t, 16 + t, 160, 100, 48); }
    for (var e = 0; e < 4; e++) { put(5 + e, 11, 240, 220, 150); put(5 + e, 12, 80, 56, 30); }
  };

  PAINTERS[129] = function (put, rng) { // 铁砧
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) {
      var v = (rng.next() - 0.5) * 12;
      var c = y < 6 ? 92 : (y < 24 ? 64 : 76);
      put(x, y, c + v, c + v, c + 8 + v, 255);
    }
    for (var i = 5; i <= 26; i++) { put(i, 5, 130, 132, 140); put(i, 6, 40, 40, 46); }
    for (var k = 10; k <= 21; k++) { put(k, 22, 120, 122, 130); put(k, 23, 36, 36, 42); }
    for (var q = 0; q < 10; q++) put(4 + Math.floor(rng.next() * 24), 8 + Math.floor(rng.next() * 18), 150, 152, 160, 255);
  };

  PAINTERS[130] = function (put, rng) { // 羽毛
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 20; i++) {
      var x = 8 + Math.floor(i * 0.7);
      put(x, 6 + i, 235, 235, 240, 255);
      put(x + 1, 6 + i, 200, 200, 210, 255);
      put(x - 1, 6 + i, 250, 250, 252, 255);
    }
    for (var j = 0; j < 10; j++) put(14 + j, 24 - j, 120, 96, 60, 255);
  };

  PAINTERS[131] = function (put, rng) { // 生鸡肉
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 14; i++) for (var j = 0; j < 10; j++) put(8 + i, 9 + j, 240, 180, 180, 255);
    for (var k = 0; k < 5; k++) put(10 + k, 20 + k, 230, 160, 160);
    for (var b = 0; b < 4; b++) put(20 + b, 14 + b, 220, 140, 140);
  };

  PAINTERS[132] = function (put, rng) { // 熟鸡肉
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 14; i++) for (var j = 0; j < 10; j++) put(8 + i, 9 + j, 196, 130, 68, 255);
    for (var k = 0; k < 5; k++) put(10 + k, 20 + k, 160, 100, 50);
    for (var b = 0; b < 4; b++) put(20 + b, 14 + b, 120, 74, 40);
  };

  PAINTERS[133] = function (put, rng) { // 鸡蛋
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 7; yy <= 25; yy++) {
      var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 10, 2))) * 8);
      for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 244, 236, 214, 255);
    }
    for (var q = 0; q < 10; q++) put(10 + Math.floor(rng.next() * 12), 10 + Math.floor(rng.next() * 14), 220, 208, 180, 255);
  };

  PAINTERS[134] = function (put, rng) { // 下界岩
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) {
      var v = (rng.next() - 0.5) * 26;
      put(x, y, 104 + v, 36 + v * 0.4, 36 + v * 0.4, 255);
    }
    for (var q = 0; q < 22; q++) put(Math.floor(rng.next() * 32), Math.floor(rng.next() * 32), 60, 22, 22, 255);
  };

  PAINTERS[135] = function (put, rng) { // 灵魂沙
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) {
      var v = (rng.next() - 0.5) * 18;
      put(x, y, 92 + v, 64 + v, 40 + v, 255);
    }
    for (var f = 0; f < 8; f++) {
      var cx = 4 + Math.floor(rng.next() * 22), cy = 4 + Math.floor(rng.next() * 22);
      for (var k = 0; k < 4; k++) put(cx + k, cy + k, 40, 28, 18, 255);
    }
  };

  PAINTERS[136] = function (put, rng) { // 传送门
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) {
      var dx = (x - 16) / 16, dy = (y - 16) / 16;
      var d = Math.sqrt(dx * dx + dy * dy);
      var a = Math.max(0, 0.75 - d * 0.55);
      var swirl = Math.sin((x + y) * 0.6 + rng.next() * 0.4);
      put(x, y, 96 + swirl * 34, 24 + swirl * 18, 170 + swirl * 50, Math.floor(150 + 80 * a));
    }
  };

  PAINTERS[137] = function (put, rng) { // 打火石
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 12; i++) for (var j = 0; j < 6; j++) put(6 + i, 8 + j, 120, 120, 130, 255);
    for (var k = 0; k < 10; k++) put(12 + k, 20 - k, 92, 92, 102);
    for (var f = 0; f < 5; f++) put(20 + f, 6 + f, 210, 160, 60, 255);
    for (var q = 0; q < 4; q++) put(22 + q, 8 + q, 240, 220, 120, 255);
  };

  PAINTERS[138] = function (put, rng) { // 岩浆
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) {
      var v = Math.sin(x * 0.4 + Math.cos(y * 0.3)) * 30 + (rng.next() - 0.5) * 24;
      put(x, y, 230 + v * 0.4, 84 + v, 18 + v * 0.3, 255);
    }
    for (var q = 0; q < 14; q++) {
      var cx = Math.floor(rng.next() * 30), cy = Math.floor(rng.next() * 30);
      put(cx, cy, 255, 230, 80, 255); put(cx + 1, cy, 255, 180, 40, 255);
    }
  };

  PAINTERS[139] = function (put, rng) { // 烈焰棒
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 24; i++) {
      var x = 8 + Math.floor(i * 0.6);
      put(x, 26 - i, 240, 170, 40, 255);
      put(x + 1, 26 - i, 255, 220, 90, 255);
      put(x - 1, 26 - i, 180, 110, 20, 255);
    }
    for (var q = 0; q < 10; q++) put(6 + Math.floor(rng.next() * 16), 8 + Math.floor(rng.next() * 16), 255, 240, 160, 255);
  };

  PAINTERS[140] = function (put, rng) { // 玻璃瓶
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 10; yy <= 25; yy++) for (var xx = 11; xx <= 20; xx++) {
      if (yy < 14 && (xx < 13 || xx > 18)) continue;
      put(xx, yy, 180, 220, 235, 120);
    }
    for (var k = 0; k < 6; k++) put(14 + k, 6, 200, 230, 240, 180), put(14 + k, 7, 160, 200, 220, 150);
    for (var q = 0; q < 6; q++) put(13 + Math.floor(rng.next() * 6), 16 + Math.floor(rng.next() * 7), 220, 245, 255, 180);
  };

  PAINTERS[141] = function (put, rng) { // 水瓶
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 12; yy <= 25; yy++) for (var xx = 10; xx <= 21; xx++) put(xx, yy, 60, 130, 230, 230);
    for (var k = 0; k < 6; k++) put(13 + k, 8, 190, 220, 240, 180);
    for (var q = 0; q < 8; q++) put(11 + Math.floor(rng.next() * 10), 14 + Math.floor(rng.next() * 10), 130, 200, 255, 220);
  };

  PAINTERS[142] = function (put, rng) { // 抗火药水
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 12; yy <= 25; yy++) for (var xx = 10; xx <= 21; xx++) put(xx, yy, 220, 110, 30, 230);
    for (var k = 0; k < 6; k++) put(13 + k, 8, 230, 180, 90, 200);
    for (var q = 0; q < 8; q++) put(11 + Math.floor(rng.next() * 10), 14 + Math.floor(rng.next() * 10), 255, 180, 70, 240);
  };

  PAINTERS[143] = function (put, rng) { // 治疗药水
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 12; yy <= 25; yy++) for (var xx = 10; xx <= 21; xx++) put(xx, yy, 220, 50, 90, 230);
    for (var k = 0; k < 6; k++) put(13 + k, 8, 230, 160, 190, 200);
    for (var q = 0; q < 8; q++) put(11 + Math.floor(rng.next() * 10), 14 + Math.floor(rng.next() * 10), 255, 160, 190, 240);
  };

  PAINTERS[144] = function (put, rng) { // 烈焰粉
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 50; i++) {
      var cx = 6 + Math.floor(rng.next() * 20), cy = 6 + Math.floor(rng.next() * 20);
      put(cx, cy, 255, 200, 50, 255); put(cx + 1, cy, 240, 140, 30, 255);
    }
  };

  function bucketPainter(liquid) {
    return function (put, rng) {
      for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
      for (var yy = 10; yy <= 25; yy++) for (var xx = 8; xx <= 23; xx++) put(xx, yy, 160, 164, 172, 255);
      for (var i = 8; i <= 23; i++) { put(i, 10, 210, 214, 220); put(i, 25, 90, 94, 102); }
      for (var k = 14; k <= 17; k++) put(k, 7, 170, 174, 182);
      if (liquid === 'water') { for (var w = 11; w <= 24; w++) for (var q = 12; q <= 24; q++) put(w, q, 50, 120, 220, 230); }
      if (liquid === 'lava') { for (var w2 = 11; w2 <= 24; w2++) for (var q2 = 12; q2 <= 24; q2++) put(w2, q2, 240, 110, 20, 255); }
    };
  }
  PAINTERS[145] = bucketPainter(null);
  PAINTERS[146] = bucketPainter('water');
  PAINTERS[147] = bucketPainter('lava');

  PAINTERS[148] = function (put, rng) { // 下界砖
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) {
      var v = (rng.next() - 0.5) * 14;
      put(x, y, 86 + v, 38 + v * 0.5, 38 + v * 0.5, 255);
    }
    for (var b = 0; b < 32; b += 8) {
      for (var i = 0; i < 32; i++) { put(i, b, 48, 20, 20, 255); put(i, (b + 7) % 32, 48, 20, 20, 255); }
      for (var j = b; j < b + 8; j++) put((b / 8 % 2 === 0 ? 12 : 20), j, 48, 20, 20, 255);
    }
  };

  PAINTERS[149] = function (put, rng) { // 糖
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 70; i++) {
      var x = 6 + Math.floor(rng.next() * 20), y = 6 + Math.floor(rng.next() * 20);
      put(x, y, 245, 245, 250, 255); put(x + 1, y, 220, 220, 228, 255);
    }
  };

  PAINTERS[150] = function (put, rng) { // 萤石粉
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 60; i++) {
      var x = 5 + Math.floor(rng.next() * 22), y = 5 + Math.floor(rng.next() * 22);
      put(x, y, 250, 220, 90, 255); put(x + 1, y + 1, 190, 150, 50, 255);
    }
  };

  PAINTERS[151] = function (put, rng) { // 迅捷药水
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 12; yy <= 25; yy++) for (var xx = 10; xx <= 21; xx++) put(xx, yy, 50, 200, 210, 230);
    for (var k = 0; k < 6; k++) put(13 + k, 8, 180, 240, 240, 200);
    for (var q = 0; q < 8; q++) put(11 + Math.floor(rng.next() * 10), 14 + Math.floor(rng.next() * 10), 170, 255, 255, 240);
  };

  PAINTERS[152] = function (put, rng) { // 力量药水
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 12; yy <= 25; yy++) for (var xx = 10; xx <= 21; xx++) put(xx, yy, 140, 40, 40, 230);
    for (var k = 0; k < 6; k++) put(13 + k, 8, 220, 150, 150, 200);
    for (var q = 0; q < 8; q++) put(11 + Math.floor(rng.next() * 10), 14 + Math.floor(rng.next() * 10), 240, 130, 130, 240);
  };

  PAINTERS[153] = function (put, rng) { // 末影珍珠
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 7; yy <= 25; yy++) {
      var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 10, 2))) * 8);
      for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 30, 70, 66, 255);
    }
    for (var q = 0; q < 10; q++) put(10 + Math.floor(rng.next() * 12), 10 + Math.floor(rng.next() * 14), 110, 230, 200, 255);
    for (var k = 0; k < 6; k++) put(12 + k, 12 + k, 170, 255, 230, 255);
  };

  PAINTERS[154] = function (put, rng) { // 末地石
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) {
      var v = (rng.next() - 0.5) * 18;
      put(x, y, 228 + v, 226 + v, 176 + v, 255);
    }
    for (var q = 0; q < 20; q++) put(Math.floor(rng.next() * 32), Math.floor(rng.next() * 32), 190, 188, 140, 255);
  };

  PAINTERS[155] = function (put, rng) { // 末地传送门
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) {
      var v = (rng.next() - 0.5) * 20;
      put(x, y, 30 + v, 12 + v, 48 + v, 255);
    }
    for (var k = 0; k < 18; k++) {
      var cx = Math.floor(rng.next() * 30), cy = Math.floor(rng.next() * 30);
      put(cx, cy, 150, 80, 220, 255); put(cx + 1, cy + 1, 90, 50, 160, 255);
    }
  };

  PAINTERS[156] = function (put, rng) { // 末影之眼
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 8; yy <= 24; yy++) {
      var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 9, 2))) * 7);
      for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 30, 150, 100, 255);
    }
    for (var q = 0; q < 10; q++) put(11 + Math.floor(rng.next() * 10), 11 + Math.floor(rng.next() * 10), 180, 255, 210, 255);
    for (var k = 0; k < 4; k++) put(14 + k, 14 + k, 230, 255, 240, 255);
  };

  PAINTERS[157] = function (put, rng) { // 骨头
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 20; i++) {
      put(8 + i, 25 - i, 235, 232, 218, 255);
      put(9 + i, 25 - i, 200, 196, 180, 255);
    }
    for (var k = 0; k < 5; k++) { put(5 + k, 22 + k, 230, 228, 215); put(6 + k, 21 + k, 230, 228, 215); }
    for (var q = 0; q < 5; q++) { put(25 + q, 4 + q, 230, 228, 215); put(24 + q, 5 + q, 230, 228, 215); }
  };

  PAINTERS[160] = function (put, rng) { // 龙蛋（物品）
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) {
      var v = (rng.next() - 0.5) * 12;
      put(x, y, 28 + v, 20 + v, 42 + v, 255);
    }
    for (var q = 0; q < 18; q++) {
      var cx = Math.floor(rng.next() * 28), cy = Math.floor(rng.next() * 28);
      put(cx, cy, 150, 80, 220, 255); put(cx + 1, cy + 1, 90, 40, 150, 255);
    }
  };

  PAINTERS[159] = function (put, rng) { // 鞘翅
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 14; i++) for (var j = 0; j < 8; j++) put(5 + i, 8 + j, 120, 118, 126, 255);
    for (var k = 0; k < 14; k++) for (var q = 0; q < 8; q++) put(13 + k, 15 + q, 104, 102, 112, 255);
    for (var t = 0; t < 6; t++) put(9 + t, 6 + t, 170, 168, 178, 255);
    for (var w = 0; w < 6; w++) put(23 + w, 14 + w, 170, 168, 178, 255);
  };

  PAINTERS[161] = function (put, rng) { // 潜影壳
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 8; i < 24; i++) for (var j = 8; j < 24; j++) {
      var v = (rng.next() - 0.5) * 14;
      put(i, j, 150 + v, 110 + v, 170 + v, 255);
    }
    for (var k = 0; k < 8; k++) put(9 + k, 9 + k, 90, 60, 110, 255);
  };

  PAINTERS[162] = function (put, rng) { // 潜影盒
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) {
      var v = (rng.next() - 0.5) * 14;
      put(x, y, 150 + v, 90 + v, 160 + v, 255);
    }
    for (var i = 4; i <= 27; i++) { put(i, 4, 110, 60, 120); put(i, 27, 70, 36, 80); }
    for (var k = 6; k <= 25; k++) { put(4, k, 110, 60, 120); put(27, k, 70, 36, 80); }
    for (var q = 0; q < 10; q++) put(8 + Math.floor(rng.next() * 16), 8 + Math.floor(rng.next() * 16), 200, 160, 210, 255);
  };

  PAINTERS[163] = function (put, rng) { // 船
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 4; i < 28; i++) for (var j = 12; j < 20; j++) put(i, j, 132, 90, 52, 255);
    for (var k = 6; k < 26; k++) { put(k, 10, 160, 116, 70); put(k, 21, 160, 116, 70); }
    for (var q = 0; q < 8; q++) put(8 + q, 14 + q, 180, 140, 90, 255);
  };

  PAINTERS[164] = function (put, rng) { // 弩
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 22; i++) { put(6 + i, 22, 122, 86, 46); put(6 + i, 23, 90, 62, 34); }
    for (var k = 0; k < 10; k++) { put(14 + k, 12 - k, 170, 174, 182); put(14 + k, 20 + k, 170, 174, 182); }
    for (var b = 0; b < 18; b++) put(15 + b, 15, 190, 194, 200);
    for (var q = 0; q < 4; q++) put(20 + q, 10 + q, 220, 220, 226);
  };

  PAINTERS[165] = function (put, rng) { // 盾牌
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 6; i < 26; i++) for (var j = 4; j < 26; j++) {
      if (j > 20 && Math.abs(i - 16) > 26 - j) continue;
      put(i, j, 110, 74, 42, 255);
    }
    for (var k = 0; k < 20; k++) { put(7 + k, 5, 160, 120, 70); put(7 + k, 24, 160, 120, 70); }
    for (var q = 0; q < 6; q++) { put(15 + q, 8, 190, 190, 196); put(15 + q, 9, 150, 150, 156); }
    for (var f = 0; f < 6; f++) put(12 + f, 13 + f, 200, 200, 206);
  };

  PAINTERS[166] = function (put, rng) { // 蜘蛛眼
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 8; yy <= 24; yy++) { var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 8, 2))) * 7); for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 150, 30, 40, 255); }
    for (var q = 0; q < 8; q++) put(12 + Math.floor(rng.next() * 8), 12 + Math.floor(rng.next() * 8), 220, 70, 80, 255);
  };
  PAINTERS[167] = function (put, rng) { // 发酵蜘蛛眼
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 8; yy <= 24; yy++) { var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 8, 2))) * 7); for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 80, 40, 110, 255); }
    for (var q = 0; q < 8; q++) put(12 + Math.floor(rng.next() * 8), 12 + Math.floor(rng.next() * 8), 150, 90, 190, 255);
  };
  function potionPainter(put, rng, r, g, b) {
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 12; yy <= 25; yy++) { var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 19) / 7, 2))) * 7); for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, r, g, b, 255); }
    for (var k = 0; k < 6; k++) put(13, 8 + k, 210, 220, 230, 255);
    for (var q = 0; q < 6; q++) put(14 + Math.floor(rng.next() * 5), 15 + Math.floor(rng.next() * 6), 230, 255, 240, 255);
  }
  PAINTERS[168] = function (put, rng) { potionPainter(put, rng, 90, 190, 70); };
  PAINTERS[169] = function (put, rng) { potionPainter(put, rng, 70, 80, 160); };

  PAINTERS[170] = function (put, rng) { // 黏液球
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 7; yy <= 25; yy++) { var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 10, 2))) * 9); for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 90, 190, 80, 255); }
    for (var q = 0; q < 10; q++) put(11 + Math.floor(rng.next() * 10), 11 + Math.floor(rng.next() * 10), 170, 240, 150, 255);
  };

  PAINTERS[171] = function (put, rng) { // 恶魂之泪
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 6; yy <= 26; yy++) { var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 11, 2))) * 7); for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 200, 225, 240, 255); }
    for (var q = 0; q < 8; q++) put(12 + Math.floor(rng.next() * 8), 12 + Math.floor(rng.next() * 8), 240, 250, 255, 255);
  };

  PAINTERS[172] = function (put, rng) { // 金苹果
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 7; yy <= 25; yy++) { var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 10, 2))) * 9); for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 230, 190, 50, 255); }
    for (var i = 0; i < 4; i++) put(15 + i, 4 + i, 120, 80, 30, 255);
    for (var q = 0; q < 10; q++) put(10 + Math.floor(rng.next() * 12), 10 + Math.floor(rng.next() * 14), 255, 230, 120, 255);
  };
  PAINTERS[173] = function (put, rng) { // 再生药水
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 12; yy <= 25; yy++) { var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 19) / 7, 2))) * 7); for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 90, 220, 130, 255); }
    for (var k = 0; k < 6; k++) put(13, 8 + k, 210, 220, 230, 255);
    for (var q = 0; q < 6; q++) put(14 + Math.floor(rng.next() * 5), 15 + Math.floor(rng.next() * 6), 220, 255, 230, 255);
  };

  PAINTERS[174] = function (put, rng) { // 鞍
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 6; i < 26; i++) for (var j = 10; j < 22; j++) put(i, j, 100, 60, 30, 255);
    for (var k = 0; k < 16; k++) { put(8 + k, 9, 150, 95, 45); put(8 + k, 22, 80, 45, 20); }
    for (var q = 0; q < 6; q++) { put(10 + q, 12 + q, 200, 160, 70); put(20 - q, 12 + q, 200, 160, 70); }
  };

  PAINTERS[175] = function (put, rng) { // 凋灵骷髅头
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 8; i < 24; i++) for (var j = 8; j < 24; j++) { var v = (rng.next() - 0.5) * 12; put(i, j, 40 + v, 40 + v, 46 + v, 255); }
    for (var k = 0; k < 6; k++) { put(11 + k, 13, 20, 20, 22); put(16 + k, 13, 20, 20, 22); }
  };

  PAINTERS[176] = function (put, rng) { // 下界之星
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 6; yy <= 26; yy++) { var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 11, 2))) * 8); for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 230, 235, 240, 255); }
    for (var i = 0; i < 6; i++) { put(16 - i, 16 - i, 255, 255, 255); put(16 + i, 16 - i, 255, 255, 255); put(16 - i, 16 + i, 255, 255, 255); put(16 + i, 16 + i, 255, 255, 255); }
    for (var q = 0; q < 10; q++) put(10 + Math.floor(rng.next() * 12), 10 + Math.floor(rng.next() * 12), 180, 200, 255, 255);
  };

  PAINTERS[177] = function (put, rng) { // 墨囊
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 7; yy <= 25; yy++) { var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 10, 2))) * 8); for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 25, 25, 32, 255); }
    for (var q = 0; q < 8; q++) put(11 + Math.floor(rng.next() * 10), 11 + Math.floor(rng.next() * 10), 70, 70, 90, 255);
    for (var k = 0; k < 5; k++) put(15, 9 + k, 50, 50, 65, 255);
  };

  PAINTERS[178] = function (put, rng) { // 盔甲架
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 6; i < 12; i++) for (var j = 6; j < 26; j++) put(i, j, 180, 150, 90, 255);
    for (var k = 12; k < 26; k++) for (var q = 10; q < 22; q++) put(k, q, 200, 170, 105, 255);
    for (var t = 0; t < 8; t++) put(20 + t, 8 + t, 170, 140, 85, 255);
  };

  PAINTERS[179] = function (put, rng) { // 信标
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 30, 60, 62, 255);
    for (var i = 4; i < 28; i++) { put(i, 4, 120, 240, 220); put(i, 27, 60, 180, 170); put(4, i, 120, 240, 220); put(27, i, 60, 180, 170); }
    for (var q = 8; q < 24; q++) { put(q, 8, 80, 200, 190); put(q, 23, 50, 150, 145); put(8, q, 80, 200, 190); put(23, q, 50, 150, 145); }
    for (var k = 0; k < 8; k++) put(16, 10 + k, 220, 255, 250, 255);
  };

  PAINTERS[180] = function (put, rng) { // 酿造台
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 40, 30, 26, 255);
    for (var i = 4; i < 28; i++) for (var j = 20; j < 27; j++) put(i, j, 120, 90, 62, 255);
    for (var k = 8; k < 24; k++) for (var q = 6; q < 11; q++) put(k, q, 90, 90, 96, 255);
    for (var t = 0; t < 6; t++) { put(10 + t, 11, 210, 160, 80); put(10 + t, 12, 170, 120, 60); }
    for (var b = 0; b < 4; b++) put(18, 14 + b, 70, 70, 78, 255);
  };

  PAINTERS[181] = function (put, rng) { // 三叉戟
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 0; i < 20; i++) { put(8 + i, 22 - i, 130, 140, 150); put(9 + i, 22 - i, 90, 100, 110); }
    for (var k = 0; k < 6; k++) { put(24 + k, 2 + k, 180, 190, 200); put(24 + k, 3 + k, 120, 130, 140); }
    for (var q = 0; q < 5; q++) { put(20, 2 + q, 150, 160, 170); put(28, 6 + q, 150, 160, 170); }
  };

  PAINTERS[179] = function (put, rng) { // 信标
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 30, 60, 62, 255);
    for (var i = 4; i < 28; i++) { put(i, 4, 120, 240, 220); put(i, 27, 60, 180, 170); put(4, i, 120, 240, 220); put(27, i, 60, 180, 170); }
    for (var q = 8; q < 24; q++) { put(q, 8, 80, 200, 190); put(q, 23, 50, 150, 145); put(8, q, 80, 200, 190); put(23, q, 50, 150, 145); }
    for (var k = 0; k < 8; k++) put(16, 10 + k, 220, 255, 250, 255);
  };

  PAINTERS[182] = function (put, rng) { // 物品展示框
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 4; i < 28; i++) for (var j = 4; j < 28; j++) put(i, j, 120, 84, 48, 255);
    for (var k = 8; k < 24; k++) for (var q = 8; q < 24; q++) put(k, q, 50, 36, 24, 255);
  };

  PAINTERS[183] = function (put, rng) { // 书架
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 120, 84, 48, 255);
    for (var sy = 2; sy < 32; sy += 8) {
      for (var sx = 2; sx < 30; sx++) put(sx, sy, 90, 60, 34, 255);
      for (var b = 0; b < 6; b++) {
        var bx = 3 + b * 4;
        put(bx, sy + 2, 190, 60, 60); put(bx + 1, sy + 2, 60, 120, 190); put(bx, sy + 3, 60, 140, 80);
      }
    }
  };

  PAINTERS[184] = function (put, rng) { // 绿宝石
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 4; yy <= 27; yy++) { var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 12, 2))) * 7); for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 40, 200, 110, 255); }
    for (var q = 0; q < 8; q++) put(11 + Math.floor(rng.next() * 10), 9 + Math.floor(rng.next() * 14), 160, 255, 190, 255);
    for (var i = 0; i < 5; i++) { put(14 + i, 8 + i, 210, 255, 220); put(14 - i, 8 + i, 210, 255, 220); }
  };

  PAINTERS[185] = function (put, rng) { // 指南针
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 6; yy <= 26; yy++) { var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 10, 2))) * 9); for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 170, 170, 178, 255); }
    for (var k = 0; k < 10; k++) { put(16, 6 + k, 220, 60, 60, 255); put(16, 25 - k, 240, 240, 245, 255); }
  };
  PAINTERS[186] = function (put, rng) { // 时钟
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 5; yy <= 27; yy++) { var half = Math.floor(Math.sqrt(Math.max(0, 1 - Math.pow((yy - 16) / 11, 2))) * 10); for (var xx = 16 - half; xx <= 16 + half; xx++) put(xx, yy, 210, 180, 65, 255); }
    for (var q = 0; q < 8; q++) { put(16, 16 - q, 40, 30, 20, 255); put(16 + q, 16, 40, 30, 20, 255); }
  };

  PAINTERS[187] = function (put, rng) { // 烟花火箭
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var i = 12; i < 20; i++) for (var j = 12; j < 26; j++) put(i, j, 200, 60, 60, 255);
    for (var k = 12; k < 20; k++) for (var q = 20; q < 24; q++) put(k, q, 240, 240, 245, 255);
    for (var t = 0; t < 5; t++) put(15 + t, 8 - t, 250, 210, 70, 255);
    for (var w = 0; w < 4; w++) put(13 + w * 2, 5, 255, 255, 255, 255);
  };

  PAINTERS[188] = function (put, rng) { // 不死图腾
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) put(x, y, 0, 0, 0, 0);
    for (var yy = 4; yy <= 27; yy++) for (var xx = 12; xx <= 19; xx++) put(xx, yy, 220, 180, 60, 255);
    for (var i = 0; i < 8; i++) { put(15, 5 + i * 2, 90, 200, 120, 255); put(16, 6 + i * 2, 90, 200, 120, 255); }
    put(12, 10, 240, 90, 90); put(19, 10, 240, 90, 90);
    put(10, 14, 220, 180, 60); put(21, 14, 220, 180, 60);
  };

  T.PAINTERS = PAINTERS;

  T.buildAtlas = function () {
    var atlas = newCanvas(AT.SIZE, AT.SIZE);
    var ctx = atlas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    for (var i = 0; i < PAINTERS.length; i++) {
      if (!PAINTERS[i]) continue;
      var tc = tileCanvas(PAINTERS[i], 0x5EED + i * 7919);
      var col = i % AT.GRID, row = (i / AT.GRID) | 0;
      var bx = col * AT.CELL + AT.PAD, by = row * AT.CELL + AT.PAD;
      var S = AT.TILE, P = AT.PAD;
      ctx.drawImage(tc, bx, by);
      // 边缘复制填充, 保证 mipmap 不渗色
      ctx.drawImage(tc, 0, 0, S, 1, bx, by - P, S, P);
      ctx.drawImage(tc, 0, S - 1, S, 1, bx, by + S, S, P);
      ctx.drawImage(tc, 0, 0, 1, S, bx - P, by, P, S);
      ctx.drawImage(tc, S - 1, 0, 1, S, bx + S, by, P, S);
      ctx.drawImage(tc, 0, 0, 1, 1, bx - P, by - P, P, P);
      ctx.drawImage(tc, S - 1, 0, 1, 1, bx + S, by - P, P, P);
      ctx.drawImage(tc, 0, S - 1, 1, 1, bx - P, by + S, P, P);
      ctx.drawImage(tc, S - 1, S - 1, 1, 1, bx + S, by + S, P, P);
    }
    T.atlasCanvas = atlas;
    return atlas;
  };

  // 把某个纹理画到 2D canvas 上 (用于物品栏图标)
  T.drawIcon = function (ctx, tile, x, y, size) {
    var atlas = T.atlasCanvas;
    if (!atlas) return;
    var r = AT.iconRect(tile);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(atlas, r[0], r[1], r[2], r[3], x, y, size, size);
  };
})(typeof window !== 'undefined' ? window : globalThis);
