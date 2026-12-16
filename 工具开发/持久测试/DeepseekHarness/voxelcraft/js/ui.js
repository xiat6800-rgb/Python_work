/* VoxelCraft - ui.js
 * HUD / 菜单 / 快捷栏 / 背包与合成 / 生存状态 / 死亡界面。
 */
(function (root) {
  'use strict';
  var VC = root.VC;
  var doc = root.document;
  var B = VC.Blocks;
  var UI = VC.UI = {};
  var els = {};
  var cb = {};

  function qs(id) { return doc.getElementById(id); }
  function show(el, v) { if (el) el.classList.toggle('hidden', !v); }
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  UI.settings = { viewDistance: 6, sensitivity: 1.0, volume: 0.6, fov: 70 };
  UI.atlasReady = false;
  UI.debugOn = false;
  UI._toastTimer = 0;
  UI._nameTimer = 0;
  UI.slots = [];          // HUD 快捷栏
  UI.hotbarIds = [];
  UI.selected = 0;

  // 背包界面状态
  UI.invOpen = false;
  UI.furnaceOpen = false;
  UI.chestOpen = false;
  UI.hopperOpen = false;
  UI.hopper = null;
  UI.furnace = null;
  UI.chest = null;
  UI.villagerOpen = false;
  UI.offers = null;
  UI.tradeEls = [];
  UI.inv = null;
  UI.invMode = 'survival';
  UI.cursor = null;
  UI.craftGrid = [null, null, null, null, null, null, null, null, null];
  UI.armor = [null, null, null, null]; // head / chest / legs / feet
  UI.armorPoints = 0;
  UI.craftOutput = null;
  UI._invBuilt = false;
  UI._furnaceBuilt = false;
  UI._creativeBuilt = false;
  UI._cbInv = null;
  UI._cbOverflow = null;
  UI._cbSelect = null;
  UI._mouse = { x: 0, y: 0 };

  // ---------------- 初始化 ----------------
  UI.init = function (callbacks) {
    cb = callbacks || {};
    els.start = qs('start');
    els.pause = qs('pause');
    els.death = qs('death');
    els.deathReason = qs('deathReason');
    els.inventory = qs('inventory');
    els.loading = qs('loading');
    els.loadingText = qs('loadingText');
    els.hud = qs('hud');
    els.debug = qs('debug');
    els.status = qs('status');
    els.effects = qs('effects');
    els.bossbar = qs('bossbar');
    els.bossname = qs('bossname');
    els.bossfill = qs('bossfill');
    els.chatlog = qs('chatlog');
    els.chatinput = qs('chatinput');
    els.playerlist = qs('playerlist');
    els.toolhud = qs('toolhud');
    els.hotbar = qs('hotbar');
    els.toast = qs('toast');
    els.itemname = qs('itemname');
    els.underwater = qs('underwater');
    els.hurt = qs('hurt');
    els.fatal = qs('fatal');
    els.seedInput = qs('seedInput');
    els.btnSurvival = qs('btnNewSurvival');
    els.btnCreative = qs('btnNewCreative');
    els.btnContinue = qs('btnContinue');
    els.btnResume = qs('btnResume');
    els.btnSave = qs('btnSave');
    els.btnQuit = qs('btnQuit');
    els.btnRespawn = qs('btnRespawn');
    els.btnDeathMenu = qs('btnDeathMenu');
    els.pausePos = qs('pausePos');
    els.pauseTime = qs('pauseTime');
    els.hearts = qs('hearts');
    els.armorBar = qs('armorBar');
    els.armorRow = qs('armorRow');
    els.hunger = qs('hunger');
    els.air = qs('air');
    els.minebar = qs('minebar');
    els.minefill = qs('minefill');
    els.craftRow = qs('craftRow');
    els.craftGrid = qs('craftGrid');
    els.craftOut = qs('craftOut');
    els.creativeRow = qs('creativeRow');
    els.creativeGrid = qs('creativeGrid');
    els.invStorage = qs('invStorage');
    els.invHotbar = qs('invHotbar');
    els.invCursor = qs('invCursor');
    els.invTitle = qs('invTitle');
    els.invHint = qs('invHint');
    els.furnaceScreen = qs('furnaceScreen');
    els.furnaceInput = qs('furnaceInput');
    els.furnaceFuel = qs('furnaceFuel');
    els.furnaceOutput = qs('furnaceOutput');
    els.furnaceFlameFill = qs('furnaceFlameFill');
    els.furnaceProgressFill = qs('furnaceProgressFill');
    els.furnaceStorage = qs('furnaceStorage');
    els.furnaceHotbar = qs('furnaceHotbar');
    els.furnaceCursor = qs('furnaceCursor');
    els.chestScreen = qs('chestScreen');
    els.chestTitle = qs('chestTitle');
    els.chestGrid = qs('chestGrid');
    els.chestStorage = qs('chestStorage');
    els.chestHotbar = qs('chestHotbar');
    els.chestCursor = qs('chestCursor');
    els.hopperScreen = qs('hopperScreen');
    els.hopperGrid = qs('hopperGrid');
    els.hopperStorage = qs('hopperStorage');
    els.hopperHotbar = qs('hopperHotbar');
    els.hopperCursor = qs('hopperCursor');
    els.xpFill = qs('xpfill');
    els.xpLevel = qs('xplevel');
    els.enchantScreen = qs('enchantScreen');
    els.enchantOptions = qs('enchantOptions');
    els.enchantHeld = qs('enchantHeld');
    els.sleepFade = qs('sleepFade');
    els.villagerScreen = qs('villagerScreen');
    els.tradeList = qs('tradeList');
    els.villagerTitle = qs('villagerTitle');

    var saved = VC.Save.loadSettings();
    if (saved) {
      if (saved.viewDistance) UI.settings.viewDistance = saved.viewDistance;
      if (saved.sensitivity) UI.settings.sensitivity = saved.sensitivity;
      if (typeof saved.volume === 'number') UI.settings.volume = saved.volume;
    }
    UI._syncSettingsUI();

    var pairs = ['setDist', 'setSens', 'setVol', 'setDist2', 'setSens2', 'setVol2'];
    var keys = ['viewDistance', 'sensitivity', 'volume', 'viewDistance', 'sensitivity', 'volume'];
    var fmt = [String, function (v) { return Number(v).toFixed(1); }, function (v) { return Math.round(v * 100) + '%'; },
      String, function (v) { return Number(v).toFixed(1); }, function (v) { return Math.round(v * 100) + '%'; }];
    for (var i = 0; i < pairs.length; i++) {
      (function (idx) {
        var input = qs(pairs[idx]);
        if (!input) return;
        input.addEventListener('input', function () {
          UI.settings[keys[idx]] = Number(input.value);
          UI._syncSettingsUI();
          VC.Save.saveSettings(UI.settings);
          if (cb.onSettings) cb.onSettings(UI.getSettings());
        });
      })(i);
    }

    els.btnSurvival.addEventListener('click', function () {
      var seed = els.seedInput.value.trim() || String(Math.floor(Math.random() * 999999) + 1);
      if (cb.onStartNew) cb.onStartNew(seed, 'survival');
    });
    els.btnCreative.addEventListener('click', function () {
      var seed = els.seedInput.value.trim() || String(Math.floor(Math.random() * 999999) + 1);
      if (cb.onStartNew) cb.onStartNew(seed, 'creative');
    });
    els.btnContinue.addEventListener('click', function () { if (cb.onContinue) cb.onContinue(); });
    els.btnResume.addEventListener('click', function () { if (cb.onResume) cb.onResume(); });
    els.btnSave.addEventListener('click', function () { if (cb.onSave) cb.onSave(); });
    els.btnQuit.addEventListener('click', function () { if (cb.onQuit) cb.onQuit(); });
    els.btnRespawn.addEventListener('click', function () { if (cb.onRespawn) cb.onRespawn(); });
    els.btnDeathMenu.addEventListener('click', function () { if (cb.onDeathMenu) cb.onDeathMenu(); });

    els.seedInput.value = String(Math.floor(Math.random() * 900000) + 100000);

    UI.buildHotbar();
    UI.buildStatIcons();
    UI._buildInventoryShell();
    UI._buildCreativePalette();
    show(els.hud, false);

    // 背包鼠标跟随
    doc.addEventListener('mousemove', function (e) {
      UI._mouse.x = e.clientX;
      UI._mouse.y = e.clientY;
      var cur = UI.furnaceOpen ? els.furnaceCursor : (UI.chestOpen ? els.chestCursor : els.invCursor);
      if (UI.cursor && cur) {
        cur.style.left = e.clientX + 'px';
        cur.style.top = e.clientY + 'px';
      }
    }, false);
    doc.addEventListener('contextmenu', function (e) {
      if (UI.invOpen) e.preventDefault();
    }, false);
  };

  UI._syncSettingsUI = function () {
    var map = [
      ['setDist', 'setDistVal', UI.settings.viewDistance, String],
      ['setSens', 'setSensVal', UI.settings.sensitivity, function (v) { return Number(v).toFixed(1); }],
      ['setVol', 'setVolVal', UI.settings.volume, function (v) { return Math.round(v * 100) + '%'; }],
      ['setDist2', 'setDist2Val', UI.settings.viewDistance, String],
      ['setSens2', 'setSens2Val', UI.settings.sensitivity, function (v) { return Number(v).toFixed(1); }],
      ['setVol2', 'setVol2Val', UI.settings.volume, function (v) { return Math.round(v * 100) + '%'; }]
    ];
    map.forEach(function (m) {
      var input = qs(m[0]), label = qs(m[1]);
      if (input) input.value = m[2];
      if (label) label.textContent = m[3](m[2]);
    });
  };

  UI.getSettings = function () {
    return {
      viewDistance: UI.settings.viewDistance,
      sensitivity: UI.settings.sensitivity,
      volume: UI.settings.volume,
      fov: UI.settings.fov
    };
  };

  // ---------------- 图标 ----------------
  function iconTile(id) {
    if (!id) return -1;
    if (VC.Items && VC.Items.isBlock(id)) return B.get(id).tex[2];
    if (VC.Items) return VC.Items.iconTile(id);
    return B.get(id).tex[2];
  }

  function drawIcon(canvas, id, size) {
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!id || !UI.atlasReady) return;
    var tile = iconTile(id);
    if (tile < 0) return;
    VC.Textures.drawIcon(ctx, tile, 0, 0, canvas.width);
  }

  // ---------------- HUD 快捷栏 ----------------
  UI.buildHotbar = function () {
    els.hotbar.innerHTML = '';
    UI.slots = [];
    for (var i = 0; i < 9; i++) {
      var slot = el('div', 'slot');
      var cv = el('canvas', 'icon');
      cv.width = 48; cv.height = 48;
      var num = el('span', 'num', String(i + 1));
      var count = el('span', 'count', '');
      slot.appendChild(cv);
      slot.appendChild(num);
      slot.appendChild(count);
      (function (idx) {
        slot.addEventListener('mousedown', function (e) {
          e.stopPropagation();
          if (cb.onHotbarSelect) cb.onHotbarSelect(idx);
        });
      })(i);
      els.hotbar.appendChild(slot);
      UI.slots.push({ el: slot, canvas: cv, countEl: count, id: -1, count: -1 });
    }
  };

  UI.setAtlas = function () {
    UI.atlasReady = true;
    UI._invBuilt = false;
    UI._furnaceBuilt = false;
    UI._chestBuilt = false;
    UI._creativeBuilt = false;
    for (var i = 0; i < UI.slots.length; i++) UI.slots[i].id = -1;
    if (UI.hotbarIds.length) UI.setHotbar(UI.hotbarIds, UI.selected);
    if (UI.invOpen) UI.refreshInventory();
    if (UI.furnaceOpen) UI.refreshFurnace();
    if (UI.chestOpen) UI.refreshChest();
    if (UI.hopperOpen) UI.refreshHopper();
  };

  // hotbar 参数: 数组 (槽位 {id,count}) 或背包对象
  UI.setHotbar = function (slotsOrInv, selected) {
    var slots = slotsOrInv && slotsOrInv.slots ? slotsOrInv.slots : (slotsOrInv || []);
    UI.hotbarIds = slots.slice(0, 9);
    if (selected != null) UI.selected = selected;
    for (var i = 0; i < UI.slots.length; i++) {
      var s = UI.slots[i];
      var stack = slots[i] || null;
      var id = stack ? stack.id : 0;
      var key = stackIconKey(stack);
      if (s.iconKey !== key) {
        drawStackIcon(s.canvas, stack, 48);
        s.iconKey = key;
        s.id = id;
        s.el.title = stack ? VC.Items.name(id) : '';
      }
      var cnt = stack ? stack.count : 0;
      if (s.count !== cnt) {
        s.countEl.textContent = cnt > 1 ? String(cnt) : '';
        s.count = cnt;
      }
      s.el.classList.toggle('selected', i === UI.selected);
      s.el.classList.toggle('empty', !stack);
    }
  };

  UI.setSelectedName = function (name) {
    if (!els.itemname) return;
    if (!name) { els.itemname.classList.remove('show'); return; }
    els.itemname.textContent = name;
    els.itemname.classList.add('show');
    if (UI._nameTimer) clearTimeout(UI._nameTimer);
    UI._nameTimer = setTimeout(function () {
      els.itemname.classList.remove('show');
    }, 1600);
  };

  // ---------------- 生存状态图标 ----------------
  var HEART = [
    '  XX XX  ',
    ' XXXXXXX ',
    'XXXXXXXXX',
    'XXXXXXXXX',
    'XXXXXXXXX',
    ' XXXXXXX ',
    '  XXXXX  ',
    '   XXX   ',
    '    X    '
  ];

  function pixelIcon(canvas, rows, color, emptyColor, half) {
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var s = 2, ox = 1, oy = 1;
    for (var y = 0; y < rows.length; y++) {
      for (var x = 0; x < rows[y].length; x++) {
        if (rows[y][x] !== 'X') continue;
        var full = true;
        if (half) full = x < 4;
        ctx.fillStyle = full ? color : emptyColor;
        ctx.fillRect(ox + x * s, oy + y * s, s, s);
      }
    }
  }

  function drawHeart(canvas, level) { // level: 2 full, 1 half, 0 empty
    if (level === 2) pixelIcon(canvas, HEART, '#e43a3a', '#3b2020', false);
    else if (level === 1) pixelIcon(canvas, HEART, '#e43a3a', '#3b2020', true);
    else pixelIcon(canvas, HEART, '#3b2020', '#3b2020', false);
  }

  function drawHunger(canvas, level) {
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var full = level === 2, half = level === 1;
    var meat = full || half ? '#c9803c' : '#3d3024';
    var bone = full || half ? '#efeadd' : '#4a4540';
    // 肉
    ctx.fillStyle = meat;
    ctx.beginPath();
    ctx.ellipse(7, 7, 6, 5.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
    if (half) {
      ctx.fillStyle = '#3d3024';
      ctx.fillRect(9, 0, 12, 20);
    }
    // 骨头
    ctx.strokeStyle = bone;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(10.5, 10.5);
    ctx.lineTo(15, 15);
    ctx.stroke();
    ctx.fillStyle = bone;
    ctx.beginPath(); ctx.arc(15.5, 15.5, 2.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(17.2, 13.8, 1.7, 0, Math.PI * 2); ctx.fill();
  }

  function drawBubble(canvas, full) {
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = full ? '#bfe8ff' : '#3b4b5a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(9, 10, 6, 0, Math.PI * 2);
    ctx.stroke();
    if (full) {
      ctx.fillStyle = 'rgba(160, 220, 255, 0.35)';
      ctx.beginPath(); ctx.arc(9, 10, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(6.5, 7.5, 1.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawArmorPip(canvas, full) {
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.beginPath();
    ctx.moveTo(10, 2);
    ctx.lineTo(17, 5);
    ctx.lineTo(17, 11);
    ctx.lineTo(10, 18);
    ctx.lineTo(3, 11);
    ctx.lineTo(3, 5);
    ctx.closePath();
    if (full) {
      ctx.fillStyle = '#cfd8e8';
      ctx.fill();
      ctx.strokeStyle = '#6f7d92';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(56, 65, 80, 0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120, 136, 158, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  UI.buildStatIcons = function () {
    function buildStat(container, n, painter) {
      container.innerHTML = '';
      var arr = [];
      for (var i = 0; i < n; i++) {
        var cv = el('canvas');
        cv.width = 20; cv.height = 20;
        container.appendChild(cv);
        arr.push({ canvas: cv, last: -1 });
      }
      return arr;
    }
    UI._hearts = buildStat(els.hearts, 10);
    UI._hunger = buildStat(els.hunger, 10);
    UI._air = buildStat(els.air, 10);
    UI._armor = buildStat(els.armorBar, 10);
    UI._statState = { health: -1, hunger: -1, air: -1, mode: '' };
    UI._armorState = -1;
  };

  UI.updateSurvival = function (info) {
    var mode = info.mode || 'creative';
    var survival = mode === 'survival';
    show(els.hearts, survival);
    show(els.hunger, survival);
    if (!survival) { show(els.air, false); UI._statState.mode = mode; return; }
    var st = UI._statState;
    if (st.mode !== mode || st.health !== info.health) {
      var hp = Math.max(0, info.health);
      for (var i = 0; i < 10; i++) {
        var lvl = hp >= (i + 1) * 2 ? 2 : (hp >= i * 2 + 1 ? 1 : 0);
        drawHeart(UI._hearts[i].canvas, lvl);
      }
      st.health = info.health;
    }
    if (st.mode !== mode || st.hunger !== info.hunger) {
      var hg = Math.max(0, info.hunger);
      for (var j = 0; j < 10; j++) {
        var lv = hg >= (j + 1) * 2 ? 2 : (hg >= j * 2 + 1 ? 1 : 0);
        drawHunger(UI._hunger[j].canvas, lv);
      }
      st.hunger = info.hunger;
    }
    var showAir = info.air < info.maxAir - 0.5 || info.underwater;
    show(els.air, showAir);
    if (showAir) {
      var bubbles = Math.ceil(info.air / 30);
      for (var k = 0; k < 10; k++) {
        drawBubble(UI._air[k].canvas, k < bubbles);
      }
    }
    st.mode = mode;
    st.air = info.air;
  };

  UI.setArmor = function (points, visible) {
    if (!UI._armor) return;
    points = Math.max(0, Math.min(20, points | 0));
    var showBar = !!visible && points > 0;
    show(els.armorBar, showBar);
    if (!showBar) { UI._armorState = -1; return; }
    if (UI._armorState === points) return;
    UI._armorState = points;
    var pips = Math.ceil(points / 2);
    for (var i = 0; i < 10; i++) {
      drawArmorPip(UI._armor[i].canvas, i < pips);
    }
  };

  UI.setMiningProgress = function (p) {
    if (!els.minebar) return;
    if (!p || p <= 0.001) {
      show(els.minebar, false);
      els.minefill.style.width = '0%';
    } else {
      show(els.minebar, true);
      els.minefill.style.width = Math.min(100, p * 100).toFixed(1) + '%';
    }
  };

  UI.flashHurt = function () {
    if (!els.hurt) return;
    els.hurt.classList.remove('show');
    void els.hurt.offsetWidth;
    els.hurt.classList.add('show');
    setTimeout(function () { els.hurt.classList.remove('show'); }, 180);
  };

  // ---------------- 背包 & 合成 ----------------
  function slotCanvas(slotEl) { return slotEl.querySelector('canvas'); }
  function slotCountEl(slotEl) { return slotEl.querySelector('.count'); }

  // 绘制物品图标 + 耐久条 (工具/盔甲)
  function drawStackIcon(cv, stack, size) {
    var id = stack ? (stack.id | 0) : 0;
    drawIcon(cv, id, size);
    if (!stack) return;
    var max = VC.Items.maxDurability ? VC.Items.maxDurability(id) : 0;
    if (max <= 0) return;
    var dur = VC.Items.stackDurability ? VC.Items.stackDurability(stack) : max;
    if (dur >= max) return;
    var ctx = cv.getContext('2d');
    var w = cv.width, h = cv.height;
    var barH = Math.max(2, Math.round(h * 0.09));
    var pad = Math.round(w * 0.12);
    var x0 = pad, y0 = h - barH - Math.round(h * 0.1), bw = w - pad * 2;
    var ratio = Math.max(0, Math.min(1, dur / max));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(x0, y0, bw, barH);
    ctx.fillStyle = ratio > 0.5 ? '#5fd35a' : (ratio > 0.25 ? '#e8c84a' : '#e25a3a');
    ctx.fillRect(x0, y0, Math.max(1, Math.round(bw * ratio)), barH);
  }

  function stackIconKey(stack) {
    if (!stack) return '0';
    return (stack.id | 0) + ':' + (stack.dur == null ? 'x' : stack.dur);
  }

  function setSlotVisual(slotEl, stack) {
    var cv = slotCanvas(slotEl);
    if (!cv) return;
    var key = stackIconKey(stack);
    if (slotEl._iconKey !== key) {
      drawStackIcon(cv, stack, cv.width);
      slotEl._iconKey = key;
      slotEl.title = stack ? VC.Items.name(stack.id) : '';
    }
    var ce = slotCountEl(slotEl);
    if (ce) ce.textContent = stack && stack.count > 1 ? String(stack.count) : '';
    slotEl.classList.toggle('empty', !stack);
  }

  function makeInvSlot(kind, index) {
    var s = el('div', 'inv-slot');
    s.dataset.kind = kind;
    s.dataset.index = String(index);
    var cv = el('canvas');
    cv.width = 48; cv.height = 48;
    var cnt = el('span', 'count', '');
    s.appendChild(cv);
    s.appendChild(cnt);
    s.addEventListener('mousedown', onSlotMouse);
    return s;
  }

  UI._buildInventoryShell = function () {
    els.craftGrid.innerHTML = '';
    UI.craftEls = [];
    for (var i = 0; i < 9; i++) {
      var s = makeInvSlot('craft', i);
      els.craftGrid.appendChild(s);
      UI.craftEls.push(s);
    }
    UI.craftOut = els.craftOut;
    UI.craftOut.innerHTML = '';
    var oCv = el('canvas');
    oCv.width = 56; oCv.height = 56;
    var oCnt = el('span', 'count', '');
    UI.craftOut.appendChild(oCv);
    UI.craftOut.appendChild(oCnt);
    UI.craftOut.addEventListener('mousedown', onSlotMouse);

    els.invStorage.innerHTML = '';
    UI.storageEls = [];
    for (var j = 9; j < 36; j++) {
      var st = makeInvSlot('inv', j);
      els.invStorage.appendChild(st);
      UI.storageEls.push(st);
    }
    els.invHotbar.innerHTML = '';
    UI.hotbarEls = [];
    for (var k = 0; k < 9; k++) {
      var h = makeInvSlot('inv', k);
      h.classList.add('hot');
      els.invHotbar.appendChild(h);
      UI.hotbarEls.push(h);
    }
    els.armorRow.innerHTML = '';
    UI.armorEls = [];
    for (var a = 0; a < 4; a++) {
      var ar = makeInvSlot('armor', a);
      ar.classList.add('armor-slot');
      ar.title = ['头盔', '胸甲', '护腿', '靴子'][a];
      els.armorRow.appendChild(ar);
      UI.armorEls.push(ar);
    }
    UI._invBuilt = true;
  };

  UI._buildCreativePalette = function () {
    if (!VC.Items || !els.creativeGrid) return;
    els.creativeGrid.innerHTML = '';
    var ids = VC.Items.creativeList();
    UI.creativeEls = [];
    ids.forEach(function (id) {
      var item = el('div', 'creative-item');
      var cv = el('canvas');
      cv.width = 40; cv.height = 40;
      item.appendChild(cv);
      item.title = VC.Items.name(id);
      item.addEventListener('mousedown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (!UI.invOpen) return;
        if (UI.cursor) return; // 先放下光标物品
        UI.inv.set(UI.selected, { id: id, count: VC.Items.maxStack(id) });
        UI.refreshInventory();
        if (UI._cbInv) UI._cbInv();
      });
      els.creativeGrid.appendChild(item);
      UI.creativeEls.push({ el: item, canvas: cv, id: id, drawn: false });
    });
    UI._creativeBuilt = true;
  };

  function drawCreative() {
    if (!UI.creativeEls) return;
    for (var i = 0; i < UI.creativeEls.length; i++) {
      var c = UI.creativeEls[i];
      if (!c.drawn) {
        drawIcon(c.canvas, c.id, 40);
        c.drawn = true;
      }
    }
  }

  function getStack(kind, index) {
    if (kind === 'craft') return UI.craftGrid[index];
    if (kind === 'inv') return UI.inv.slots[index];
    if (kind === 'armor') return UI.armor[index] || null;
    if (kind === 'chest') return UI.chest ? (UI.chest.slots[index] || null) : null;
    if (kind === 'hopper') return UI.hopper ? (UI.hopper.slots[index] || null) : null;
    if (kind === 'furnace') {
      var f = UI.furnace;
      if (!f) return null;
      if (index === 0) return f.input || null;
      if (index === 1) return f.fuel || null;
      if (index === 2) return f.output || null;
    }
    return null;
  }

  function setStack(kind, index, stack) {
    if (kind === 'craft') UI.craftGrid[index] = stack;
    else if (kind === 'inv') UI.inv.set(index, stack);
    else if (kind === 'armor') UI.armor[index] = stack;
    else if (kind === 'chest' && UI.chest) UI.chest.set(index, stack);
    else if (kind === 'hopper' && UI.hopper) UI.hopper.set(index, stack);
    else if (kind === 'furnace' && UI.furnace) {
      if (index === 0) UI.furnace.input = stack;
      else if (index === 1) UI.furnace.fuel = stack;
      else if (index === 2) UI.furnace.output = stack;
    }
  }

  function markDirty() {
    if (UI._cbInv) UI._cbInv();
  }

  function mergeInto(stacks, start, end, stack) {
    // 返回剩余数量
    var left = stack.count;
    for (var i = start; i < end && left > 0; i++) {
      var s = stacks[i];
      if (s && s.id === stack.id) {
        var max = VC.Items.maxStack(s.id);
        var n = Math.min(left, max - s.count);
        if (n > 0) { s.count += n; left -= n; }
      }
    }
    for (var j = start; j < end && left > 0; j++) {
      if (!stacks[j]) {
        var add = Math.min(left, VC.Items.maxStack(stack.id));
        stacks[j] = { id: stack.id, count: add };
        left -= add;
      }
    }
    return left;
  }

  function quickMove(index) {
    var stack = UI.inv.slots[index];
    if (!stack) return;
    UI.inv.set(index, null);
    var left = index < 9
      ? mergeInto(UI.inv.slots, 9, 36, stack)
      : mergeInto(UI.inv.slots, 0, 9, stack);
    if (left > 0) UI.inv.set(index, { id: stack.id, count: left });
  }

  function refreshCraftOutput() {
    var res = VC.Crafting ? VC.Crafting.match(UI.craftGrid) : null;
    UI.craftOutput = res;
    setSlotVisual(UI.craftOut, res ? { id: res.id, count: res.count } : null);
  }

  UI.refreshInventory = function () {
    if (!UI._invBuilt || !UI.inv) return;
    for (var i = 0; i < UI.storageEls.length; i++) {
      setSlotVisual(UI.storageEls[i], UI.inv.slots[i + 9]);
    }
    for (var j = 0; j < UI.hotbarEls.length; j++) {
      var h = UI.hotbarEls[j];
      setSlotVisual(h, UI.inv.slots[j]);
      h.classList.toggle('selected', j === UI.selected);
    }
    for (var a = 0; a < UI.armorEls.length; a++) {
      setSlotVisual(UI.armorEls[a], UI.armor[a]);
    }
    for (var k = 0; k < UI.craftEls.length; k++) {
      setSlotVisual(UI.craftEls[k], UI.craftGrid[k]);
    }
    refreshCraftOutput();
    // 光标
    var cur = els.invCursor;
    if (UI.cursor && UI.cursor.count > 0) {
      cur.classList.remove('hidden');
      var cv = cur.querySelector('canvas');
      var ck = stackIconKey(UI.cursor);
      if (cur._iconKey !== ck) {
        drawStackIcon(cv, UI.cursor, 48);
        cur._iconKey = ck;
      }
      cur.querySelector('span').textContent = UI.cursor.count > 1 ? String(UI.cursor.count) : '';
      cur.style.left = UI._mouse.x + 'px';
      cur.style.top = UI._mouse.y + 'px';
    } else {
      UI.cursor = null;
      cur.classList.add('hidden');
    }
    if (UI.invMode === 'creative') drawCreative();
  };

  function consumeCraftGrid() {
    for (var i = 0; i < 9; i++) {
      if (UI.craftGrid[i]) {
        UI.craftGrid[i].count -= 1;
        if (UI.craftGrid[i].count <= 0) UI.craftGrid[i] = null;
      }
    }
  }

  function craftToCursor() {
    var res = VC.Crafting.match(UI.craftGrid);
    if (!res) return false;
    if (!UI.cursor) {
      UI.cursor = { id: res.id, count: res.count };
    } else if (UI.cursor.id === res.id) {
      var max = VC.Items.maxStack(res.id);
      if (UI.cursor.count + res.count > max) return false;
      UI.cursor.count += res.count;
    } else {
      return false;
    }
    consumeCraftGrid();
    return true;
  }

  function craftToInventory(maxCrafts) {
    var made = 0;
    while (made < maxCrafts) {
      var res = VC.Crafting.match(UI.craftGrid);
      if (!res) break;
      if (UI.cursor) break;
      var left = UI.inv.add(res.id, res.count);
      if (left > 0 && UI._cbOverflow) UI._cbOverflow([{ id: res.id, count: left }]);
      consumeCraftGrid();
      made++;
    }
    return made;
  }

  function refreshCurrentUI() {
    if (UI.invOpen) UI.refreshInventory();
    if (UI.furnaceOpen) UI.refreshFurnace();
    if (UI.chestOpen) UI.refreshChest();
  }

  // 把整堆物品放入背包 (保留耐久; 返回放不下的数量)
  function addStackToInv(inv, stack) {
    var max = VC.Items.maxStack(stack.id);
    var left = stack.count;
    if (max > 1) left = inv.add(stack.id, stack.count);
    if (left > 0) {
      var idx = inv.firstEmpty();
      if (idx >= 0) {
        inv.set(idx, { id: stack.id, count: left, dur: stack.dur });
        left = 0;
      }
    }
    return left;
  }

  function moveToContainer(containerInv, stack) {
    var max = VC.Items.maxStack(stack.id);
    var left = stack.count;
    if (max > 1) left = containerInv.add(stack.id, stack.count);
    if (left > 0) {
      var idx = containerInv.firstEmpty();
      if (idx >= 0) {
        containerInv.set(idx, { id: stack.id, count: left, dur: stack.dur });
        left = 0;
      }
    }
    return left;
  }

  function transferStack(kind, index, right) {
    var stack = getStack(kind, index);
    if (!UI.cursor) {
      if (!stack) return;
      if (right) {
        if (stack.count <= 1) { UI.cursor = stack; setStack(kind, index, null); }
        else {
          var half = Math.ceil(stack.count / 2);
          UI.cursor = { id: stack.id, count: half };
          stack.count -= half;
        }
      } else {
        UI.cursor = stack;
        setStack(kind, index, null);
      }
    } else if (!stack) {
      if (right) {
        setStack(kind, index, { id: UI.cursor.id, count: 1 });
        UI.cursor.count--;
        if (UI.cursor.count <= 0) UI.cursor = null;
      } else {
        setStack(kind, index, UI.cursor);
        UI.cursor = null;
      }
    } else if (stack.id === UI.cursor.id) {
      var max = VC.Items.maxStack(stack.id);
      var space = max - stack.count;
      var move = right ? 1 : UI.cursor.count;
      var n = Math.min(space, move);
      if (n > 0) {
        stack.count += n;
        UI.cursor.count -= n;
        if (UI.cursor.count <= 0) UI.cursor = null;
      }
    } else {
      setStack(kind, index, UI.cursor);
      UI.cursor = stack;
    }
  }

  // 熔炉界面下 Shift+点击背包: 自动放入输入槽或燃料槽
  function furnaceQuickMove(index) {
    if (!UI.furnace) return;
    var stack = UI.inv.slots[index];
    if (!stack) return;
    var target = -1;
    if (VC.Smelting) {
      if (VC.Smelting.outputFor(stack.id)) target = 0;
      else if (VC.Smelting.isFuel(stack.id)) target = 1;
    }
    if (target < 0) return;
    var dst = getStack('furnace', target);
    if (!dst) {
      setStack('furnace', target, { id: stack.id, count: stack.count });
      UI.inv.set(index, null);
    } else if (dst.id === stack.id) {
      var max = VC.Items.maxStack(stack.id);
      var n = Math.min(stack.count, max - dst.count);
      if (n <= 0) return;
      dst.count += n;
      stack.count -= n;
      if (stack.count <= 0) UI.inv.set(index, null);
    }
  }

  function onSlotMouse(e) {
    if (!UI.invOpen && !UI.furnaceOpen && !UI.chestOpen && !UI.hopperOpen) return;
    e.preventDefault();
    e.stopPropagation();
    var slotEl = e.currentTarget;
    var kind = slotEl.dataset.kind;
    var index = Number(slotEl.dataset.index);
    var right = e.button === 2;

    if (kind === 'out') {
      if (e.shiftKey) craftToInventory(64);
      else craftToCursor();
      UI.refreshInventory();
      markDirty();
      return;
    }

    if (kind === 'armor') {
      var armorNames = ['head', 'chest', 'legs', 'feet'];
      var stackA = getStack('armor', index);
      if (!UI.cursor) {
        if (stackA) {
          UI.cursor = stackA;
          setStack('armor', index, null);
        }
      } else {
        var info = VC.Items.armorInfo(UI.cursor.id);
        if (info && info.slot === armorNames[index]) {
          if (!stackA) {
            setStack('armor', index, UI.cursor);
            UI.cursor = null;
          } else {
            setStack('armor', index, UI.cursor);
            UI.cursor = stackA;
          }
        }
      }
      refreshCurrentUI();
      markDirty();
      return;
    }

    if (kind === 'hopper') {
      if (e.shiftKey) {
        var stHop = getStack('hopper', index);
        if (stHop) {
          setStack('hopper', index, null);
          var leftH = addStackToInv(UI.inv, stHop);
          if (leftH > 0) setStack('hopper', index, { id: stHop.id, count: leftH, dur: stHop.dur });
        }
      } else {
        transferStack(kind, index, right);
      }
      refreshCurrentUI();
      markDirty();
      return;
    }

    if (kind === 'chest') {
      if (e.shiftKey) {
        var stChest = getStack('chest', index);
        if (stChest) {
          setStack('chest', index, null);
          var leftC = addStackToInv(UI.inv, stChest);
          if (leftC > 0) setStack('chest', index, { id: stChest.id, count: leftC, dur: stChest.dur });
        }
      } else {
        transferStack(kind, index, right);
      }
      refreshCurrentUI();
      markDirty();
      return;
    }

    if (kind === 'furnace') {
      if (index === 2) {
        // 产物槽只能取出, 不能放入
        var out = getStack('furnace', 2);
        if (out) {
          if (!UI.cursor) {
            UI.cursor = out;
            setStack('furnace', 2, null);
          } else if (UI.cursor.id === out.id) {
            var maxO = VC.Items.maxStack(out.id);
            var nO = Math.min(out.count, maxO - UI.cursor.count);
            if (nO > 0) {
              UI.cursor.count += nO;
              out.count -= nO;
              if (out.count <= 0) setStack('furnace', 2, null);
            }
          }
        }
      } else {
        transferStack(kind, index, right);
      }
      refreshCurrentUI();
      markDirty();
      return;
    }

    if (e.shiftKey && kind === 'inv') {
      if (UI.furnaceOpen) {
        furnaceQuickMove(index);
      } else if (UI.chestOpen) {
        var stInv = UI.inv.slots[index];
        if (stInv) {
          UI.inv.set(index, null);
          var leftInv = moveToContainer(UI.chest, stInv);
          if (leftInv > 0) UI.inv.set(index, { id: stInv.id, count: leftInv, dur: stInv.dur });
        }
      } else if (UI.hopperOpen) {
        var stHopInv = UI.inv.slots[index];
        if (stHopInv) {
          UI.inv.set(index, null);
          var leftHop = moveToContainer(UI.hopper, stHopInv);
          if (leftHop > 0) UI.inv.set(index, { id: stHopInv.id, count: leftHop, dur: stHopInv.dur });
        }
      } else {
        var eq = UI.inv.slots[index];
        var ai = eq ? VC.Items.armorInfo(eq.id) : null;
        var aIdx = ai ? ['head', 'chest', 'legs', 'feet'].indexOf(ai.slot) : -1;
        if (aIdx >= 0 && !UI.armor[aIdx]) {
          UI.armor[aIdx] = eq;
          UI.inv.set(index, null);
        } else {
          quickMove(index);
        }
      }
      refreshCurrentUI();
      markDirty();
      return;
    }

    var stack = getStack(kind, index);
    if (kind === 'craft') {
      if (stack) {
        if (!UI.cursor) { UI.cursor = stack; setStack(kind, index, null); }
        else if (UI.cursor.id === stack.id && UI.cursor.count < VC.Items.maxStack(UI.cursor.id)) {
          UI.cursor.count++;
          setStack(kind, index, null);
        }
      } else if (UI.cursor) {
        setStack(kind, index, { id: UI.cursor.id, count: 1 });
        UI.cursor.count--;
        if (UI.cursor.count <= 0) UI.cursor = null;
      }
      UI.refreshInventory();
      markDirty();
      return;
    }

    transferStack(kind, index, right);
    refreshCurrentUI();
    markDirty();
  }

  UI.openInventory = function (opts) {
    UI.inv = opts.inventory;
    UI.armor = opts.armor || [null, null, null, null];
    UI.invMode = opts.mode || 'survival';
    UI.selected = opts.selected || 0;
    UI._cbInv = opts.onChanged || null;
    UI._cbOverflow = opts.onOverflow || null;
    UI._cbSelect = opts.onSelect || null;
    UI.invOpen = true;
    UI._invBuilt = false;
    UI._buildInventoryShell();
    UI._buildCreativePalette();
    var creative = UI.invMode === 'creative';
    show(els.craftRow, !creative);
    show(els.creativeRow, creative);
    els.invTitle.textContent = creative ? '创造模式物品栏' : '物品栏';
    els.invHint.textContent = creative
      ? '点击下方物品放入选中的快捷栏格 · E / Esc 关闭'
      : '左键拿起/放下 · 右键放下一个 · Shift+点击快速移动 · E / Esc 关闭';
    show(els.inventory, true);
    show(els.hud, false);
    UI.refreshInventory();
  };

  UI.closeInventory = function () {
    if (!UI.invOpen) return null;
    var overflow = [];
    var pending = [];
    if (UI.cursor) { pending.push(UI.cursor); UI.cursor = null; }
    for (var i = 0; i < 9; i++) {
      if (UI.craftGrid[i]) { pending.push(UI.craftGrid[i]); UI.craftGrid[i] = null; }
    }
    for (var j = 0; j < pending.length; j++) {
      var left = UI.inv.add(pending[j].id, pending[j].count);
      if (left > 0) overflow.push({ id: pending[j].id, count: left });
    }
    UI.invOpen = false;
    show(els.inventory, false);
    if (UI._cbInv) UI._cbInv();
    if (overflow.length && UI._cbOverflow) UI._cbOverflow(overflow);
    UI._cbInv = null;
    UI._cbOverflow = null;
    UI._cbSelect = null;
    return overflow;
  };

  // ---------------- 熔炉界面 ----------------
  UI._buildFurnaceShell = function () {
    function staticSlot(slotEl) {
      slotEl.innerHTML = '';
      var cv = el('canvas');
      cv.width = 48; cv.height = 48;
      var cnt = el('span', 'count', '');
      slotEl.appendChild(cv);
      slotEl.appendChild(cnt);
      slotEl.addEventListener('mousedown', onSlotMouse);
    }
    staticSlot(els.furnaceInput);
    staticSlot(els.furnaceFuel);
    staticSlot(els.furnaceOutput);

    els.furnaceStorage.innerHTML = '';
    UI.fStorageEls = [];
    for (var i = 9; i < 36; i++) {
      var st = makeInvSlot('inv', i);
      els.furnaceStorage.appendChild(st);
      UI.fStorageEls.push(st);
    }
    els.furnaceHotbar.innerHTML = '';
    UI.fHotbarEls = [];
    for (var k = 0; k < 9; k++) {
      var h = makeInvSlot('inv', k);
      h.classList.add('hot');
      els.furnaceHotbar.appendChild(h);
      UI.fHotbarEls.push(h);
    }
    UI._furnaceBuilt = true;
  };

  function updateCursorVisual(cur) {
    if (!cur) return;
    if (UI.cursor && UI.cursor.count > 0) {
      cur.classList.remove('hidden');
      var cv = cur.querySelector('canvas');
      var ck = stackIconKey(UI.cursor);
      if (cur._iconKey !== ck) {
        drawStackIcon(cv, UI.cursor, 48);
        cur._iconKey = ck;
      }
      cur.querySelector('span').textContent = UI.cursor.count > 1 ? String(UI.cursor.count) : '';
      cur.style.left = UI._mouse.x + 'px';
      cur.style.top = UI._mouse.y + 'px';
    } else {
      UI.cursor = null;
      cur.classList.add('hidden');
    }
  }

  UI.refreshFurnace = function () {
    if (!UI._furnaceBuilt || !UI.furnace) return;
    setSlotVisual(els.furnaceInput, UI.furnace.input || null);
    setSlotVisual(els.furnaceFuel, UI.furnace.fuel || null);
    setSlotVisual(els.furnaceOutput, UI.furnace.output || null);
    for (var i = 0; i < UI.fStorageEls.length; i++) {
      setSlotVisual(UI.fStorageEls[i], UI.inv.slots[i + 9]);
    }
    for (var j = 0; j < UI.fHotbarEls.length; j++) {
      var h = UI.fHotbarEls[j];
      setSlotVisual(h, UI.inv.slots[j]);
      h.classList.toggle('selected', j === UI.selected);
    }
    var smeltTime = (VC.Smelting && VC.Smelting.SMELT_TIME) || 3;
    var flame = 0;
    if (UI.furnace.burnMax > 0) flame = Math.max(0, Math.min(1, UI.furnace.burn / UI.furnace.burnMax));
    els.furnaceFlameFill.style.height = (flame * 100).toFixed(1) + '%';
    var prog = Math.max(0, Math.min(1, (UI.furnace.cook || 0) / smeltTime));
    els.furnaceProgressFill.style.width = (prog * 100).toFixed(1) + '%';
    updateCursorVisual(els.furnaceCursor);
  };

  UI.openFurnace = function (opts) {
    UI.inv = opts.inventory;
    UI.furnace = opts.state;
    UI.selected = opts.selected || 0;
    UI._cbInv = opts.onChanged || null;
    UI._cbOverflow = opts.onOverflow || null;
    UI._cbSelect = null;
    UI.furnaceOpen = true;
    UI.invOpen = false;
    UI._furnaceBuilt = false;
    UI._buildFurnaceShell();
    show(els.inventory, false);
    show(els.furnaceScreen, true);
    show(els.hud, false);
    UI.refreshFurnace();
  };

  UI.closeFurnace = function () {
    if (!UI.furnaceOpen) return null;
    var overflow = [];
    if (UI.cursor) {
      var left = UI.inv.add(UI.cursor.id, UI.cursor.count);
      if (left > 0) overflow.push({ id: UI.cursor.id, count: left });
      UI.cursor = null;
    }
    UI.furnaceOpen = false;
    show(els.furnaceScreen, false);
    if (UI._cbInv) UI._cbInv();
    if (overflow.length && UI._cbOverflow) UI._cbOverflow(overflow);
    UI._cbInv = null;
    UI._cbOverflow = null;
    return overflow;
  };

  // ---------------- 箱子界面 ----------------
  UI._buildChestShell = function () {
    els.chestGrid.innerHTML = '';
    UI.chestEls = [];
    for (var i = 0; i < 27; i++) {
      var s = makeInvSlot('chest', i);
      els.chestGrid.appendChild(s);
      UI.chestEls.push(s);
    }
    els.chestStorage.innerHTML = '';
    UI.cStorageEls = [];
    for (var j = 9; j < 36; j++) {
      var st = makeInvSlot('inv', j);
      els.chestStorage.appendChild(st);
      UI.cStorageEls.push(st);
    }
    els.chestHotbar.innerHTML = '';
    UI.cHotbarEls = [];
    for (var k = 0; k < 9; k++) {
      var h = makeInvSlot('inv', k);
      h.classList.add('hot');
      els.chestHotbar.appendChild(h);
      UI.cHotbarEls.push(h);
    }
    UI._chestBuilt = true;
  };

  UI.refreshChest = function () {
    if (!UI._chestBuilt || !UI.chest) return;
    for (var i = 0; i < UI.chestEls.length; i++) {
      setSlotVisual(UI.chestEls[i], UI.chest.slots[i]);
    }
    for (var j = 0; j < UI.cStorageEls.length; j++) {
      setSlotVisual(UI.cStorageEls[j], UI.inv.slots[j + 9]);
    }
    for (var k = 0; k < UI.cHotbarEls.length; k++) {
      var h = UI.cHotbarEls[k];
      setSlotVisual(h, UI.inv.slots[k]);
      h.classList.toggle('selected', k === UI.selected);
    }
    updateCursorVisual(els.chestCursor);
  };

  UI.openChest = function (opts) {
    if (els.chestTitle) els.chestTitle.textContent = opts.title || '箱子';
    UI.inv = opts.inventory;
    UI.chest = opts.container;
    UI.selected = opts.selected || 0;
    UI._cbInv = opts.onChanged || null;
    UI._cbOverflow = opts.onOverflow || null;
    UI._cbSelect = null;
    UI.chestOpen = true;
    UI.invOpen = false;
    UI.furnaceOpen = false;
    UI._chestBuilt = false;
    UI._buildChestShell();
    show(els.inventory, false);
    show(els.furnaceScreen, false);
    show(els.chestScreen, true);
    show(els.hud, false);
    UI.refreshChest();
  };

  UI.closeChest = function () {
    if (!UI.chestOpen) return null;
    var overflow = [];
    if (UI.cursor) {
      var left = addStackToInv(UI.inv, UI.cursor);
      if (left > 0) overflow.push({ id: UI.cursor.id, count: left, dur: UI.cursor.dur });
      UI.cursor = null;
    }
    UI.chestOpen = false;
    show(els.chestScreen, false);
    show(els.hopperScreen, false);
    show(els.enchantScreen, false);
    show(els.villagerScreen, false);
    if (UI._cbInv) UI._cbInv();
    if (overflow.length && UI._cbOverflow) UI._cbOverflow(overflow);
    UI._cbInv = null;
    UI._cbOverflow = null;
    return overflow;
  };

  // ---------------- 漏斗界面 ----------------
  UI._buildHopperShell = function () {
    els.hopperGrid.innerHTML = '';
    UI.hopperEls = [];
    for (var i = 0; i < 5; i++) {
      var s = makeInvSlot('hopper', i);
      els.hopperGrid.appendChild(s);
      UI.hopperEls.push(s);
    }
    els.hopperStorage.innerHTML = '';
    UI.hStorageEls = [];
    for (var j = 9; j < 36; j++) {
      var st = makeInvSlot('inv', j);
      els.hopperStorage.appendChild(st);
      UI.hStorageEls.push(st);
    }
    els.hopperHotbar.innerHTML = '';
    UI.hHotbarEls = [];
    for (var k = 0; k < 9; k++) {
      var h = makeInvSlot('inv', k);
      h.classList.add('hot');
      els.hopperHotbar.appendChild(h);
      UI.hHotbarEls.push(h);
    }
    UI._hopperBuilt = true;
  };

  UI.refreshHopper = function () {
    if (!UI._hopperBuilt || !UI.hopper) return;
    for (var i = 0; i < UI.hopperEls.length; i++) {
      setSlotVisual(UI.hopperEls[i], UI.hopper.slots[i]);
    }
    for (var j = 0; j < UI.hStorageEls.length; j++) {
      setSlotVisual(UI.hStorageEls[j], UI.inv.slots[j + 9]);
    }
    for (var k = 0; k < UI.hHotbarEls.length; k++) {
      var h = UI.hHotbarEls[k];
      setSlotVisual(h, UI.inv.slots[k]);
      h.classList.toggle('selected', k === UI.selected);
    }
    updateCursorVisual(els.hopperCursor);
  };

  UI.openHopper = function (opts) {
    UI.inv = opts.inventory;
    UI.hopper = opts.container;
    UI.selected = opts.selected || 0;
    UI._cbInv = opts.onChanged || null;
    UI._cbOverflow = opts.onOverflow || null;
    UI._cbSelect = null;
    UI.hopperOpen = true;
    UI.invOpen = false;
    UI.furnaceOpen = false;
    UI.chestOpen = false;
    UI._hopperBuilt = false;
    UI._buildHopperShell();
    show(els.inventory, false);
    show(els.furnaceScreen, false);
    show(els.chestScreen, false);
    show(els.hopperScreen, false);
    show(els.enchantScreen, false);
    show(els.hopperScreen, true);
    show(els.hud, false);
    UI.refreshHopper();
  };

  UI.closeHopper = function () {
    if (!UI.hopperOpen) return null;
    var overflow = [];
    if (UI.cursor) {
      var left = addStackToInv(UI.inv, UI.cursor);
      if (left > 0) overflow.push({ id: UI.cursor.id, count: left, dur: UI.cursor.dur });
      UI.cursor = null;
    }
    UI.hopperOpen = false;
    show(els.hopperScreen, false);
    show(els.enchantScreen, false);
    if (UI._cbInv) UI._cbInv();
    if (overflow.length && UI._cbOverflow) UI._cbOverflow(overflow);
    UI._cbInv = null;
    UI._cbOverflow = null;
    return overflow;
  };

  // ---------------- 经验与附魔 ----------------
  UI.setTool = function (text) {
    if (!els.toolhud) return;
    if (!text) { show(els.toolhud, false); return; }
    show(els.toolhud, true);
    els.toolhud.textContent = text;
  };

  UI.setPlayers = function (names) {
    if (!els.playerlist) return;
    if (!names || !names.length) { show(els.playerlist, false); return; }
    show(els.playerlist, true);
    var html = '<div class="ptitle">在线玩家 ' + names.length + '</div>';
    for (var i = 0; i < names.length; i++) html += '<div>' + String(names[i]).replace(/[<>&]/g, '') + '</div>';
    els.playerlist.innerHTML = html;
  };

  UI.chatPush = function (name, text) {
    if (!els.chatlog) return;
    var line = document.createElement('div');
    line.className = 'chatline';
    var n = document.createElement('span');
    n.className = 'chatname';
    n.textContent = name + ':';
    line.appendChild(n);
    var t = document.createElement('span');
    t.textContent = String(text || '').slice(0, 160);
    line.appendChild(t);
    els.chatlog.appendChild(line);
    while (els.chatlog.children.length > 8) els.chatlog.removeChild(els.chatlog.firstChild);
  };

  UI.chatOpen = function (onSubmit, onCancel) {
    if (!els.chatinput) return;
    show(els.chatinput, true);
    els.chatinput.value = '';
    els.chatinput.focus();
    els.chatinput.onkeydown = function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        var text = els.chatinput.value.trim();
        UI.chatClose();
        if (text && onSubmit) onSubmit(text);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        UI.chatClose();
        if (onCancel) onCancel();
      }
    };
  };

  UI.chatClose = function () {
    if (!els.chatinput) return;
    show(els.chatinput, false);
    els.chatinput.blur();
    els.chatinput.onkeydown = null;
  };

  UI.setBoss = function (name, hp, max) {
    if (!els.bossbar) return;
    show(els.bossbar, !!name);
    if (!name) return;
    if (els.bossname) els.bossname.textContent = name;
    if (els.bossfill) els.bossfill.style.width = Math.max(0, Math.min(100, (hp / Math.max(1, max)) * 100)).toFixed(1) + '%';
  };

  UI.setEffects = function (text) {
    if (els.effects) els.effects.textContent = text || '';
  };

  UI.setXp = function (level, xp) {
    if (els.xpFill) els.xpFill.style.width = (((xp || 0) % 20) / 20 * 100).toFixed(1) + '%';
    if (els.xpLevel) els.xpLevel.textContent = 'Lv.' + (level || 0);
  };

  UI.openEnchant = function (opts) {
    if (!els.enchantScreen) return;
    var stack = opts.stack;
    if (els.enchantHeld) {
      els.enchantHeld.innerHTML = stack
        ? '正在附魔: <b>' + VC.Items.name(stack.id) + '</b> · 当前等级 Lv.' + (opts.level || 0) + (opts.power ? ' · 书架加成 +' + opts.power : '')
        : '请手持可附魔的工具/武器/盔甲';
    }
    if (els.enchantOptions) {
      els.enchantOptions.innerHTML = '';
      for (var i = 0; i < (opts.options || []).length; i++) {
        (function (idx) {
          var o = opts.options[idx];
          var card = document.createElement('div');
          card.className = 'ench-card' + ((opts.level || 0) < o.cost ? ' disabled' : '');
          card.innerHTML = '<div class="ename">' + o.name + '</div>' +
            '<div class="ecost">消耗 ' + o.cost + ' 级经验</div>';
          var btn = document.createElement('button');
          btn.textContent = (opts.level || 0) >= o.cost ? '附魔' : '等级不足';
          btn.disabled = (opts.level || 0) < o.cost;
          btn.addEventListener('mousedown', function (e) { e.preventDefault(); if (!btn.disabled) opts.onPick(idx); });
          card.appendChild(btn);
          els.enchantOptions.appendChild(card);
        })(i);
      }
    }
    UI.enchantOpen = true;
    show(els.enchantScreen, true);
    show(els.hud, false);
  };

  UI.closeEnchant = function () {
    UI.enchantOpen = false;
    show(els.enchantScreen, false);
  };

  // ---------------- 村民交易界面 ----------------
  function tradeIcon(id) {
    var cv = el('canvas', 'trade-icon');
    cv.width = 44; cv.height = 44;
    drawIcon(cv, id, 44);
    return cv;
  }

  UI.openVillager = function (opts) {
    UI.inv = opts.inventory;
    if (els.villagerTitle) els.villagerTitle.textContent = opts.title || '村民交易';
    UI.offers = opts.offers || [];
    UI._cbTrade = opts.onTrade || null;
    UI.villagerOpen = true;
    UI.invOpen = false;
    UI.furnaceOpen = false;
    UI.chestOpen = false;
    var list = els.tradeList;
    list.innerHTML = '';
    UI.tradeEls = [];
    for (var i = 0; i < UI.offers.length; i++) {
      var off = UI.offers[i];
      var row = el('div', 'trade-row');
      row.dataset.index = String(i);
      var giveBox = el('div', 'trade-item');
      giveBox.appendChild(tradeIcon(off.give.id));
      giveBox.appendChild(el('span', '', '×' + off.give.count + ' ' + VC.Items.name(off.give.id)));
      var arrow = el('div', 'trade-arrow', '➜');
      var getBox = el('div', 'trade-item');
      getBox.appendChild(tradeIcon(off.get.id));
      getBox.appendChild(el('span', '', '×' + off.get.count + ' ' + VC.Items.name(off.get.id)));
      var name = el('div', 'trade-name', off.name || '');
      var btn = el('button', 'trade-btn', '交易');
      btn.dataset.index = String(i);
      (function (idx) {
        btn.addEventListener('mousedown', function (e) {
          e.stopPropagation();
          e.preventDefault();
          if (UI._cbTrade) UI._cbTrade(idx);
        });
      })(i);
      row.appendChild(giveBox);
      row.appendChild(arrow);
      row.appendChild(getBox);
      row.appendChild(name);
      row.appendChild(btn);
      list.appendChild(row);
      UI.tradeEls.push({ row: row, btn: btn, offer: off });
    }
    show(els.inventory, false);
    show(els.furnaceScreen, false);
    show(els.chestScreen, false);
    show(els.hopperScreen, false);
    show(els.enchantScreen, false);
    show(els.villagerScreen, false);
    show(els.villagerScreen, true);
    show(els.hud, false);
    UI.refreshVillager();
  };

  UI.refreshVillager = function () {
    if (!UI.villagerOpen) return;
    for (var i = 0; i < UI.tradeEls.length; i++) {
      var t = UI.tradeEls[i];
      var can = VC.Trading ? VC.Trading.canTrade(UI.inv, t.offer) : true;
      t.row.classList.toggle('disabled', !can);
      t.btn.disabled = !can;
    }
  };

  UI.closeVillager = function () {
    if (!UI.villagerOpen) return;
    UI.villagerOpen = false;
    UI.offers = null;
    UI._cbTrade = null;
    show(els.villagerScreen, false);
  };

  // ---------------- 界面切换 ----------------
  UI.showStart = function (hasSave) {
    show(els.start, true);
    show(els.pause, false);
    show(els.death, false);
    show(els.inventory, false);
    show(els.furnaceScreen, false);
    show(els.chestScreen, false);
    show(els.hopperScreen, false);
    show(els.enchantScreen, false);
    show(els.villagerScreen, false);
    show(els.hud, false);
    show(els.loading, false);
    if (els.btnContinue) els.btnContinue.disabled = !hasSave;
  };

  UI.showLoading = function (text) {
    show(els.start, false);
    show(els.pause, false);
    show(els.death, false);
    show(els.inventory, false);
    show(els.furnaceScreen, false);
    show(els.chestScreen, false);
    show(els.hopperScreen, false);
    show(els.enchantScreen, false);
    show(els.villagerScreen, false);
    show(els.hud, false);
    show(els.loading, true);
    if (els.loadingText) els.loadingText.textContent = text || '正在生成世界…';
  };

  UI.hideLoading = function () { show(els.loading, false); };

  UI.enterGame = function () {
    show(els.start, false);
    show(els.pause, false);
    show(els.death, false);
    show(els.inventory, false);
    show(els.furnaceScreen, false);
    show(els.chestScreen, false);
    show(els.hopperScreen, false);
    show(els.enchantScreen, false);
    show(els.villagerScreen, false);
    show(els.loading, false);
    show(els.hud, true);
  };

  UI.showPause = function (posText, timeText) {
    show(els.pause, true);
    if (els.pausePos) els.pausePos.textContent = posText || '';
    if (els.pauseTime) els.pauseTime.textContent = timeText || '';
  };

  UI.hidePause = function () { show(els.pause, false); };
  UI.showHud = function (v) { show(els.hud, v); };
  UI.setUnderwater = function (v) { show(els.underwater, v); };

  // 睡觉黑屏过渡: 淡入 -> cb -> 淡出
  UI.sleepFade = function (cb) {
    var el = els.sleepFade;
    if (!el) { if (cb) cb(); return; }
    el.classList.add('show');
    setTimeout(function () {
      if (cb) cb();
    }, 520);
    setTimeout(function () { el.classList.remove('show'); }, 1150);
  };

  UI.showDeath = function (reason) {
    show(els.death, true);
    show(els.hud, false);
    if (els.deathReason) els.deathReason.textContent = reason || '你失去了所有生命值。';
  };
  UI.hideDeath = function () {
    show(els.death, false);
    show(els.hud, true);
  };

  // ---------------- 状态 / 调试 ----------------
  UI.formatTime = function (t) {
    var total = (((t % 1) + 1) % 1) * 24 + 6;
    total = total % 24;
    var hh = Math.floor(total);
    var mm = Math.floor((total - hh) * 60);
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  };

  UI.updateHud = function (info) {
    if (els.status) {
      var pos = info.pos;
      var text = 'FPS ' + info.fps +
        '  ·  X ' + pos.x.toFixed(1) + '  Y ' + pos.y.toFixed(1) + '  Z ' + pos.z.toFixed(1) +
        '  ·  ' + UI.formatTime(info.time) +
        '  ·  ' + (info.mode === 'survival' ? '生存' : '创造');
      if (info.fly) text += '  ·  ✈ 飞行';
      els.status.textContent = text;
    }
    UI.setUnderwater(!!info.underwater);
    if (UI.debugOn && els.debug) {
      var lines = [
        'VoxelCraft 调试 (F3 关闭)',
        'FPS: ' + info.fps + '   帧时间: ' + info.frameMs + 'ms',
        '坐标: ' + pos.x.toFixed(2) + ' / ' + pos.y.toFixed(2) + ' / ' + pos.z.toFixed(2),
        '区块: ' + info.chunkX + ', ' + info.chunkZ + '   已加载: ' + info.chunks,
        '绘制区块: ' + info.drawnChunks + '   三角形: ' + info.triangles + '   精灵: ' + info.sprites,
        '视距: ' + info.viewDistance + ' 区块   时间: ' + UI.formatTime(info.time),
        '模式: ' + (info.mode === 'survival' ? '生存' : '创造') + (info.fly ? ' · 飞行' : '') + (info.underwater ? ' · 水下' : ''),
        '生命: ' + info.health + '   饥饿: ' + info.hunger.toFixed(1) + '   氧气: ' + info.air.toFixed(0),
        '掉落物: ' + info.entities + '   生物: ' + (info.mobs || 0) + '   手持: ' + (info.heldName || '空'),
        '准星: ' + (info.target ? info.target : '无')
      ];
      els.debug.textContent = lines.join('\n');
    }
    if (els.debug) show(els.debug, UI.debugOn);
  };

  UI.toggleDebug = function () {
    UI.debugOn = !UI.debugOn;
    show(els.debug, UI.debugOn);
    return UI.debugOn;
  };

  UI.toast = function (msg) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    if (UI._toastTimer) clearTimeout(UI._toastTimer);
    UI._toastTimer = setTimeout(function () {
      els.toast.classList.remove('show');
    }, 1800);
  };

  UI.fatal = function (err) {
    var msg = (err && (err.stack || err.message)) ? (err.stack || err.message) : String(err);
    if (els.fatal) {
      els.fatal.classList.remove('hidden');
      els.fatal.textContent = '出错了 :(\n\n' + msg;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
