/* VoxelCraft - util.js
 * 数学 / 随机数 / Perlin 噪声 / 矩阵
 * 该文件不依赖 DOM，可在 Node 中加载测试。
 */
(function (root) {
  'use strict';
  var VC = root.VC = root.VC || {};
  var U = VC.Util = {};

  U.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  U.smooth = function (e0, e1, x) { var t = U.clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  U.mod = function (a, n) { return ((a % n) + n) % n; };
  U.fract = function (v) { return v - Math.floor(v); };

  // 字符串种子 -> 32 位无符号整数
  U.strSeed = function (str) {
    str = String(str == null ? '' : str);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  };

  // ---------------- 随机数 ----------------
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  U.mulberry32 = mulberry32;

  function RNG(seed) { this._r = mulberry32((seed >>> 0) || 1); }
  RNG.prototype.next = function () { return this._r(); };
  RNG.prototype.int = function (n) { return Math.floor(this._r() * n); };
  RNG.prototype.range = function (a, b) { return a + (b - a) * this._r(); };
  RNG.prototype.chance = function (p) { return this._r() < p; };
  RNG.prototype.pick = function (arr) { return arr[Math.floor(this._r() * arr.length)]; };
  VC.RNG = RNG;

  // ---------------- 哈希 ----------------
  function hash3(x, y, z, seed) {
    var h = (seed | 0) ^ 0x9E3779B9;
    h = Math.imul(h ^ (x | 0), 0x85EBCA6B); h ^= h >>> 13;
    h = Math.imul(h ^ (y | 0), 0xC2B2AE35); h ^= h >>> 16;
    h = Math.imul(h ^ (z | 0), 0x27D4EB2D); h ^= h >>> 15;
    return h >>> 0;
  }
  U.hash = hash3;
  U.hash01 = function (x, y, z, seed) { return (hash3(x, y, z, seed) >>> 8) / 16777216; };
  U.hash2 = function (x, z, seed) { return hash3(x, 0, z, seed); };
  U.hash201 = function (x, z, seed) { return (hash3(x, 0, z, seed) >>> 8) / 16777216; };

  // ---------------- Perlin 噪声 ----------------
  function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  var GRAD3 = [
    [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
    [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
    [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]
  ];

  function Perlin(seed) {
    var rng = new RNG(seed);
    var p = new Uint8Array(256);
    for (var i = 0; i < 256; i++) p[i] = i;
    for (var i2 = 255; i2 > 0; i2--) {
      var j = rng.int(i2 + 1);
      var t = p[i2]; p[i2] = p[j]; p[j] = t;
    }
    var perm = this.perm = new Uint8Array(512);
    for (var k = 0; k < 512; k++) perm[k] = p[k & 255];
  }
  VC.Perlin = Perlin;

  Perlin.prototype.noise2 = function (x, y) {
    var X = Math.floor(x), Y = Math.floor(y);
    x -= X; y -= Y;
    X &= 255; Y &= 255;
    var u = fade(x), v = fade(y);
    var p = this.perm;
    var aa = p[p[X] + Y], ab = p[p[X] + Y + 1];
    var ba = p[p[X + 1] + Y], bb = p[p[X + 1] + Y + 1];
    function g(h, gx, gy) {
      h &= 7;
      var gu = h < 4 ? gx : gy;
      var gv = h < 4 ? gy : gx;
      return ((h & 1) ? -gu : gu) + ((h & 2) ? -gv : gv);
    }
    var x1 = U.lerp(g(aa, x, y), g(ba, x - 1, y), u);
    var x2 = U.lerp(g(ab, x, y - 1), g(bb, x - 1, y - 1), u);
    return U.lerp(x1, x2, v) * 0.9;
  };

  Perlin.prototype.noise3 = function (x, y, z) {
    var X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    x -= X; y -= Y; z -= Z;
    X &= 255; Y &= 255; Z &= 255;
    var u = fade(x), v = fade(y), w = fade(z);
    var p = this.perm;
    var A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z;
    var B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
    function dot(h, dx, dy, dz) {
      var g = GRAD3[h % 12];
      return g[0] * dx + g[1] * dy + g[2] * dz;
    }
    var x1 = U.lerp(dot(p[AA], x, y, z), dot(p[BA], x - 1, y, z), u);
    var x2 = U.lerp(dot(p[AB], x, y - 1, z), dot(p[BB], x - 1, y - 1, z), u);
    var y1 = U.lerp(x1, x2, v);
    var x3 = U.lerp(dot(p[AA + 1], x, y, z - 1), dot(p[BA + 1], x - 1, y, z - 1), u);
    var x4 = U.lerp(dot(p[AB + 1], x, y - 1, z - 1), dot(p[BB + 1], x - 1, y - 1, z - 1), u);
    var y2 = U.lerp(x3, x4, v);
    return U.lerp(y1, y2, w) * 0.85;
  };

  Perlin.prototype.fbm2 = function (x, y, oct, lac, gain) {
    oct = oct || 4; lac = lac || 2; gain = gain || 0.5;
    var amp = 1, freq = 1, sum = 0, norm = 0;
    for (var i = 0; i < oct; i++) {
      sum += this.noise2(x * freq, y * freq) * amp;
      norm += amp;
      amp *= gain; freq *= lac;
    }
    return sum / norm;
  };

  Perlin.prototype.fbm3 = function (x, y, z, oct, lac, gain) {
    oct = oct || 4; lac = lac || 2; gain = gain || 0.5;
    var amp = 1, freq = 1, sum = 0, norm = 0;
    for (var i = 0; i < oct; i++) {
      sum += this.noise3(x * freq, y * freq, z * freq) * amp;
      norm += amp;
      amp *= gain; freq *= lac;
    }
    return sum / norm;
  };

  // 山脊噪声: 0..1
  Perlin.prototype.ridge2 = function (x, y, oct) {
    oct = oct || 4;
    var amp = 1, freq = 1, sum = 0, norm = 0;
    for (var i = 0; i < oct; i++) {
      var n = 1 - Math.abs(this.noise2(x * freq, y * freq));
      sum += n * n * amp;
      norm += amp;
      amp *= 0.5; freq *= 2;
    }
    return sum / norm;
  };

  // ---------------- 矩阵 (列主序, 与 WebGL 一致) ----------------
  var M4 = VC.Mat4 = {};

  M4.identity = function () {
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  };

  M4.perspective = function (fovy, aspect, near, far) {
    var f = 1.0 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  };

  M4.multiply = function (a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) {
      for (var r = 0; r < 4; r++) {
        o[c * 4 + r] =
          a[r] * b[c * 4] +
          a[4 + r] * b[c * 4 + 1] +
          a[8 + r] * b[c * 4 + 2] +
          a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  };

  M4.lookAt = function (eye, center, up) {
    var zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    var zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;
    var xx = up[1] * zz - up[2] * zy;
    var xy = up[2] * zx - up[0] * zz;
    var xz = up[0] * zy - up[1] * zx;
    var xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl; xy /= xl; xz /= xl;
    var yx = zy * xz - zz * xy;
    var yy = zz * xx - zx * xz;
    var yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1
    ]);
  };

  M4.invert = function (m) {
    var a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
    var a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
    var a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
    var a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
    var b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
    var b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
    var b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
    var b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    var det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null;
    det = 1.0 / det;
    var o = new Float32Array(16);
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return o;
  };

  M4.transformPoint = function (m, p) {
    var x = p[0], y = p[1], z = p[2], w = p[3] == null ? 1 : p[3];
    var ow = m[3] * x + m[7] * y + m[11] * z + m[15] * w;
    var ox = m[0] * x + m[4] * y + m[8] * z + m[12] * w;
    var oy = m[1] * x + m[5] * y + m[9] * z + m[13] * w;
    var oz = m[2] * x + m[6] * y + m[10] * z + m[14] * w;
    return [ox / ow, oy / ow, oz / ow];
  };

  // 归一化工具
  U.normalize3 = function (x, y, z) {
    var l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };
})(typeof window !== 'undefined' ? window : globalThis);
