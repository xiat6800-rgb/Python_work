/* ============================================================================
 * 披萨小店 · Pizza Panic  —  单文件 3D 披萨店小游戏
 *  无外部资源：3D 用 three.js（已内联），音效用 WebAudio 合成，贴图用 Canvas。
 * ==========================================================================*/
(function () {
  'use strict';

  /* ---------------------------------------------------------------- 基础工具 */
  var $ = function (s) { return document.querySelector(s); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function seeded(i) {
    var x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  var TIPS = ['蘑菇', '青椒', '香肠', '玉米'];
  var TIP_COLOR = { '蘑菇': 0xe8c894, '青椒': 0x6bbd42, '香肠': 0xb54b33, '玉米': 0xf5bf2e };
  var TIP_HEX = { '蘑菇': '#d9b478', '青椒': '#6bbd42', '香肠': '#b54b33', '玉米': '#f5bf2e' };
  var FRY = ['薯条', '炸鸡块'];
  var DRINKS = ['可乐', '果汁'];

  /* ---------------------------------------------------------------- 音效引擎 */
  var AU = {
    ctx: null, master: null, muted: false, ready: false,
    init: function () {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (e) { return; }
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.ready = true;
    },
    setMute: function (m) {
      this.muted = m;
      if (this.master) this.master.gain.value = m ? 0 : 0.5;
    },
    tone: function (o) {
      if (!this.ready || this.muted) return;
      var ctx = this.ctx, t0 = ctx.currentTime + (o.at || 0);
      var osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.freq, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.dur);
      var peak = o.vol == null ? 0.22 : o.vol;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + (o.atk || 0.012));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      osc.connect(g); g.connect(this.master);
      osc.start(t0); osc.stop(t0 + o.dur + 0.05);
    },
    noise: function (o) {
      if (!this.ready || this.muted) return;
      var ctx = this.ctx, t0 = ctx.currentTime + (o.at || 0);
      var dur = o.dur || 0.3, len = Math.floor(ctx.sampleRate * dur);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ctx.createBufferSource(); src.buffer = buf;
      var f = ctx.createBiquadFilter();
      f.type = o.filter || 'lowpass';
      f.frequency.setValueAtTime(o.freq || 1400, t0);
      if (o.freqTo) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.freqTo), t0 + dur);
      var g = ctx.createGain();
      g.gain.setValueAtTime(o.vol == null ? 0.18 : o.vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0);
    },
    click: function () { this.tone({ freq: 620, dur: 0.07, type: 'square', vol: 0.09 }); },
    roll: function () { this.noise({ dur: 0.5, freq: 700, freqTo: 240, vol: 0.12, filter: 'bandpass' }); },
    pour: function () { this.noise({ dur: 0.45, freq: 1100, freqTo: 420, vol: 0.12 }); },
    plop: function () { this.tone({ freq: 400, to: 160, dur: 0.13, type: 'sine', vol: 0.18 }); },
    clank: function () {
      this.tone({ freq: 900, to: 520, dur: 0.12, type: 'square', vol: 0.1 });
      this.noise({ dur: 0.15, freq: 2600, vol: 0.07, filter: 'highpass' });
    },
    /* 烤熟：清脆双音 */
    cooked: function () {
      this.tone({ freq: 880, dur: 0.15, type: 'triangle', vol: 0.2 });
      this.tone({ freq: 1320, dur: 0.3, type: 'triangle', vol: 0.17, at: 0.11 });
    },
    /* 烤焦：刺耳蜂鸣 */
    burnt: function () {
      this.tone({ freq: 240, to: 110, dur: 0.4, type: 'sawtooth', vol: 0.18 });
      this.tone({ freq: 175, to: 85, dur: 0.4, type: 'square', vol: 0.11, at: 0.05 });
      this.noise({ dur: 0.4, freq: 900, freqTo: 200, vol: 0.09 });
    },
    /* 出餐：欢快琶音 */
    serve: function () {
      var n = [523.25, 659.25, 783.99, 1046.5], i;
      for (i = 0; i < n.length; i++) this.tone({ freq: n[i], dur: 0.22, type: 'triangle', vol: 0.15, at: i * 0.07 });
    },
    coin: function () {
      this.tone({ freq: 1180, dur: 0.08, type: 'square', vol: 0.1 });
      this.tone({ freq: 1560, dur: 0.16, type: 'square', vol: 0.09, at: 0.07 });
    },
    angry: function () { this.tone({ freq: 340, to: 120, dur: 0.35, type: 'sawtooth', vol: 0.15 }); },
    arrive: function () {
      this.tone({ freq: 1046, dur: 0.15, type: 'sine', vol: 0.15 });
      this.tone({ freq: 784, dur: 0.26, type: 'sine', vol: 0.15, at: 0.13 });
    },
    warn: function () { this.tone({ freq: 1046, dur: 0.1, type: 'triangle', vol: 0.11 }); },
    fail: function () { this.tone({ freq: 300, to: 160, dur: 0.22, type: 'square', vol: 0.11 }); },
    trash: function () { this.noise({ dur: 0.26, freq: 900, freqTo: 250, vol: 0.11, filter: 'bandpass' }); }
  };

  /* ---------------------------------------------------------------- 三维场景 */
  var canvas = $('#scene');
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    $('#panelBox').innerHTML = '<h2>无法启动 3D</h2><p>你的浏览器似乎不支持 WebGL，请更换浏览器或开启硬件加速。</p>';
    return;
  }
  renderer.outputEncoding = THREE.sRGBEncoding;

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe8c896);
  scene.fog = new THREE.Fog(0xe8c896, 34, 70);

  var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  var camPos = new THREE.Vector3(0, 5, 10);
  var camLook = new THREE.Vector3(0, 1.8, -1.2);
  var camGoalPos = camPos.clone(), camGoalLook = camLook.clone();
  var camAz = 0, camAzTarget = 0;

  /* ---------------- 布局：宽屏横排 / 窄屏三排 ---------------------- */
  var COUNTER_Y = 1.12;
  var LAYOUTS = {
    wide: {
      counterW: 10.8, counterD: 1.8, counterZ: 0,
      fov: 40, pitch: 0.36, yaw: 0,
      custScale: 1.45, platH: 1.72,
      slots: [[-2.75, -2.3], [0.15, -2.3], [3.05, -2.3]],
      plat: { w: 9.9, d: 3.0, z: -2.35 },
      st: {
        trash: [-4.85, -0.42],
        dough: [-4.0, 0.05],
        sauce: [-3.2, 0.05],
        toppings: [-2.35, 0.05],
        prep: [-1.25, 0.05],
        rack: [0.15, -0.42],
        tray: [0.15, 0.52],
        oven: [1.7, 0.05],
        fryer: [3.05, 0.05],
        drink: [4.2, 0.05]
      }
    },
    narrow: {
      /* 窄屏：台面纵深排布（沿 z 轴），画面高窄、符合竖屏比例 */
      counterW: 4.8, counterD: 5.8, counterZ: 0.35,
      fov: 52, pitch: 0.78, yaw: 0,
      custScale: 1.75, platH: 1.15,
      slots: [[-1.85, -3.25], [0, -3.45], [1.85, -3.25]],
      plat: { w: 5.4, d: 2.0, z: -3.3 },
      st: {
        dough: [-1.3, 2.35],
        sauce: [1.3, 2.35],
        toppings: [-1.3, 1.3],
        prep: [1.3, 1.3],
        oven: [-1.3, 0.25],
        fryer: [1.3, 0.25],
        drink: [-1.3, -0.8],
        rack: [1.3, -0.8],
        tray: [0, -1.65],
        trash: [2.1, 2.35]
      }
    }
  };
  var L = LAYOUTS.wide;
  var NARROW = false;
  var currentMode = null;

  /* 光照：暖色但不过曝 */
  scene.add(new THREE.HemisphereLight(0xffeed2, 0xa9713f, 0.5));
  var key = new THREE.DirectionalLight(0xfff0cc, 0.62);
  key.position.set(5, 9, 7);
  scene.add(key);
  var rim = new THREE.DirectionalLight(0xb6cfff, 0.22);
  rim.position.set(-7, 5, -5);
  scene.add(rim);

  var gradTex = (function () {
    var c = document.createElement('canvas'); c.width = 3; c.height = 1;
    var g = c.getContext('2d');
    g.fillStyle = '#6e6e6e'; g.fillRect(0, 0, 1, 1);
    g.fillStyle = '#c2c2c2'; g.fillRect(1, 0, 1, 1);
    g.fillStyle = '#ffffff'; g.fillRect(2, 0, 1, 1);
    var t = new THREE.CanvasTexture(c);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    return t;
  })();

  function toon(color, opts) {
    opts = opts || {};
    var m = new THREE.MeshToonMaterial({ color: color, gradientMap: gradTex });
    if (opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.ei || 0.4; }
    if (opts.transparent) { m.transparent = true; m.opacity = opts.opacity == null ? 1 : opts.opacity; }
    return m;
  }
  function mesh(geo, mat, x, y, z) {
    var m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    scene.add(m);
    return m;
  }
  function box(w, h, d, mat, x, y, z) { return mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z); }
  function cyl(rt, rb, h, mat, x, y, z, seg) { return mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 18), mat, x, y, z); }
  function sph(r, mat, x, y, z, seg) { return mesh(new THREE.SphereGeometry(r, seg || 18, seg || 12), mat, x, y, z); }

  var M = {
    wall: toon(0xf0d3a4),
    wallTile: toon(0xd9a166),
    floor: toon(0xdcc08a),
    counterTop: toon(0xc07f42),
    counterBody: toon(0xf7ead2),
    counterTrim: toon(0x3f7fb4),
    wood: toon(0xb0703a),
    dark: toon(0x4a3a30),
    metal: toon(0xa8b4bd),
    steel: toon(0x85919a),
    oil: toon(0xd3a032),
    paper: toon(0xfdf6e6),
    sauce: toon(0xcf3a24),
    cheese: toon(0xffca4a)
  };

  /* --------------------------------------------------------- 场景背景 */
  (function () {
    var f = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), M.floor);
    f.rotation.x = -Math.PI / 2; f.position.y = -0.001; scene.add(f);
    var lineMat = new THREE.MeshBasicMaterial({ color: 0xd3ab74, transparent: true, opacity: 0.55 });
    for (var i = -14; i <= 14; i++) {
      var a = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 30), lineMat);
      a.rotation.x = -Math.PI / 2; a.position.set(i * 1.8, 0.002, 0); scene.add(a);
      var b = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 30), lineMat);
      b.rotation.x = -Math.PI / 2; b.position.set(0, 0.002, i * 1.8); scene.add(b);
    }
  })();

  (function () {
    box(40, 10, 0.4, M.wall, 0, 5, -7.6);
    for (var x = -16; x <= 16; x += 2.2) box(0.07, 8, 0.07, M.wallTile, x, 4.5, -7.38);
    box(40, 0.15, 0.1, M.wallTile, 0, 2.9, -7.38);
    box(40, 0.15, 0.1, M.wallTile, 0, 6.6, -7.38);
    // 搁板
    box(8, 0.18, 0.85, M.wood, -3.4, 4.2, -6.95);
    var jarC = [0xef9c34, 0x5fb356, 0xdd7148, 0x6f9ad8, 0xe3b333];
    for (var i = 0; i < 5; i++) {
      cyl(0.21, 0.23, 0.5, toon(jarC[i]), -6.4 + i * 1.5, 4.55, -6.95, 14);
      cyl(0.23, 0.23, 0.1, M.paper, -6.4 + i * 1.5, 4.85, -6.95, 14);
    }
    box(5, 0.18, 0.85, M.wood, 5.2, 4.2, -6.95);
    for (var j = 0; j < 4; j++) cyl(0.24, 0.24, 0.34, toon(0xf0e3c8), 3.6 + j * 1.05, 4.46, -6.95, 14);
    // 窗
    box(5, 2.6, 0.2, toon(0xffe49a), 0.6, 5.9, -7.35);
    box(5.3, 0.2, 0.34, M.wood, 0.6, 4.55, -7.3);
    box(5.3, 0.2, 0.34, M.wood, 0.6, 7.25, -7.3);
    box(0.18, 2.7, 0.34, M.wood, 0.6, 5.9, -7.3);
    // 绿植
    cyl(0.32, 0.26, 0.48, toon(0xc87048), -10.4, 0.24, -6.6, 14);
    for (var k = 0; k < 5; k++) {
      var lf = sph(0.5, toon(0x55a84a), -10.4 + (seeded(k) - 0.5) * 0.8, 0.85 + seeded(k + 9) * 0.6, -6.6 + (seeded(k + 3) - 0.5) * 0.65, 12);
      lf.scale.set(1, 0.55, 1);
    }
    // 吊灯
    for (var q = 0; q < 3; q++) {
      cyl(0.02, 0.02, 2.6, M.dark, -5.5 + q * 5.5, 8.6, -1.4, 6);
      var shade = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.6, 16, 1, true), toon(0xd8452f));
      shade.position.set(-5.5 + q * 5.5, 7.05, -1.4); scene.add(shade);
      sph(0.17, new THREE.MeshBasicMaterial({ color: 0xffeec0 }), -5.5 + q * 5.5, 6.9, -1.4, 10);
    }
  })();

  /* 操作台 */
  var counterBody = box(1, 1.05, 1, M.counterBody, 0, 0.55, 0);
  var counterTop = box(1, 0.17, 1, M.counterTop, 0, COUNTER_Y, 0);
  var counterTrim = box(1, 0.13, 0.07, M.counterTrim, 0, 0.18, 0.85);
  var counterPanels = [];
  for (var pi = 0; pi < 12; pi++) {
    var p = box(0.1, 0.72, 0.06, M.counterTrim, 0, 0.7, 0.85);
    counterPanels.push(p);
    var c = cyl(0.18, 0.18, 0.05, M.counterTrim, 0, 0.4, 0.88, 14);
    c.rotation.x = Math.PI / 2;
  }
  /* 顾客站台（抬高，露出身子和脸） */
  var platform = box(1, 1, 1, toon(0xe6c79a), 0, 0.5, -2.5);
  var platTrim = box(1, 0.1, 0.12, M.counterTrim, 0, 0.55, -1.3);

  /* ------------------------------------------------------- 工位道具（3D） */
  var props = {};
  function prop(name, group) {
    props[name] = group;
    group.traverse(function (o) { if (o.isMesh) o.userData.station = name; });
    scene.add(group);
    return group;
  }

  /* 擀面案板 + 擀面杖 */
  (function () {
    var g = new THREE.Group();
    var board = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 1.0), M.wood); g.add(board);
    var pin = new THREE.Group();
    var p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.95, 12), toon(0xdcae6c)); p1.rotation.z = Math.PI / 2; pin.add(p1);
    var p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 10), M.dark); p2.rotation.z = Math.PI / 2; p2.position.x = 0.6; pin.add(p2);
    var p3 = p2.clone(); p3.position.x = -0.6; pin.add(p3);
    pin.position.y = 0.28; g.add(pin);
    g.userData.pin = pin;
    prop('dough', g);
  })();

  /* 酱料锅 */
  (function () {
    var g = new THREE.Group();
    var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.38, 18), M.steel); pot.position.y = 0.19; g.add(pot);
    var sauce = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 18), M.sauce); sauce.position.y = 0.39; g.add(sauce);
    var lad = new THREE.Group();
    var ls = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 10), M.metal); ls.position.y = 0.4; lad.add(ls);
    var bowl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.metal); bowl.position.y = 0.02; lad.add(bowl);
    lad.position.set(0.3, 0.46, 0.14); lad.rotation.z = 0.55; g.add(lad);
    g.userData.ladle = lad;
    prop('sauce', g);
  })();

  /* 配料碗 ×4 */
  (function () {
    var g = new THREE.Group();
    var bowls = [];
    for (var i = 0; i < 4; i++) {
      var b = new THREE.Group(); b.position.set(-0.72 + i * 0.48, 0, 0);
      var bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.17, 0.24, 16), M.paper); bowl.position.y = 0.12; b.add(bowl);
      var pile = new THREE.Group();
      for (var k = 0; k < 5; k++) {
        var s = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), toon(TIP_COLOR[TIPS[i]]));
        s.position.set((seeded(i * 10 + k) - 0.5) * 0.22, 0.26 + seeded(k + i) * 0.05, (seeded(i * 7 + k + 2) - 0.5) * 0.22);
        s.scale.y = 0.6; pile.add(s);
      }
      b.add(pile); b.userData.pile = pile;
      g.add(b); bowls.push(b);
    }
    g.userData.bowls = bowls;
    prop('toppings', g);
  })();

  /* 制作台（披萨在这里成型） */
  (function () {
    var g = new THREE.Group();
    var t = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.08, 0.95), toon(0xe8e2d2)); g.add(t);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 22), M.counterTrim);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.05; g.add(rim);
    prop('prep', g);
  })();

  /* 成品冷却架 */
  (function () {
    var g = new THREE.Group();
    var t = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.07, 0.8), M.wood); g.add(t);
    for (var i = 0; i < 3; i++) {
      var bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 6), M.steel);
      bar.rotation.x = Math.PI / 2; bar.position.set(-0.4 + i * 0.4, 0.06, 0); g.add(bar);
    }
    prop('rack', g);
  })();

  /* 出餐托盘 */
  (function () {
    var g = new THREE.Group();
    var t = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 0.78), M.wood); g.add(t);
    prop('tray', g);
  })();

  /* 烤箱 */
  (function () {
    var g = new THREE.Group();
    var shell = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.05, 1.25), toon(0x4d5e70)); shell.position.y = 0.52; g.add(shell);
    var inner = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.78, 0.96), toon(0x28211d)); inner.position.y = 0.62; g.add(inner);
    var emb = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.07, 0.92), new THREE.MeshBasicMaterial({ color: 0xd94f1a })); emb.position.y = 0.27; g.add(emb);
    var door = new THREE.Group();
    var dm = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.74, 0.09), toon(0x3a4753)); dm.position.y = 0.37; door.add(dm);
    var win = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.5, 0.05), new THREE.MeshBasicMaterial({ color: 0xff7a2e })); win.position.set(0, 0.4, 0.06); door.add(win);
    var handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.3, 8), M.metal); handle.rotation.z = Math.PI / 2; handle.position.set(0, 0.66, 0.14); door.add(handle);
    door.position.set(0, 0.14, 0.7); door.rotation.x = -0.92;
    g.add(door);
    var hood = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.52, 14), M.steel); hood.position.set(0, 1.3, -0.14); g.add(hood);
    var gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 16), M.paper); gauge.rotation.x = Math.PI / 2; gauge.position.set(0.62, 0.8, 0.64); g.add(gauge);
    var sign = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.44), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false }));
    sign.position.set(0, 1.95, 0.2); sign.visible = false; sign.renderOrder = 6;
    g.add(sign);
    g.userData.door = door; g.userData.sign = sign;
    prop('oven', g);
  })();

  /* 炸锅 */
  (function () {
    var g = new THREE.Group();
    var body = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.52, 1.05), M.steel); body.position.y = 0.26; g.add(body);
    var basin = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.32, 0.82), toon(0x78828a)); basin.position.y = 0.52; g.add(basin);
    var oil = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.74), M.oil); oil.rotation.x = -Math.PI / 2; oil.position.y = 0.6; g.add(oil);
    var sign = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.4), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false }));
    sign.position.set(0, 1.42, 0.14); sign.visible = false; sign.renderOrder = 6;
    g.add(sign);
    g.userData.oil = oil; g.userData.sign = sign;
    prop('fryer', g);
  })();

  /* 饮料机 */
  (function () {
    var g = new THREE.Group();
    var body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.25, 0.82), toon(0x3f609c)); body.position.y = 0.62; g.add(body);
    var tank1 = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.5, 14), toon(0xd23f2a)); tank1.position.set(-0.18, 1.38, 0); g.add(tank1);
    var tank2 = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.5, 14), toon(0xf0ae2e)); tank2.position.set(0.18, 1.38, 0); g.add(tank2);
    var noz1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8), M.metal); noz1.position.set(-0.18, 1.03, 0.3); g.add(noz1);
    var noz2 = noz1.clone(); noz2.position.x = 0.18; g.add(noz2);
    var drip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.36), M.dark); drip.position.set(0, 0.9, 0.28); g.add(drip);
    prop('drink', g);
  })();

  /* 垃圾桶 */
  (function () {
    var g = new THREE.Group();
    var bin = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.5, 14), M.steel); bin.position.y = 0.25; g.add(bin);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 8, 18), M.dark); rim.rotation.x = Math.PI / 2; rim.position.y = 0.5; g.add(rim);
    prop('trash', g);
  })();

  /* --------------------------------------------------------- 披萨模型工厂 */
  function makeTopping(tp, ang) {
    var m = toon(TIP_COLOR[tp]), out = [];
    var px = Math.cos(ang) * 0.16, pz = Math.sin(ang) * 0.16;
    if (tp === '蘑菇') {
      var st = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.075, 0.07, 12), m);
      st.position.set(px, 0.13, pz);
      var cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), m);
      cap.position.set(px, 0.163, pz);
      out.push(st, cap);
    } else if (tp === '青椒') {
      var pp = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.022, 8, 14), m);
      pp.rotation.x = Math.PI / 2; pp.position.set(px, 0.13, pz);
      out.push(pp);
    } else if (tp === '香肠') {
      var sg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.045, 14), m);
      sg.position.set(px, 0.125, pz);
      out.push(sg);
    } else {
      var cn = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), m);
      cn.position.set(px, 0.13, pz);
      out.push(cn);
    }
    return out;
  }

  function makePizza(toppings, opts) {
    opts = opts || {};
    var g = new THREE.Group();
    var base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 24), toon(0xeccf92));
    base.position.y = 0.03; g.add(base);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.05, 8, 24), toon(0xd09f52));
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.045; g.add(rim);
    var parts = { base: base, rim: rim, sauce: null, cheese: null, tops: [] };
    if (opts.sauce) {
      var sc = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.035, 24), M.sauce);
      sc.position.y = 0.072; g.add(sc); parts.sauce = sc;
      var ch = new THREE.Mesh(new THREE.CylinderGeometry(0.303, 0.303, 0.03, 24), M.cheese);
      ch.position.y = 0.095; g.add(ch); parts.cheese = ch;
    }
    (toppings || []).forEach(function (t, i) {
      var ang = (i / Math.max(1, toppings.length)) * Math.PI * 2 + 0.4;
      makeTopping(t, ang).forEach(function (n) { g.add(n); parts.tops.push(n); });
    });
    g.userData.parts = parts;
    return g;
  }

  /* 状态牌贴图（预渲染，切换时只换贴图 → 无闪烁） */
  var labelTex = {};
  function makeLabel(text, bg, fg) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 104;
    var g = c.getContext('2d');
    g.fillStyle = bg; rr(g, 6, 6, 244, 92, 24); g.fill();
    g.strokeStyle = 'rgba(58,36,22,.25)'; g.lineWidth = 4; rr(g, 6, 6, 244, 92, 24); g.stroke();
    g.fillStyle = fg; g.font = 'bold 50px "Microsoft YaHei","PingFang SC",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 54);
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }
  labelTex.raw = makeLabel('还 生', '#d8eaff', '#12456f');
  labelTex.good = makeLabel('刚 好', '#c9f0bb', '#1f5a28');
  labelTex.over = makeLabel('偏 焦', '#ffdfae', '#7d4a08');
  labelTex.burnt = makeLabel('烤 焦 了', '#ffc9c1', '#93220f');
  labelTex.angry = makeLabel('等 不 及 了', '#ffc9c1', '#93220f');

  /* ------------------------------------------------------- 顾客（Q版） */
  var SKIN = [0xffd3a8, 0xf0bf92, 0xdda477, 0xffc5a5];
  var SHIRT = [0xea7264, 0x5f95e0, 0x9d6fdb, 0xefb433, 0x4fb6a6, 0xef8560];
  var HAIR = [0x35241c, 0x54341f, 0x1a1614, 0x8a5426, 0x27335c];

  function makeCustomer(seedIdx) {
    var g = new THREE.Group();
    var skin = toon(SKIN[seedIdx % SKIN.length]);
    var shirt = toon(SHIRT[seedIdx % SHIRT.length]);
    var hairC = toon(HAIR[seedIdx % HAIR.length]);

    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.31, 0.5, 16), shirt);
    body.position.y = 0.46; g.add(body);
    var belly = new THREE.Mesh(new THREE.SphereGeometry(0.29, 16, 12), shirt);
    belly.position.y = 0.55; belly.scale.set(1, 0.8, 0.9); g.add(belly);

    var head = new THREE.Group(); head.position.y = 0.98; g.add(head);
    var skull = new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 14), skin);
    skull.scale.set(1, 0.95, 0.94); head.add(skull);
    var hair = new THREE.Mesh(new THREE.SphereGeometry(0.365, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.44), hairC);
    hair.position.y = 0.045; hair.scale.set(1, 0.92, 1); head.add(hair);
    var bang = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), hairC);
    bang.position.set(0.12, 0.19, 0.24); head.add(bang);
    var eyeMat = toon(0x201915);
    [-0.125, 0.125].forEach(function (x) {
      var e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), eyeMat);
      e.position.set(x, 0.02, 0.3); e.scale.set(1, 1.2, 0.6); head.add(e);
      var hl = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), toon(0xffffff));
      hl.position.set(x + 0.015, 0.045, 0.328); head.add(hl);
    });
    [-0.19, 0.19].forEach(function (x) {
      var bl = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), toon(0xf0848e, { transparent: true, opacity: 0.8 }));
      bl.position.set(x, -0.075, 0.255); bl.scale.set(1, 0.6, 0.4); head.add(bl);
    });
    var mouths = {
      smile: new THREE.TorusGeometry(0.052, 0.014, 6, 12, Math.PI),
      flat: new THREE.TorusGeometry(0.05, 0.013, 6, 12, Math.PI),
      frown: new THREE.TorusGeometry(0.05, 0.013, 6, 12, Math.PI)
    };
    var mouth = new THREE.Mesh(mouths.smile, toon(0x9c4a44));
    mouth.position.set(0, -0.12, 0.29); head.add(mouth);

    var armL = new THREE.Group(); armL.position.set(-0.29, 0.66, 0); g.add(armL);
    var armR = new THREE.Group(); armR.position.set(0.29, 0.66, 0); g.add(armR);
    [armL, armR].forEach(function (a) {
      var up = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.28, 4, 10), shirt);
      up.position.y = -0.16; a.add(up);
      var hand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), skin);
      hand.position.y = -0.37; a.add(hand);
    });
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 18), new THREE.MeshBasicMaterial({ color: 0x6b4526, transparent: true, opacity: 0.26 }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; g.add(shadow);

    g.userData = {
      head: head, armL: armL, armR: armR, mouth: mouth, mouths: mouths,
      slip: null, phase: seedIdx * 1.7, mood: 'idle', jump: 0
    };
    return g;
  }

  /* ------------------------------------------------------------ 游戏状态 */
  var G = {
    started: false, over: false, paused: false,
    wave: 0, waveCount: 5,
    money: 0, served: 0, lost: 0, combo: 0,
    sel: null, plate: null, oven: [], fryer: [], shelf: [], tray: [],
    customers: [], nextTicket: 20,
    anim: null, popover: null,
    pendingSpawn: [], waveTimer: 0, waveBreak: 0
  };

  /* ------------------------------------------------------------- 订单生成 */
  function makeTicket() {
    var n = 2 + (G.wave >= 3 && Math.random() < 0.4 ? 1 : 0);
    var tops = [], pool = TIPS.slice();
    while (tops.length < n) tops.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    var extra = Math.random() < 0.45 ? FRY[Math.floor(Math.random() * FRY.length)] : null;
    var drink = Math.random() < 0.5 ? DRINKS[Math.floor(Math.random() * DRINKS.length)] : null;
    var patMax = (G.wave >= 3 ? 48 : 64) + Math.random() * 14;
    return {
      id: 't' + (G.nextTicket++), num: G.nextTicket - 1,
      toppings: tops, extra: extra, drink: drink,
      patMax: patMax, pat: patMax, state: 'waiting', slot: -1, warned: false
    };
  }

  function spawnCustomer() {
    var used = {};
    G.customers.forEach(function (c) { if (c) used[c.ticket.slot] = 1; });
    var slot = -1;
    for (var i = 0; i < 3; i++) if (!used[i]) { slot = i; break; }
    if (slot < 0) return false;
    var ticket = makeTicket();
    ticket.slot = slot;
    var m = makeCustomer(G.nextTicket);
    var p = L.slots[slot];
    m.position.set(p[0], L.platH, p[1]);
    m.scale.setScalar(0.01);    scene.add(m);
    var cust = { id: ticket.id, ticket: ticket, mesh: m, born: 0, leaveT: 0, el: null };
    G.customers.push(cust);
    m.traverse(function (o) { if (o.isMesh) o.userData.customerId = ticket.id; });
    AU.arrive();
    renderOrders();
    return true;
  }

  /* --------------------------------------------------------------- 波次 */
  function wavePlan(w) {
    if (w === 0) return { count: 1, label: '开张第一位客人', sub: '先熟悉一下工位' };
    if (w === 1) return { count: 2, label: '客人变多了', sub: '两单同时进行' };
    if (w === 2) return { count: 3, label: '午 高 峰 ！', sub: '三单同时上 · 小食和饮料也要跟上' };
    if (w === 3) return { count: 3, label: '午高峰 · 续', sub: '耐心变短了，手要快' };
    return { count: 3, label: '最后冲刺', sub: '撑住这一波！' };
  }
  function startWave(w) {
    G.wave = w;
    var plan = wavePlan(w);
    banner(plan.label, plan.sub);
    G.pendingSpawn = [];
    for (var i = 0; i < plan.count; i++) G.pendingSpawn.push(i * (w >= 2 ? 0.6 : 0.9));
  }

  /* --------------------------------------------------------- UI：DOM 渲染 */
  var elOrders = $('#orders'), elTray = $('#tray'), elPop = $('#popover'),
    elToast = $('#toast'), elBanner = $('#banner'), elCur = $('#curBody'), elCurT = $('#curTitle'),
    elTickets = $('#tickets');

  var toastTimer = 0;
  function toast(msg, kind) {
    elToast.textContent = msg;
    elToast.style.background = kind === 'bad' ? 'rgba(158,44,30,.94)' : kind === 'good' ? 'rgba(38,110,58,.94)' : 'rgba(58,36,22,.92)';
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { elToast.classList.remove('show'); }, 1900);
  }
  function banner(t, s) {
    $('#bannerT').textContent = t; $('#bannerS').textContent = s;
    elBanner.classList.add('show');
    clearTimeout(banner._t);
    banner._t = setTimeout(function () { elBanner.classList.remove('show'); }, 2200);
  }

  function ticketSummary(t) {
    var s = '';
    t.toppings.forEach(function (x, i) { s += (i ? '+' : '') + '<b style="color:' + TIP_HEX[x] + '">' + x + '</b>'; });
    if (t.extra) s += ' <span class="need">+' + t.extra + '</span>';
    if (t.drink) s += ' <span class="need">+' + t.drink + '</span>';
    return s;
  }

  var lastCardsKey = '';
  function renderOrders() {
    var key = G.customers.map(function (c) { return c.id; }).join(',');
    if (key === lastCardsKey) return;
    lastCardsKey = key;
    var html = '';
    G.customers.forEach(function (c) {
      var t = c.ticket;
      html += '<div class="ocard' + (G.sel === c.id ? ' sel' : '') + '" data-cid="' + c.id + '">'
        + '<div class="chead"><span class="cno">小票 #' + t.num + '</span><span>耐心 <span data-patt="' + c.id + '">--</span></span></div>'
        + '<div class="citems">' + ticketSummary(t) + '</div>'
        + '<div class="obar"><i data-pat="' + c.id + '"></i></div>'
        + '</div>';
    });
    elOrders.innerHTML = html;
  }

  function updateStats() {
    var m = $('#sMoney'), w = $('#sWave'), c = $('#sCombo'), n = $('#sCust');
    if (m.textContent !== String(G.money)) m.textContent = G.money;
    var waveStr = (G.wave + 1) + '/' + G.waveCount;
    if (w.textContent !== waveStr) w.textContent = waveStr;
    if (c.textContent !== String(G.combo)) c.textContent = G.combo;
    var cnt = G.customers.filter(function (x) { return x.ticket.state === 'waiting'; }).length;
    if (n.textContent !== String(cnt)) n.textContent = cnt;
  }

  /* 顾客头顶小票（DOM 投影 → 宽窄屏都清晰） */
  function makeTicketEl(cust) {
    var el = document.createElement('div');
    el.className = 'ticket';
    el.dataset.cid = cust.id;
    var t = cust.ticket;
    var dots = t.toppings.map(function (x, i) {
      return '<i class="tk-dot" data-tp="' + x + '" style="background:' + TIP_HEX[x] + '"></i>';
    }).join('');
    el.innerHTML = '<div class="tk-h"><span class="tk-no">#' + t.num + '</span><span class="tk-t"></span></div>'
      + '<div class="tk-row">' + dots + '<span class="tk-txt">' + t.toppings.join('·') + '</span></div>'
      + (t.extra || t.drink ? '<div class="tk-row tk-extra">'
        + (t.extra ? '<span class="tk-side" data-side="' + t.extra + '">🍟' + t.extra + '</span>' : '')
        + (t.drink ? '<span class="tk-side" data-side="' + t.drink + '">🥤' + t.drink + '</span>' : '')
        + '</div>' : '')
      + '<div class="tk-bar"><i></i></div>';
    elTickets.appendChild(el);
    cust.el = el;
    el.addEventListener('click', function () {
      if (!guideAllows('ticket')) return;
      selectOrder(cust.id); AU.click();
    });
    return el;
  }

  /* 小票上的配料/小食勾选状态 */
  function updateTicketStates() {
    G.customers.forEach(function (c) {
      if (!c.el) return;
      var t = c.ticket;
      var dots = c.el.querySelectorAll('.tk-dot');
      for (var i = 0; i < dots.length; i++) {
        var tp = dots[i].dataset.tp;
        var on = G.plate && G.plate.toppings.indexOf(tp) >= 0;
        var done = G.shelf.some(function (p) { return p.toppings.indexOf(tp) >= 0; });
        dots[i].classList.toggle('on', !!(on || done));
        dots[i].classList.toggle('done', !!done && !on);
      }
      var sides = c.el.querySelectorAll('.tk-side');
      for (var j = 0; j < sides.length; j++) {
        var want = sides[j].dataset.side;
        var ready = G.tray.some(function (it) { return it.type === want; });
        sides[j].classList.toggle('done', ready);
      }
    });
  }

  function updatePatience() {
    G.customers.forEach(function (c) {
      var r = clamp(c.ticket.pat / c.ticket.patMax, 0, 1);
      var col = r > 0.5 ? '#5fb96b' : r > 0.25 ? '#f0a33c' : '#e2573f';
      var bar = elOrders.querySelector('[data-pat="' + c.id + '"]');
      if (bar) { bar.style.width = (r * 100).toFixed(1) + '%'; bar.style.backgroundColor = col; }
      var txt = elOrders.querySelector('[data-patt="' + c.id + '"]');
      if (txt) txt.textContent = Math.ceil(c.ticket.pat) + 's';
      var card = elOrders.querySelector('[data-cid="' + c.id + '"]');
      if (card) card.classList.toggle('urgent', r <= 0.25);
      if (c.el) {
        var b = c.el.querySelector('.tk-bar > i');
        if (b) { b.style.width = (r * 100).toFixed(1) + '%'; b.style.background = col; }
        var tt = c.el.querySelector('.tk-t');
        if (tt) tt.textContent = Math.ceil(c.ticket.pat) + 's';
        c.el.classList.toggle('urgent', r <= 0.25);
      }
    });
  }

  function renderTray() {
    var html = '';
    if (G.shelf.length) html += '<div class="trayrow"><span class="dot"></span>披萨 ×' + G.shelf.length + '</div>';
    var f = 0, d = 0;
    G.tray.forEach(function (i) { if (i.kind === 'fry') f++; else d++; });
    if (f) html += '<div class="trayrow"><span class="dot"></span>小食 ×' + f + '</div>';
    if (d) html += '<div class="trayrow"><span class="dot"></span>饮料 ×' + d + '</div>';
    if (G.oven.length) html += '<div class="trayrow"><span class="dot amber"></span>炉内 ×' + G.oven.length + '</div>';
    if (G.fryer.length) html += '<div class="trayrow"><span class="dot amber"></span>炸锅 ×' + G.fryer.length + '</div>';
    elTray.innerHTML = html;
  }

  function selectedTicket() {
    var c = null;
    G.customers.forEach(function (x) { if (x.id === G.sel) c = x; });
    return c ? c.ticket : null;
  }
  var lastCurKey = '', curTimerEl = null;
  function renderCurrent() {
    var t = selectedTicket();
    if (!t) {
      if (lastCurKey !== 'none') {
        lastCurKey = 'none';
        curTimerEl = null;
        elCurT.textContent = '当前订单';
        elCur.innerHTML = '<span class="dim">点顾客头顶的小票查看订单</span>';
      }
      return;
    }
    // 结构键（不含倒计时）：结构变了才重建 DOM，避免每秒重排造成闪烁
    var key = [t.num, t.toppings.join(''), t.extra, t.drink, G.plate ? G.plate.toppings.join('') : '',
      G.tray.map(function (i) { return i.type; }).join('')].join('|');
    if (key !== lastCurKey) {
      lastCurKey = key;
      var need = t.toppings.map(function (x) {
        var have = G.plate && G.plate.toppings.indexOf(x) >= 0;
        return '<span class="' + (have ? 'ok' : 'no') + '">' + x + '</span>';
      }).join('·');
      elCurT.textContent = '小票 #' + t.num;
      elCur.innerHTML = '配料 ' + need
        + (t.extra ? '　<span class="' + (G.tray.some(function (i) { return i.kind === 'fry' && i.type === t.extra; }) ? 'ok' : 'no') + '">' + t.extra + '</span>' : '')
        + (t.drink ? '　<span class="' + (G.tray.some(function (i) { return i.kind === 'drink' && i.type === t.drink; }) ? 'ok' : 'no') + '">' + t.drink + '</span>' : '')
        + '　<span class="dim" id="curTimer"></span>';
      curTimerEl = elCur.querySelector('#curTimer');
    }
    // 倒计时只改文本，不动结构
    if (curTimerEl) {
      var tt = '⏱' + Math.ceil(t.pat) + 's';
      if (curTimerEl.textContent !== tt) curTimerEl.textContent = tt;
    }
  }

  /* --------------------------------------------------------- 工位按钮 DOM */
  var STATIONS = [
    { id: 'dough', icon: '🥖', name: '擀面', row: 0 },
    { id: 'sauce', icon: '🥫', name: '酱料', row: 0 },
    { id: 'toppings', icon: '🧺', name: '配料', row: 0 },
    { id: 'oven', icon: '🔥', name: '烤箱', row: 0 },
    { id: 'fryer', icon: '🍟', name: '油炸', row: 0 },
    { id: 'drink', icon: '🥤', name: '饮料', row: 0 },
    { id: 'serve', icon: '🔔', name: '上餐', row: 1, serve: true },
    { id: 'trash', icon: '🗑️', name: '倒掉', row: 1, trash: true }
  ];
  var stEls = {};
  (function () {
    var r0 = $('#sRow1'), r1 = $('#sRow2');
    STATIONS.forEach(function (s) {
      var b = document.createElement('button');
      b.className = 'st' + (s.serve ? ' serve' : '') + (s.trash ? ' trash' : '');
      b.dataset.st = s.id;
      b.innerHTML = '<span class="ic">' + s.icon + '</span><span class="nm">' + s.name + '</span>'
        + '<span class="hint"></span><span class="dtext"></span>'
        + '<span class="meter"><i></i></span>';
      (s.row === 0 ? r0 : r1).appendChild(b);
      stEls[s.id] = b;
    });
  })();

  function setHint(id, hint, dtext, meterPct) {
    var b = stEls[id];
    if (!b) return;
    var h = b.querySelector('.hint'), d = b.querySelector('.dtext'), m = b.querySelector('.meter');
    if (h.textContent !== hint) h.textContent = hint || '';
    if (d.textContent !== (dtext || '')) d.textContent = dtext || '';
    if (meterPct == null) m.classList.remove('on');
    else {
      m.classList.add('on');
      m.querySelector('i').style.left = (clamp(meterPct, 0, 1) * 100).toFixed(1) + '%';
    }
  }

  function donenessLabel(d) {
    if (d < 0.45) return { text: '还生', key: 'raw', color: '#2f7fc4' };
    if (d < 0.75) return { text: '刚好', key: 'good', color: '#2f8f42' };
    if (d < 0.9) return { text: '偏焦', key: 'over', color: '#b8700f' };
    return { text: '烤焦了', key: 'burnt', color: '#c0392b' };
  }
  function missingFor(t) {
    var m = [];
    var ok = G.shelf.some(function (p) { return t.toppings.every(function (x) { return p.toppings.indexOf(x) >= 0; }); });
    if (!ok) m.push('披萨');
    if (t.extra && !G.tray.some(function (i) { return i.kind === 'fry' && i.type === t.extra; })) m.push(t.extra);
    if (t.drink && !G.tray.some(function (i) { return i.kind === 'drink' && i.type === t.drink; })) m.push(t.drink);
    return m;
  }

  function updateStationUI() {
    if (G.anim && G.anim.kind === 'dough') setHint('dough', '擀面中…', '', null);
    else if (G.plate && G.plate.dough) setHint('dough', '已擀好', '接着加酱', null);
    else setHint('dough', '做一张饼', '', null);

    if (G.anim && G.anim.kind === 'sauce') setHint('sauce', '淋酱中…', '', null);
    else if (G.plate && G.plate.sauce) setHint('sauce', '已加酱', '去加配料', null);
    else if (G.plate && G.plate.dough) setHint('sauce', '点它加酱', '', null);
    else setHint('sauce', '需要饼底', '', null);

    if (G.plate && G.plate.sauce) {
      setHint('toppings', G.plate.toppings.length ? ('已放 ' + G.plate.toppings.join('·')) : '选配料', '', null);
    } else setHint('toppings', '需要酱料', '', null);

    if (G.oven.length) {
      var best = 0;
      G.oven.forEach(function (o) { if (o.doneness > best) best = o.doneness; });
      setHint('oven', '点击取出', donenessLabel(best).text, best);
    } else if (G.plate && G.plate.sauce && G.plate.toppings.length) setHint('oven', '送进烤箱', '', null);
    else setHint('oven', '空炉', '', null);

    if (G.fryer.length) {
      var f = G.fryer[0];
      setHint('fryer', '点击出锅', f.burnt ? '炸焦了' : (f.ready ? '金黄' : '炸着…'), f.t / f.burntAt);
    } else setHint('fryer', '下锅小食', '', null);

    var dc = 0;
    G.tray.forEach(function (i) { if (i.kind === 'drink') dc++; });
    setHint('drink', dc ? ('已倒 ' + dc + ' 杯') : '选饮料', '', null);

    var t = selectedTicket();
    if (!t) stEls.serve.querySelector('.hint').textContent = '先选客人';
    else {
      var missing = missingFor(t);
      stEls.serve.querySelector('.hint').textContent = missing.length ? ('缺：' + missing.join('·')) : ('给小票 #' + t.num);
    }
    setHint('trash', G.shelf.length ? ('披萨 ×' + G.shelf.length) : '清空成品', '', null);
  }

  /* --------------------------------------------------------------- 弹出层 */
  /* 弹出层必须浮在底部工位栏（#bottom）正上方。
     工位栏高度随窄屏布局变化很大（实测窄屏可达 255px），
     所以这里按 #bottom 的实测高度动态定位，不能写死 bottom 值。 */
  var popBottomCache = '';
  function positionPopover() {
    if (!elPop.classList.contains('show')) return;
    var bt = document.getElementById('bottom');
    if (!bt) return;
    var r = bt.getBoundingClientRect();
    var off = window.innerHeight - r.bottom;       // #bottom 距视口底部的距离
    var bottom = off + r.height + 10;               // 贴在 #bottom 上沿再留 10px
    var topRoom = 66;                              // 给顶栏留位置
    var avail = window.innerHeight - bottom - topRoom;
    var key = Math.round(bottom) + '/' + Math.round(avail);
    if (key === popBottomCache) return;            // 没变就不写 DOM，避免多余重排
    popBottomCache = key;
    elPop.style.bottom = Math.round(bottom) + 'px';
    elPop.style.maxHeight = Math.max(120, Math.round(avail)) + 'px';
  }
  function openPopover(id) {
    G.popover = id;
    var html = '', t = selectedTicket();
    if (id === 'toppings') {
      html += '<div class="ptitle"><span>配料台</span><span>' + (t ? ('需要 ' + t.toppings.join('·')) : '未选客人') + '</span></div>';
      TIPS.forEach(function (tp) {
        var on = G.plate && G.plate.toppings.indexOf(tp) >= 0;
        var need = t && t.toppings.indexOf(tp) >= 0;
        html += '<div class="prow"><span class="gname"><i class="dot" style="background:' + TIP_HEX[tp] + '"></i>' + tp + '</span>'
          + '<button class="pbtn" data-top="' + tp + '" style="' + (on ? 'border-color:#5fb96b;background:#eefaf0' : '') + '">'
          + (on ? '已放 ✓' : (need ? '需要' : '放入')) + '</button></div>';
      });
    } else if (id === 'oven') {
      html += '<div class="ptitle"><span>烤箱</span><span>金黄区取出</span></div>';
      if (!G.oven.length) html += '<div class="empty">炉内是空的</div>';
      G.oven.forEach(function (o, i) {
        var d = donenessLabel(o.doneness);
        html += '<div class="prow"><span class="gname">披萨' + (i + 1) + '</span>'
          + '<span class="meter"><i style="left:' + (o.doneness * 100).toFixed(1) + '%"></i></span>'
          + '<span style="width:54px;text-align:right;color:' + d.color + '">' + d.text + '</span>'
          + '<button class="pbtn" data-take="' + i + '">取出</button></div>';
      });
      if (G.plate && G.plate.sauce && G.plate.toppings.length) {
        html += '<div class="prow" style="margin-top:6px"><button class="pbtn" data-bake="1" style="width:100%;background:#ffd76a;border-color:#d99a2b">把制作台的披萨送进烤箱</button></div>';
      }
    } else if (id === 'fryer') {
      html += '<div class="ptitle"><span>油炸小食</span><span>别炸过头</span></div>';
      var wantFry = selectedTicket() ? selectedTicket().extra : null;
      FRY.forEach(function (f) {
        var need = wantFry === f;
        html += '<div class="prow"><span class="gname">🍟 ' + f + '</span>'
          + '<button class="pbtn" data-fry="' + f + '" style="' + (need ? 'border-color:#e2573f;background:#fff3ef' : '') + '">'
          + (need ? '需要 · 下锅' : '下锅') + '</button></div>';
      });
      G.fryer.forEach(function (o, i) {
        var p = o.t / o.burntAt;
        html += '<div class="prow"><span class="gname">' + o.type + '</span>'
          + '<span class="meter"><i style="left:' + (p * 100).toFixed(1) + '%"></i></span>'
          + '<span style="width:54px;text-align:right">' + (o.burnt ? '焦了' : o.ready ? '金黄' : '炸着…') + '</span>'
          + '<button class="pbtn" data-frytake="' + i + '">出锅</button></div>';
      });
    } else if (id === 'drink') {
      html += '<div class="ptitle"><span>饮料机</span><span>倒一杯</span></div>';
      var wantDrink = selectedTicket() ? selectedTicket().drink : null;
      DRINKS.forEach(function (d) {
        var need = wantDrink === d;
        html += '<div class="prow"><span class="gname">🥤 ' + d + '</span>'
          + '<button class="pbtn" data-drink="' + d + '" style="' + (need ? 'border-color:#e2573f;background:#fff3ef' : '') + '">'
          + (need ? '需要 · 倒一杯' : '倒一杯') + '</button></div>';
      });
      var cnt = {};
      G.tray.forEach(function (i) { if (i.kind === 'drink') cnt[i.type] = (cnt[i.type] || 0) + 1; });
      Object.keys(cnt).forEach(function (k) {
        html += '<div class="prow"><span class="gname">' + k + '</span><span style="flex:1">托盘上 ×' + cnt[k] + '</span></div>';
      });
    }
    elPop.innerHTML = html;
    elPop.classList.add('show');
    positionPopover();
  }
  function closePopover() { G.popover = null; elPop.classList.remove('show'); }

  /* --------------------------------------------------------- 工位动作逻辑 */
  function actDough() {
    if (G.anim) return;
    if (G.plate && (G.plate.sauce || G.plate.toppings.length)) { toast('先把这张做完', 'bad'); AU.fail(); return; }
    if (G.plate && G.plate.dough) { toast('面团已经擀好了'); return; }
    G.plate = { dough: false, sauce: false, toppings: [] };
    G.anim = { kind: 'dough', t: 0, dur: 0.9 };
    AU.roll();
    spawnPlatePizza();
  }
  function actSauce() {
    if (G.anim) return;
    if (!G.plate || !G.plate.dough) { toast('先用擀面台做饼底', 'bad'); AU.fail(); return; }
    if (G.plate.sauce) { toast('已经加过酱了'); return; }
    G.anim = { kind: 'sauce', t: 0, dur: 0.55 };
    AU.pour();
  }
  function actTopping(tp) {
    if (G.anim) return;
    if (!G.plate || !G.plate.sauce) { toast('先淋酱再放配料', 'bad'); AU.fail(); return; }
    var i = G.plate.toppings.indexOf(tp);
    if (i >= 0) { G.plate.toppings.splice(i, 1); AU.plop(); }
    else { G.plate.toppings.push(tp); AU.plop(); }
    updatePlatePizza();
    updateStationUI();
    renderCurrent();
  }
  function actBake() {
    if (G.anim) return;
    if (G.oven.length >= 2) { toast('烤箱满了', 'bad'); AU.fail(); return; }
    if (!G.plate || !G.plate.sauce || !G.plate.toppings.length) { toast('披萨还没准备好', 'bad'); AU.fail(); return; }
    var tops = G.plate.toppings.slice();
    G.plate = null;
    clearPlatePizza();
    G.oven.push({ t: 0, doneness: 0, toppings: tops, alerted: false });
    AU.clank();
    updateStationUI(); renderTray();
  }
  function actTakeOven(i) {
    if (i == null) {
      if (!G.oven.length) { toast('炉内是空的'); return; }
      var bi = 0;
      G.oven.forEach(function (o, k) { if (o.doneness > G.oven[bi].doneness) bi = k; });
      i = bi;
    }
    var o = G.oven.splice(i, 1)[0];
    if (o.doneness > 0.9) {
      toast('这炉烤焦了，倒掉重做', 'bad'); AU.burnt(); AU.trash();
    } else if (o.doneness < 0.45) {
      toast('还没熟，再烤一会儿', 'bad'); AU.fail();
      G.oven.push(o);
    } else {
      G.shelf.push({ toppings: o.toppings, quality: o.doneness });
      AU.cooked(); AU.clank();
      toast('披萨出炉！', 'good');
    }
    updateStationUI(); renderTray(); updateShelfVisuals();
  }
  function actFry(type) {
    if (G.anim) return;
    if (G.fryer.length >= 2) { toast('炸锅满了', 'bad'); AU.fail(); return; }
    G.fryer.push({ t: 0, type: type, ready: false, burnt: false, readyAt: 6, burntAt: 11 });
    AU.plop();
    updateStationUI(); renderTray();
  }
  function actFryTake(i) {
    if (i == null) { if (!G.fryer.length) { toast('炸锅是空的'); return; } i = 0; }
    var f = G.fryer.splice(i, 1)[0];
    if (f.burnt) { toast(f.type + '炸焦了', 'bad'); AU.burnt(); AU.trash(); }
    else if (!f.ready) { toast('还没炸好', 'bad'); AU.fail(); G.fryer.push(f); }
    else {
      G.tray.push({ kind: 'fry', type: f.type });
      AU.cooked();
      toast(f.type + '出锅！', 'good');
    }
    updateStationUI(); renderTray();
  }
  function actDrink(type) {
    if (G.anim) return;
    if (G.tray.length >= 5) { toast('托盘满了', 'bad'); AU.fail(); return; }
    G.anim = { kind: 'drink', t: 0, dur: 0.65, drinkType: type };
    AU.pour();
  }
  function actTrash() {
    if (G.shelf.length) { G.shelf.pop(); AU.trash(); toast('倒掉了一张披萨'); }
    else if (G.tray.length) { G.tray.pop(); AU.trash(); toast('倒掉了一份小食'); }
    else { toast('没什么可倒的'); }
    updateStationUI(); renderTray(); updateShelfVisuals(); updateTrayVisuals();
  }

  /* --------------------------------------------------------------- 上餐 */
  function actServe() {
    var c = null;
    G.customers.forEach(function (x) { if (x.id === G.sel) c = x; });
    if (!c) { toast('先点一位客人的小票', 'bad'); AU.fail(); return; }
    var t = c.ticket;
    var pi = -1;
    for (var i = 0; i < G.shelf.length; i++) {
      var p = G.shelf[i];
      if (t.toppings.every(function (x) { return p.toppings.indexOf(x) >= 0; })) { pi = i; break; }
    }
    if (pi < 0) { toast('没有配好的披萨', 'bad'); AU.fail(); return; }
    var fryI = -1, drinkI = -1;
    if (t.extra) {
      for (var j = 0; j < G.tray.length; j++) if (G.tray[j].kind === 'fry' && G.tray[j].type === t.extra) { fryI = j; break; }
      if (fryI < 0) { toast('还缺 ' + t.extra, 'bad'); AU.fail(); return; }
    }
    if (t.drink) {
      for (var k = 0; k < G.tray.length; k++) if (G.tray[k].kind === 'drink' && G.tray[k].type === t.drink) { drinkI = k; break; }
      if (drinkI < 0) { toast('还缺 ' + t.drink, 'bad'); AU.fail(); return; }
    }
    G.shelf.splice(pi, 1);
    if (fryI >= 0) G.tray.splice(fryI, 1);
    if (drinkI >= 0) G.tray.splice(drinkI, 1);
    t.state = 'served';
    G.served++; G.combo++;
    var tip = 10 + Math.round(t.pat / t.patMax * 8);
    G.money += tip;
    AU.serve(); AU.coin();
    toast('出餐！小费 +' + tip, 'good');
    c.mesh.userData.mood = 'happy';
    c.mesh.userData.jump = 1;
    spawnStars(c.mesh.position.x, L.platH + 1.5, c.mesh.position.z);
    if (G.sel === c.id) G.sel = null;
    updateStationUI(); renderTray(); updateShelfVisuals(); updateTrayVisuals(); renderCurrent();
  }

  /* --------------------------------------------------- 制作台 / 成品视觉 */
  var platePizza = null, shelfVisuals = [], trayVisuals = [], ovenVisuals = [], fryerVisuals = [];
  function spawnPlatePizza() {
    clearPlatePizza();
    platePizza = makePizza([], { sauce: false });
    scene.add(platePizza);
  }
  function clearPlatePizza() {
    if (platePizza) { scene.remove(platePizza); platePizza = null; }
  }
  function updatePlatePizza() {
    if (!G.plate) { clearPlatePizza(); return; }
    if (!platePizza) spawnPlatePizza();
    var parts = platePizza.userData.parts;
    if (G.plate.sauce && !parts.sauce) {
      var sc = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.035, 24), M.sauce); sc.position.y = 0.072; platePizza.add(sc);
      var ch = new THREE.Mesh(new THREE.CylinderGeometry(0.303, 0.303, 0.03, 24), M.cheese); ch.position.y = 0.095; platePizza.add(ch);
      parts.sauce = sc; parts.cheese = ch;
    } else if (!G.plate.sauce && parts.sauce) {
      platePizza.remove(parts.sauce); platePizza.remove(parts.cheese);
      parts.sauce = null; parts.cheese = null;
    }
    parts.tops.forEach(function (m) { platePizza.remove(m); });
    parts.tops = [];
    G.plate.toppings.forEach(function (tp, i) {
      var ang = (i / Math.max(1, G.plate.toppings.length)) * Math.PI * 2 + 0.4;
      makeTopping(tp, ang).forEach(function (n) { platePizza.add(n); parts.tops.push(n); });
    });
    if (platePizza) platePizza.position.set(L.st.prep[0], COUNTER_Y + 0.09, L.st.prep[1]);
  }
  function updateShelfVisuals() {
    while (shelfVisuals.length > G.shelf.length) { scene.remove(shelfVisuals.pop()); }
    while (shelfVisuals.length < G.shelf.length) {
      var p = makePizza(G.shelf[shelfVisuals.length].toppings, { sauce: true });
      p.scale.setScalar(0.62);
      scene.add(p); shelfVisuals.push(p);
    }
    shelfVisuals.forEach(function (v, i) {
      var q = G.shelf[i].quality;
      v.userData.parts.base.material.color.setHex(q > 0.75 ? 0xdaa04c : 0xeccf92);
      v.userData.parts.rim.material.color.setHex(q > 0.75 ? 0xbb8236 : 0xd09f52);
      v.position.set(L.st.rack[0] - 0.42 + i * 0.42, COUNTER_Y + 0.12, L.st.rack[1]);
      v.rotation.y = i * 0.8;
    });
  }
  function updateTrayVisuals() {
    while (trayVisuals.length > G.tray.length) { scene.remove(trayVisuals.pop()); }
    while (trayVisuals.length < G.tray.length) { var g0 = new THREE.Group(); scene.add(g0); trayVisuals.push(g0); }
    trayVisuals.forEach(function (g, i) {
      var it = G.tray[i];
      while (g.children.length) g.remove(g.children[0]);
      if (it.kind === 'fry') {
        var bx = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.36), toon(0xd23f2a));
        bx.position.y = 0.07; g.add(bx);
        for (var k = 0; k < 5; k++) {
          var f = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.3), toon(0xf3c04a));
          f.position.set(-0.18 + k * 0.085, 0.16 + (k % 2) * 0.03, (seeded(k) - 0.5) * 0.09);
          f.rotation.y = (seeded(k + 4) - 0.5) * 0.6;
          g.add(f);
        }
      } else {
        var cup = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.3, 14), toon(0xfff3e0));
        cup.position.y = 0.15; g.add(cup);
        var liq = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.19, 14), toon(it.type === '可乐' ? 0x7a3b20 : 0xf0ae2e));
        liq.position.y = 0.12; g.add(liq);
        var lid = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.03, 14), toon(it.type === '可乐' ? 0xd23f2a : 0xf0ae2e));
        lid.position.y = 0.31; g.add(lid);
      }
      g.position.set(L.st.tray[0] - 0.24 + (i % 2) * 0.34, COUNTER_Y + 0.12, L.st.tray[1] - 0.16 + Math.floor(i / 2) * 0.32);
    });
  }
  function updateOvenVisuals() {
    while (ovenVisuals.length > G.oven.length) { scene.remove(ovenVisuals.pop()); }
    while (ovenVisuals.length < G.oven.length) {
      var p = makePizza(G.oven[ovenVisuals.length].toppings, { sauce: true });
      p.scale.setScalar(0.8);
      scene.add(p); ovenVisuals.push(p);
    }
    ovenVisuals.forEach(function (v, i) {
      var o = G.oven[i];
      v.position.set(L.st.oven[0] - 0.36 + i * 0.72, COUNTER_Y + 0.36, L.st.oven[1]);
      var parts = v.userData.parts;
      var c = o.doneness < 0.45 ? 0xeccf92 : o.doneness < 0.75 ? 0xe0a95e : o.doneness < 0.9 ? 0xae6d2b : 0x4c2c17;
      parts.base.material.color.setHex(c);
      parts.rim.material.color.setHex(o.doneness > 0.75 ? 0x97601f : 0xd09f52);
      if (parts.cheese) parts.cheese.material.color.setHex(o.doneness < 0.75 ? 0xffca4a : 0xd8a23c);
    });
    var sign = props.oven.userData.sign;
    if (G.oven.length) {
      var best = 0;
      G.oven.forEach(function (o) { if (o.doneness > best) best = o.doneness; });
      var d = donenessLabel(best);
      if (sign.userData.key !== d.key) {
        sign.userData.key = d.key;
        sign.material.map = labelTex[d.key];
        sign.material.needsUpdate = true;
      }
      sign.visible = true;
    } else { sign.visible = false; sign.userData.key = null; }
  }
  function updateFryerVisuals() {
    while (fryerVisuals.length > G.fryer.length) { scene.remove(fryerVisuals.pop()); }
    while (fryerVisuals.length < G.fryer.length) { var g1 = new THREE.Group(); scene.add(g1); fryerVisuals.push(g1); }
    fryerVisuals.forEach(function (g, i) {
      var f = G.fryer[i];
      while (g.children.length) g.remove(g.children[0]);
      for (var k = 0; k < 7; k++) {
        var b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.26), toon(f.burnt ? 0x5e3a1b : f.ready ? 0xf3c04a : 0xf7e0a8));
        b.position.set(-0.28 + k * 0.09, 0.09 + (k % 2) * 0.03, (seeded(k + i) - 0.5) * 0.1);
        b.rotation.set((seeded(k + 2) - 0.5) * 0.5, (seeded(k + 5) - 0.5) * 0.8, 0);
        g.add(b);
      }
      g.position.set(L.st.fryer[0] - 0.28 + i * 0.56, COUNTER_Y + 0.66, L.st.fryer[1]);
    });
    var sign = props.fryer.userData.sign;
    if (G.fryer.length) {
      var f0 = G.fryer[0];
      var key = f0.burnt ? 'burnt' : f0.ready ? 'good' : 'raw';
      if (sign.userData.key !== key) {
        sign.userData.key = key;
        sign.material.map = labelTex[key];
        sign.material.needsUpdate = true;
      }
      sign.visible = true;
    } else { sign.visible = false; sign.userData.key = null; }
  }

  /* ---------------------------------------------------------- 星星特效 */
  var stars = [];
  function spawnStars(x, y, z) {
    for (var i = 0; i < 8; i++) {
      var g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.12), new THREE.MeshBasicMaterial({ color: 0xffd94a })));
      g.position.set(x, y, z);
      scene.add(g);
      stars.push({ g: g, vx: (seeded(i + stars.length) - 0.5) * 1.6, vy: 1.6 + seeded(i + 3) * 1.2, vz: (seeded(i + 7) - 0.5) * 0.8, life: 0.9 });
    }
  }

  /* ----------------------------------------------------- 射线拾取（3D 点击） */
  var raycaster = new THREE.Raycaster();
  var pointer = new THREE.Vector2();
  var downXY = null;

  function pickAt(clientX, clientY) {
    var r = canvas.getBoundingClientRect();
    pointer.x = ((clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    var hits = raycaster.intersectObjects(scene.children, true);
    for (var i = 0; i < hits.length; i++) {
      var o = hits[i].object;
      if (o.userData && o.userData.customerId) return { type: 'customer', id: o.userData.customerId };
      if (o.userData && o.userData.station) return { type: 'station', id: o.userData.station };
    }
    return null;
  }

  function onTap(cx, cy) {
    var hit = pickAt(cx, cy);
    if (!hit) return;
    if (hit.type === 'customer') { selectOrder(hit.id); return; }
    var id = hit.id;
    if (!guideAllows(ST_ACT[id])) return;
    if (id === 'dough') { closePopover(); actDough(); }
    else if (id === 'sauce') { closePopover(); actSauce(); }
    else if (id === 'toppings') { openPopover('toppings'); AU.click(); }
    else if (id === 'oven') {
      if (G.oven.length === 0) {
        // 空炉：若制作台已备好披萨，直接送进烤箱；否则给出提示
        if (G.plate && G.plate.sauce && G.plate.toppings.length) { actBake(); closePopover(); }
        else { toast('先把披萨做好再送进烤箱', 'bad'); AU.fail(); }
      } else if (G.oven.length === 1) { actTakeOven(null); closePopover(); }
      else { openPopover('oven'); }   // 两只时弹层选择取哪只
    }
    else if (id === 'fryer') {
      if (G.fryer.length) { actFryTake(0); closePopover(); }
      else { openPopover('fryer'); }
    }
    else if (id === 'drink') { openPopover('drink'); AU.click(); }
    else if (id === 'trash') { actTrash(); }
    updateStationUI();
  }

  canvas.addEventListener('pointerdown', function (e) { downXY = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', function (e) {
    if (!downXY) return;
    var dx = e.clientX - downXY.x, dy = e.clientY - downXY.y;
    downXY = null;
    if (dx * dx + dy * dy > 30) return;
    onTap(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    var hit = pickAt(e.clientX, e.clientY);
    canvas.style.cursor = hit ? 'pointer' : 'default';
  });

  /* ---------------------------------------------------- DOM 事件绑定 */
  elOrders.addEventListener('click', function (e) {
    var card = e.target.closest('.ocard');
    if (!card) return;
    selectOrder(card.dataset.cid);
    AU.click();
  });
  $('#stations').addEventListener('click', function (e) {
    var b = e.target.closest('.st');
    if (!b) return;
    var id = b.dataset.st;
    if (!guideAllows(ST_ACT[id])) return;
    AU.click();
    if (id === 'dough') { closePopover(); actDough(); }
    else if (id === 'sauce') { closePopover(); actSauce(); }
    else if (id === 'toppings') { openPopover('toppings'); }
    else if (id === 'oven') {
      if (G.oven.length === 0) {
        if (G.plate && G.plate.sauce && G.plate.toppings.length) { actBake(); closePopover(); }
        else { toast('先把披萨做好再送进烤箱', 'bad'); AU.fail(); }
      } else if (G.oven.length === 1) { actTakeOven(null); closePopover(); }
      else { openPopover('oven'); }
    }
    else if (id === 'fryer') { if (G.fryer.length) { actFryTake(0); closePopover(); } else openPopover('fryer'); }
    else if (id === 'drink') { openPopover('drink'); }
    else if (id === 'serve') { actServe(); }
    else if (id === 'trash') { actTrash(); }
    updateStationUI();
  });
  elPop.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var act = b.dataset.top ? 'top'
      : b.dataset.take != null ? 'oven'
      : b.dataset.bake ? 'bake'
      : b.dataset.fry ? 'fryadd'
      : b.dataset.frytake != null ? 'fryer'
      : b.dataset.drink ? 'drinkadd' : null;
    if (act && !guideAllows(act)) return;
    AU.click();
    if (b.dataset.top) { actTopping(b.dataset.top); openPopover('toppings'); }
    else if (b.dataset.take != null) { actTakeOven(+b.dataset.take); openPopover('oven'); }
    else if (b.dataset.bake) { actBake(); openPopover('oven'); }
    else if (b.dataset.fry) { actFry(b.dataset.fry); openPopover('fryer'); }
    else if (b.dataset.frytake != null) { actFryTake(+b.dataset.frytake); openPopover('fryer'); }
    else if (b.dataset.drink) { actDrink(b.dataset.drink); openPopover('drink'); }
    updateStationUI();
  });
  $('#btnMute').addEventListener('click', function () {
    AU.init();
    AU.setMute(!AU.muted);
    this.textContent = AU.muted ? '🔇' : '🔊';
    this.classList.toggle('off', AU.muted);
  });
  $('#btnView').addEventListener('click', function () {
    camAzTarget = camAzTarget === 0 ? -0.38 : 0;
    AU.click();
  });

  function selectOrder(id) {
    if (G.sel !== id) {
      G.sel = id;
      var c = null;
      G.customers.forEach(function (x) { if (x.id === id) c = x; });
      if (c) toast('小票 #' + c.ticket.num + '：' + c.ticket.toppings.join('·'), 'good');
    }
    lastCardsKey = '';
    renderOrders();
    renderCurrent();
    updateStationUI();
  }

  /* --------------------------------------------------------------- 新手引导 */
  /* 步骤完全由当前状态推导（不靠事件计数），所以不会因为漏事件而卡死；
     引导期间只放行当前步骤需要的动作，并冻结第 1 波客人的耐心。 */
  var GUIDE_KEY = 'pizzaShop.guideDone';
  var guide = { on: false, step: null, ringKey: '', bx: null, by: null, ax: null, dir: '', txt: '' };

  function storeGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function storeSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* file:// 或隐私模式下忽略 */ } }
  function guideDefault() {
    var m = /[?&]guide=(0|1)/.exec(window.location.search || '');
    if (m) return m[1] === '1';
    return storeGet(GUIDE_KEY) !== '1';
  }

  var GUIDE_TEXT = {
    spawn:    { btn: '',     txt: '第一位客人正在进门…' },
    ticket:   { btn: '小票', txt: '先点一下<strong>顾客头顶的小票</strong>，看看他点了什么' },
    dough:    { btn: '擀面', txt: '点<b>「擀面」</b>，把面团擀成饼底' },
    sauce:    { btn: '酱料', txt: '点<b>「酱料」</b>，淋上番茄酱' },
    toppings: { btn: '配料', txt: '点<b>「配料」</b>，照着小票把配料放齐（放对了小票上会打勾）' },
    bake:     { btn: '烤箱', txt: '点<b>「烤箱」</b>，把披萨送进去' },
    wait:     { btn: '',     txt: '盯着炉口的牌子：变<b>「刚好」</b>再取出来' },
    take:     { btn: '烤箱', txt: '现在点<b>「烤箱」</b>把披萨取出来' },
    burnt:    { btn: '烤箱', txt: '烤焦了！点<b>「烤箱」</b>取出来倒掉，然后重做一张' },
    trash:    { btn: '倒掉', txt: '成品和小票对不上，点<b>「倒掉」</b>清掉重做' },
    fry:      { btn: '油炸', txt: '趁披萨在烤，点<b>「油炸」</b>选小票上要的小食' },
    frywait:  { btn: '',     txt: '小食在炸了，变成<b>金黄</b>再出锅' },
    frytake:  { btn: '油炸', txt: '点<b>「油炸」</b>把小食捞出来' },
    drink:    { btn: '饮料', txt: '点<b>「饮料」</b>，选小票上要的饮料' },
    serve:    { btn: '上餐', txt: '点<b>「上餐」</b>，把这一单送出去' }
  };
  var GUIDE_ALLOW = {
    spawn:    {},
    ticket:   {},
    dough:    { dough: 1 },
    sauce:    { sauce: 1 },
    toppings: { toppings: 1, top: 1 },
    bake:     { oven: 1 },
    wait:     {},
    take:     { oven: 1 },
    burnt:    { oven: 1 },
    trash:    { trash: 1 },
    fry:      { fryer: 1, fryadd: 1 },
    frywait:  {},
    frytake:  { fryer: 1 },
    drink:    { drink: 1, drinkadd: 1 },
    serve:    { serve: 1 }
  };
  var GUIDE_TARGET = {
    dough: 'dough', sauce: 'sauce', toppings: 'toppings', bake: 'oven', wait: 'oven',
    take: 'oven', burnt: 'oven', trash: 'trash', fry: 'fryer', frywait: 'fryer',
    frytake: 'fryer', drink: 'drink', serve: 'serve'
  };
  var ST_ACT = { dough: 'dough', sauce: 'sauce', toppings: 'toppings', oven: 'oven', fryer: 'fryer', drink: 'drink', serve: 'serve', trash: 'trash' };

  function guideCustomer() {
    var c = null;
    G.customers.forEach(function (x) { if (!c && x.ticket.state === 'waiting') c = x; });
    return c;
  }

  function guideStep() {
    var c = guideCustomer();
    if (!c) {
      // 客人还在排队进门（开局 0.9 秒延迟）→ 保持等待；已经没人等 → 引导结束
      return G.pendingSpawn.length ? 'spawn' : null;
    }
    var t = c.ticket;
    if (G.sel !== c.id) return 'ticket';

    var hasFry = G.tray.some(function (i) { return i.kind === 'fry' && i.type === t.extra; });
    var hasDrink = G.tray.some(function (i) { return i.kind === 'drink' && i.type === t.drink; });
    var needFry = !!t.extra && !hasFry;
    var needDrink = !!t.drink && !hasDrink;
    var pizzaReady = G.shelf.some(function (p) {
      return t.toppings.every(function (x) { return p.toppings.indexOf(x) >= 0; });
    });
    var ovenBest = null;
    G.oven.forEach(function (o) { if (!ovenBest || o.doneness > ovenBest.doneness) ovenBest = o; });

    function sideStep() {
      if (needFry) {
        if (!G.fryer.length) return 'fry';
        return (G.fryer[0].ready || G.fryer[0].burnt) ? 'frytake' : 'frywait';
      }
      if (needDrink) return 'drink';
      return null;
    }

    if (ovenBest) {
      if (ovenBest.doneness > 0.9) return 'burnt';
      if (ovenBest.doneness >= 0.45) return 'take';
      return sideStep() || 'wait';            // 烤箱在烤：先做小食/饮料
    }
    if (pizzaReady) return sideStep() || 'serve';
    if (G.shelf.length) return 'trash';       // 成品和小票对不上
    if (!G.plate || !G.plate.dough) return 'dough';
    if (!G.plate.sauce) return 'sauce';
    if (t.toppings.some(function (x) { return G.plate.toppings.indexOf(x) < 0; })) return 'toppings';
    return 'bake';
  }

  /* 引导闸门：返回 false 表示这次点击不该执行 */
  function guideAllows(act) {
    if (!guide.on) return true;
    var step = guideStep();
    guide.step = step;
    if (!step) return true;
    if (act === 'ticket') return true;        // 选小票永远放行
    var allow = GUIDE_ALLOW[step];
    if (allow && allow[act]) return true;
    var need = GUIDE_TEXT[step] ? GUIDE_TEXT[step].btn : '';
    toast(need ? ('跟着提示来：先点「' + need + '」') : '先等一下，看提示再点', 'bad');
    AU.fail();
    return false;
  }

  var elGuide = $('#guide'), elGuideBody = $('#guideBody'), elGuideArrow = $('#guideArrow'), elRing = $('#guideRing');

  function hideGuide() {
    if (elGuide.classList.contains('show')) elGuide.classList.remove('show');
    if (elRing.classList.contains('show')) elRing.classList.remove('show');
  }

  function finishGuide(skipped) {
    if (!guide.on) return;
    guide.on = false; guide.step = null;
    hideGuide();
    storeSet(GUIDE_KEY, '1');
    toast(skipped ? '已跳过引导，点右上角 ❓ 可随时查看玩法' : '学会了！接下来客人会变多', 'good');
  }

  function guideTargetEl(step) {
    if (step === 'ticket') { var c = guideCustomer(); return c && c.el ? c.el : null; }
    var id = GUIDE_TARGET[step];
    return id ? stEls[id] : null;
  }

  function updateGuide() {
    if (!guide.on) { hideGuide(); return; }
    if (G.over || G.wave > 0) { finishGuide(false); return; }
    var step = guideStep();
    if (!step) { finishGuide(false); return; }
    guide.step = step;
    var el = guideTargetEl(step);
    if (!el) { hideGuide(); return; }

    if (guide.txt !== step) {
      guide.txt = step;
      elGuideBody.innerHTML = GUIDE_TEXT[step].txt;
    }
    if (!elGuide.classList.contains('show')) elGuide.classList.add('show');

    var w = window.innerWidth, h = window.innerHeight;
    var r = el.getBoundingClientRect();

    // 高亮框：坐标取整，只在变化时写 DOM（避免亚像素重栅格化闪烁）
    var rx = Math.round(r.left) - 5, ry = Math.round(r.top) - 5;
    var rw = Math.round(r.width) + 10, rh = Math.round(r.height) + 10;
    var rk = rx + ',' + ry + ',' + rw + ',' + rh;
    if (rk !== guide.ringKey) {
      guide.ringKey = rk;
      elRing.style.width = rw + 'px';
      elRing.style.height = rh + 'px';
      elRing.style.transform = 'translate(' + rx + 'px,' + ry + 'px)';
      elRing.classList.add('show');
    }

    // 气泡：小票步骤放在小票下方，其余放在底部工位栏上方（弹出层打开时再往上让开）
    var bw = elGuide.offsetWidth, bh = elGuide.offsetHeight;
    var below = (step === 'ticket');
    var anchorTop = document.getElementById('bottom').getBoundingClientRect().top;
    if (!below && elPop.classList.contains('show')) {
      anchorTop = Math.min(anchorTop, elPop.getBoundingClientRect().top);
    }
    var cy = below ? (r.bottom + 16) : (anchorTop - bh - 14);
    var cx = r.left + r.width / 2 - bw / 2;
    cx = Math.max(8, Math.min(w - bw - 8, cx));
    cy = Math.max(60, Math.min(h - bh - 8, cy));
    var ix = Math.round(cx), iy = Math.round(cy);
    if (guide.bx !== ix || guide.by !== iy) {
      guide.bx = ix; guide.by = iy;
      elGuide.style.transform = 'translate(' + ix + 'px,' + iy + 'px)';
    }

    // 箭头指向目标中心
    var ax = Math.round(Math.max(16, Math.min(bw - 30, r.left + r.width / 2 - ix - 7)));
    if (guide.ax !== ax) { guide.ax = ax; elGuideArrow.style.left = ax + 'px'; }
    var dir = below ? 'up' : 'down';
    if (guide.dir !== dir) {
      guide.dir = dir;
      elGuide.classList.remove('up'); elGuide.classList.remove('down');
      elGuide.classList.add(dir);
    }
  }

  $('#guideSkip').addEventListener('click', function () { AU.click(); finishGuide(true); });

  /* --------------------------------------------------------------- 布局切换 */
  function applyLayout(mode) {
    L = LAYOUTS[mode];
    NARROW = mode === 'narrow';
    currentMode = mode;
    document.body.classList.toggle('narrow', NARROW);
    counterBody.scale.set(L.counterW, 1, L.counterD);
    counterBody.position.z = L.counterZ;
    counterTop.scale.set(L.counterW + 0.24, 1, L.counterD + 0.16);
    counterTop.position.z = L.counterZ;
    counterTrim.scale.set(L.counterW, 1, 1);
    counterTrim.position.z = L.counterZ + L.counterD / 2 - 0.02;
    var n = Math.max(3, Math.round(L.counterW / 1.3));
    var spacing = L.counterW / n;
    counterPanels.forEach(function (p, i) {
      var k = i % 12;
      p.visible = k < n;
      p.position.x = -L.counterW / 2 + spacing * (k + 0.5);
      p.position.z = L.counterZ + L.counterD / 2 - 0.02;
    });
    platform.scale.set(L.plat.w, L.platH, L.plat.d);
    platform.position.set(0, L.platH / 2, L.plat.z);
    platTrim.scale.set(L.plat.w, 1, 1);
    platTrim.position.set(0, L.platH, L.plat.z + L.plat.d / 2);
    Object.keys(L.st).forEach(function (k) {
      if (props[k]) props[k].position.set(L.st[k][0], COUNTER_Y + 0.085, L.st[k][1]);
    });
    G.customers.forEach(function (c) {
      var p = L.slots[c.ticket.slot];
      c.mesh.position.set(p[0], L.platH, p[1]);
      c.mesh.scale.setScalar(L.custScale);
    });
    camera.fov = L.fov;
    camera.updateProjectionMatrix();
    fitCamera();
    updatePlatePizza();
    updateShelfVisuals();
    updateTrayVisuals();
    updateOvenVisuals();
    updateFryerVisuals();
  }

  /* ------- 数值求解相机：让所有关键内容都在安全框内（HUD 不遮挡） ------- */
  var fitPts = [];
  function collectFitPoints() {
    fitPts.length = 0;
    var x0 = -L.counterW / 2 - 0.5, x1 = L.counterW / 2 + 0.5;
    var zFront = L.counterZ + L.counterD / 2, zBack = L.counterZ - L.counterD / 2;
    fitPts.push(new THREE.Vector3(x0, 0, zFront));
    fitPts.push(new THREE.Vector3(x1, 0, zFront));
    fitPts.push(new THREE.Vector3(x0, COUNTER_Y + 1.5, zBack));
    fitPts.push(new THREE.Vector3(x1, COUNTER_Y + 1.5, zBack));
    Object.keys(L.st).forEach(function (k) {
      var p = L.st[k];
      fitPts.push(new THREE.Vector3(p[0], COUNTER_Y + 1.45, p[1]));
    });
    L.slots.forEach(function (s) {
      fitPts.push(new THREE.Vector3(s[0], L.platH + 2.45 * L.custScale, s[1]));
      fitPts.push(new THREE.Vector3(s[0], L.platH, s[1]));
    });
  }
  var WORLD_UP = new THREE.Vector3(0, 1, 0);
  var fitDir = new THREE.Vector3(), fitRight = new THREE.Vector3(), fitUp = new THREE.Vector3(), fitRel = new THREE.Vector3();
  function fitCamera() {
    var w = window.innerWidth, h = window.innerHeight;
    var aspect = w / h;
    var tanV = Math.tan((L.fov * Math.PI / 180) / 2);
    var tanH = tanV * aspect;
    // 安全框由实际 HUD 占用推导：顶部工具条与底部工位栏不能压住 3D 内容
    var topPx = 0, botPx = 0;
    var tb = document.getElementById('topbar'), bt = document.getElementById('bottom');
    if (tb) topPx = tb.getBoundingClientRect().bottom + 6;
    if (bt) botPx = h - bt.getBoundingClientRect().top + 6;
    var LIM_HI = 1 - 2 * (topPx / h);              // 上边界（NDC）
    var LIM_LO = -1 + 2 * (botPx / h);             // 下边界（NDC）
    if (LIM_HI > 0.95) LIM_HI = 0.95;
    if (LIM_LO < -0.95) LIM_LO = -0.95;
    if (LIM_HI - LIM_LO < 0.4) { LIM_HI = 0.9; LIM_LO = -0.6; }
    var LIM_X = 0.94;
    var targetCY = (LIM_LO + LIM_HI) / 2;

    collectFitPoints();
    // 内容包围盒中心作为初始注视点
    var c = new THREE.Vector3();
    fitPts.forEach(function (p) { c.add(p); });
    c.multiplyScalar(1 / fitPts.length);
    var look = c.clone();
    var dirY = Math.sin(L.pitch), dirZ = Math.cos(L.pitch);
    var d = 14;

    for (var it = 0; it < 24; it++) {
      var cp = new THREE.Vector3(look.x, look.y + dirY * d, look.z + dirZ * d);
      fitDir.set(look.x - cp.x, look.y - cp.y, look.z - cp.z).normalize();
      fitRight.crossVectors(fitDir, WORLD_UP).normalize();
      fitUp.crossVectors(fitRight, fitDir).normalize();

      var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, bad = false;
      for (var i = 0; i < fitPts.length; i++) {
        fitRel.copy(fitPts[i]).sub(cp);
        var depth = fitRel.dot(fitDir);
        if (depth <= 0.3) { bad = true; break; }
        var nx = fitRel.dot(fitRight) / (depth * tanH);
        var ny = fitRel.dot(fitUp) / (depth * tanV);
        if (nx < minX) minX = nx; if (nx > maxX) maxX = nx;
        if (ny < minY) minY = ny; if (ny > maxY) maxY = ny;
      }
      if (bad) { d *= 1.3; continue; }

      var wN = maxX - minX, hN = maxY - minY;
      var scale = Math.max(wN / (LIM_X * 2), hN / (LIM_HI - LIM_LO));
      if (scale > 1.0) d *= scale;                 // 太大 → 拉远

      // 重新居中：把内容 NDC 中心移到 (0, targetCY)
      // 注视点沿相机 right/up 移动 S 时，内容 NDC 变化约 -S/(d*tan)
      var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
      var shift = new THREE.Vector3();
      shift.addScaledVector(fitRight, cx * d * tanH);
      shift.addScaledVector(fitUp, (cy - targetCY) * d * tanV);
      look.add(shift);
      if (d < 6) d = 6; else if (d > 40) d = 40;
      if (Math.abs(scale - 1) < 0.015 && Math.abs(cx) < 0.015 && Math.abs(cy - targetCY) < 0.015) break;
    }
    camGoalLook.copy(look);
    camGoalPos.set(look.x, look.y + dirY * d, look.z + dirZ * d);
    camLook.copy(camGoalLook);
    camPos.copy(camGoalPos);
  }

  /* --------------------------------------------------------------- 主循环 */
  var projV = new THREE.Vector3();
  var last = performance.now(), uiAcc = 0, patAcc = 0, lastBottomH = -1;

  var lastTicketX = {}, lastTicketY = {};
  function projectTickets() {
    var w = window.innerWidth, h = window.innerHeight;
    // 顶部安全线：不要压到状态栏
    var tb = document.getElementById('topbar');
    var topSafe = (tb ? tb.getBoundingClientRect().bottom : 44) + 8;
    var list = [];
    G.customers.forEach(function (c) {
      if (!c.el) makeTicketEl(c);
      var p = c.mesh.position;
      // 小票底部贴在头顶略上方（头顶约 1.33 * custScale）
      projV.set(p.x, p.y + 1.42 * L.custScale, p.z).project(camera);
      var x = (projV.x * 0.5 + 0.5) * w;
      var y = (-projV.y * 0.5 + 0.5) * h;
      var vis = projV.z < 1 && x > -40 && x < w + 40 && y > 20 && y < h + 40;
      if (c.el.style.display !== (vis ? 'block' : 'none')) {
        c.el.style.display = vis ? 'block' : 'none';
      }
      if (!vis) return;
      var stagger = (c.ticket.slot - 1) * (NARROW ? 34 : 6);
      // 底部锚点：至少落在顶部安全线之下
      var ty = Math.max(topSafe + (c.el.offsetHeight || 60), y - 4 - stagger);
      list.push({ c: c, ax: x, ty: ty, tw: c.el.offsetWidth || 104, th: c.el.offsetHeight || 60 });
    });
    /* 碰撞消解：只用本帧锚点，按 x 排序逐个推开。
       （旧实现拿上一帧的坐标做比较，会把小票永久推离锚点并聚堆） */
    list.sort(function (a, b) { return a.ax - b.ax; });
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      for (var j = 0; j < i; j++) {
        var ot = list[j];
        var needX = (it.tw + ot.tw) / 2 + 8;
        var dy = it.ty - ot.ty;
        // 垂直方向有交叠才需要横向推开
        if (dy < it.th && -dy < ot.th && Math.abs(it.ax - ot.ax) < needX) {
          it.ax = ot.ax + (it.ax >= ot.ax ? needX : -needX);
        }
      }
      var half = it.tw / 2 + 4;
      it.ax = Math.max(half, Math.min(w - half, it.ax));
    }
    // 取整：避免亚像素抖动导致文字反复重栅格化（闪烁）
    for (var k = 0; k < list.length; k++) {
      var e = list[k];
      var ix = Math.round(e.ax), iy = Math.round(e.ty);
      if (lastTicketX[e.c.id] !== ix || lastTicketY[e.c.id] !== iy) {
        lastTicketX[e.c.id] = ix; lastTicketY[e.c.id] = iy;
        e.c.el.style.transform = 'translate(-50%,-100%) translate(' + ix + 'px,' + iy + 'px)';
      }
    }
  }

  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (document.hidden) return;

    if (G.started && !G.over && !G.paused) step(dt);

    camAz += (camAzTarget - camAz) * Math.min(1, dt * 5);
    var k = Math.min(1, dt * 3.2);
    camPos.lerp(camGoalPos, k);
    camLook.lerp(camGoalLook, k);
    camera.position.set(camPos.x + Math.sin(camAz) * 0.9, camPos.y, camPos.z);
    camera.lookAt(camLook);

    renderer.render(scene, camera);
    projectTickets();

    uiAcc += dt;
    if (uiAcc > 0.12) {
      uiAcc = 0;
      updateStationUI(); renderCurrent(); updateStats(); updateTicketStates();
      updateGuide();
      positionPopover();      // #bottom 高度可能变化（订单文本换行），弹出层跟着走
      // HUD 高度变化时重新求解相机（避免内容被工位栏遮住）
      var bt = document.getElementById('bottom');
      if (bt) {
        var bh = Math.round(bt.getBoundingClientRect().height);
        if (bh !== lastBottomH) { lastBottomH = bh; fitCamera(); }
      }
    }
    patAcc += dt;
    if (patAcc > 0.25) { patAcc = 0; updatePatience(); }
  }
  requestAnimationFrame(loop);

  /* ------------------------------------------------------------- 游戏步进 */
  function customerMood(c) {
    var r = c.ticket.pat / c.ticket.patMax;
    if (c.ticket.state === 'served') return 'happy';
    if (r < 0.25) return 'angry';
    if (r < 0.5) return 'worried';
    return 'idle';
  }

  function step(dt) {
    if (G.pendingSpawn.length) {
      G.waveTimer += dt;
      if (G.waveTimer > G.pendingSpawn[0]) {
        G.pendingSpawn.shift();
        G.waveTimer = 0;
        if (!spawnCustomer()) G.pendingSpawn.unshift(0.4);
      }
    }

    var changed = false;
    G.customers.slice().forEach(function (c) {
      c.born = Math.min(1, c.born + dt * 2.2);
      var u = c.mesh.userData;
      u.phase += dt;
      u.head.rotation.y = Math.sin(u.phase * 0.7) * 0.14;
      u.head.position.y = 0.98 + Math.sin(u.phase * 2.2) * 0.015;
      // 入场：从 0 弹到正常大小（只在未离场时）
      if (c.ticket.state === 'waiting') {
        var grow = 1 - Math.pow(1 - c.born, 3);
        c.mesh.scale.setScalar(L.custScale * (0.4 + 0.6 * grow) * (0.94 + 0.06 * Math.sin(u.phase * 3)));
      }

      var mood = customerMood(c);
      if (u.mood !== mood) {
        u.mood = mood;
        u.mouth.geometry = u.mouths[mood === 'happy' ? 'smile' : (mood === 'angry' ? 'frown' : 'flat')];
        u.mouth.rotation.z = mood === 'angry' ? 0 : Math.PI;
      }
      if (mood === 'happy') {
        u.armL.rotation.z = 0.9 + Math.sin(u.phase * 8) * 0.25;
        u.armR.rotation.z = -0.9 - Math.sin(u.phase * 8) * 0.25;
        u.jump = Math.max(0, u.jump - dt * 1.6);
        c.mesh.position.y = L.platH + Math.abs(Math.sin(u.phase * 7)) * 0.22 * u.jump;
      } else if (mood === 'angry') {
        u.armL.rotation.z = -0.35 + Math.sin(u.phase * 6) * 0.3;
        u.armR.rotation.z = 0.35 - Math.sin(u.phase * 6) * 0.3;
        c.mesh.position.y = L.platH;
      } else if (mood === 'worried') {
        u.armL.rotation.z = 0.2; u.armR.rotation.z = -0.2;
        c.mesh.position.y = L.platH;
      } else {
        u.armL.rotation.z = 0.1; u.armR.rotation.z = -0.1;
        c.mesh.position.y = L.platH;
      }

      if (c.ticket.state === 'waiting') {
        if (!guide.on) c.ticket.pat -= dt;      // 引导期间冻结耐心
        if (c.ticket.pat <= 0) {
          c.ticket.state = 'left';
          G.lost++; G.combo = 0;
          AU.angry();
          toast('客人 #' + c.ticket.num + ' 等太久走了！', 'bad');
          changed = true;
        } else if (c.ticket.pat < 10 && !c.ticket.warned) { c.ticket.warned = true; AU.warn(); }
      }
      if (c.ticket.state !== 'waiting') {
        c.leaveT += dt;
        if (c.leaveT > 1.0) {
          c.mesh.position.y = L.platH;
          c.mesh.position.z -= dt * 1.1;
          c.mesh.rotation.y += dt * 0.8;
          c.mesh.scale.setScalar(Math.max(0.01, L.custScale * (1 - (c.leaveT - 1.0) * 0.85)));
        }
      }    });
    var before = G.customers.length;
    G.customers = G.customers.filter(function (c) { return !(c.ticket.state !== 'waiting' && c.leaveT > 2.1); });
    if (G.customers.length !== before) {
      changed = true;
      lastCardsKey = '';
    }
    Array.prototype.slice.call(elTickets.children).forEach(function (el) {
      var still = G.customers.some(function (c) { return c.id === el.dataset.cid; });
      if (!still) el.parentNode.removeChild(el);
    });

    if (G.anim) {
      G.anim.t += dt;
      if (G.anim.kind === 'dough') {
        var pin = props.dough.userData.pin;
        pin.position.x = Math.sin(G.anim.t * 24) * 0.24;
        pin.rotation.z = Math.sin(G.anim.t * 24) * 0.3;
      } else if (G.anim.kind === 'sauce') {
        if (G.anim.t >= G.anim.dur && !G.anim.done) {
          G.anim.done = true;
          if (G.plate) G.plate.sauce = true;
          updatePlatePizza(); renderCurrent();
        }
      } else if (G.anim.kind === 'drink') {
        if (G.anim.t >= G.anim.dur && !G.anim.done) {
          G.anim.done = true;
          G.tray.push({ kind: 'drink', type: G.anim.drinkType });
          AU.plop();
          updateStationUI(); renderTray(); updateTrayVisuals();
        }
      }
      if (G.anim.t >= G.anim.dur + 0.05) {
        if (G.anim.kind === 'dough' && G.plate) { G.plate.dough = true; updatePlatePizza(); }
        G.anim = null;
        updateStationUI(); renderCurrent();
      }
    }

    var ovenChanged = false;
    G.oven.forEach(function (o) {
      o.t += dt;
      var prev = o.doneness;
      o.doneness = o.t / 15;
      if (prev < 0.45 && o.doneness >= 0.45) { AU.cooked(); toast('炉内披萨刚好！', 'good'); }
      if (prev < 0.9 && o.doneness >= 0.9 && !o.alerted) { o.alerted = true; AU.burnt(); toast('要烤焦了！快出炉', 'bad'); }
      ovenChanged = true;
    });
    if (ovenChanged) { updateOvenVisuals(); updateStationUI(); }

    var fryChanged = false;
    G.fryer.forEach(function (f) {
      f.t += dt;
      if (!f.ready && f.t >= f.readyAt) { f.ready = true; AU.cooked(); fryChanged = true; }
      if (!f.burnt && f.t >= f.burntAt) { f.burnt = true; AU.burnt(); toast(f.type + '炸过了', 'bad'); fryChanged = true; }
    });
    if (fryChanged || G.fryer.length) { updateFryerVisuals(); updateStationUI(); }

    for (var i = stars.length - 1; i >= 0; i--) {
      var s = stars[i];
      s.life -= dt;
      s.vy -= dt * 3.2;
      s.g.position.x += s.vx * dt; s.g.position.y += s.vy * dt; s.g.position.z += s.vz * dt;
      s.g.rotation.x += dt * 6; s.g.rotation.y += dt * 5;
      s.g.scale.setScalar(Math.max(0.01, s.life));
      if (s.life <= 0) { scene.remove(s.g); stars.splice(i, 1); }
    }

    if (!G.pendingSpawn.length && G.customers.length === 0) {
      if (G.wave >= G.waveCount - 1) { gameOver(); return; }
      G.waveBreak += dt;
      if (G.waveBreak > 1.6) { G.waveBreak = 0; startWave(G.wave + 1); }
    } else G.waveBreak = 0;

    if (changed) { lastCardsKey = ''; renderOrders(); updateStationUI(); renderCurrent(); }
  }

  /* --------------------------------------------------------------- 结束 */
  function gameOver() {
    G.over = true;
    var box = $('#panelBox');
    box.innerHTML = '<h2>🍕 营业结束！</h2>'
      + '<p class="result">成功出餐 <b>' + G.served + '</b> 单　·　流失 <b>' + G.lost + '</b> 位客人<br>'
      + '今日营业额 💰 <b>' + G.money + '</b> 元</p>'
      + '<button class="btn" id="btnRestart">再来一局</button>';
    $('#overlay').classList.remove('hide');
    $('#btnRestart').addEventListener('click', function () { location.reload(); });
    AU.serve();
  }

  /* --------------------------------------------------------- 尺寸自适应 */
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    var wantNarrow = (w / h) < 1.12 || w < 680;
    var mode = wantNarrow ? 'narrow' : 'wide';
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, wantNarrow ? 1.5 : 1.8));
    if (mode !== currentMode) applyLayout(mode);
    else {
      camera.fov = L.fov;
      camera.updateProjectionMatrix();
      fitCamera();
    }
    popBottomCache = '';
    positionPopover();
  }
  window.addEventListener('resize', resize);
  resize();

  /* --------------------------------------------------------------- 启动 */
  function startGame(withGuide) {
    AU.init();
    AU.setMute(false);
    G.started = true;
    $('#overlay').classList.add('hide');
    startWave(0);
    guide.on = !!withGuide;
    if (withGuide) {
      // 引导期间不弹波次横幅，避免和提示气泡叠在一起
      clearTimeout(banner._t);
      elBanner.classList.remove('show');
    }
    renderOrders();
    updateStationUI();
    renderCurrent();
    updateStats();
    if (withGuide) { toast('跟着提示做第一单', 'good'); updateGuide(); }
    else toast('点顾客头顶的小票查看订单', 'good');
  }

  (function () {
    var withGuide = guideDefault();
    $('#btnStart').textContent = withGuide ? '开始营业 · 带新手引导' : '开始营业';
    $('#btnStartSkip').textContent = withGuide ? '跳过引导，直接开始' : '重看新手引导';
    $('#btnStart').addEventListener('click', function () { startGame(withGuide); });
    $('#btnStartSkip').addEventListener('click', function () { startGame(!withGuide); });
  })();

  /* --------------------------------------------------------- 玩法速查（暂停） */
  $('#btnHelp').addEventListener('click', function () {
    AU.click();
    if (!G.started || G.over) return;
    G.paused = true;
    var box = $('#panelBox');
    box.innerHTML = '<h2>🍕 玩法速查</h2>'
      + '<ul>'
      + '<li>点<strong>顾客头顶的小票</strong>看订单：配料、小食、饮料和耐心</li>'
      + '<li>案板顺序：<b>擀面 → 酱料 → 配料</b>，配料照小票放，放对了小票上会打勾</li>'
      + '<li><b>烤箱</b>：等炉口牌子变「刚好」再取出；太生会被退回，烤焦只能倒掉重做</li>'
      + '<li><b>油炸</b>小食、<b>饮料</b>单独做，做好会进托盘</li>'
      + '<li>选中对应小票再点<b>上餐</b>；缺东西会被拒收并提示还缺什么</li>'
      + '<li>烤箱进度条：蓝＝还生　绿＝刚好　黄＝偏焦　红＝烤焦</li>'
      + '</ul>'
      + '<div class="btnrow">'
      + '<button class="btn" id="btnHelpClose">继续营业</button>'
      + '<button class="btn ghost" id="btnHelpGuide">重看新手引导（重新开局）</button>'
      + '</div>';
    $('#overlay').classList.remove('hide');
    $('#btnHelpClose').addEventListener('click', function () {
      AU.click();
      G.paused = false;
      $('#overlay').classList.add('hide');
    });
    $('#btnHelpGuide').addEventListener('click', function () {
      AU.click();
      storeSet(GUIDE_KEY, '');
      location.reload();
    });
  });

  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  canvas.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });

  /* 调试出口（供自动化测试读取场景状态） */
  window.__G = G;
  window.__scene = scene;
  window.__camera = camera;
  window.__props = props;
  window.__AU = AU;
  window.__renderer = renderer;
  window.__spawn = function () { return spawnCustomer(); };
  window.__guideStep = function () { return guide.on ? guideStep() : null; };
  window.__guideOn = function () { return guide.on; };
  /* 音效计数：自动化测试用来验证"每种动作有不同音效" */
  window.__sfx = {};
  (function () {
    var names = ['click', 'roll', 'pour', 'plop', 'clank', 'cooked', 'burnt', 'serve', 'coin', 'angry', 'arrive', 'warn', 'fail', 'trash'];
    names.forEach(function (n) {
      var orig = AU[n];
      AU[n] = function () {
        window.__sfx[n] = (window.__sfx[n] || 0) + 1;
        return orig.apply(AU, arguments);
      };
    });
  })();
})();
