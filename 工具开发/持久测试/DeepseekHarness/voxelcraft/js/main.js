/* VoxelCraft - main.js
 * 游戏主循环 / 区块流式加载 / 生存与创造模式 / 交互 / 掉落物 / 存档。
 */
(function (root) {
  'use strict';
  var VC = root.VC;
  var U = VC.Util;
  var B = VC.Blocks;

  var canvas = null, renderer = null, input = null, audio = null;
  var world = null, player = null, inventory = null, entities = null, mobs = null;
  var overworldWorld = null;
  var netherWorld = null;
  var currentDimension = 'overworld';
  var overworldReturn = null;
  var portalTimer = 0;
  var crossbowCd = 0;
  var thunderCd = 3;
  var thunderStrikes = 0;
  var beaconBeams = [];
  var thrownTridents = [];
  var fireworks = [];
  var fireworkBursts = 0;
  var fireworkFx = [];
  var evokerFangs = [];
  var lightningBolts = [];
  var netherFortressPos = null;
  var pendingNetherEdits = null;
  var endWorld = null;
  var dragon = null;
  var wither = null;
  var raid = null;
  var outpostSpawnCd = 90;
  var structureDiscoverCd = 70;
  var witherAngle = 0;
  var witherSkulls = [];
  var dragonAngle = 0;
  var dragonPaused = false;
  var pendingEndEdits = null;
  var endCityPos = null;
  var shulkerBullets = [];
  var witchBolts = [];
  var ghastShots = 0;
  var state = 'boot';
  var gameMode = 'creative';
  var settings = { viewDistance: 6, sensitivity: 1.0, volume: 0.6, fov: 70 };
  var selected = 0;
  var worldTime = 0.22;
  var gameClock = 0;
  var lastTime = 0;
  var started = false;
  var stopped = false;
  var weather = null;
  var net = null;
  var remotePlayers = {};
  var myNetName = '';
  var applyingNetEdit = false;
  var chatActive = false;
  var netPendingEdits = [];
  var autoMode = false;
  var target = null;
  var breakCd = 0, placeCd = 0, attackCd = 0;
  var lastSpace = -1000;
  var wasInWater = false;
  var stepAccum = 0;
  var hudTimer = 0;
  var fpsSum = 0, fpsCount = 0, fpsAvg = 60;
  var frameMs = 0;
  var saveTimer = 0;
  var saveWarned = false;
  var saveDirty = false;
  var lastError = null;
  var chunkQueue = [];
  var lastChunkX = 999999, lastChunkZ = 999999;
  var debugInfo = {};
  var lockWasActive = false;
  var renderOpts = {};
  var mobsFrozen = false;
  var lastMobHit = null;
  var furnaces = new Map();       // "x,y,z" -> 熔炉状态
  var openFurnaceKey = null;
  var furnaceUiTimer = 0;
  var chests = new Map();         // "x,y,z" -> Inventory(27)
  var hoppers = new Map();        // "x,y,z" -> Inventory(5)
  var hopperTimer = 0;
  var openChestKey = null;
  var shulkerContext = null;
  var openHopperKey = null;
  var crops = new Map();          // "x,y,z" -> 生长阶段 (0..3)
  var cropTimer = 0;
  var villagerSpawnTimer = 0;
  var spawnerTimer = 0;
  var primedTNT = new Map();      // key -> { x,y,z,t }
  var minecarts = [];
  var nextMinecartId = 1;
  var ridingCart = null;
  var boats = [];
  var nextBoatId = 1;
  var ridingBoat = null;
  var ridingHorse = null;
  var armorStands = [];
  var itemFrames = [];
  var nextFrameId = 1;
  var nextStandId = 1;
  var arrows = [];
  var bowCharge = 0;
  var bowCharging = false;
  var fishing = null;
  var thrownEggs = [];
  var thrownPearls = [];
  var xpOrbs = [];
  var fireballs = [];
  var tradeContext = null;        // { mob, offers }
  var enchantContext = null;      // { stackIndex, options, seed }
  var armor = [null, null, null, null]; // head / chest / legs / feet
  var spriteList = [];
  var lastHeldSig = '';

  // 生存: 当前挖掘状态
  var mining = { active: false, key: '', x: 0, y: 0, z: 0, id: 0, total: 0, progress: 0 };

  var CREATIVE_START = [
    B.ID.GRASS, B.ID.DIRT, B.ID.STONE, B.ID.COBBLESTONE, B.ID.SAND,
    B.ID.PLANKS, B.ID.LOG, B.ID.GLASS, B.ID.BRICK
  ];

  function $(id) { return root.document.getElementById(id); }

  function fatal(err) {
    lastError = (err && err.stack) ? err.stack : String(err);
    if (VC.UI) VC.UI.fatal(err);
    stopped = true;
    state = 'error';
  }

  function heldStack() { return inventory ? (inventory.slots[selected] || null) : null; }
  function heldId() { var s = heldStack(); return s ? s.id : 0; }

  function refreshHotbar() {
    if (inventory) VC.UI.setHotbar(inventory, selected);
  }

  function consumeHeld(n) {
    var s = inventory.slots[selected];
    if (!s) return;
    s.count -= n;
    if (s.count <= 0) inventory.set(selected, null);
    refreshHotbar();
  }

  // ---------------- 装备 / 耐久 ----------------
  function armorPoints() {
    var pts = 0;
    for (var i = 0; i < 4; i++) {
      var st = armor[i];
      if (!st) continue;
      var info = VC.Items.armorInfo(st.id);
      if (info) pts += info.defense;
      if (VC.Enchant) pts += VC.Enchant.protectionBonus(st);
    }
    return pts;
  }

  function updateArmorPoints() {
    var pts = armorPoints();
    if (player) player.setArmor(pts);
    if (VC.UI && VC.UI.setArmor) VC.UI.setArmor(pts, gameMode === 'survival');
    return pts;
  }

  function refreshXp() {
    if (player && VC.UI && VC.UI.setXp) VC.UI.setXp(player.xpLevel, player.xp);
  }

  // 使用工具挖掘/攻击时消耗耐久
  function wearHeldTool() {
    if (gameMode !== 'survival') return;
    var st = heldStack();
    if (!st) return;
    var def = VC.Items.get(st.id);
    if (!def || !def.tool) return;
    if (VC.Enchant && Math.random() < VC.Enchant.unbreakingChance(st)) return;
    var broken = VC.Items.wearStack(st, 1);
    if (broken) {
      inventory.set(selected, null);
      VC.UI.toast(def.name + ' 损坏了');
      if (audio.breakTool) audio.breakTool(); else audio.hit();
    }
    refreshHotbar();
    if (state === 'inventory') VC.UI.refreshInventory();
    saveDirty = true;
  }

  // 受到伤害后消耗所有已装备盔甲的耐久
  function damageArmor() {
    var broke = [];
    for (var i = 0; i < 4; i++) {
      var st = armor[i];
      if (!st) continue;
      if (VC.Enchant && Math.random() < VC.Enchant.unbreakingChance(st)) continue;
      if (VC.Items.wearStack(st, 1)) {
        broke.push(VC.Items.name(st.id));
        armor[i] = null;
      }
    }
    updateArmorPoints();
    refreshHotbar();
    saveDirty = true;
    if (broke.length) {
      VC.UI.toast(broke.join('、') + ' 损坏了');
      if (audio.armorBreak) audio.armorBreak(); else audio.hit();
    }
    if (state === 'inventory') VC.UI.refreshInventory();
  }

  function normalizeArmor(arr) {
    var out = [null, null, null, null];
    if (!arr) return out;
    for (var i = 0; i < 4; i++) {
      var e = arr[i];
      if (!e || e.id == null || !(e.count > 0)) continue;
      var st = VC.Items.makeStack(e.id, Math.min(1, e.count));
      if (e.dur != null) {
        var max = VC.Items.maxDurability(st.id);
        st.dur = Math.max(0, Math.min(max, e.dur | 0));
        if (st.dur <= 0) continue;
      }
      if (e.ench) st.ench = e.ench;
      out[i] = st;
    }
    return out;
  }

  function heldDurabilityInfo() {
    var s = heldStack();
    if (!s) return null;
    var max = VC.Items.maxDurability(s.id);
    if (!max) return null;
    return { dur: VC.Items.stackDurability(s), max: max };
  }

  function giveItem(id, count) {
    if (!inventory) return 0;
    var left = inventory.add(id, count);
    refreshHotbar();
    return left;
  }

  // ---------------- 启动 ----------------
  function init() {
    canvas = $('game');
    root.addEventListener('error', function (e) {
      lastError = String(e.message || e.error);
      if (VC.UI) VC.UI.fatal(e.error || e.message);
    });
    root.addEventListener('unhandledrejection', function (e) {
      lastError = String(e.reason);
      if (VC.UI) VC.UI.fatal(e.reason);
    });

    try {
      renderer = new VC.Renderer(canvas);
      renderer.uploadAtlas(VC.Textures.buildAtlas());
    } catch (err) {
      fatal(err);
      return;
    }

    input = new VC.Input(canvas);
    audio = new VC.AudioEngine();
    if (VC.Weather) weather = new VC.Weather(document.getElementById('weatherFx'), document.getElementById('weatherTint'));
    var savedSettings = VC.Save.loadSettings();

    VC.UI.init({
      onStartNew: function (seedText, mode) {
        audio.init();
        var opts = { seed: U.strSeed(seedText), mode: mode || 'creative' };
        var params = new URLSearchParams(root.location.search);
        if (params.get('time') != null) opts.time = Number(params.get('time'));
        startGame(opts);
      },
      onContinue: function () {
        var data = VC.Save.read();
        if (!data) { VC.UI.toast('没有找到存档'); return; }
        audio.init();
        startGame({ seed: data.seed, load: data, mode: data.mode || 'creative' });
      },
      onResume: resumeGame,
      onSave: function () {
        if (saveGame(false)) VC.UI.toast('游戏已保存');
      },
      onQuit: function () {
        saveGame(true);
        setTimeout(function () { root.location.reload(); }, 120);
      },
      onSettings: function (s) {
        settings = s;
        audio.setVolume(s.volume);
        if (world) { buildChunkQueue(); manageChunks(); }
      },
      onHotbarSelect: function (i) {
        selectSlot(i);
      },
      onRespawn: respawn,
      onDeathMenu: function () {
        saveGame(true);
        setTimeout(function () { root.location.reload(); }, 120);
      }
    });
    VC.UI.setAtlas();
    settings = VC.UI.getSettings();
    if (savedSettings && savedSettings.volume != null) settings.volume = savedSettings.volume;
    audio.setVolume(settings.volume);

    input.onKeyDown = onKeyDown;
    input.onWheel = function (delta) {
      if (state !== 'playing') return;
      if (state === 'inventory') return;
      selectSlot((selected + (delta > 0 ? 1 : -1) + 9) % 9);
    };
    input.onLockChange = function (locked) {
      if (locked) {
        lockWasActive = true;
        input.clear();
        return;
      }
      input.clear();
      if (state === 'playing' && !autoMode && lockWasActive) {
        lockWasActive = false;
        openPause();
      }
    };

    setupDebugApi();

    // URL 参数 (自动化测试/截图)
    var params = new URLSearchParams(root.location.search);
    if (params.get('auto') === '1') {
      autoMode = true;
      if (params.get('dist')) {
        settings.viewDistance = U.clamp(Number(params.get('dist')) || 6, 3, 10);
        VC.UI.settings.viewDistance = settings.viewDistance;
        VC.UI._syncSettingsUI();
      }
      var mode = params.get('mode') === 'survival' ? 'survival' : 'creative';
      var seedStr = params.get('seed') || '12345';
      var opts = { seed: U.strSeed(seedStr), mode: mode };
      if (params.get('time') != null) opts.time = Number(params.get('time'));
      startGame(opts);
      if (params.get('x') != null && player) {
        player.pos.x = Number(params.get('x'));
        player.pos.y = Number(params.get('y') || 70);
        player.pos.z = Number(params.get('z') || 0);
        player.fixSpawn();
      }
      if (params.get('yaw') != null) player.yaw = Number(params.get('yaw'));
      if (params.get('pitch') != null) player.pitch = Number(params.get('pitch'));
      if (params.get('fly') === '1' && gameMode === 'creative') player.fly = true;
      if (params.get('nohud') === '1') VC.UI.showHud(false);
      if (params.get('debug') === '1') VC.UI.toggleDebug();
      lastChunkX = 999999;
    } else {
      VC.UI.showStart(VC.Save.hasSave());
    }

    if (!started) {
      started = true;
      lastTime = performance.now();
      root.requestAnimationFrame(frame);
    }
  }

  // ---------------- 开始游戏 ----------------
  // ---------------- 联机 ----------------
  function refreshPlayerList() {
    if (!net) { VC.UI.setPlayers(null); return; }
    var names = [myNetName || '我'];
    for (var id in remotePlayers) {
      var rp = remotePlayers[id];
      if (rp && rp.name) names.push(rp.name);
    }
    VC.UI.setPlayers(names);
  }

  function initNet(url) {
    if (!VC.Net || net) return;
    url = url || new URLSearchParams(location.search).get('mp');
    if (!url) return;
    myNetName = '玩家' + Math.floor(Math.random() * 900 + 100);
    net = new VC.Net(url, {
      name: myNetName,
      onWelcome: function (msg) {
        remotePlayers = {};
        for (var i = 0; i < (msg.players || []).length; i++) remotePlayers[msg.players[i].id] = msg.players[i];
        netPendingEdits = (msg.edits || []).slice();
        if (msg.time != null) worldTime = msg.time;
        if (msg.weather && weather) weather.set(msg.weather);
        for (var ci2 = 0; ci2 < (msg.containers || []).length; ci2++) {
          var ck2 = msg.containers[ci2][0];
          var cinv = new VC.Inventory(27);
          cinv.fromJSON(msg.containers[ci2][1] || []);
          chests.set(ck2, cinv);
        }
        refreshPlayerList();
        VC.UI.toast('已连接联机服务器');
      },
      onJoin: function (msg) { VC.UI.toast((msg.name || '玩家') + ' 加入了游戏'); refreshPlayerList(); },
      onLeave: function (msg) { delete remotePlayers[msg.id]; refreshPlayerList(); },
      onPos: function (msg) { remotePlayers[msg.id] = { id: msg.id, name: msg.name, x: msg.x, y: msg.y, z: msg.z }; refreshPlayerList(); },
      onChat: function (msg) { VC.UI.chatPush(msg.name || '玩家', msg.text); },
      onTime: function (msg) { if (msg.time != null) worldTime = msg.time; },
      onWeather: function (msg) { if (msg.weather && weather) weather.set(msg.weather); },
      onContainer: function (msg) {
        var inv2 = chests.get(msg.key);
        if (!inv2) { inv2 = new VC.Inventory(27); chests.set(msg.key, inv2); }
        inv2.fromJSON(msg.data || []);
        saveDirty = true;
      },
      onEdit: function (msg) {
        if (!world) return;
        applyingNetEdit = true;
        world.setBlock(msg.x, msg.y, msg.z, msg.id);
        applyingNetEdit = false;
      }
    });
  }

  function applyNetEdits() {
    if (!netPendingEdits.length || !world) return;
    var keep = [];
    for (var i = 0; i < netPendingEdits.length; i++) {
      var e = netPendingEdits[i];
      if (!world.getChunkAt || world.getChunkAt(e[0] >> 4, e[2] >> 4)) {
        applyingNetEdit = true;
        world.setBlock(e[0], e[1], e[2], e[3]);
        applyingNetEdit = false;
      } else keep.push(e);
    }
    netPendingEdits = keep;
  }

  function startGame(opts) {
    state = 'loading';
    VC.UI.showLoading('正在生成世界…');
    worldTime = opts.time != null ? U.mod(opts.time, 1) : 0.22;
    gameMode = opts.mode === 'survival' ? 'survival' : 'creative';
    world = new VC.World(opts.seed);
    if (opts.load) world.importEdits(opts.load.edits);
    overworldWorld = world;
    currentDimension = 'overworld';
    if (opts.load && opts.load.nether) pendingNetherEdits = opts.load.nether;
    if (opts.load && opts.load.end) pendingEndEdits = opts.load.end;

    var spawn;
    if (opts.load && opts.load.player) {
      spawn = { x: opts.load.player.x, y: opts.load.player.y, z: opts.load.player.z };
    } else {
      spawn = world.findSpawn();
    }
    player = new VC.Player(world, spawn.x, spawn.y, spawn.z);
    player.onLethal = function () {
      if (!inventory || inventory.countOf(VC.Items.ID.TOTEM_OF_UNDYING) <= 0) return false;
      inventory.remove(VC.Items.ID.TOTEM_OF_UNDYING, 1);
      player.potionRegenTimer = 6;
      player.potionRegenTick = 0;
      refreshHotbar();
      if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 1.0, player.pos.z, 1, 40, { color: [1.0, 0.85, 0.25], size: 0.16 });
      VC.UI.toast('不死图腾生效! 你被从死亡边缘拉了回来');
      saveDirty = true;
      return true;
    };
    player.setMode(gameMode);
    if (opts.load && opts.load.player) {
      player.yaw = opts.load.player.yaw || 0;
      player.pitch = opts.load.player.pitch || 0;
      player.fly = gameMode === 'creative' && !!opts.load.player.fly;
      if (opts.load.player.health != null) player.health = opts.load.player.health;
      if (opts.load.player.hunger != null) player.hunger = opts.load.player.hunger;
      if (opts.load.player.air != null) player.air = opts.load.player.air;
      if (opts.load.player.xp != null) player.xp = opts.load.player.xp;
      player.xpLevel = Math.floor((player.xp || 0) / 20);
      if (player.health <= 0) { player.health = player.maxHealth; player.hunger = player.maxHunger; }
    }

    // 背包
    inventory = new VC.Inventory(36);
    if (opts.load && opts.load.inventory) {
      inventory.fromJSON(opts.load.inventory);
    } else if (opts.load && opts.load.hotbar && opts.load.hotbar.length === 9) {
      // 兼容 v1 存档: 旧快捷栏为方块 ID 数组
      for (var hi = 0; hi < 9; hi++) {
        if (opts.load.hotbar[hi]) inventory.set(hi, { id: opts.load.hotbar[hi], count: 64 });
      }
    } else if (gameMode === 'creative') {
      for (var ci = 0; ci < CREATIVE_START.length; ci++) {
        inventory.set(ci, { id: CREATIVE_START[ci], count: 64 });
      }
    }
    selected = (opts.load && opts.load.selected) || 0;
    if (selected < 0 || selected > 8) selected = 0;

    // 盔甲装备
    armor = opts.load ? normalizeArmor(opts.load.armor) : [null, null, null, null];

    if (opts.load && opts.load.spawn &&
      isFinite(opts.load.spawn.x) && isFinite(opts.load.spawn.y) && isFinite(opts.load.spawn.z)) {
      player.spawn = {
        x: Number(opts.load.spawn.x),
        y: Number(opts.load.spawn.y),
        z: Number(opts.load.spawn.z)
      };
    } else {
      player.spawn = { x: player.pos.x, y: player.pos.y, z: player.pos.z };
    }
    entities = new VC.EntityManager(world);
    mobs = new VC.MobManager(world);
    furnaces = new Map();
    openFurnaceKey = null;
    if (opts.load && opts.load.furnaces && VC.Smelting) {
      for (var fk in opts.load.furnaces) {
        if (!Object.prototype.hasOwnProperty.call(opts.load.furnaces, fk)) continue;
        furnaces.set(fk, normalizeFurnaceState(opts.load.furnaces[fk]));
      }
    }
    chests = new Map();
    openChestKey = null;
    if (opts.load && opts.load.chests) {
      for (var ck2 in opts.load.chests) {
        if (!Object.prototype.hasOwnProperty.call(opts.load.chests, ck2)) continue;
        var cinv = new VC.Inventory(27);
        cinv.fromJSON(opts.load.chests[ck2]);
        chests.set(ck2, cinv);
      }
    }
    hoppers = new Map();
    if (opts.load && opts.load.hoppers) {
      for (var hk in opts.load.hoppers) {
        if (!Object.prototype.hasOwnProperty.call(opts.load.hoppers, hk)) continue;
        var hinv = new VC.Inventory(5);
        hinv.fromJSON(opts.load.hoppers[hk]);
        hoppers.set(hk, hinv);
      }
    }
    crops = new Map();
    cropTimer = 0;
    if (opts.load && opts.load.crops) {
      for (var cropKey in opts.load.crops) {
        if (!Object.prototype.hasOwnProperty.call(opts.load.crops, cropKey)) continue;
        crops.set(cropKey, opts.load.crops[cropKey] | 0);
      }
    }
    updateArmorPoints();
    refreshXp();

    // 出生点附近预热
    var pcx = Math.floor(player.pos.x / VC.CS), pcz = Math.floor(player.pos.z / VC.CS);
    for (var dz = -2; dz <= 2; dz++) {
      for (var dx = -2; dx <= 2; dx++) world.ensureChunk(pcx + dx, pcz + dz);
    }
    player.fixSpawn();
    // 避免出生在树冠里
    var needClear = !opts.load || player._collides();
    if (!needClear) {
      for (var ck = 1; ck <= 3; ck++) {
        if (world.getBlock(Math.floor(player.pos.x), Math.floor(player.pos.y) + ck, Math.floor(player.pos.z)) === B.ID.LEAVES) {
          needClear = true;
          break;
        }
      }
    }
    if (needClear) {
      var clear = world.findClearSpawn(player.pos.x, player.pos.z, 24);
      if (clear) {
        player.pos.x = clear.x;
        player.pos.y = clear.y;
        player.pos.z = clear.z;
        player.vel.x = player.vel.y = player.vel.z = 0;
      }
    }
    player.spawn = { x: player.pos.x, y: player.pos.y, z: player.pos.z };
    player.fallStartY = player.pos.y;

    for (var dz2 = -2; dz2 <= 2; dz2++) {
      for (var dx2 = -2; dx2 <= 2; dx2++) {
        var ch = world.getChunk(pcx + dx2, pcz + dz2);
        if (ch && ch.meshDirty && neighborsReady(ch)) {
          ch.mesh = VC.Mesher.build(world, ch);
          ch.meshDirty = false;
          renderer.uploadChunk(ch);
        }
      }
    }

    state = 'playing';
    input.enabled = true;
    input.clear();
    initNet();
    lastChunkX = 999999;
    lastChunkZ = 999999;
    saveTimer = 0;
    saveWarned = false;
    saveDirty = false;
    breakCd = 0;
    placeCd = 0;
    attackCd = 0;
    mining.active = false;
    mining.progress = 0;
    lastSpace = -1000;
    lastHeldSig = '';
    mobsFrozen = false;
    chunkQueue = [];
    buildChunkQueue();
    mobs.spawnInitial({ player: player });
    VC.UI.enterGame();
    refreshHotbar();
    showHeldName(true);
    VC.UI.setMiningProgress(0);
    VC.UI.hideDeath();
    VC.UI.updateSurvival({
      mode: gameMode, health: player.health, hunger: player.hunger,
      air: player.air, maxAir: player.maxAir, underwater: false
    });
    VC.UI.hideLoading();
    lockWasActive = false;
    if (!autoMode) input.requestLock();
    lastTime = performance.now();
  }

  // ---------------- 选择快捷栏 ----------------
  function selectSlot(i) {
    if (i < 0 || i > 8) return;
    selected = i;
    refreshHotbar();
    showHeldName(false);
  }

  function showHeldName(force) {
    if (!inventory) return;
    var s = heldStack();
    var sig = selected + ':' + (s ? s.id : 0);
    if (force || sig !== lastHeldSig) {
      lastHeldSig = sig;
      if (s) VC.UI.setSelectedName(VC.Items.name(s.id));
    }
  }

  // ---------------- 暂停 / 背包 ----------------
  function openPause() {
    if (state !== 'playing') return;
    state = 'paused';
    input.enabled = false;
    input.buttons = [false, false, false];
    saveGame(true);
    VC.UI.showPause(
      '坐标 ' + player.pos.x.toFixed(1) + ' / ' + player.pos.y.toFixed(1) + ' / ' + player.pos.z.toFixed(1),
      '时间 ' + VC.UI.formatTime(worldTime) + ' · ' + (gameMode === 'survival' ? '生存' : '创造')
    );
  }

  function resumeGame() {
    if (state !== 'paused') return;
    VC.UI.hidePause();
    state = 'playing';
    input.enabled = true;
    input.clear();
    lastTime = performance.now();
    if (!autoMode) input.requestLock();
  }

  function openInventory() {
    if (state !== 'playing') return;
    state = 'inventory';
    input.enabled = false;
    input.clear();
    lockWasActive = false;
    input.exitLock();
    VC.UI.openInventory({
      inventory: inventory,
      armor: armor,
      mode: gameMode,
      selected: selected,
      onChanged: function () {
        updateArmorPoints();
        refreshHotbar();
        saveDirty = true;
        showHeldName(false);
      },
      onOverflow: function (stacks) {
        dropStacks(stacks);
      },
      onSelect: function (i) { selected = i; }
    });
  }

  function closeInventory() {
    if (state !== 'inventory') return;
    var overflow = VC.UI.closeInventory();
    if (overflow && overflow.length) dropStacks(overflow);
    VC.UI.showHud(true);
    state = 'playing';
    input.enabled = true;
    input.clear();
    lastTime = performance.now();
    refreshHotbar();
    showHeldName(true);
    if (!autoMode) input.requestLock();
  }

  function dropStacks(stacks) {
    if (!entities || !player) return;
    for (var i = 0; i < stacks.length; i++) {
      entities.spawnItem(player.pos.x, player.pos.y + 0.6, player.pos.z,
        stacks[i].id, stacks[i].count, { vx: 0, vy: 1, vz: 0 });
    }
  }

  // ---------------- 熔炉 ----------------
  function furnaceKey(x, y, z) { return x + ',' + y + ',' + z; }

  function normalizeFurnaceState(s) {
    var st = VC.Smelting ? VC.Smelting.createState()
      : { input: null, fuel: null, output: null, burn: 0, burnMax: 0, cook: 0, lit: false };
    if (!s || typeof s !== 'object') return st;
    var names = ['input', 'fuel', 'output'];
    for (var i = 0; i < names.length; i++) {
      var slot = s[names[i]];
      if (slot && typeof slot.id === 'number' && slot.id > 0 && slot.count > 0) {
        st[names[i]] = { id: slot.id | 0, count: Math.min(64, Math.max(1, slot.count | 0)) };
      }
    }
    st.burn = Math.max(0, Number(s.burn) || 0);
    st.burnMax = Math.max(0, Number(s.burnMax) || 0);
    st.cook = Math.max(0, Number(s.cook) || 0);
    st.lit = st.burn > 0;
    return st;
  }

  function dropFurnaceContents(x, y, z) {
    var key = furnaceKey(x, y, z);
    var st = furnaces.get(key);
    if (!st) return;
    furnaces.delete(key);
    if (openFurnaceKey === key) openFurnaceKey = null;
    if (gameMode !== 'survival') return;
    var slots = [st.input, st.fuel, st.output];
    for (var i = 0; i < slots.length; i++) {
      var s = slots[i];
      if (s && s.id && s.count > 0 && entities) {
        entities.spawnItem(x + 0.5, y + 0.5, z + 0.5, s.id, s.count);
      }
    }
  }

  function dropChestContents(x, y, z) {
    var key = furnaceKey(x, y, z);
    var inv = chests.get(key);
    if (!inv) return;
    chests.delete(key);
    if (openChestKey === key) openChestKey = null;
    if (gameMode !== 'survival') return;
    for (var i = 0; i < inv.slots.length; i++) {
      var s = inv.slots[i];
      if (s && entities) entities.spawnItem(x + 0.5, y + 0.5, z + 0.5, s.id, s.count);
    }
  }

  // ---------------- 潜影盒 ----------------
  function openShulker() {
    var st = heldStack();
    if (!st || st.id !== VC.Items.ID.SHULKER_BOX) return;
    var inv = new VC.Inventory(27);
    if (st.shulker && st.shulker.length) inv.fromJSON(st.shulker);
    shulkerContext = { stack: st, inv: inv };
    state = 'shulker';
    input.enabled = false;
    input.clear();
    lockWasActive = false;
    input.exitLock();
    VC.UI.openChest({
      title: '潜影盒',
      inventory: inventory,
      container: inv,
      selected: selected,
      onChanged: function () { saveDirty = true; refreshHotbar(); },
      onOverflow: function (stacks) { dropStacks(stacks); }
    });
  }

  function closeShulker() {
    if (state !== 'shulker') return;
    var overflow = VC.UI.closeChest();
    if (overflow && overflow.length) dropStacks(overflow);
    if (shulkerContext) {
      shulkerContext.stack.shulker = shulkerContext.inv.toJSON();
      shulkerContext = null;
      saveDirty = true;
    }
    VC.UI.showHud(true);
    state = 'playing';
    input.enabled = true;
    input.clear();
    lastTime = performance.now();
    refreshHotbar();
    showHeldName(true);
    if (!autoMode) input.requestLock();
  }
  function openChestAt(x, y, z) {
    if (state !== 'playing') return;
    var key = furnaceKey(x, y, z);
    var inv = chests.get(key);
    if (!inv) {
      inv = new VC.Inventory(27);
      if (world.takeLoot) {
        var loot = world.takeLoot(x, y, z);
        if (loot) {
          for (var li = 0; li < loot.length; li++) {
            inv.set(loot[li].slot, { id: loot[li].id, count: loot[li].count });
          }
        }
      }
      chests.set(key, inv);
    }
    state = 'chest';
    input.enabled = false;
    input.clear();
    lockWasActive = false;
    input.exitLock();
    openChestKey = key;
    VC.UI.openChest({
      inventory: inventory,
      container: inv,
      selected: selected,
      onChanged: function () {
        saveDirty = true;
        refreshHotbar();
      },
      onOverflow: function (stacks) { dropStacks(stacks); }
    });
  }

  function closeChest() {
    if (state !== 'chest') return;
    var overflow = VC.UI.closeChest();
    if (overflow && overflow.length) dropStacks(overflow);
    VC.UI.showHud(true);
    state = 'playing';
    input.enabled = true;
    input.clear();
    lastTime = performance.now();
    openChestKey = null;
    refreshHotbar();
    showHeldName(true);
    if (!autoMode) input.requestLock();
  }

  // ---------------- 漏斗自动化 ----------------
  function openHopperAt(x, y, z) {
    if (state !== 'playing') return;
    var key = furnaceKey(x, y, z);
    var inv = getHopper(x, y, z);
    openHopperKey = key;
    state = 'hopper';
    input.enabled = false;
    input.clear();
    lockWasActive = false;
    input.exitLock();
    VC.UI.openHopper({
      inventory: inventory,
      container: inv,
      selected: selected,
      onChanged: function () { refreshHotbar(); saveDirty = true; },
      onOverflow: function (overflow) { dropStacks(overflow); }
    });
  }

  function closeHopper() {
    if (state !== 'hopper') return;
    var overflow = VC.UI.closeHopper();
    if (overflow && overflow.length) dropStacks(overflow);
    VC.UI.showHud(true);
    state = 'playing';
    input.enabled = true;
    input.clear();
    lastTime = performance.now();
    openHopperKey = null;
    refreshHotbar();
    showHeldName(true);
    if (!autoMode) input.requestLock();
  }

  function getHopper(x, y, z) {
    var key = furnaceKey(x, y, z);
    var inv = hoppers.get(key);
    if (!inv) {
      inv = new VC.Inventory(5);
      hoppers.set(key, inv);
    }
    return inv;
  }

  function ensureChestInv(x, y, z) {
    var key = furnaceKey(x, y, z);
    var inv = chests.get(key);
    if (!inv) {
      inv = new VC.Inventory(27);
      if (world) {
        var loot = world.takeLoot(x, y, z);
        if (loot) {
          for (var i = 0; i < loot.length; i++) inv.set(loot[i].slot, loot[i]);
        }
      }
      chests.set(key, inv);
    }
    return inv;
  }

  function ensureFurnaceState(x, y, z) {
    var key = furnaceKey(x, y, z);
    var st = furnaces.get(key);
    if (!st) {
      st = VC.Smelting.createState();
      furnaces.set(key, st);
    }
    return st;
  }

  function updateHoppers(dt) {
    if (currentDimension !== 'overworld') return;
    if (!world || !VC.Hopper || !hoppers.size) return;
    hopperTimer += dt;
    if (hopperTimer < 0.5) return;
    hopperTimer = 0;
    var moved = false;
    hoppers.forEach(function (inv, key) {
      var parts = key.split(',');
      var x = +parts[0], y = +parts[1], z = +parts[2];
      if (world.getBlock(x, y, z) !== B.ID.HOPPER) {
        hoppers.delete(key);
        return;
      }
      // 向下推送
      var below = world.getBlock(x, y - 1, z);
      if (below === B.ID.CHEST) {
        if (VC.Hopper.moveOne(inv, ensureChestInv(x, y - 1, z))) moved = true;
      } else if (below === B.ID.FURNACE || below === B.ID.FURNACE_LIT) {
        if (VC.Hopper.moveToFurnace(inv, ensureFurnaceState(x, y - 1, z))) moved = true;
      } else if (below === B.ID.HOPPER) {
        if (VC.Hopper.moveOne(inv, getHopper(x, y - 1, z))) moved = true;
      }
      // 从上方拉取
      var above = world.getBlock(x, y + 1, z);
      if (above === B.ID.CHEST) {
        if (VC.Hopper.moveOne(ensureChestInv(x, y + 1, z), inv)) moved = true;
      } else if (above === B.ID.FURNACE || above === B.ID.FURNACE_LIT) {
        if (VC.Hopper.takeFurnaceOutput(ensureFurnaceState(x, y + 1, z), inv)) moved = true;
      } else if (above === B.ID.HOPPER) {
        if (VC.Hopper.moveOne(getHopper(x, y + 1, z), inv)) moved = true;
      }
    });
    if (moved) saveDirty = true;
  }

  // ---------------- 矿车 / 铁轨 ----------------
  function railAxisAt(x, y, z) {
    var id = world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z));
    if (id === B.ID.RAIL_X || id === B.ID.POWERED_RAIL_X || id === B.ID.POWERED_RAIL_X_ON) return 'x';
    if (id === B.ID.RAIL_Z || id === B.ID.POWERED_RAIL_Z || id === B.ID.POWERED_RAIL_Z_ON) return 'z';
    return null;
  }

  function spawnMinecartAt(x, y, z, axis) {
    var cart = {
      id: nextMinecartId++,
      x: x, y: y, z: z,
      axis: axis || 'x',
      vel: 0,
      rider: false
    };
    minecarts.push(cart);
    return cart;
  }

  function rayHitMinecart(ox, oy, oz, dx, dy, dz, maxDist) {
    var best = null, bestT = maxDist;
    for (var i = 0; i < minecarts.length; i++) {
      var c = minecarts[i];
      var cx = c.x, cy = c.y + 0.35, cz = c.z;
      var vx = cx - ox, vy = cy - oy, vz = cz - oz;
      var t = vx * dx + vy * dy + vz * dz;
      if (t < 0 || t > bestT) continue;
      var px = vx - dx * t, py = vy - dy * t, pz = vz - dz * t;
      if (px * px + py * py + pz * pz > 0.7 * 0.7) continue;
      bestT = t;
      best = { cart: c, dist: t };
    }
    return best;
  }

  function tryPlaceMinecart(hit) {
    if (!hit || heldId() !== VC.Items.ID.MINECART) return false;
    var id = world.getBlock(hit.x, hit.y, hit.z);
    if (id !== B.ID.RAIL_X && id !== B.ID.RAIL_Z) return false;
    var axis = id === B.ID.RAIL_X ? 'x' : 'z';
    spawnMinecartAt(hit.x + 0.5, hit.y + 0.08, hit.z + 0.5, axis);
    if (gameMode === 'survival') consumeHeld(1);
    audio.placeBlock();
    saveDirty = true;
    VC.UI.toast('矿车已放上铁轨');
    return true;
  }

  function mountCart(cart) {
    if (!cart) return;
    ridingCart = cart;
    cart.rider = true;
    player.fly = false;
    player.pos.x = cart.x;
    player.pos.z = cart.z;
    player.pos.y = cart.y + 0.2;
    player.vel.x = player.vel.y = player.vel.z = 0;
    player.onGround = true;
    VC.UI.toast('W/S 前进后退 · Shift 下车');
  }

  function dismountCart() {
    if (!ridingCart) return;
    var cart = ridingCart;
    cart.rider = false;
    ridingCart = null;
    var off = cart.axis === 'x' ? 1.2 : 0.0;
    player.pos.x = cart.x + (cart.axis === 'x' ? 0 : 1.2);
    player.pos.z = cart.z + (cart.axis === 'x' ? 1.2 : 0);
    player.pos.y = cart.y;
    player.vel.x = player.vel.y = player.vel.z = 0;
    player.fixSpawn();
  }

  function updateMinecarts(dt) {
    if (ridingCart && (input.isDown('ShiftLeft') || input.isDown('ShiftRight'))) {
      dismountCart();
    }
    for (var i = 0; i < minecarts.length; i++) {
      var cart = minecarts[i];
      var railY = cart.y - 0.05;
      var curId = world.getBlock(Math.floor(cart.x), Math.floor(railY), Math.floor(cart.z));
      var curAxis = railAxisAt(cart.x, railY, cart.z);
      if (curAxis) cart.axis = curAxis;
      var powered = curId === B.ID.POWERED_RAIL_X_ON || curId === B.ID.POWERED_RAIL_Z_ON;
      var fwd = 0;
      if (cart === ridingCart) {
        fwd = (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0);
        if (fwd !== 0) cart.dir = fwd > 0 ? 1 : -1;
      }
      if (fwd !== 0) cart.vel += fwd * 9 * dt;
      else if (powered) cart.vel += (cart.dir || 1) * 7 * dt;
      else cart.vel *= Math.max(0, 1 - dt * 3);
      cart.vel = Math.max(-6, Math.min(6, cart.vel));
      if (Math.abs(cart.vel) < 0.02) cart.vel = 0;
      if (Math.abs(cart.vel) > 0.02) {
        var step = cart.vel * dt;
        var nx = cart.x + (cart.axis === 'x' ? step : 0);
        var nz = cart.z + (cart.axis === 'x' ? 0 : step);
        var axis = railAxisAt(nx, railY, nz);
        if (axis === cart.axis) {
          cart.x = nx; cart.z = nz;
        } else {
          cart.vel = 0;
        }
      }
      if (cart === ridingCart) {
        player.pos.x = cart.x;
        player.pos.z = cart.z;
        player.pos.y = cart.y + 0.2;
        player.vel.x = player.vel.y = player.vel.z = 0;
        player.onGround = true;
        player.fallStartY = player.pos.y;
      }
    }
  }  // ---------------- 船 ----------------
  function spawnBoatAt(x, y, z, yaw) {
    var b = { id: nextBoatId++, x: x, y: y, z: z, yaw: yaw || 0, vel: 0 };
    boats.push(b);
    return b;
  }

  function rayHitBoat(ox, oy, oz, dx, dy, dz, maxDist) {
    var best = null, bestT = maxDist;
    for (var i = 0; i < boats.length; i++) {
      var b = boats[i];
      var cx = b.x, cy = b.y + 0.3, cz = b.z;
      var vx = cx - ox, vy = cy - oy, vz = cz - oz;
      var t = vx * dx + vy * dy + vz * dz;
      if (t < 0 || t > bestT) continue;
      var px = vx - dx * t, py = vy - dy * t, pz = vz - dz * t;
      if (px * px + py * py + pz * pz > 1.0 * 1.0) continue;
      bestT = t; best = { boat: b, dist: t };
    }
    return best;
  }

  function tryPlaceBoat(hit) {
    if (!hit || heldId() !== VC.Items.ID.BOAT) return false;
    if (world.getBlock(hit.x, hit.y, hit.z) !== B.ID.WATER) return false;
    spawnBoatAt(hit.x + 0.5, hit.y + 0.9, hit.z + 0.5, player.yaw);
    if (gameMode === 'survival') consumeHeld(1);
    audio.placeBlock();
    saveDirty = true;
    VC.UI.toast('船已放入水中');
    return true;
  }

  function mountBoat(b) {
    if (!b) return;
    ridingBoat = b;
    player.fly = false;
    player.pos.x = b.x; player.pos.z = b.z; player.pos.y = b.y + 0.3;
    player.vel.x = player.vel.y = player.vel.z = 0;
    player.onGround = true;
    VC.UI.toast('W/S 划船 · Shift 下船');
  }

  function dismountBoat() {
    if (!ridingBoat) return;
    var b = ridingBoat;
    ridingBoat = null;
    player.pos.x = b.x + 1.2; player.pos.z = b.z; player.pos.y = b.y + 0.1;
    player.vel.x = player.vel.y = player.vel.z = 0;
    player.fixSpawn();
  }

  function updateBoats(dt) {
    if (ridingBoat && (input.isDown('ShiftLeft') || input.isDown('ShiftRight'))) dismountBoat();
    for (var i = 0; i < boats.length; i++) {
      var b = boats[i];
      if (b !== ridingBoat) continue;
      var fwd = (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0);
      var lookYaw = player.yaw;
      if (fwd !== 0) b.yaw = lookYaw;
      b.vel += fwd * 6 * dt;
      b.vel *= Math.max(0, 1 - dt * 2.5);
      b.vel = Math.max(-5, Math.min(5, b.vel));
      if (Math.abs(b.vel) > 0.02) {
        var nx = b.x + Math.sin(b.yaw) * b.vel * dt;
        var nz = b.z - Math.cos(b.yaw) * b.vel * dt;
        if (world.getBlock(Math.floor(nx), Math.floor(b.y - 0.2), Math.floor(nz)) === B.ID.WATER) {
          b.x = nx; b.z = nz;
        } else { b.vel = 0; }
      }
      player.pos.x = b.x; player.pos.z = b.z; player.pos.y = b.y + 0.3;
      player.vel.x = player.vel.y = player.vel.z = 0;
      player.onGround = true;
      player.fallStartY = player.pos.y;
    }
  }

  // ---------------- 骑马 ----------------
  function rayHitHorse(ox, oy, oz, dx, dy, dz, maxDist) {
    if (!mobs) return null;
    var best = null, bestT = maxDist;
    for (var i = 0; i < mobs.mobs.length; i++) {
      var m = mobs.mobs[i];
      if (m.kind !== 'horse' || m.dead) continue;
      var cx = m.pos.x, cy = m.pos.y + 0.9, cz = m.pos.z;
      var vx = cx - ox, vy = cy - oy, vz = cz - oz;
      var t = vx * dx + vy * dy + vz * dz;
      if (t < 0 || t > bestT) continue;
      var px = vx - dx * t, py = vy - dy * t, pz = vz - dz * t;
      if (px * px + py * py + pz * pz > 1.4 * 1.4) continue;
      bestT = t; best = { mob: m, dist: t };
    }
    return best;
  }

  function groundAt(x, z, fromY) {
    var fx = Math.floor(x), fz = Math.floor(z);
    for (var y = Math.floor(fromY) + 1; y > Math.floor(fromY) - 3; y--) {
      var id = world.getBlock(fx, y, fz);
      if (id && VC.Blocks.get(id) && VC.Blocks.get(id).solid) return y + 1;
    }
    return fromY;
  }

  function mountHorse(m) {
    if (!m || m.kind !== 'horse') return;
    ridingHorse = m;
    m.ridden = true;
    m.onGround = true;
    m.vel.y = 0;
    player.fly = false;
    player.pos.x = m.pos.x; player.pos.z = m.pos.z; player.pos.y = m.pos.y + 1.25;
    player.vel.x = player.vel.y = player.vel.z = 0;
    player.onGround = true;
    VC.UI.toast('W/S 骑行 · Space 跳跃 · Shift 下马');
  }

  function dismountHorse() {
    if (!ridingHorse) return;
    var m = ridingHorse;
    m.ridden = false;
    ridingHorse = null;
    player.pos.x = m.pos.x + 1.4; player.pos.z = m.pos.z; player.pos.y = m.pos.y + 0.2;
    player.vel.x = player.vel.y = player.vel.z = 0;
    player.fixSpawn();
  }

  function updateHorseRide(dt) {
    if (!ridingHorse) return;
    if (input.isDown('ShiftLeft') || input.isDown('ShiftRight')) { dismountHorse(); return; }
    var m = ridingHorse;
    var fwd = (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0);
    var speed = 5.2;
    if (fwd !== 0) {
      m.yaw = player.yaw;
      var nx = m.pos.x + Math.sin(player.yaw) * fwd * speed * dt;
      var nz = m.pos.z - Math.cos(player.yaw) * fwd * speed * dt;
      var fx = Math.floor(nx), fz = Math.floor(nz);
      var fwdBlock = world.getBlock(fx, Math.floor(m.pos.y + 0.5), fz);
      var upBlock = world.getBlock(fx, Math.floor(m.pos.y + 1.5), fz);
      var passable = (!fwdBlock || !VC.Blocks.get(fwdBlock) || !VC.Blocks.get(fwdBlock).solid);
      if (passable || (!upBlock || !VC.Blocks.get(upBlock).solid)) { m.pos.x = nx; m.pos.z = nz; }
    }
    if (input.isDown('Space') && m.onGround) { m.vel.y = 6.0; m.onGround = false; }
    if (m.vel.y !== 0 || !m.onGround) {
      m.vel.y -= 18 * dt;
      m.pos.y += m.vel.y * dt;
      var gy = groundAt(m.pos.x, m.pos.z, m.pos.y + 0.5);
      if (m.pos.y <= gy) { m.pos.y = gy; m.vel.y = 0; m.onGround = true; }
    } else {
      var gy2 = groundAt(m.pos.x, m.pos.z, m.pos.y + 0.2);
      m.pos.y = gy2;
    }
    player.pos.x = m.pos.x; player.pos.z = m.pos.z; player.pos.y = m.pos.y + 1.25;
    player.vel.x = player.vel.y = player.vel.z = 0;
    player.onGround = true;
    player.fallStartY = player.pos.y;
  }

  // ---------------- 盔甲架 ----------------
  function spawnArmorStandAt(x, y, z, yaw) {
    var st = { id: nextStandId++, x: x, y: y, z: z, yaw: yaw || 0, armor: { head: null, chest: null, legs: null, feet: null } };
    armorStands.push(st);
    saveDirty = true;
    return st;
  }

  function rayHitArmorStand(ox, oy, oz, dx, dy, dz, maxDist) {
    var best = null, bestT = maxDist;
    for (var i = 0; i < armorStands.length; i++) {
      var st = armorStands[i];
      var cx = st.x, cy = st.y + 1.0, cz = st.z;
      var vx = cx - ox, vy = cy - oy, vz = cz - oz;
      var t = vx * dx + vy * dy + vz * dz;
      if (t < 0 || t > bestT) continue;
      var px = vx - dx * t, py = vy - dy * t, pz = vz - dz * t;
      if (px * px + py * py + pz * pz > 0.75 * 0.75) continue;
      bestT = t; best = { stand: st, dist: t };
    }
    return best;
  }

  function equipArmorStand(st, stack) {
    if (!st || !stack) return false;
    var info = VC.Items.armorInfo(stack.id);
    if (!info) return false;
    var old = st.armor[info.slot];
    st.armor[info.slot] = stack;
    if (old) { var left = inventory.add(old.id, old.count || 1); if (left > 0) dropStacks([{ id: old.id, count: left }]); }
    saveDirty = true;
    return true;
  }

  function clearArmorStand(st) {
    if (!st) return;
    var slots = ["head", "chest", "legs", "feet"];
    for (var i = 0; i < slots.length; i++) {
      var a = st.armor[slots[i]];
      if (!a) continue;
      var left = inventory.add(a.id, a.count || 1);
      if (left > 0) dropStacks([{ id: a.id, count: left }]);
      st.armor[slots[i]] = null;
    }
  }

  function standArmorColor(id) {
    if (!id) return null;
    if (id >= VC.Items.ID.IRON_HELMET && id <= VC.Items.ID.IRON_BOOTS) return [0.62, 0.64, 0.68];
    if (id >= VC.Items.ID.DIAMOND_HELMET && id <= VC.Items.ID.DIAMOND_BOOTS) return [0.3, 0.8, 0.82];
    if (id >= VC.Items.ID.GOLD_HELMET && id <= VC.Items.ID.GOLD_BOOTS) return [0.9, 0.75, 0.2];
    return [0.5, 0.35, 0.2];
  }

  // ---------------- 物品展示框 ----------------
  function placeItemFrame(x, y, z, nx, ny, nz) {
    var fr = { id: nextFrameId++, x: x, y: y, z: z, nx: nx, ny: ny, nz: nz, item: null };
    itemFrames.push(fr);
    saveDirty = true;
    return fr;
  }

  function rayHitItemFrame(ox, oy, oz, dx, dy, dz, maxDist) {
    var best = null, bestT = maxDist;
    for (var i = 0; i < itemFrames.length; i++) {
      var fr = itemFrames[i];
      var vx = fr.x - ox, vy = fr.y - oy, vz = fr.z - oz;
      var t = vx * dx + vy * dy + vz * dz;
      if (t < 0 || t > bestT) continue;
      var px = vx - dx * t, py = vy - dy * t, pz = vz - dz * t;
      if (px * px + py * py + pz * pz > 0.55 * 0.55) continue;
      bestT = t; best = { frame: fr, dist: t };
    }
    return best;
  }

  function frameItemColor(id) {
    if (!id) return null;
    if (id === VC.Items.ID.DIAMOND) return [0.3, 0.95, 1.0];
    if (id === VC.Items.ID.EMERALD) return [0.25, 0.95, 0.4];
    if (id === VC.Items.ID.GOLD_INGOT) return [1.0, 0.82, 0.25];
    if (id === VC.Items.ID.IRON_INGOT) return [0.85, 0.87, 0.92];
    var b = VC.Blocks.get(id);
    if (b && b.color) {
      var c = parseInt(b.color.slice(1), 16);
      return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
    }
    var d = VC.Items.get(id);
    if (!d) return [0.8, 0.8, 0.85];
    if (d.kind === "armor") return [0.7, 0.72, 0.75];
    if (d.kind === "tool") return [0.75, 0.7, 0.55];
    if (d.potion) return [0.5, 0.85, 0.6];
    return [0.85, 0.75, 0.5];
  }

  // ---------------- 弓箭 ----------------
  function spawnArrow(px, py, pz, dx, dy, dz, speed, dmg, hostile) {
    arrows.push({
      x: px, y: py, z: pz,
      vx: dx * speed, vy: dy * speed, vz: dz * speed,
      dmg: dmg || 6,
      life: 8,
      hostile: !!hostile
    });
  }

  function shootArrow(charge) {
    if (inventory.countOf(VC.Items.ID.ARROW) <= 0) {
      VC.UI.toast('没有箭了');
      return false;
    }
    var bowStack = heldStack();
    var infinity = !!(bowStack && VC.Enchant && VC.Enchant.infinityArrow(bowStack));
    if (!infinity) inventory.remove(VC.Items.ID.ARROW, 1);
    refreshHotbar();
    var eye = player.getEye();
    var look = player.getLook();
    var powerBonus = bowStack && VC.Enchant ? VC.Enchant.powerBonus(bowStack) : 0;
    spawnArrow(eye.x, eye.y - 0.1, eye.z, look.x, look.y, look.z, 16 + charge * 16, 2 + charge * 7 + powerBonus);
    var lastArrow = arrows[arrows.length - 1];
    if (lastArrow && bowStack && VC.Enchant) {
      lastArrow.knockback = VC.Enchant.punchLevel(bowStack);
      lastArrow.flame = VC.Enchant.flameArrow(bowStack);
    }
    audio.bow();
    saveDirty = true;
    return true;
  }

  function updateBow(dt) {
    var isBow = heldId() === VC.Items.ID.BOW;
    if (input.buttons[2] && isBow) {
      bowCharge = Math.min(1, bowCharge + dt * 1.2);
      bowCharging = true;
      return;
    }
    if (bowCharging) {
      var c = bowCharge;
      bowCharging = false;
      bowCharge = 0;
      if (isBow && c > 0.2) shootArrow(c);
    }
  }

  function pointSegDist2(px, py, pz, ax, ay, az, bx, by, bz) {
    var abx = bx - ax, aby = by - ay, abz = bz - az;
    var apx = px - ax, apy = py - ay, apz = pz - az;
    var ab2 = abx * abx + aby * aby + abz * abz;
    var t = ab2 > 1e-9 ? (apx * abx + apy * aby + apz * abz) / ab2 : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    var cx = ax + abx * t, cy = ay + aby * t, cz = az + abz * t;
    var dx = px - cx, dy = py - cy, dz = pz - cz;
    return dx * dx + dy * dy + dz * dz;
  }

  function updateArrows(dt) {
    if (!arrows.length) return;
    var alive = [];
    for (var i = 0; i < arrows.length; i++) {
      var a = arrows[i];
      var prevX = a.x, prevY = a.y, prevZ = a.z;
      a.vy -= 11 * dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.z += a.vz * dt;
      a.life -= dt;
      var dx = a.x - prevX, dy = a.y - prevY, dz = a.z - prevZ;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var hitBlock = false;
      if (len > 0.0001) {
        var hit = VC.raycast(world, [prevX, prevY, prevZ], [dx / len, dy / len, dz / len], len + 0.15);
        if (hit) hitBlock = true;
      }
      var hitMob = null;
      if (!hitBlock && !a.hostile && wither && !wither.dead) {
        var wDist2 = pointSegDist2(wither.x, wither.y, wither.z, prevX, prevY, prevZ, a.x, a.y, a.z);
        if (wDist2 < 2.2 * 2.2) { damageWither(a.dmg); continue; }
      }
      var hitMob = null;
      if (!hitBlock && !a.hostile && dragon && !dragon.dead) {
        var dDist2 = pointSegDist2(dragon.x, dragon.y, dragon.z, prevX, prevY, prevZ, a.x, a.y, a.z);
        if (dDist2 < 3.5 * 3.5) {
          damageDragon(a.dmg);
          if (entities) entities.spawnParticles(a.x, a.y, a.z, 25, 10, { color: [1.0, 0.5, 1.0], size: 0.1 });
          continue;
        }
      }
      if (!hitBlock && a.hostile) {
        var pDist2 = pointSegDist2(player.pos.x, player.pos.y + 0.9, player.pos.z, prevX, prevY, prevZ, a.x, a.y, a.z);
        if (pDist2 < 0.9 * 0.9) {
          if (player.damage(a.dmg, 'skeleton')) {
            player.vel.x += a.vx * 0.08;
            player.vel.z += a.vz * 0.08;
          }
          if (entities) entities.spawnParticles(a.x, a.y, a.z, 20, 8, { color: [0.8, 0.2, 0.2], size: 0.1 });
          continue;
        }
      }
      if (!hitBlock && !a.hostile && mobs) {
        for (var mi = 0; mi < mobs.mobs.length; mi++) {
          var m = mobs.mobs[mi];
          if (m.dead) continue;
          var mDist2 = pointSegDist2(m.pos.x, m.pos.y + m.height * 0.5, m.pos.z, prevX, prevY, prevZ, a.x, a.y, a.z);
          if (mDist2 < 1.0) { hitMob = m; break; }
        }
      }
      if (hitBlock || hitMob) {
        if (entities) {
          entities.spawnParticles(a.x, a.y, a.z, 20, hitMob ? 12 : 8,
            { color: hitMob ? [0.8, 0.2, 0.2] : [0.5, 0.45, 0.35], size: 0.1 });
        }
        if (hitMob) {
          mobs.damageMob(hitMob, a.dmg, a.x, a.z, { entities: entities });
          if (a.knockback && a.knockback > 0) {
            var kbdx = a.vx, kbdz = a.vz;
            var kbl = Math.hypot(kbdx, kbdz) || 1;
            hitMob.vel.x += (kbdx / kbl) * a.knockback * 2.5;
            hitMob.vel.z += (kbdz / kbl) * a.knockback * 2.5;
          }
          if (a.flame) hitMob.fireTicks = Math.max(hitMob.fireTicks || 0, 3);
          audio.hitMob && audio.hitMob();
        }
        continue;
      }
      if (a.life > 0 && a.y > -10 && a.y < VC.CH + 10) alive.push(a);
    }
    arrows = alive;
  }
  // ---------------- 投掷鸡蛋 ----------------
  function throwEgg(forceHatch) {
    if (inventory.countOf(VC.Items.ID.EGG) <= 0) return false;
    inventory.remove(VC.Items.ID.EGG, 1);
    refreshHotbar();
    var eye = player.getEye();
    var look = player.getLook();
    thrownEggs.push({
      x: eye.x, y: eye.y - 0.1, z: eye.z,
      vx: look.x * 14, vy: look.y * 14 + 1.2, vz: look.z * 14,
      force: !!forceHatch,
      life: 8
    });
    if (audio.throwEgg) audio.throwEgg(); else audio.hit();
    saveDirty = true;
    return true;
  }

  function updateEggs(dt) {
    if (!thrownEggs.length) return;
    var alive = [];
    for (var i = 0; i < thrownEggs.length; i++) {
      var e = thrownEggs[i];
      var px = e.x, py = e.y, pz = e.z;
      e.vy -= 14 * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.z += e.vz * dt;
      e.life -= dt;
      var dx = e.x - px, dy = e.y - py, dz = e.z - pz;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var hit = len > 0.0001 ? VC.raycast(world, [px, py, pz], [dx / len, dy / len, dz / len], len + 0.1) : null;
      var groundHit = hit || e.y <= 0;
      if (groundHit) {
        var hx = hit ? hit.x + 0.5 : e.x;
        var hy = hit ? hit.y + 1.0 : 1;
        var hz = hit ? hit.z + 0.5 : e.z;
        if (entities) entities.spawnParticles(hx, hy, hz, 25, 6, { color: [0.95, 0.9, 0.75], size: 0.08 });
        var hatch = e.force || Math.random() < 0.125;
        if (hatch && mobs) {
          var baby = mobs.spawn('chicken', hx, hy + 0.1, hz, true);
          if (baby) {
            if (entities) entities.spawnParticles(hx, hy + 0.4, hz, 40, 10, { color: [0.98, 0.95, 0.8], size: 0.1 });
            VC.UI.toast('小鸡孵化了!');
          }
        }
        continue;
      }
      if (e.life > 0 && e.y > -10) alive.push(e);
    }
    thrownEggs = alive;
  }
  // ---------------- 钓鱼 ----------------
  function castFishingAt(x, y, z) {
    var rod = heldStack();
    if (!rod || rod.id !== VC.Items.ID.FISHING_ROD) return false;
    fishing = {
      x: x + 0.5, y: y + 0.9, z: z + 0.5,
      timer: 3 + Math.random() * 4,
      bite: false,
      startX: player.pos.x,
      startZ: player.pos.z
    };
    if (entities) entities.spawnParticles(x + 0.5, y + 1.0, z + 0.5, 30, 5, { color: [0.6, 0.8, 1.0], size: 0.08 });
    if (audio.splash) audio.splash();
    VC.UI.toast('已抛竿，等待鱼儿咬钩...');
    return true;
  }

  function reelFishing() {
    if (!fishing) return false;
    var f = fishing;
    fishing = null;
    var rod = heldStack();
    if (f.bite) {
      var left = inventory.add(VC.Items.ID.RAW_FISH, 1);
      if (left > 0) dropStacks([{ id: VC.Items.ID.RAW_FISH, count: left }]);
      spawnXpOrb(f.x, f.y, f.z, 1);
      if (entities) entities.spawnParticles(f.x, f.y, f.z, 40, 10, { color: [0.7, 0.9, 1.0], size: 0.1 });
      audio.craft();
      VC.UI.toast('钓到一条生鱼!');
      saveDirty = true;
    } else {
      VC.UI.toast('收竿');
    }
    if (rod && rod.id === VC.Items.ID.FISHING_ROD && VC.Items.wearStack(rod, 1)) {
      inventory.set(selected, null);
      VC.UI.toast('钓鱼竿损坏了');
      if (audio.breakTool) audio.breakTool(); else audio.hit();
    }
    refreshHotbar();
    return true;
  }

  function updateFishing(dt) {
    if (!fishing) return;
    var rod = heldStack();
    if (!rod || rod.id !== VC.Items.ID.FISHING_ROD) { fishing = null; return; }
    var dx = player.pos.x - fishing.startX, dz = player.pos.z - fishing.startZ;
    if (dx * dx + dz * dz > 16) { fishing = null; return; }
    if (fishing.bite) return;
    fishing.timer -= dt;
    if (fishing.timer <= 0) {
      fishing.bite = true;
      if (entities) entities.spawnParticles(fishing.x, fishing.y, fishing.z, 45, 6, { color: [0.55, 0.75, 1.0], size: 0.1 });
      if (audio.splash) audio.splash();
      VC.UI.toast('有鱼咬钩! 右键收竿');
    }
  }
  // ---------------- 下界传送门 ----------------
  var portalCooldown = 0;

  function buildPortalPlane(baseX, baseY, baseZ, widthAxis) {
    var ok = 0;
    for (var w = 0; w < 2; w++) {
      for (var h = 0; h < 3; h++) {
        var bx = baseX + (widthAxis === 'x' ? w : 0);
        var bz = baseZ + (widthAxis === 'z' ? w : 0);
        if (world.setBlock(bx, baseY + h, bz, B.ID.PORTAL)) ok++;
      }
    }
    return ok === 6;
  }

  function ignitePortal(hit) {
    if (!hit || world.getBlock(hit.x, hit.y, hit.z) !== B.ID.OBSIDIAN) {
      VC.UI.toast('需要用打火石右键黑曜石');
      return false;
    }
    var widthAxis = Math.abs(Math.sin(player.yaw)) < Math.abs(Math.cos(player.yaw)) ? 'x' : 'z';
    if (!buildPortalPlane(hit.x, hit.y + 1, hit.z, widthAxis)) {
      VC.UI.toast('传送门位置被阻挡');
      return false;
    }
    var rod = heldStack();
    if (rod && rod.id === VC.Items.ID.FLINT_STEEL && VC.Items.wearStack(rod, 1)) {
      inventory.set(selected, null);
      VC.UI.toast('打火石损坏了');
    }
    refreshHotbar();
    saveDirty = true;
    VC.UI.toast('下界传送门已激活');
    if (entities) entities.spawnParticles(hit.x + 0.5, hit.y + 2, hit.z + 0.5, 60, 12, { color: [0.7, 0.35, 1.0], size: 0.12 });
    return true;
  }

  function ensureNetherWorld() {
    if (netherWorld) return netherWorld;
    netherWorld = new VC.World((world.seed ^ 0x9e3779b9) >>> 0, 'nether');
    if (pendingNetherEdits) {
      netherWorld.importEdits(pendingNetherEdits);
      pendingNetherEdits = null;
    }
    return netherWorld;
  }

  function buildNetherRoom(tx, tz) {
    for (var cdx = -1; cdx <= 1; cdx++) for (var cdz = -1; cdz <= 1; cdz++) netherWorld.ensureChunk(Math.floor(tx / 16) + cdx, Math.floor(tz / 16) + cdz);
    var gy = 45;
    for (var dx = -4; dx <= 5; dx++) {
      for (var dz = -4; dz <= 5; dz++) {
        netherWorld.setBlock(tx + dx, gy - 1, tz + dz, B.ID.NETHERRACK);
        for (var k = 0; k < 5; k++) netherWorld.setBlock(tx + dx, gy + k, tz + dz, 0);
      }
    }
    buildPortalPlane(tx, gy, tz, 'x');
    netherWorld.setBlock(tx - 2, gy + 3, tz - 2, B.ID.GLOWSTONE);
    netherWorld.setBlock(tx + 4, gy + 3, tz - 2, B.ID.GLOWSTONE);
    netherWorld.setBlock(tx - 2, gy + 3, tz + 4, B.ID.GLOWSTONE);
    netherWorld.setBlock(tx + 4, gy + 3, tz + 4, B.ID.GLOWSTONE);
    return { x: tx + 2.5, y: gy + 0.1, z: tz + 1.5 };
  }

  function buildNetherFortress(tx, tz) {
    var gy = 44, NB = B.ID.NETHER_BRICK, GS = B.ID.GLOWSTONE;
    for (var x = tx + 6; x <= tx + 21; x++) {
      for (var z = tz - 2; z <= tz + 2; z++) {
        netherWorld.setBlock(x, gy, z, NB);
        for (var y = gy + 1; y <= gy + 4; y++) {
          if (z === tz - 2 || z === tz + 2) netherWorld.setBlock(x, y, z, NB);
          else netherWorld.setBlock(x, y, z, 0);
        }
        netherWorld.setBlock(x, gy + 5, z, NB);
      }
      if ((x - tx) % 6 === 0) {
        netherWorld.setBlock(x, gy + 4, tz - 1, GS);
        netherWorld.setBlock(x, gy + 4, tz + 1, GS);
        netherWorld.setBlock(x, gy + 3, tz - 1, GS);
        netherWorld.setBlock(x, gy + 3, tz + 1, GS);
      }
    }
    var rx = tx + 24;
    for (var dx = -4; dx <= 4; dx++) {
      for (var dz = -4; dz <= 4; dz++) {
        netherWorld.setBlock(rx + dx, gy, tz + dz, NB);
        for (var yy = gy + 1; yy <= gy + 6; yy++) {
          var wall = Math.abs(dx) === 4 || Math.abs(dz) === 4;
          netherWorld.setBlock(rx + dx, yy, tz + dz, wall ? NB : 0);
        }
        netherWorld.setBlock(rx + dx, gy + 7, tz + dz, NB);
      }
    }
    for (var cx = 0; cx < 4; cx++) {
      netherWorld.setBlock(rx - 4 + 0, gy + 2 + cx, tz, NB);
      netherWorld.setBlock(rx + 4, gy + 2 + cx, tz, NB);
    }
    netherWorld.setBlock(rx, gy + 6, tz, GS);
    netherWorld.setBlock(rx, gy + 6, tz - 2, GS);
    netherWorld.setBlock(rx, gy + 6, tz + 2, GS);
    netherWorld.setBlock(rx - 3, gy + 3, tz - 3, GS);
    netherWorld.setBlock(rx + 3, gy + 3, tz - 3, GS);
    netherWorld.setBlock(rx - 3, gy + 3, tz + 3, GS);
    netherWorld.setBlock(rx + 3, gy + 3, tz + 3, GS);
    // 宝箱
    netherWorld.setBlock(rx + 2, gy + 1, tz + 2, B.ID.CHEST);
    var inv = new VC.Inventory(27);
    inv.set(0, { id: VC.Items.ID.BLAZE_ROD, count: 3 });
    inv.set(1, { id: VC.Items.ID.GOLD_INGOT, count: 8 });
    inv.set(2, { id: VC.Items.ID.DIAMOND, count: 2 });
    inv.set(3, { id: VC.Items.ID.APPLE, count: 4 });
    chests.set(furnaceKey(rx + 2, gy + 1, tz + 2), inv);
    return { x: rx + 0.5, y: gy + 1.1, z: tz + 0.5, corridor: { x: tx + 10.5, y: gy + 1.1, z: tz + 0.5 }, chest: { x: rx + 2, y: gy + 1, z: tz + 2 } };
  }
  function spawnDragon() {
    dragon = { x: 0, y: 72, z: -24, health: 200, maxHealth: 200, dead: false, wing: 0, fireCd: 3, hitCd: 0 };
    dragonAngle = 0;
    return dragon;
  }

  function brewAt(hit) {
    var held = heldStack();
    if (!held || held.id !== VC.Items.ID.WATER_BOTTLE) { VC.UI.toast('需要手持水瓶'); return false; }
    var recipes = [
      { ing: VC.Items.ID.SUGAR, out: VC.Items.ID.SPEED_POTION },
      { ing: VC.Items.ID.BLAZE_POWDER, out: VC.Items.ID.STRENGTH_POTION },
      { ing: VC.Items.ID.GHAST_TEAR, out: VC.Items.ID.REGEN_POTION },
      { ing: VC.Items.ID.SPIDER_EYE, out: VC.Items.ID.POISON_POTION },
      { ing: VC.Items.ID.FERMENTED_SPIDER_EYE, out: VC.Items.ID.SLOWNESS_POTION }
    ];
    for (var i = 0; i < recipes.length; i++) {
      if (inventory.countOf(recipes[i].ing) <= 0) continue;
      consumeHeld(1);
      inventory.remove(recipes[i].ing, 1);
      var left = inventory.add(recipes[i].out, 1);
      if (left > 0) dropStacks([{ id: recipes[i].out, count: left }]);
      refreshHotbar();
      audio.eat();
      if (entities && hit) entities.spawnParticles(hit.x + 0.5, hit.y + 1.2, hit.z + 0.5, 40, 8, { color: [0.9, 0.6, 0.25], size: 0.1 });
      VC.UI.toast('酿造完成：' + VC.Items.get(recipes[i].out).name);
      saveDirty = true;
      return true;
    }
    VC.UI.toast('缺少酿造材料');
    return false;
  }

  function activateBeacon(hit) {
    if (!hit) return false;
    var key = hit.x + ',' + hit.y + ',' + hit.z;
    for (var i = 0; i < beaconBeams.length; i++) if (beaconBeams[i].key === key) { VC.UI.toast('信标已激活'); return true; }
    beaconBeams.push({ key: key, x: hit.x + 0.5, y: hit.y + 1, z: hit.z + 0.5 });
    player.speedTimer = Math.max(player.speedTimer, 20);
    player.strengthTimer = Math.max(player.strengthTimer, 20);
    player.potionRegenTimer = Math.max(player.potionRegenTimer, 10);
    if (entities) entities.spawnParticles(hit.x + 0.5, hit.y + 2, hit.z + 0.5, 60, 14, { color: [0.3, 0.95, 0.85], size: 0.12 });
    VC.UI.toast('信标激活：迅捷/力量/再生 20 秒');
    saveDirty = true;
    return true;
  }

  function updateThunder(dt) {
    if (!weather || weather.state !== 'thunder') { thunderCd = 3; return; }
    thunderCd -= dt;
    if (thunderCd <= 0) {
      thunderCd = 4 + Math.random() * 3;
      thunderStrikes++;
      var sx = player.pos.x + (Math.random() - 0.5) * 14;
      var sz = player.pos.z + (Math.random() - 0.5) * 14;
      var sy = player.pos.y;
      lightningBolts.push({ x: sx, y: sy, z: sz, life: 0.35 });
      if (entities) entities.spawnParticles(sx, sy + 1, sz, 60, 14, { color: [0.9, 0.9, 1.0], size: 0.15 });
      if (mobs) {
        for (var i = 0; i < mobs.mobs.length; i++) {
          var m = mobs.mobs[i];
          if (m.dead) continue;
          if (Math.hypot(m.pos.x - sx, m.pos.z - sz) < 3) mobs.damageMob(m, 10, sx, sz, { entities: entities });
        }
      }
      if (Math.hypot(player.pos.x - sx, player.pos.z - sz) < 4) player.damage(6, 'lightning');
    }
  }

  function updateLightning(dt) {
    if (!lightningBolts.length) return;
    var alive = [];
    for (var i = 0; i < lightningBolts.length; i++) {
      var b = lightningBolts[i];
      b.life -= dt;
      if (b.life > 0) alive.push(b);
    }
    lightningBolts = alive;
  }

  function updateDragon(dt) {
    if (currentDimension !== 'end' || !dragon || dragon.dead || dragonPaused) return;
    dragonAngle += dt * 0.22;
    var radius = 28;
    dragon.x = Math.cos(dragonAngle) * radius;
    dragon.z = Math.sin(dragonAngle) * radius;
    dragon.y = 70 + Math.sin(dragonAngle * 2) * 4;
    dragon.wing = (dragon.wing + dt * 6) % (Math.PI * 2);
    if (dragon.hitCd > 0) dragon.hitCd = Math.max(0, dragon.hitCd - dt);
    dragon.fireCd -= dt;
    if (dragon.fireCd <= 0) {
      dragon.fireCd = 4.5;
      var dx = player.pos.x - dragon.x, dy = (player.pos.y + 1) - (dragon.y - 1), dz = player.pos.z - dragon.z;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      spawnFireball(dragon.x, dragon.y - 1, dragon.z, dx / len, dy / len, dz / len);
    }
    var pdx = player.pos.x - dragon.x, pdy = (player.pos.y + 1) - dragon.y, pdz = player.pos.z - dragon.z;
    if (dragon.hitCd <= 0 && pdx * pdx + pdy * pdy + pdz * pdz < 16) {
      if (player.damage(8, 'dragon')) { dragon.hitCd = 1.2; }
    }
  }

  function damageDragon(amount) {
    if (!dragon || dragon.dead) return false;
    dragon.health = Math.max(0, dragon.health - (amount || 0));
    if (entities) entities.spawnParticles(dragon.x, dragon.y, dragon.z, 30, 12, { color: [0.8, 0.3, 1.0], size: 0.16 });
    if (dragon.health <= 0) {
      dragon.dead = true;
      for (var i = 0; i < 12; i++) spawnXpOrb(dragon.x + (Math.random() - 0.5) * 4, dragon.y + (Math.random() - 0.5) * 3, dragon.z + (Math.random() - 0.5) * 4, 10);
      if (entities) {
        entities.spawnParticles(dragon.x, dragon.y, dragon.z, 100, 20, { color: [1.0, 0.4, 1.0], size: 0.2 });
        var eggLeft = inventory.add(VC.Items.ID.DRAGON_EGG, 1);
        if (eggLeft > 0) dropStacks([{ id: VC.Items.ID.DRAGON_EGG, count: eggLeft }]);
        var elytraLeft = inventory.add(VC.Items.ID.ELYTRA, 1);
        if (elytraLeft > 0) dropStacks([{ id: VC.Items.ID.ELYTRA, count: elytraLeft }]);
      }

      VC.UI.toast('末影龙被击败了!');
      saveDirty = true;
    }
    return true;
  }

  function buildEndCity() {
    var bx = 40, bz = 40, by = 46;
    var ES = B.ID.END_STONE, GS = B.ID.GLOWSTONE, OB = B.ID.OBSIDIAN;
    for (var cx = -4; cx <= 4; cx++) for (var cz = -4; cz <= 4; cz++) endWorld.ensureChunk(Math.floor((bx + cx) / 16), Math.floor((bz + cz) / 16));
    for (var dx = -6; dx <= 6; dx++) {
      for (var dz = -6; dz <= 6; dz++) {
        endWorld.setBlock(bx + dx, by, bz + dz, ES);
        for (var y = 1; y <= 16; y++) {
          var wall = Math.abs(dx) === 6 || Math.abs(dz) === 6;
          endWorld.setBlock(bx + dx, by + y, bz + dz, wall ? ES : 0);
        }
        endWorld.setBlock(bx + dx, by + 17, bz + dz, ES);
      }
    }
    for (var f = 1; f <= 4; f++) {
      var fy = by + f * 4;
      for (var fx = -5; fx <= 5; fx++) for (var fz = -5; fz <= 5; fz++) endWorld.setBlock(bx + fx, fy, bz + fz, ES);
      endWorld.setBlock(bx + 5, fy + 2, bz + 5, GS);
      endWorld.setBlock(bx - 5, fy + 2, bz - 5, GS);
      endWorld.setBlock(bx, fy - 1, bz, GS);
      endWorld.setBlock(bx, fy + 2, bz, GS);
    }
    endWorld.setBlock(bx, by + 1, bz - 6, 0);
    endWorld.setBlock(bx, by + 2, bz - 6, 0);
    endWorld.setBlock(bx, by + 1, bz + 6, 0);
    endWorld.setBlock(bx, by + 2, bz + 6, 0);
    endWorld.setBlock(bx + 3, by + 5, bz + 3, B.ID.CHEST);
    var inv = new VC.Inventory(27);
    inv.set(0, { id: VC.Items.ID.SHULKER_SHELL, count: 3 });
    inv.set(1, { id: VC.Items.ID.DIAMOND, count: 4 });
    inv.set(2, { id: VC.Items.ID.ELYTRA, count: 1 });
    inv.set(3, { id: VC.Items.ID.GOLD_INGOT, count: 6 });
    chests.set(furnaceKey(bx + 3, by + 5, bz + 3), inv);
    return { x: bx + 0.5, y: by + 1.1, z: bz + 0.5, tower: { x: bx, y: by, z: bz } };
  }

  function spawnWitchBolt(x, y, z) {
    witchBolts.push({ x: x, y: y, z: z, vx: 0, vy: 0, vz: 0, life: 5 });
  }

  function updateWitchBolts(dt) {
    if (!witchBolts.length) return;
    var alive = [];
    for (var i = 0; i < witchBolts.length; i++) {
      var b = witchBolts[i];
      var dx = player.pos.x - b.x, dy = (player.pos.y + 0.9) - b.y, dz = player.pos.z - b.z;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      b.vx += (dx / len) * 5 * dt; b.vy += (dy / len) * 5 * dt; b.vz += (dz / len) * 5 * dt;
      var sp = Math.hypot(b.vx, b.vy, b.vz), max = 5;
      if (sp > max) { b.vx = b.vx / sp * max; b.vy = b.vy / sp * max; b.vz = b.vz / sp * max; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.life -= dt;
      if (len < 1.1) {
        if (player.damage(2, 'witch')) { player.poisonTimer = Math.max(player.poisonTimer, 8); player.poisonTick = 0; }
        if (entities) entities.spawnParticles(b.x, b.y, b.z, 25, 8, { color: [0.55, 0.25, 0.8], size: 0.1 });
        continue;
      }
      if (b.life > 0) alive.push(b);
    }
    witchBolts = alive;
  }

  function spawnShulkerBullet(x, y, z) {
    shulkerBullets.push({ x: x, y: y, z: z, vx: 0, vy: 0, vz: 0, life: 6 });
  }

  function updateShulkerBullets(dt) {
    if (!shulkerBullets.length) return;
    var alive = [];
    for (var i = 0; i < shulkerBullets.length; i++) {
      var b = shulkerBullets[i];
      var dx = player.pos.x - b.x, dy = (player.pos.y + 0.9) - b.y, dz = player.pos.z - b.z;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      b.vx += (dx / len) * 9 * dt; b.vy += (dy / len) * 9 * dt; b.vz += (dz / len) * 9 * dt;
      var sp = Math.hypot(b.vx, b.vy, b.vz), max = 7;
      if (sp > max) { b.vx = b.vx / sp * max; b.vy = b.vy / sp * max; b.vz = b.vz / sp * max; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.life -= dt;
      if (len < 1.1) {
        if (player.damage(4, 'shulker')) { player.vel.x += b.vx * 0.2; player.vel.z += b.vz * 0.2; }
        if (entities) entities.spawnParticles(b.x, b.y, b.z, 25, 8, { color: [0.7, 0.4, 1.0], size: 0.1 });
        continue;
      }
      if (b.life > 0) alive.push(b);
    }
    shulkerBullets = alive;
  }

  function armorEnchantSum(type) {
    var sum = 0;
    for (var ai = 0; ai < armor.length; ai++) {
      var st = armor[ai];
      if (st && st.ench && st.ench[type]) sum += st.ench[type];
    }
    return sum;
  }

  function updateArmorEnchantLevels() {
    player.respirationLevel = armorEnchantSum('respiration');
    player.depthStriderLevel = Math.min(3, armorEnchantSum('depthStrider'));
  }

  function surfaceYAt(x, z) {
    for (var y = 74; y > 2; y--) {
      var b = world.getBlock(Math.floor(x), y, Math.floor(z));
      if (b && b !== B.ID.WATER && b !== B.ID.LAVA) return y + 1;
    }
    return null;
  }

  function discoverStructure(kind) {
    if (!world || !player || currentDimension !== 'overworld') return null;
    var ang = Math.random() * Math.PI * 2;
    var dist = 26 + Math.random() * 12;
    var sx = Math.floor(player.pos.x + Math.cos(ang) * dist);
    var sz = Math.floor(player.pos.z + Math.sin(ang) * dist);
    var sy = surfaceYAt(sx, sz);
    if (sy == null) return null;
    var info = null;
    if (kind === 'igloo') {
      info = world.buildIglooNear(sx, sz, sy);
      if (info) VC.UI.toast('发现了一座雪屋');
    } else if (kind === 'outpost') {
      info = world.buildPillagerOutpostNear(sx, sz, sy);
      if (info) { spawnCaptainAt(info.x, info.z + 3); spawnCaptainAt(info.x + 2, info.z - 2); VC.UI.toast('发现了一座掠夺者前哨站'); }
    } else if (kind === 'mansion') {
      info = world.buildMansionNear(sx, sz, sy);
      if (info) {
        var vm = mobs.spawn('vindicator', info.x - 2, sy + 1, info.z - 2); if (vm) vm.raid = false;
        var em = mobs.spawn('evoker', info.x + 2, sy + 1, info.z - 1); if (em) em.raid = false;
        VC.UI.toast('发现了一座林地府邸');
      }
    }
    if (info) saveDirty = true;
    return info;
  }

  function updateStructureDiscovery(dt) {
    if (currentDimension !== 'overworld' || raid) return;
    structureDiscoverCd -= dt;
    if (structureDiscoverCd > 0) return;
    structureDiscoverCd = 150 + Math.random() * 90;
    var r = Math.random();
    var kind = r < 0.4 ? 'igloo' : (r < 0.78 ? 'outpost' : 'mansion');
    discoverStructure(kind);
  }

  function nearestVillageSpawn() {
    if (!world || !world.villageSpawns) return null;
    var best = null, bestD = 14 * 14;
    for (var i = 0; i < world.villageSpawns.length; i++) {
      var v = world.villageSpawns[i];
      var dx = v.x - player.pos.x, dz = v.z - player.pos.z;
      var d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = v; }
    }
    return best;
  }

  function spawnCaptainAt(x, z) {
    if (!mobs) return null;
    var m = mobs.spawn('pillager', x, player.pos.y + 1, z);
    if (m) m.captain = true;
    return m;
  }

  function updateOmenAndOutposts(dt) {
    if (player.badOmenTimer > 0) {
      var vs = nearestVillageSpawn();
      if (vs && !raid) {
        player.badOmenTimer = 0;
        startRaid();
        VC.UI.toast('不祥之兆生效，袭击开始了!');
      }
    }
    if (currentDimension !== 'overworld' || raid) return;
    outpostSpawnCd -= dt;
    if (outpostSpawnCd > 0) return;
    outpostSpawnCd = 150;
    if (!world || !world.buildPillagerOutpostNear) return;
    var info = world.buildPillagerOutpostNear(player.pos.x + 20, player.pos.z + 10, player.pos.y);
    if (info) {
      spawnCaptainAt(info.x, info.z + 1);
      spawnCaptainAt(info.x + 2, info.z - 2);
      VC.UI.toast('你发现了一座掠夺者前哨站!');
    }
  }

  // ---------------- 村庄袭击 ----------------
  function spawnRaidWave() {
    if (!mobs || !player) return;
    var px = player.pos.x, pz = player.pos.z, py = player.pos.y;
    var spawnOne = function (kind, dx, dz) {
      var m = mobs.spawn(kind, px + dx, py + 1, pz + dz);
      if (m) m.raid = true;
      return m;
    };
    spawnOne('pillager', -4, -5);
    spawnOne('pillager', 4, -5);
    if (raid.wave >= 2) spawnOne('zombie', -5, -6);
    if (raid.wave >= 3) spawnOne('pillager', 5, -6);
  }

  function startRaid() {
    if (raid || !mobs) return false;
    raid = { active: true, wave: 1, maxWave: 3, pending: 0 };
    spawnRaidWave();
    VC.UI.toast('袭击开始! 第 1/' + raid.maxWave + ' 波');
    saveDirty = true;
    return true;
  }

  function raidAlive() {
    if (!mobs) return 0;
    var n = 0;
    for (var i = 0; i < mobs.mobs.length; i++) {
      var m = mobs.mobs[i];
      if (!m.dead && m.raid) n++;
    }
    return n;
  }

  function finishRaid() {
    var reward = 8;
    var left = inventory.add(VC.Items.ID.EMERALD, reward);
    if (left > 0) dropStacks([{ id: VC.Items.ID.EMERALD, count: left }]);
    player.addXp(60);
    refreshXp();
    VC.UI.toast('袭击已击退! 获得 ' + reward + ' 个绿宝石');
    raid = null;
    saveDirty = true;
  }

  function updateRaid(dt) {
    if (!raid) return;
    if (raidAlive() > 0) { raid.pending = 0; return; }
    raid.pending += dt;
    if (raid.pending < 3) return;
    raid.pending = 0;
    if (raid.wave >= raid.maxWave) { finishRaid(); return; }
    raid.wave++;
    spawnRaidWave();
    VC.UI.toast('袭击第 ' + raid.wave + '/' + raid.maxWave + ' 波');
  }

  // ---------------- 凋灵 Boss ----------------
  function trySummonWither(hit) {
    if (!hit || hit.id !== B.ID.SOUL_SAND) return false;
    if (inventory.countOf(VC.Items.ID.WITHER_SKULL) < 3) { VC.UI.toast('需要 3 个凋灵骷髅头'); return false; }
    inventory.remove(VC.Items.ID.WITHER_SKULL, 3);
    refreshHotbar();
    world.setBlock(hit.x, hit.y, hit.z, 0);
    wither = { x: hit.x + 0.5, y: hit.y + 3, z: hit.z + 0.5, health: 300, maxHealth: 300, dead: false, fireCd: 2, hitCd: 0 };
    VC.UI.toast('凋灵已被召唤!');
    if (entities) entities.spawnParticles(wither.x, wither.y, wither.z, 100, 20, { color: [0.35, 0.1, 0.4], size: 0.2 });
    saveDirty = true;
    return true;
  }

  function updateWither(dt) {
    if (!wither || wither.dead) return;
    witherAngle += dt * 0.4;
    wither.x = player.pos.x + Math.cos(witherAngle) * 9;
    wither.z = player.pos.z + Math.sin(witherAngle) * 9;
    wither.y += ((player.pos.y + 8) - wither.y) * Math.min(1, dt * 1.5);
    if (wither.hitCd > 0) wither.hitCd -= dt;
    wither.fireCd -= dt;
    if (wither.fireCd <= 0) {
      wither.fireCd = 2.6;
      witherSkulls.push({ x: wither.x, y: wither.y, z: wither.z, vx: 0, vy: 0, vz: 0, life: 5 });
    }
    var wdx = player.pos.x - wither.x, wdz = player.pos.z - wither.z;
    if (wither.hitCd <= 0 && wdx * wdx + wdz * wdz < 16) {
      if (player.damage(8, 'wither')) wither.hitCd = 1.5;
    }
  }

  function damageWither(amount) {
    if (!wither || wither.dead) return false;
    wither.health = Math.max(0, wither.health - (amount || 0));
    if (entities) entities.spawnParticles(wither.x, wither.y, wither.z, 25, 10, { color: [0.4, 0.2, 0.5], size: 0.14 });
    if (wither.health <= 0) {
      wither.dead = true;
      for (var i = 0; i < 12; i++) spawnXpOrb(wither.x + (Math.random() - 0.5) * 3, wither.y, wither.z + (Math.random() - 0.5) * 3, 8);
      var left = inventory.add(VC.Items.ID.NETHER_STAR, 1);
      if (left > 0) dropStacks([{ id: VC.Items.ID.NETHER_STAR, count: left }]);
      VC.UI.toast('凋灵被击败了! 获得下界之星');
      saveDirty = true;
    }
    return true;
  }

  function updateWitherSkulls(dt) {
    if (!witherSkulls.length) return;
    var alive = [];
    for (var i = 0; i < witherSkulls.length; i++) {
      var b = witherSkulls[i];
      var dx = player.pos.x - b.x, dy = (player.pos.y + 0.9) - b.y, dz = player.pos.z - b.z;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      b.vx += (dx / len) * 7 * dt; b.vy += (dy / len) * 7 * dt; b.vz += (dz / len) * 7 * dt;
      var sp = Math.hypot(b.vx, b.vy, b.vz), max = 6;
      if (sp > max) { b.vx = b.vx / sp * max; b.vy = b.vy / sp * max; b.vz = b.vz / sp * max; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.life -= dt;
      if (len < 1.1) {
        if (player.damage(5, 'witherSkull')) { player.vel.x += b.vx * 0.15; player.vel.z += b.vz * 0.15; }
        if (entities) entities.spawnParticles(b.x, b.y, b.z, 20, 8, { color: [0.3, 0.1, 0.3], size: 0.1 });
        continue;
      }
      if (b.life > 0) alive.push(b);
    }
    witherSkulls = alive;
  }

  function ensureEndWorld() {
    if (endWorld) return endWorld;
    endWorld = new VC.World((world.seed ^ 0x2f6e2b1) >>> 0, 'end');
    if (pendingEndEdits) { endWorld.importEdits(pendingEndEdits); pendingEndEdits = null; }
    return endWorld;
  }

  function buildEndRoom() {
    for (var cx = -1; cx <= 1; cx++) for (var cz = -1; cz <= 1; cz++) endWorld.ensureChunk(cx, cz);
    var gy = 60;
    for (var dx = -5; dx <= 5; dx++) {
      for (var dz = -5; dz <= 5; dz++) {
        endWorld.setBlock(dx, gy - 1, dz, B.ID.END_STONE);
        for (var k = 0; k < 5; k++) endWorld.setBlock(dx, gy + k, dz, 0);
      }
    }
    for (var w = 0; w < 2; w++) for (var h = 0; h < 3; h++) endWorld.setBlock(w, gy + h, 0, B.ID.END_PORTAL);
    endWorld.setBlock(-3, gy + 2, -3, B.ID.GLOWSTONE);
    endWorld.setBlock(4, gy + 2, 4, B.ID.GLOWSTONE);
    return { x: 3.5, y: gy + 0.1, z: 1.5 };
  }

  function enterEnd() {
    if (currentDimension !== 'overworld') return;
    overworldWorld = world;
    overworldReturn = { x: player.pos.x, y: player.pos.y, z: player.pos.z };
    ensureEndWorld();
    world = endWorld;
    currentDimension = 'end';
    var arrival = buildEndRoom();
    if (!dragon) spawnDragon();
    endCityPos = buildEndCity();
    player.world = world;
    player.pos.x = arrival.x; player.pos.y = arrival.y; player.pos.z = arrival.z;
    player.vel.x = player.vel.y = player.vel.z = 0;
    mobs = new VC.MobManager(world);
    entities = new VC.EntityManager(world);
    crops.clear();
    portalCooldown = 2.5;
    portalTimer = 0;
    player.fixSpawn();
    saveDirty = true;
    VC.UI.toast('已进入末地');
  }

  function exitEnd() {
    if (currentDimension !== 'end') return;
    world = overworldWorld || world;
    currentDimension = 'overworld';
    player.world = world;
    player.pos.x = (overworldReturn ? overworldReturn.x : player.pos.x) + 1.5;
    player.pos.y = overworldReturn ? overworldReturn.y : player.pos.y;
    player.pos.z = overworldReturn ? overworldReturn.z : player.pos.z;
    player.vel.x = player.vel.y = player.vel.z = 0;
    mobs = new VC.MobManager(world);
    entities = new VC.EntityManager(world);
    crops.clear();
    portalCooldown = 2.5;
    portalTimer = 0;
    player.fixSpawn();
    saveDirty = true;
    VC.UI.toast('已回到主世界');
  }

  function igniteEndPortal(hit) {
    if (!hit || world.getBlock(hit.x, hit.y, hit.z) !== B.ID.OBSIDIAN) {
      VC.UI.toast('需要用末影之眼右键黑曜石');
      return false;
    }
    var widthAxis = Math.abs(Math.sin(player.yaw)) < Math.abs(Math.cos(player.yaw)) ? 'x' : 'z';
    var bx = hit.x, by = hit.y + 1, bz = hit.z;
    for (var w = 0; w < 2; w++) for (var h = 0; h < 3; h++) {
      world.setBlock(bx + (widthAxis === 'x' ? w : 0), by + h, bz + (widthAxis === 'z' ? w : 0), B.ID.END_PORTAL);
    }
    if (gameMode === 'survival') consumeHeld(1);
    refreshHotbar();
    saveDirty = true;
    VC.UI.toast('末地传送门已激活');
    return true;
  }
  function switchDimension(target) {
    if (target === currentDimension) return;
    if (target === 'nether') {
      overworldWorld = world;
      overworldReturn = { x: player.pos.x, y: player.pos.y, z: player.pos.z };
      ensureNetherWorld();
      world = netherWorld;
      currentDimension = 'nether';
      var tx = Math.floor(player.pos.x / 8);
      var tz = Math.floor(player.pos.z / 8);
      for (var cdx = -1; cdx <= 1; cdx++) for (var cdz = -1; cdz <= 1; cdz++) world.ensureChunk(Math.floor(tx / 16) + cdx, Math.floor(tz / 16) + cdz);
      var arrival = buildNetherRoom(tx, tz);
      netherFortressPos = buildNetherFortress(tx, tz);
      player.world = world;
      player.pos.x = arrival.x; player.pos.y = arrival.y; player.pos.z = arrival.z;
      player.vel.x = player.vel.y = player.vel.z = 0;
      mobs = new VC.MobManager(world);
      entities = new VC.EntityManager(world);
      crops.clear();
      VC.UI.toast('已进入下界');
    } else {
      world = overworldWorld || world;
      currentDimension = 'overworld';
      player.world = world;
      player.pos.x = (overworldReturn ? overworldReturn.x : player.pos.x) + 1.5;
      player.pos.y = overworldReturn ? overworldReturn.y : player.pos.y;
      player.pos.z = overworldReturn ? overworldReturn.z : player.pos.z;
      player.vel.x = player.vel.y = player.vel.z = 0;
      mobs = new VC.MobManager(world);
      entities = new VC.EntityManager(world);
      crops.clear();
      VC.UI.toast('已回到主世界');
    }
    portalCooldown = 2.5;
    portalTimer = 0;
    player.fixSpawn();
    saveDirty = true;
  }

  function updatePortal(dt) {
    if (portalCooldown > 0) { portalCooldown = Math.max(0, portalCooldown - dt); return; }
    if (state !== 'playing' || !world || !player) return;
    var fx = Math.floor(player.pos.x), fy = Math.floor(player.pos.y + 0.1), fz = Math.floor(player.pos.z);
    var hy = Math.floor(player.pos.y + 1.4);
    var feetBlock = world.getBlock(fx, fy, fz);
    var headBlock = world.getBlock(fx, hy, fz);
    if (feetBlock === B.ID.END_PORTAL || headBlock === B.ID.END_PORTAL) {
      portalTimer += dt;
      if (portalTimer >= 1.0) {
        portalTimer = 0;
        if (currentDimension === 'end') exitEnd(); else enterEnd();
      }
      return;
    }
    var inPortal = feetBlock === B.ID.PORTAL || headBlock === B.ID.PORTAL;
    if (!inPortal) { portalTimer = 0; return; }
    portalTimer += dt;
    if (portalTimer >= 1.0) {
      portalTimer = 0;
      switchDimension(currentDimension === 'nether' ? 'overworld' : 'nether');
    }
  }

  // ---------------- 烈焰人火球 ----------------
  function spawnFireball(x, y, z, dx, dy, dz) {
    fireballs.push({ x: x, y: y, z: z, vx: dx * 14, vy: dy * 14, vz: dz * 14, life: 6 });
  }

  function updateFireballs(dt) {
    if (!fireballs.length) return;
    var alive = [];
    for (var i = 0; i < fireballs.length; i++) {
      var f = fireballs[i];
      var px = f.x, py = f.y, pz = f.z;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.vy -= 1.5 * dt;
      f.life -= dt;
      var dx = f.x - px, dy = f.y - py, dz = f.z - pz;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var hitBlock = false;
      if (len > 0.0001) {
        var hit = VC.raycast(world, [px, py, pz], [dx / len, dy / len, dz / len], len + 0.15);
        if (hit) hitBlock = true;
      }
      var pDist2 = pointSegDist2(player.pos.x, player.pos.y + 0.9, player.pos.z, px, py, pz, f.x, f.y, f.z);
      if (!hitBlock && pDist2 < 0.9 * 0.9) {
        if (player.damage(5, 'blaze')) {
          player.vel.x += f.vx * 0.12;
          player.vel.z += f.vz * 0.12;
        }
        if (entities) entities.spawnParticles(f.x, f.y, f.z, 30, 10, { color: [1.0, 0.55, 0.15], size: 0.12 });
        continue;
      }
      if (hitBlock) {
        if (entities) entities.spawnParticles(f.x, f.y, f.z, 25, 8, { color: [1.0, 0.6, 0.2], size: 0.1 });
        continue;
      }
      if (f.life > 0) alive.push(f);
    }
    fireballs = alive;
  }

  // ---------------- 弩 ----------------
  function shootCrossbow() {
    if (crossbowCd > 0) return false;
    if (inventory.countOf(VC.Items.ID.ARROW) <= 0) { VC.UI.toast('没有箭了'); return false; }
    inventory.remove(VC.Items.ID.ARROW, 1);
    refreshHotbar();
    var eye = player.getEye();
    var look = player.getLook();
    spawnArrow(eye.x, eye.y - 0.1, eye.z, look.x, look.y, look.z, 34, 9);
    crossbowCd = 1.2;
    audio.bow();
    saveDirty = true;
    return true;
  }
  // ---------------- 唤魔者尖牙 ----------------
  function updateEvokerFangs(dt) {
    if (!evokerFangs.length) return;
    var alive = [];
    for (var i = 0; i < evokerFangs.length; i++) {
      var f = evokerFangs[i];
      f.t -= dt;
      if (f.t <= 0 && !f.done) {
        f.done = true;
        if (entities) entities.spawnParticles(f.x, f.y + 0.3, f.z, 0, 40, { color: [0.85, 0.75, 0.5], size: 0.16 });
        var fd = Math.hypot(player.pos.x - f.x, player.pos.z - f.z);
        if (fd < 1.4 && player.damage(6, 'evoker')) player.vel.y = Math.max(player.vel.y, 3.2);
      }
      f.life -= dt;
      if (f.life > 0) alive.push(f);
    }
    evokerFangs = alive;
  }

  // ---------------- 烟花火箭 ----------------
  function fireworkColor(seed) {
    var palette = [[1.0, 0.35, 0.35], [1.0, 0.85, 0.3], [0.4, 0.95, 0.5], [0.4, 0.75, 1.0], [0.85, 0.45, 1.0], [1.0, 1.0, 1.0]];
    return palette[Math.abs(seed | 0) % palette.length];
  }

  function launchFirework() {
    if (inventory.countOf(VC.Items.ID.FIREWORK_ROCKET) <= 0) { VC.UI.toast('没有烟花火箭'); return false; }
    inventory.remove(VC.Items.ID.FIREWORK_ROCKET, 1);
    refreshHotbar();
    var eye = player.getEye();
    var look = player.getLook();
    fireworks.push({
      x: eye.x, y: eye.y - 0.1, z: eye.z,
      vx: look.x * 7, vy: look.y * 7 + 7, vz: look.z * 7,
      life: 1.1, hue: Math.floor(Math.random() * 6)
    });
    if (player.gliding) {
      player.vel.x += look.x * 12; player.vel.y += look.y * 12 + 3; player.vel.z += look.z * 12;
    }
    if (audio.bow) audio.bow();
    saveDirty = true;
    return true;
  }

  function explodeFirework(f) {
    var col = fireworkColor(f.hue);
    if (entities) {
      var offs = [[0, 0, 0], [0.9, 0.2, 0], [-0.9, 0.2, 0], [0, 0.2, 0.9], [0, 0.2, -0.9]];
      for (var i = 0; i < offs.length; i++) {
        entities.spawnParticles(f.x + offs[i][0], f.y + offs[i][1], f.z + offs[i][2], 0, 30, { color: col, size: 0.22 });
      }
      entities.spawnParticles(f.x, f.y, f.z, 0, 40, { color: [1.0, 1.0, 0.9], size: 0.16 });
    }
    fireworkFx.push({ x: f.x, y: f.y, z: f.z, color: col, life: 1.4, max: 1.4 });
    fireworkBursts++;
  }

  function updateFireworks(dt) {
    if (fireworkFx.length) {
      var fxAlive = [];
      for (var fxi = 0; fxi < fireworkFx.length; fxi++) {
        fireworkFx[fxi].life -= dt;
        if (fireworkFx[fxi].life > 0) fxAlive.push(fireworkFx[fxi]);
      }
      fireworkFx = fxAlive;
    }
    if (!fireworks.length) return;
    var alive = [];
    for (var i = 0; i < fireworks.length; i++) {
      var f = fireworks[i];
      f.vy -= 3 * dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.life -= dt;
      if (f.life <= 0) { explodeFirework(f); continue; }
      alive.push(f);
    }
    fireworks = alive;
  }

  // ---------------- 三叉戟 ----------------
  function throwTrident() {
    if (inventory.countOf(VC.Items.ID.TRIDENT) <= 0) return false;
    if (gameMode === 'survival') consumeHeld(1);
    var eye = player.getEye();
    var look = player.getLook();
    if (mobs) {
      var hsMob = null, hsBest = 12;
      for (var hsi = 0; hsi < mobs.mobs.length; hsi++) {
        var hm = mobs.mobs[hsi];
        if (hm.dead) continue;
        var hvx = hm.pos.x - eye.x, hvy = (hm.pos.y + hm.height * 0.5) - eye.y, hvz = hm.pos.z - eye.z;
        var ht = hvx * look.x + hvy * look.y + hvz * look.z;
        if (ht < 0 || ht > hsBest) continue;
        var hpx = hvx - look.x * ht, hpy = hvy - look.y * ht, hpz = hvz - look.z * ht;
        if (hpx * hpx + hpy * hpy + hpz * hpz < 2.0 * 2.0) { hsBest = ht; hsMob = hm; }
      }
      if (hsMob) {
        mobs.damageMob(hsMob, 8, eye.x, eye.z, { entities: entities });
        if (entities) { entities.spawnParticles(hsMob.pos.x, hsMob.pos.y + 0.8, hsMob.pos.z, 25, 8, { color: [0.6, 0.85, 0.95], size: 0.1 }); entities.spawnItem(hsMob.pos.x, hsMob.pos.y + 0.5, hsMob.pos.z, VC.Items.ID.TRIDENT, 1); }
        refreshHotbar();
        return true;
      }
    }
    thrownTridents.push({ x: eye.x, y: eye.y - 0.1, z: eye.z, vx: look.x * 24, vy: look.y * 24 + 1, vz: look.z * 24, life: 6 });
    refreshHotbar();
    audio.bow();
    saveDirty = true;
    return true;
  }

  function updateTridents(dt) {
    if (!thrownTridents.length) return;
    var alive = [];
    for (var i = 0; i < thrownTridents.length; i++) {
      var t = thrownTridents[i];
      var px = t.x, py = t.y, pz = t.z;
      t.vy -= 9 * dt;
      t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt;
      t.life -= dt;
      var dx = t.x - px, dy = t.y - py, dz = t.z - pz;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var hit = len > 0.0001 ? VC.raycast(world, [px, py, pz], [dx / len, dy / len, dz / len], len + 0.1) : null;
      var hitMob = null;
      if (!hit && mobs) {
        for (var mi = 0; mi < mobs.mobs.length; mi++) {
          var m = mobs.mobs[mi];
          if (m.dead) continue;
          if (pointSegDist2(m.pos.x, m.pos.y + m.height * 0.5, m.pos.z, px, py, pz, t.x, t.y, t.z) < 1.4 * 1.4) { hitMob = m; break; }
        }
      }
      if (hitMob) {
        mobs.damageMob(hitMob, 8, t.x, t.z, { entities: entities });
        if (entities) {
          entities.spawnParticles(t.x, t.y, t.z, 25, 8, { color: [0.6, 0.85, 0.95], size: 0.1 });
          entities.spawnItem(t.x, t.y, t.z, VC.Items.ID.TRIDENT, 1);
        }
        continue;
      }
      if (hit) {
        if (entities) entities.spawnItem(hit.x + 0.5, hit.y + 1.0, hit.z + 0.5, VC.Items.ID.TRIDENT, 1);
        continue;
      }
      if (t.life > 0 && t.y > -10) alive.push(t);
      else if (entities) entities.spawnItem(t.x, t.y, t.z, VC.Items.ID.TRIDENT, 1);
    }
    thrownTridents = alive;
  }

  // ---------------- 末影珍珠 ----------------
  function throwEnderPearl() {
    if (inventory.countOf(VC.Items.ID.ENDER_PEARL) <= 0) return false;
    inventory.remove(VC.Items.ID.ENDER_PEARL, 1);
    refreshHotbar();
    var eye = player.getEye();
    var look = player.getLook();
    thrownPearls.push({ x: eye.x, y: eye.y - 0.1, z: eye.z, vx: look.x * 18, vy: look.y * 18 + 1.5, vz: look.z * 18, life: 8 });
    if (audio.hit) audio.hit();
    saveDirty = true;
    return true;
  }

  function updateEnderPearls(dt) {
    if (!thrownPearls.length) return;
    var alive = [];
    for (var i = 0; i < thrownPearls.length; i++) {
      var e = thrownPearls[i];
      var px = e.x, py = e.y, pz = e.z;
      e.vy -= 6 * dt;
      e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      e.life -= dt;
      var dx = e.x - px, dy = e.y - py, dz = e.z - pz;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var hit = len > 0.0001 ? VC.raycast(world, [px, py, pz], [dx / len, dy / len, dz / len], len + 0.1) : null;
      if (hit) {
        player.pos.x = hit.x + 0.5; player.pos.y = hit.y + 1.01; player.pos.z = hit.z + 0.5;
        player.vel.x = player.vel.y = player.vel.z = 0;
        player.fallStartY = player.pos.y;
        player.damage(2, 'enderPearl');
        if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 0.8, player.pos.z, 50, 12, { color: [0.7, 0.35, 1.0], size: 0.12 });
        continue;
      }
      if (e.life > 0 && e.y > -10) alive.push(e);
    }
    thrownPearls = alive;
  }

  // ---------------- 经验球 ----------------
  function mendStackDur(st, budget) {
    if (!st || !VC.Enchant || !VC.Enchant.mending(st)) return 0;
    var max = VC.Items.maxDurability(st.id);
    if (!max || st.dur == null || st.dur >= max) return 0;
    var rep = Math.min(max - st.dur, budget);
    if (rep <= 0) return 0;
    st.dur += rep;
    return rep;
  }

  function mendGear(xp) {
    var budget = Math.max(1, Math.floor(xp || 0));
    var repaired = 0;
    var held = heldStack();
    repaired += mendStackDur(held, budget);
    if (repaired > 0) budget -= repaired;
    for (var ai = 0; ai < armor.length && budget > 0; ai++) {
      var rep = mendStackDur(armor[ai], budget);
      repaired += rep;
      budget -= rep;
    }
    if (repaired > 0) {
      refreshHotbar();
      saveDirty = true;
    }
    return repaired;
  }

  function spawnXpOrb(x, y, z, amount) {
    xpOrbs.push({
      x: x, y: y, z: z,
      vx: (Math.random() - 0.5) * 1.6,
      vy: 2.4 + Math.random() * 1.2,
      vz: (Math.random() - 0.5) * 1.6,
      amount: amount || 1,
      age: 0
    });
  }

  function updateXpOrbs(dt) {
    if (!xpOrbs.length) return;
    var alive = [];
    for (var i = 0; i < xpOrbs.length; i++) {
      var o = xpOrbs[i];
      o.age += dt;
      var pdx = player.pos.x - o.x, pdy = (player.pos.y + 0.8) - o.y, pdz = player.pos.z - o.z;
      var pd = Math.sqrt(pdx * pdx + pdy * pdy + pdz * pdz);
      if (o.age > 0.45 && pd < 12) {
        var inv = 1 / (pd || 1);
        var speed = 9;
        o.x += pdx * inv * speed * dt;
        o.y += pdy * inv * speed * dt;
        o.z += pdz * inv * speed * dt;
      } else {
        o.vy -= 16 * dt;
        var nx = o.x + o.vx * dt, ny = o.y + o.vy * dt, nz = o.z + o.vz * dt;
        if (world.getBlock(Math.floor(nx), Math.floor(ny - 0.1), Math.floor(nz))) {
          ny = Math.floor(ny - 0.1) + 1.1;
          o.vy = 0;
          o.vx *= 0.6; o.vz *= 0.6;
        }
        o.x = nx; o.y = ny; o.z = nz;
      }
      if (pd < 1.0) {
        player.addXp(o.amount);
        refreshXp();
        mendGear(o.amount);
        if (entities) entities.spawnParticles(o.x, o.y, o.z, 20, 5, { color: [0.45, 1.0, 0.3], size: 0.08 });
        continue;
      }
      if (o.age < 30) alive.push(o);
    }
    xpOrbs = alive;
  }
  // ---------------- 铁桶 ----------------
  function fillBucket(kind) {
    var st = heldStack();
    if (!st || st.id !== VC.Items.ID.BUCKET) return false;
    var target = kind === 'lava' ? VC.Items.ID.LAVA_BUCKET : VC.Items.ID.WATER_BUCKET;
    inventory.set(selected, { id: target, count: 1 });
    refreshHotbar();
    VC.UI.toast(kind === 'lava' ? '装满了岩浆桶' : '装满了水桶');
    audio.eat && audio.eat();
    saveDirty = true;
    return true;
  }

  function emptyBucketAt(hit) {
    var st = heldStack();
    if (!st) return false;
    var liquid = st.id === VC.Items.ID.WATER_BUCKET ? B.ID.WATER : (st.id === VC.Items.ID.LAVA_BUCKET ? B.ID.LAVA : 0);
    if (!liquid) return false;
    var bx = hit.x + hit.nx, by = hit.y + hit.ny, bz = hit.z + hit.nz;
    if (by < 0 || by >= VC.CH) return false;
    if (!B.isReplaceable(world.getBlock(bx, by, bz))) return false;
    if (!world.setBlock(bx, by, bz, liquid)) return false;
    inventory.set(selected, { id: VC.Items.ID.BUCKET, count: 1 });
    refreshHotbar();
    audio.placeBlock();
    saveDirty = true;
    return true;
  }
  // ---------------- 药水 ----------------
  function usePotion(st) {
    if (!st) return false;
    var pdef = VC.Items.get(st.id);
    var potion = (pdef && pdef.potion) || st.potion;
    if (!potion) return false;
    if (potion === 'fire') {
      player.fireResistTimer = 60;
      VC.UI.toast('获得抗火效果 60 秒');
      if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 1.0, player.pos.z, 40, 8, { color: [1.0, 0.5, 0.15], size: 0.1 });
    } else if (potion === 'speed') {
      player.speedTimer = 45;
      VC.UI.toast('获得迅捷效果 45 秒');
      if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 1.0, player.pos.z, 40, 8, { color: [0.4, 0.95, 1.0], size: 0.1 });
    } else if (potion === 'strength') {
      player.strengthTimer = 45;
      VC.UI.toast('获得力量效果 45 秒');
      if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 1.0, player.pos.z, 40, 8, { color: [1.0, 0.35, 0.35], size: 0.1 });
    } else if (potion === 'poison') {
      player.poisonTimer = 20;
      player.poisonTick = 0;
      VC.UI.toast('中毒 20 秒');
      if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 1.0, player.pos.z, 40, 8, { color: [0.5, 0.8, 0.2], size: 0.1 });
    } else if (potion === 'regen') {
      player.potionRegenTimer = 12;
      player.potionRegenTick = 0;
      VC.UI.toast('再生 12 秒');
      if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 1.0, player.pos.z, 40, 8, { color: [0.4, 0.95, 0.55], size: 0.1 });
    } else if (potion === 'slowness') {
      player.slownessTimer = 30;
      VC.UI.toast('迟缓 30 秒');
      if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 1.0, player.pos.z, 40, 8, { color: [0.4, 0.4, 0.75], size: 0.1 });
    } else if (potion === 'heal') {
      player.health = Math.min(player.maxHealth, player.health + 6);
      VC.UI.toast('恢复 6 点生命');
      if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 1.0, player.pos.z, 40, 8, { color: [1.0, 0.35, 0.55], size: 0.1 });
    }
    consumeHeld(1);
    refreshHotbar();
    audio.eat && audio.eat();
    saveDirty = true;
    return true;
  }

  function fillBottle() {
    var st = heldStack();
    if (!st || st.id !== VC.Items.ID.GLASS_BOTTLE) return false;
    consumeHeld(1);
    var left = inventory.add(VC.Items.ID.WATER_BOTTLE, 1);
    if (left > 0) dropStacks([{ id: VC.Items.ID.WATER_BOTTLE, count: left }]);
    refreshHotbar();
    VC.UI.toast('装满了水瓶');
    saveDirty = true;
    return true;
  }
  // ---------------- 红石 ----------------
  function updateRedstone(dt) {
    if (!world || !VC.Redstone) return;
    // 按钮弹起计时
    buttonTimers.forEach(function (t, key) {
      t -= dt;
      if (t <= 0) {
        var p = VC.Redstone.parse(key);
        if (world.getBlock(p.x, p.y, p.z) === B.ID.BUTTON_ON) {
          world.setBlock(p.x, p.y, p.z, B.ID.BUTTON);
        }
        buttonTimers.delete(key);
      } else {
        buttonTimers.set(key, t);
      }
    });
    redstoneTimer += dt;
    if (redstoneTimer < 0.25) return;
    redstoneTimer = 0;
    var wires = new Set();
    var sources = new Set();
    var repeaters = [];
    world.redstoneBlocks.forEach(function (key) {
      var p = VC.Redstone.parse(key);
      var id = world.getBlock(p.x, p.y, p.z);
      var def = B.get(id);
      if (!def || !def.redstone) {
        world.redstoneBlocks.delete(key);
        return;
      }
      if (def.wire) wires.add(key);
      else if (def.repeater) {
        var rInfo = B.repeaterInfo(id);
        var rDir = B.repeaterDir(rInfo.orient);
        repeaters.push({
          key: key,
          inputKey: (p.x - rDir.x) + ',' + p.y + ',' + (p.z - rDir.z),
          outputKey: (p.x + rDir.x) + ',' + p.y + ',' + (p.z + rDir.z),
          orient: rInfo.orient
        });
      } else if (id === B.ID.LEVER_ON || id === B.ID.BUTTON_ON ||
        id === B.ID.REDSTONE_TORCH || id === B.ID.REDSTONE_BLOCK) sources.add(key);
    });
    var relayRes = VC.Redstone.propagateRelays(sources, wires, repeaters, 15);
    var powered = relayRes.powered;
    for (var ri = 0; ri < repeaters.length; ri++) {
      var rp = repeaters[ri];
      var rpPos = VC.Redstone.parse(rp.key);
      var wantR = B.repeaterIds(rp.orient, relayRes.active.has(rp.key));
      if (world.getBlock(rpPos.x, rpPos.y, rpPos.z) !== wantR) {
        world.setBlock(rpPos.x, rpPos.y, rpPos.z, wantR);
      }
    }
    // 红石灯: 相邻有电则亮
    var dirs6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    world.redstoneBlocks.forEach(function (key) {
      var lp = VC.Redstone.parse(key);
      var lid = world.getBlock(lp.x, lp.y, lp.z);
      var ldef = B.get(lid);
      if (!ldef || !ldef.lamp) return;
      var lit = false;
      for (var li = 0; li < dirs6.length; li++) {
        var lk = (lp.x + dirs6[li][0]) + ',' + (lp.y + dirs6[li][1]) + ',' + (lp.z + dirs6[li][2]);
        if (powered.has(lk)) { lit = true; break; }
      }
      var wantLamp = lit ? B.ID.LAMP_ON : B.ID.LAMP;
      if (lid !== wantLamp) world.setBlock(lp.x, lp.y, lp.z, wantLamp);
    });
    // 更新红石线明暗
    wires.forEach(function (key) {
      var p = VC.Redstone.parse(key);
      var want = powered.has(key) ? B.ID.WIRE_ON : B.ID.WIRE;
      if (world.getBlock(p.x, p.y, p.z) !== want) {
        world.setBlock(p.x, p.y, p.z, want);
      }
    });
    // 动力铁轨: 相邻有电则亮起
    world.redstoneBlocks.forEach(function (key) {
      var prp = VC.Redstone.parse(key);
      var prid = world.getBlock(prp.x, prp.y, prp.z);
      var prdef = B.get(prid);
      if (!prdef || !prdef.poweredRail) return;
      var alongX = (prid === B.ID.POWERED_RAIL_X || prid === B.ID.POWERED_RAIL_X_ON);
      var prLit = false;
      for (var pi = 0; pi < dirs6.length; pi++) {
        var pk = (prp.x + dirs6[pi][0]) + ',' + (prp.y + dirs6[pi][1]) + ',' + (prp.z + dirs6[pi][2]);
        if (powered.has(pk)) { prLit = true; break; }
      }
      var wantPr = alongX
        ? (prLit ? B.ID.POWERED_RAIL_X_ON : B.ID.POWERED_RAIL_X)
        : (prLit ? B.ID.POWERED_RAIL_Z_ON : B.ID.POWERED_RAIL_Z);
      if (prid !== wantPr) world.setBlock(prp.x, prp.y, prp.z, wantPr);
    });    // 供电格旁边的门
    var dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    var nowDoors = new Map();
    powered.forEach(function (key) {
      var p = VC.Redstone.parse(key);
      for (var i = 0; i < dirs.length; i++) {
        var x = p.x + dirs[i][0], y = p.y + dirs[i][1], z = p.z + dirs[i][2];
        var info = B.doorInfo(world.getBlock(x, y, z));
        if (!info) continue;
        var by = info.upper ? y - 1 : y;
        var dk = x + ',' + by + ',' + z;
        if (nowDoors.has(dk)) continue;
        nowDoors.set(dk, { x: x, by: by, z: z });
        if (!info.open) {
          var ids = B.doorVariantIds(info.orient, true);
          world.setBlock(x, by, z, ids[0]);
          world.setBlock(x, by + 1, z, ids[1]);
        }
      }
      // 红石点燃相邻 TNT
      for (var t = 0; t < dirs.length; t++) {
        var tx = p.x + dirs[t][0], ty = p.y + dirs[t][1], tz = p.z + dirs[t][2];
        if (world.getBlock(tx, ty, tz) === B.ID.TNT) igniteTNT(tx, ty, tz, 1.2);
      }
    });
    // 关闭不再通电的门
    redstoneDoors.forEach(function (rec, key) {
      if (nowDoors.has(key)) return;
      var info = B.doorInfo(world.getBlock(rec.x, rec.by, rec.z));
      if (info && info.open) {
        var ids = B.doorVariantIds(info.orient, false);
        world.setBlock(rec.x, rec.by, rec.z, ids[0]);
        world.setBlock(rec.x, rec.by + 1, rec.z, ids[1]);
      }
    });
    redstoneDoors = nowDoors;
  }

  // ---------------- 村民交易 ----------------
  function villagerSeed(mob) {
    // 只用生物 id 作为种子, 保证村民移动/冻结时报价不变
    return ((mob.id * 7919 + 0x5EED) >>> 0);
  }

  function openVillager(mob) {
    if (!VC.Trading || state !== 'playing' || !mob) return;
    if (mob.baby) { VC.UI.toast('小村民还不会交易'); return; }
    var prof = mob.profession || 'farmer';
    var level = mob.level || 1;
    var offers = VC.Trading.offersFor(villagerSeed(mob), prof, level);
    tradeContext = { mob: mob, offers: offers, profession: prof, level: level };
    state = 'villager';
    input.enabled = false;
    input.clear();
    lockWasActive = false;
    input.exitLock();
    VC.UI.openVillager({
      offers: offers,
      title: (VC.Trading.PROFESSION_NAMES[prof] || '村民') + ' · Lv.' + level,
      inventory: inventory,
      selected: selected,
      onTrade: function (i) { tradeOffer(i); }
    });
  }

  function tradeOffer(index) {
    if (!tradeContext) return;
    var offer = tradeContext.offers[index];
    if (!offer) return;
    var res = VC.Trading.applyTrade(inventory, offer);
    if (!res.ok) {
      VC.UI.toast('材料不足');
      VC.UI.refreshVillager();
      return;
    }
    if (res.leftover && res.leftover.length) dropStacks(res.leftover);
    var mob = tradeContext.mob;
    var prof = tradeContext.profession || mob.profession || 'farmer';
    mob.tradeCount = (mob.tradeCount || 0) + 1;
    var newLevel = VC.Trading.levelForTrades(mob.tradeCount);
    mob.level = newLevel;
    if (audio.trade) audio.trade(); else audio.craft();
    refreshHotbar();
    saveDirty = true;
    if (newLevel > tradeContext.level) {
      tradeContext.level = newLevel;
      tradeContext.offers = VC.Trading.offersFor(villagerSeed(mob), prof, newLevel);
      VC.UI.openVillager({
        offers: tradeContext.offers,
        title: (VC.Trading.PROFESSION_NAMES[prof] || '村民') + ' · Lv.' + newLevel,
        inventory: inventory,
        selected: selected,
        onTrade: function (i) { tradeOffer(i); }
      });
      VC.UI.toast('村民升级到 Lv.' + newLevel + '，出现新报价!');
    } else {
      VC.UI.refreshVillager();
      VC.UI.toast('交易完成: ' + offer.name);
    }
  }

  function closeVillager() {
    if (state !== 'villager') return;
    VC.UI.closeVillager();
    tradeContext = null;
    VC.UI.showHud(true);
    state = 'playing';
    input.enabled = true;
    input.clear();
    lastTime = performance.now();
    refreshHotbar();
    showHeldName(true);
    if (!autoMode) input.requestLock();
  }

  // ---------------- 铁砧 ----------------
  function tryAnvilUse() {
    var st = heldStack();
    if (!st) { VC.UI.toast('请手持要处理的物品'); return false; }
    var dupIdx = -1;
    for (var i = 0; i < inventory.slots.length; i++) {
      if (i === selected) continue;
      var other = inventory.slots[i];
      if (other && other.id === st.id) { dupIdx = i; break; }
    }
    if (dupIdx >= 0 && (st.ench || inventory.slots[dupIdx].ench) && VC.Anvil.combineQuote(st, inventory.slots[dupIdx])) {
      var other2 = inventory.slots[dupIdx];
      var qc = VC.Anvil.combineQuote(st, other2);
      if ((player.xpLevel || 0) < qc.levels) { VC.UI.toast('需要 ' + qc.levels + ' 级经验'); return false; }
      var rc = VC.Anvil.combine(st, other2);
      if (!rc.ok) return false;
      player.spendLevels(qc.levels);
      inventory.set(dupIdx, null);
      refreshXp();
      refreshHotbar();
      saveDirty = true;
      if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 1.0, player.pos.z, 45, 10, { color: [0.8, 0.65, 1.0], size: 0.1 });
      if (audio.hit) audio.hit();
      VC.UI.toast('铁砧合并成功! 消耗 ' + qc.levels + ' 级经验');
      return true;
    }
    return tryRepairHeld();
  }
  function tryRepairHeld() {
    var st = heldStack();
    if (!st || !VC.Anvil) { VC.UI.toast('请手持可修复的工具/盔甲'); return false; }
    var q = VC.Anvil.quote(st);
    if (!q) { VC.UI.toast('该物品无法在铁砧修复'); return false; }
    if (q.full) { VC.UI.toast('物品耐久已满'); return false; }
    var iron = inventory.countOf(VC.Items.ID.IRON_INGOT);
    if (iron < q.ingots) { VC.UI.toast('需要 ' + q.ingots + ' 个铁锭，当前 ' + iron); return false; }
    if ((player.xpLevel || 0) < q.levels) { VC.UI.toast('需要 ' + q.levels + ' 级经验，当前 Lv.' + player.xpLevel); return false; }
    var res = VC.Anvil.repair(st, iron, player.xpLevel);
    if (!res.ok) return false;
    inventory.remove(VC.Items.ID.IRON_INGOT, q.ingots);
    player.spendLevels(q.levels);
    refreshXp();
    refreshHotbar();
    saveDirty = true;
    if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 1.0, player.pos.z, 35, 10, { color: [0.8, 0.8, 0.85], size: 0.1 });
    if (audio.hit) audio.hit();
    VC.UI.toast('修复完成: ' + VC.Items.name(st.id) + ' (消耗 ' + q.ingots + ' 铁锭 / ' + q.levels + ' 级)');
    return true;
  }
  // ---------------- 附魔台 ----------------
  function enchantPowerAt(x, y, z) {
    var n = 0;
    for (var dx = -2; dx <= 2; dx++) {
      for (var dz = -2; dz <= 2; dz++) {
        for (var dy = -1; dy <= 2; dy++) {
          if (world.getBlock(x + dx, y + dy, z + dz) === B.ID.BOOKSHELF) n++;
        }
      }
    }
    return Math.min(15, n);
  }

  function openEnchantAt(x, y, z) {
    if (state !== 'playing') return;
    var st = heldStack();
    if (!st || !VC.Enchant || !VC.Enchant.optionsFor(1, st).length) {
      VC.UI.toast('请手持工具/武器/盔甲再附魔');
      return;
    }
    var seed = ((Date.now() ^ (st.id * 7919)) >>> 0);
    var power = enchantPowerAt(x, y, z);
    var options = VC.Enchant.optionsFor(seed, st, power);
    enchantContext = { stackIndex: selected, options: options, seed: seed, power: power };
    state = 'enchant';
    input.enabled = false;
    input.clear();
    lockWasActive = false;
    input.exitLock();
    VC.UI.openEnchant({ stack: st, options: options, level: player.xpLevel, power: power, onPick: enchantPick });
  }

  function enchantPick(index) {
    if (!enchantContext) return;
    var ctx = enchantContext;
    var st = inventory.slots[ctx.stackIndex];
    var o = ctx.options[index];
    if (!st || !o) return;
    if ((player.xpLevel || 0) < o.cost) { VC.UI.toast('经验等级不足'); return; }
    if (!player.spendLevels(o.cost)) { VC.UI.toast('经验等级不足'); return; }
    if (!VC.Enchant.apply(st, o)) {
      player.addXp(o.cost * 20);
      VC.UI.toast('该附魔等级没有提升');
      refreshXp();
      return;
    }
    refreshHotbar();
    refreshXp();
    saveDirty = true;
    if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 1.2, player.pos.z, 40, 12, { color: [0.72, 0.5, 1.0], size: 0.12 });
    ctx.seed = (ctx.seed + 1) >>> 0;
    ctx.options = VC.Enchant.optionsFor(ctx.seed, st, ctx.power);
    VC.UI.openEnchant({ stack: st, options: ctx.options, level: player.xpLevel, power: ctx.power, onPick: enchantPick });
    VC.UI.toast('附魔成功: ' + o.name);
  }

  function closeEnchant() {
    if (state !== 'enchant') return;
    VC.UI.closeEnchant();
    enchantContext = null;
    VC.UI.showHud(true);
    state = 'playing';
    input.enabled = true;
    input.clear();
    lastTime = performance.now();
    refreshHotbar();
    showHeldName(true);
    if (!autoMode) input.requestLock();
  }
  // 靠近村庄时按需生成村民
  function updateVillagers(dt) {
    if (!mobs || !world || !world.villageSpawns) return;
    villagerSpawnTimer += dt;
    if (villagerSpawnTimer < 2) return;
    villagerSpawnTimer = 0;
    if (mobs.count('villager') >= 8) return;
    var list = world.villageSpawns;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      var dx = s.x - player.pos.x, dz = s.z - player.pos.z;
      if (dx * dx + dz * dz > 40 * 40) continue;
      var ch = world.getChunk(Math.floor(s.x / VC.CS), Math.floor(s.z / VC.CS));
      if (!ch || !ch.generated) continue;
      var near = false;
      for (var j = 0; j < mobs.mobs.length; j++) {
        var m = mobs.mobs[j];
        if (m.dead || m.kind !== 'villager') continue;
        var vx = m.pos.x - s.x, vz = m.pos.z - s.z;
        if (vx * vx + vz * vz < 8 * 8) { near = true; break; }
      }
      if (near) continue;
      if (world.getBlock(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z)) !== 0) continue;
      if (world.getBlock(Math.floor(s.x), Math.floor(s.y + 1), Math.floor(s.z)) !== 0) continue;
      mobs.spawn('villager', s.x, s.y, s.z);
      break;
    }
  }

  // 刷怪笼: 玩家靠近时定期生成僵尸
  function updateSpawners(dt) {
    if (!world || !mobs) return;
    spawnerTimer += dt;
    if (spawnerTimer < 3) return;
    spawnerTimer = 0;
    if (mobs.count('zombie') >= 10) return;
    var list = world.spawnerPositions;
    if (!list || !list.length) return;
    for (var i = 0; i < list.length; i++) {
      var sp = list[i];
      var dx = sp.x - player.pos.x, dz = sp.z - player.pos.z;
      if (dx * dx + dz * dz > 16 * 16) continue;
      var ch = world.getChunk(Math.floor(sp.x / VC.CS), Math.floor(sp.z / VC.CS));
      if (!ch || !ch.generated) continue;
      if (world.getBlock(sp.x, sp.y, sp.z) !== B.ID.SPAWNER) continue;
      var nearZombies = 0;
      for (var j = 0; j < mobs.mobs.length; j++) {
        var m = mobs.mobs[j];
        if (m.dead || m.kind !== 'zombie') continue;
        var mx = m.pos.x - sp.x, mz = m.pos.z - sp.z;
        if (mx * mx + mz * mz < 6 * 6) nearZombies++;
      }
      if (nearZombies >= 2) continue;
      for (var attempt = 0; attempt < 12; attempt++) {
        var sx = sp.x - 2 + Math.floor(Math.random() * 5);
        var sz = sp.z - 2 + Math.floor(Math.random() * 5);
        var sy = sp.y;
        if (world.getBlock(sx, sy, sz) !== 0 || world.getBlock(sx, sy + 1, sz) !== 0) continue;
        if (!B.isSolid(world.getBlock(sx, sy - 1, sz))) continue;
        mobs.spawn('zombie', sx + 0.5, sy + 0.001, sz + 0.5);
        if (entities) {
          entities.spawnParticles(sp.x + 0.5, sp.y + 0.5, sp.z + 0.5, 45, 8, {
            color: [0.35, 0.3, 0.3], size: 0.12
          });
        }
        audio.zombieGroan();
        return;
      }
    }
  }

  function rightClickTarget(hit) {
    if (!hit) { useSelectedOn(null); return; }
    var bid = world.getBlock(hit.x, hit.y, hit.z);
    var heldNow = heldStack();
    if (heldNow && heldNow.id === VC.Items.ID.SHULKER_BOX) { openShulker(); return; }
    if (heldNow && VC.Items.get(heldNow.id) && VC.Items.get(heldNow.id).potion) { usePotion(heldNow); return; }
    if (bid === B.ID.WATER && heldNow && heldNow.id === VC.Items.ID.GLASS_BOTTLE) { fillBottle(); return; }
    if (bid === B.ID.WATER && heldNow && heldNow.id === VC.Items.ID.BOAT) { tryPlaceBoat(hit); return; }
    if (heldNow && heldNow.id === VC.Items.ID.BUCKET && bid === B.ID.WATER) { fillBucket('water'); return; }
    if (heldNow && heldNow.id === VC.Items.ID.BUCKET && bid === B.ID.LAVA) { fillBucket('lava'); return; }
    if (heldNow && (heldNow.id === VC.Items.ID.WATER_BUCKET || heldNow.id === VC.Items.ID.LAVA_BUCKET)) { if (emptyBucketAt(hit)) return; }
    if ((bid === B.ID.RAIL_X || bid === B.ID.RAIL_Z) && heldId() === VC.Items.ID.MINECART) {
      tryPlaceMinecart(hit);
      return;
    }
    if (bid === B.ID.FURNACE || bid === B.ID.FURNACE_LIT) {
      openFurnaceAt(hit.x, hit.y, hit.z);
      return;
    }
    if (bid === B.ID.CHEST) {
      openChestAt(hit.x, hit.y, hit.z);
      return;
    }
    if (bid === B.ID.HOPPER) {
      openHopperAt(hit.x, hit.y, hit.z);
      return;
    }
    if (bid === B.ID.ENCHANT_TABLE) {
      openEnchantAt(hit.x, hit.y, hit.z);
      return;
    }
    if (bid === B.ID.ANVIL) {
      tryAnvilUse();
      placeCd = 0.4;
      return;
    }
    if (bid === B.ID.BREWING_STAND) {
      brewAt(hit);
      return;
    }
    if (bid === B.ID.BEACON) {
      activateBeacon(hit);
      return;
    }
    if (bid === B.ID.SOUL_SAND && heldId() === VC.Items.ID.WITHER_SKULL) {
      trySummonWither(hit);
      placeCd = 0.5;
      return;
    }
    if (bid === B.ID.OBSIDIAN && heldId() === VC.Items.ID.ENDER_EYE) {
      igniteEndPortal(hit);
      placeCd = 0.5;
      return;
    }
    if (bid === B.ID.OBSIDIAN && heldId() === VC.Items.ID.FLINT_STEEL) {
      ignitePortal(hit);
      placeCd = 0.5;
      return;
    }
    if (bid === B.ID.BED) {
      trySleep(hit);
      return;
    }
    if (bid === B.ID.DOOR || bid === B.ID.DOOR_UPPER ||
      bid === B.ID.DOOR_OPEN || bid === B.ID.DOOR_OPEN_UPPER) {
      toggleDoorAt(hit.x, hit.y, hit.z);
      return;
    }
    if (bid === B.ID.TNT) {
      igniteTNT(hit.x, hit.y, hit.z, 3);
      return;
    }
    if (bid === B.ID.LEVER || bid === B.ID.LEVER_ON) {
      world.setBlock(hit.x, hit.y, hit.z, bid === B.ID.LEVER ? B.ID.LEVER_ON : B.ID.LEVER);
      audio.door();
      saveDirty = true;
      return;
    }
    if (bid === B.ID.BUTTON || bid === B.ID.BUTTON_ON) {
      if (bid === B.ID.BUTTON) {
        world.setBlock(hit.x, hit.y, hit.z, B.ID.BUTTON_ON);
        buttonTimers.set(hit.x + ',' + hit.y + ',' + hit.z, 1.2);
        audio.door();
        saveDirty = true;
      }
      return;
    }
    if (bid === B.ID.CRAFTING_TABLE) {
      openInventory();   // 工作台: 直接打开 3x3 合成界面
      return;
    }
    useSelectedOn(hit);
  }

  function trySleep(hit) {
    if (!hit) return;
    player.spawn = { x: hit.x + 0.5, y: hit.y + 1.001, z: hit.z + 0.5 };
    saveDirty = true;
    var daylight = renderer ? renderer.skyState(worldTime).daylight : 1;
    if (daylight > 0.35) {
      VC.UI.toast('重生点已设置 · 只有夜晚才能睡觉');
      return;
    }
    if (mobs) {
      for (var i = 0; i < mobs.mobs.length; i++) {
        var m = mobs.mobs[i];
        if (m.dead) continue;
        if (m.kind !== 'zombie' && m.kind !== 'spider' && m.kind !== 'creeper') continue;
        var dx = m.pos.x - player.pos.x, dz = m.pos.z - player.pos.z;
        if (dx * dx + dz * dz < 8 * 8) {
          VC.UI.toast('附近有怪物，无法入睡');
          return;
        }
      }
    }
    VC.UI.sleepFade(function () {
      worldTime = 0.24;
      if (player.health < player.maxHealth) {
        player.health = Math.min(player.maxHealth, player.health + 4);
      }
      VC.UI.toast('你睡了一觉，天亮了');
      saveDirty = true;
    });
  }

  function openFurnaceAt(x, y, z) {
    if (!VC.Smelting || state !== 'playing') return;
    var key = furnaceKey(x, y, z);
    var st = furnaces.get(key);
    if (!st) {
      st = normalizeFurnaceState(null);
      furnaces.set(key, st);
    }
    state = 'furnace';
    input.enabled = false;
    input.clear();
    lockWasActive = false;
    input.exitLock();
    openFurnaceKey = key;
    furnaceUiTimer = 0;
    VC.UI.openFurnace({
      inventory: inventory,
      state: st,
      selected: selected,
      onChanged: function () {
        saveDirty = true;
        refreshHotbar();
      },
      onOverflow: function (stacks) { dropStacks(stacks); }
    });
  }

  function closeFurnace() {
    if (state !== 'furnace') return;
    var overflow = VC.UI.closeFurnace();
    if (overflow && overflow.length) dropStacks(overflow);
    VC.UI.showHud(true);
    state = 'playing';
    input.enabled = true;
    input.clear();
    lastTime = performance.now();
    openFurnaceKey = null;
    refreshHotbar();
    showHeldName(true);
    if (!autoMode) input.requestLock();
  }

  function updateFurnaces(dt) {
    if (currentDimension !== 'overworld') return;
    if (!VC.Smelting || !furnaces.size) return;
    var removed = [];
    furnaces.forEach(function (st, key) {
      var parts = key.split(',');
      var x = Number(parts[0]), y = Number(parts[1]), z = Number(parts[2]);
      if (!isFinite(x) || !isFinite(y) || !isFinite(z)) { removed.push(key); return; }
      var ch = world.getChunk(Math.floor(x / VC.CS), Math.floor(z / VC.CS));
      if (!ch || !ch.generated) return; // 区块未加载时暂停
      var cur = world.getBlock(x, y, z);
      if (cur !== B.ID.FURNACE && cur !== B.ID.FURNACE_LIT) { removed.push(key); return; }
      var res = VC.Smelting.tick(st, dt);
      var want = st.burn > 0 ? B.ID.FURNACE_LIT : B.ID.FURNACE;
      if (cur !== want) world.setBlock(x, y, z, want);
      if (res && res.smelted) {
        saveDirty = true;
        if (entities && entities.spawnParticles) {
          entities.spawnParticles(x + 0.5, y + 1.08, z + 0.5, 45, 2, {
            color: [0.34, 0.34, 0.36], size: 0.08
          });
        }
      }
      if (st.burn > 0 && entities && entities.spawnParticles && Math.random() < dt * 1.6) {
        entities.spawnParticles(x + 0.5, y + 1.06, z + 0.5, 45, 1, {
          color: [0.42, 0.42, 0.44], size: 0.06
        });
      }
    });
    for (var i = 0; i < removed.length; i++) furnaces.delete(removed[i]);
  }

  // ---------------- 死亡 ----------------
  function deathReasonText(cause) {
    if (cause === 'fall') return '你从高处摔了下来。';
    if (cause === 'drown') return '你溺水了。';
    if (cause === 'starve') return '你饿死了。';
    if (cause === 'cactus') return '你被仙人掌扎死了。';
    if (cause === 'zombie') return '你被僵尸杀死了。';
    if (cause === 'spider') return '你被蜘蛛咬死了。';
    if (cause === 'creeper') return '苦力怕把你炸飞了。';
    if (cause === 'tnt') return '你被 TNT 炸死了。';
    if (cause === 'void') return '你掉出了这个世界。';
    return '你失去了所有生命值。';
  }

  function die(cause) {
    if (state === 'dead' || state === 'error') return;
    state = 'dead';
    input.enabled = false;
    input.clear();
    input.buttons = [false, false, false];
    VC.UI.setMiningProgress(0);
    mining.active = false;
    VC.UI.showDeath(deathReasonText(cause));
    saveGame(true);
    if (input.locked) input.exitLock();
  }

  function respawn() {
    if (state !== 'dead') return;
    player.respawn();
    updateArmorPoints();
    VC.UI.hideDeath();
    VC.UI.enterGame();
    state = 'playing';
    input.enabled = true;
    input.clear();
    refreshHotbar();
    VC.UI.updateSurvival({
      mode: gameMode, health: player.health, hunger: player.hunger,
      air: player.air, maxAir: player.maxAir, underwater: false
    });
    lastTime = performance.now();
    if (!autoMode) input.requestLock();
  }

  // ---------------- 键盘 ----------------
  function openChat() {
    if (chatActive) return;
    chatActive = true;
    input.enabled = false;
    input.clear();
    VC.UI.chatOpen(function (text) {
      VC.UI.chatPush('我', text);
      if (net && net.connected) net.send({ type: 'chat', text: text });
      chatActive = false;
      input.enabled = true;
      input.clear();
    }, function () {
      chatActive = false;
      input.enabled = true;
      input.clear();
    });
  }

  function onKeyDown(code) {
    if (state === 'playing') {
      if (code === 'Space') {
        var now = performance.now();
        if (gameMode === 'creative' && now - lastSpace < 300) {
          player.fly = !player.fly;
          player.vel.y = 0;
          VC.UI.toast(player.fly ? '飞行模式 ✈' : '步行模式');
        }
        lastSpace = now;
      } else if (code === 'KeyF') {
        if (gameMode === 'creative') {
          player.fly = !player.fly;
          player.vel.y = 0;
          VC.UI.toast(player.fly ? '飞行模式 ✈' : '步行模式');
        }
      } else if (code === 'KeyE') {
        openInventory();
      } else if (code === 'F3') {
        VC.UI.toggleDebug();
      } else if (code === 'Escape') {
        if (!input.locked && !autoMode) openPause();
      } else if (/^Digit[1-9]$/.test(code)) {
        selectSlot(Number(code.slice(5)) - 1);
      }
    } else if (state === 'inventory') {
      if (code === 'KeyE' || code === 'Escape') closeInventory();
    } else if (state === 'furnace') {
      if (code === 'KeyE' || code === 'Escape') closeFurnace();
    } else if (state === 'chest') {
      if (code === 'KeyE' || code === 'Escape') closeChest();
    } else if (state === 'hopper') {
      if (code === 'KeyE' || code === 'Escape') closeHopper();
    } else if (state === 'shulker') {
      if (code === 'KeyE' || code === 'Escape') closeShulker();
    } else if (state === 'enchant') {
      if (code === 'KeyE' || code === 'Escape') closeEnchant();
    } else if (state === 'villager') {
      if (code === 'KeyE' || code === 'Escape') closeVillager();
    } else if (state === 'paused') {
      if (code === 'Escape') resumeGame();
    } else if (state === 'dead') {
      if (code === 'KeyR' || code === 'Enter') respawn();
    }
  }

  // ---------------- 区块流式加载 ----------------
  function neighborsReady(ch) {
    for (var dz = -1; dz <= 1; dz++) {
      for (var dx = -1; dx <= 1; dx++) {
        var n = world.getChunk(ch.cx + dx, ch.cz + dz);
        if (!n || !n.generated) return false;
      }
    }
    return true;
  }

  function buildChunkQueue() {
    if (!world || !player) return;
    var pcx = Math.floor(player.pos.x / VC.CS), pcz = Math.floor(player.pos.z / VC.CS);
    var R = settings.viewDistance + 1;
    var list = [];
    for (var dz = -R; dz <= R; dz++) {
      for (var dx = -R; dx <= R; dx++) {
        var d = dx * dx + dz * dz;
        if (d > R * R + 2) continue;
        list.push({ cx: pcx + dx, cz: pcz + dz, d: d });
      }
    }
    list.sort(function (a, b) { return a.d - b.d; });
    chunkQueue = list;
  }

  function manageChunks() {
    if (!world || !player) return;
    var pcx = Math.floor(player.pos.x / VC.CS), pcz = Math.floor(player.pos.z / VC.CS);
    if (pcx !== lastChunkX || pcz !== lastChunkZ) {
      lastChunkX = pcx;
      lastChunkZ = pcz;
      buildChunkQueue();
    }

    while (chunkQueue.length) {
      var c = chunkQueue[0];
      if (world.getChunk(c.cx, c.cz)) { chunkQueue.shift(); continue; }
      world.ensureChunk(c.cx, c.cz);
      chunkQueue.shift();
      break;
    }

    var end = performance.now() + 5;
    var R = settings.viewDistance + 1;
    world.chunks.forEach(function (ch) {
      if (performance.now() > end) return;
      if (!ch.meshDirty) return;
      var dx = ch.cx - pcx, dz = ch.cz - pcz;
      if (dx * dx + dz * dz > R * R + 2) return;
      if (!neighborsReady(ch)) return;
      ch.mesh = VC.Mesher.build(world, ch);
      ch.meshDirty = false;
      renderer.uploadChunk(ch);
    });

    var limit = settings.viewDistance + 3;
    var toRemove = [];
    world.chunks.forEach(function (ch) {
      var dx = ch.cx - pcx, dz = ch.cz - pcz;
      if (dx * dx + dz * dz > limit * limit) toRemove.push(ch);
    });
    for (var i = 0; i < toRemove.length; i++) {
      renderer.deleteChunk(toRemove[i]);
      world.chunks.delete(toRemove[i].key);
    }
  }

  // ---------------- 交互 ----------------
  function canAct() {
    return state === 'playing' && (input.locked || autoMode);
  }

  function resetMining() {
    if (mining.active) {
      mining.active = false;
      mining.progress = 0;
      VC.UI.setMiningProgress(0);
    }
  }

  function updateInteraction(dt) {
    var eye = player.getEye();
    var look = player.getLook();
    target = canAct()
      ? VC.raycast(world, [eye.x, eye.y, eye.z], [look.x, look.y, look.z], 6)
      : null;
    var mobHit = (canAct() && mobs)
      ? mobs.rayHit(eye.x, eye.y, eye.z, look.x, look.y, look.z, 3.4)
      : null;
    lastMobHit = mobHit;
    var cartHit = canAct()
      ? rayHitMinecart(eye.x, eye.y, eye.z, look.x, look.y, look.z, 3.4)
      : null;
    var boatHit = canAct() ? rayHitBoat(eye.x, eye.y, eye.z, look.x, look.y, look.z, 3.4) : null;
    var horseHit = canAct() ? rayHitHorse(eye.x, eye.y, eye.z, look.x, look.y, look.z, 3.8) : null;
    var standHit = canAct() ? rayHitArmorStand(eye.x, eye.y, eye.z, look.x, look.y, look.z, 3.4) : null;
    var frameHit = canAct() ? rayHitItemFrame(eye.x, eye.y, eye.z, look.x, look.y, look.z, 3.4) : null;
    breakCd = Math.max(0, breakCd - dt);
    placeCd = Math.max(0, placeCd - dt);
    if (!canAct()) { resetMining(); return; }

    var blockDist = target ? target.dist : Infinity;
    // 准星落在生物上时优先攻击 (允许地面比生物更近一点点的误差)
    var attackingMob = !!mobHit && (!target || mobHit.dist <= blockDist + 0.8);
    if (input.buttons[0] && attackingMob) {
      resetMining();
      if (attackCd <= 0) {
        attackMob(mobHit.mob);
        attackCd = 0.42;
      }
    } else if (gameMode === 'creative') {
      resetMining();
      if (input.buttons[0] && breakCd <= 0 && target) {
        breakBlockInstant(target);
        breakCd = 0.16;
      }
    } else {
      updateMining(dt);
    }
    if (input.buttons[2] && placeCd <= 0) {
      if (frameHit && frameHit.dist <= blockDist + 0.8) {
        var fr2 = frameHit.frame;
        var held3 = heldStack();
        if (!fr2.item && held3) {
          fr2.item = held3.id;
          if (gameMode === 'survival') consumeHeld(1);
          refreshHotbar();
          VC.UI.toast('已放入物品展示框');
        } else if (fr2.item) {
          var l3 = inventory.add(fr2.item, 1);
          if (l3 > 0) dropStacks([{ id: fr2.item, count: l3 }]);
          fr2.item = null;
          refreshHotbar();
          VC.UI.toast('已取下展示物品');
        }
        placeCd = 0.4;
      } else if (heldId() === VC.Items.ID.ITEM_FRAME && target) {
        placeItemFrame(target.x + 0.5 + target.nx * 0.51, target.y + 0.5 + target.ny * 0.51, target.z + 0.5 + target.nz * 0.51, target.nx, target.ny, target.nz);
        if (gameMode === 'survival') consumeHeld(1);
        refreshHotbar();
        audio.placeBlock();
        placeCd = 0.5;
      } else if (standHit && standHit.dist <= blockDist + 0.8) {
        var st2 = standHit.stand;
        var held2 = heldStack();
        if (held2 && VC.Items.armorInfo(held2.id)) {
          equipArmorStand(st2, { id: held2.id, count: 1, dur: held2.dur });
          if (gameMode === 'survival') consumeHeld(1);
          refreshHotbar();
          VC.UI.toast('已装备到盔甲架');
        } else {
          clearArmorStand(st2);
          refreshHotbar();
          VC.UI.toast('已取下盔甲');
        }
        placeCd = 0.4;
      } else if (heldId() === VC.Items.ID.ARMOR_STAND && target) {
        var ax = target.x + target.nx, ay = target.y + target.ny, az = target.z + target.nz;
        spawnArmorStandAt(ax + 0.5, ay, az + 0.5, player.yaw);
        if (gameMode === 'survival') consumeHeld(1);
        refreshHotbar();
        audio.placeBlock();
        placeCd = 0.5;
      } else if (horseHit && horseHit.dist <= blockDist + 0.8) {
        var hm = horseHit.mob;
        if (ridingHorse === hm) dismountHorse();
        else if (hm.saddled) mountHorse(hm);
        else if (heldId() === VC.Items.ID.SADDLE) {
          hm.saddled = true;
          if (gameMode === 'survival') consumeHeld(1);
          refreshHotbar();
          mountHorse(hm);
          VC.UI.toast('已装上鞍，骑上了马');
        } else {
          VC.UI.toast('需要鞍才能骑马');
        }
        placeCd = 0.5;
      } else if (heldId() === VC.Items.ID.SHIELD) {
        placeCd = 0.15;
      } else if (boatHit && boatHit.dist <= blockDist + 0.8) {
        if (ridingBoat === boatHit.boat) dismountBoat(); else mountBoat(boatHit.boat);
        placeCd = 0.5;
      } else if (heldId() === VC.Items.ID.CROSSBOW) {
        shootCrossbow();
        placeCd = 0.2;
      } else if (heldId() === VC.Items.ID.ENDER_PEARL) {
        throwEnderPearl();
        placeCd = 0.55;
      } else if (heldId() === VC.Items.ID.EGG) {
        throwEgg(false);
        placeCd = 0.45;
      } else if (fishing && heldId() === VC.Items.ID.FISHING_ROD) {
        reelFishing();
        placeCd = 0.4;
      } else if (heldId() === VC.Items.ID.FISHING_ROD && target &&
        world.getBlock(target.x, target.y, target.z) === B.ID.WATER) {
        castFishingAt(target.x, target.y, target.z);
        placeCd = 0.6;
      } else if (heldId() === VC.Items.ID.BOW) {
        placeCd = 0.3;
      } else if (cartHit && cartHit.dist <= blockDist + 0.8) {
        if (ridingCart === cartHit.cart) dismountCart();
        else mountCart(cartHit.cart);
        placeCd = 0.5;
      } else {
      if (mobHit && mobHit.mob.kind === 'wolf' && mobHit.dist <= blockDist + 0.8 && heldId() === VC.Items.ID.BONE) {
        if (mobs.tameMob(mobHit.mob)) {
          if (gameMode === 'survival') consumeHeld(1);
          audio.hit();
          if (entities) entities.spawnParticles(mobHit.mob.pos.x, mobHit.mob.pos.y + 0.7, mobHit.mob.pos.z, 40, 10, { color: [0.9, 0.2, 0.2], size: 0.1 });
          VC.UI.toast('驯服了一只狼!');
          saveDirty = true;
        }
        placeCd = 0.5;
        return;
      }
      if (mobHit && mobHit.mob.kind === 'cat' && mobHit.dist <= blockDist + 0.8 && heldId() === VC.Items.ID.RAW_FISH) {
        if (mobs.tameMob(mobHit.mob)) {
          if (gameMode === 'survival') consumeHeld(1);
          audio.hit();
          if (entities) entities.spawnParticles(mobHit.mob.pos.x, mobHit.mob.pos.y + 0.6, mobHit.mob.pos.z, 40, 10, { color: [0.95, 0.8, 0.5], size: 0.1 });
          VC.UI.toast('驯服了一只猫!');
          saveDirty = true;
        }
        placeCd = 0.5;
        return;
      }
      var breedKind = mobHit ? mobHit.mob.kind : '';
      var feedable = breedKind === 'pig' || breedKind === 'sheep' || breedKind === 'cow' || breedKind === 'villager' || breedKind === 'chicken';
      var feedItem = breedKind === 'villager' ? VC.Items.ID.BREAD
        : (breedKind === 'chicken' ? VC.Items.ID.SEEDS : VC.Items.ID.WHEAT);
      if (mobHit && mobHit.dist <= blockDist + 0.8 && feedable &&
        heldId() === feedItem) {
        var feedRes = mobs ? mobs.feed(mobHit.mob) : null;
        if (feedRes && feedRes.ok) {
          if (gameMode === 'survival') consumeHeld(1);
          audio.eat();
          if (entities) {
            entities.spawnParticles(mobHit.mob.pos.x, mobHit.mob.pos.y + 0.8, mobHit.mob.pos.z,
              40, 10, { color: [1.0, 0.42, 0.62], size: 0.14 });
          }
          if (feedRes.baby) VC.UI.toast(feedRes.baby.kind === 'villager' ? '小村民出生了！' : '小动物出生了！');
        }
        placeCd = 0.5;
      } else if (mobHit && mobHit.mob.kind === 'villager' && mobHit.dist <= blockDist + 0.8) {
        openVillager(mobHit.mob);
        placeCd = 0.45;
      } else {
        rightClickTarget(target);
        placeCd = gameMode === 'creative' ? 0.25 : 0.32;
      }
      }
    }
    if (input.buttons[1]) {
      input.buttons[1] = false;
      pickBlock(target);
    }
  }

  function attackMob(m) {
    if (!m || !mobs) return;
    var dmg = VC.Items.attackDamage(heldId());
    if (VC.Enchant) dmg += VC.Enchant.sharpnessBonus(heldStack());
    var hs = heldStack();
    var res = mobs.damageMob(m, dmg, player.pos.x, player.pos.z, { entities: entities, looting: hs && VC.Enchant ? VC.Enchant.lootingBonus(hs) : 0 });
    audio.hit();
    if (res.died) {
      if (m.captain) { player.badOmenTimer = 30; VC.UI.toast('获得不祥之兆 30 秒'); }
      audio.mobDeath();
      var killXp = m.kind === 'zombie' || m.kind === 'skeleton' || m.kind === 'creeper' ? 5 : 2;
      spawnXpOrb(m.pos.x, m.pos.y + 0.8, m.pos.z, killXp);
    }
    else {
      audio.mobHurt();
      if (hs && VC.Enchant) {
        var kb = VC.Enchant.knockbackLevel(hs);
        var fire = VC.Enchant.fireAspectSeconds(hs);
        if (kb > 0) {
          var kdx = m.pos.x - player.pos.x, kdz = m.pos.z - player.pos.z;
          var kl = Math.hypot(kdx, kdz) || 1;
          m.vel.x += (kdx / kl) * kb * 2.5; m.vel.z += (kdz / kl) * kb * 2.5;
        }
        if (fire > 0) m.fireTicks = Math.max(m.fireTicks || 0, fire);
      }
    }
    if (gameMode === 'survival') {
      player.hunger = Math.max(0, player.hunger - 0.05);
      wearHeldTool();
    }
  }

  function handleMobEvents(events) {
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      var m = e.mob;
      var near = true;
      if (m) {
        var dx = m.pos.x - player.pos.x, dz = m.pos.z - player.pos.z;
        near = (dx * dx + dz * dz) < 26 * 26;
      }
      if (!near) continue;
      if (e.type === 'pigAmbient') audio.pigOink();
      else if (e.type === 'sheepAmbient') audio.sheepBaa();
      else if (e.type === 'cowAmbient') audio.cowMoo();
      else if (e.type === 'zombieAmbient') audio.zombieGroan();
      else if (e.type === 'zombieAttack') audio.zombieAttack();
      else if (e.type === 'spiderAmbient' || e.type === 'spiderAttack') audio.spiderHiss();
      else if (e.type === 'villagerHum') audio.villagerHum();
      else if (e.type === 'creeperHiss') audio.creeperHiss();
      else if (e.type === 'creeperExplode') explodeAt(e.x, e.y, e.z);
      else if (e.type === 'chickenEgg') {
        if (e.mob && entities) {
          entities.spawnItem(e.mob.pos.x, e.mob.pos.y + 0.4, e.mob.pos.z, VC.Items.ID.EGG, 1);
          entities.spawnParticles(e.mob.pos.x, e.mob.pos.y + 0.4, e.mob.pos.z, 20, 5, { color: [0.95, 0.9, 0.75], size: 0.08 });
        }
        if (audio.chicken) audio.chicken(); else audio.eat();
      }
      else if (e.type === 'ghastShoot') {
        if (m) {
          var gdx = player.pos.x - m.pos.x, gdy = (player.pos.y + 1.0) - m.pos.y, gdz = player.pos.z - m.pos.z;
          var glen = Math.sqrt(gdx * gdx + gdy * gdy + gdz * gdz) || 1;
          ghastShots++;
          spawnFireball(m.pos.x, m.pos.y + 1.6, m.pos.z, gdx / glen, gdy / glen, gdz / glen);
          if (entities) entities.spawnParticles(m.pos.x, m.pos.y + 2.0, m.pos.z, 40, 8, { color: [1.0, 0.7, 0.4], size: 0.15 });
        }
      }
      else if (e.type === 'witchThrow') {
        if (entities && m) entities.spawnParticles(m.pos.x, m.pos.y + 1.2, m.pos.z, 30, 5, { color: [0.55, 0.25, 0.8], size: 0.1 });
        if (m) spawnWitchBolt(m.pos.x, m.pos.y + 1.4, m.pos.z);
      }
      else if (e.type === 'shulkerShoot') {
        if (entities && m) entities.spawnParticles(m.pos.x, m.pos.y + 0.8, m.pos.z, 30, 5, { color: [0.75, 0.4, 1.0], size: 0.1 });
        if (m) spawnShulkerBullet(m.pos.x, m.pos.y + 0.8, m.pos.z);
      }
      else if (e.type === 'endermanTeleport') {
        if (entities && m) entities.spawnParticles(m.pos.x, m.pos.y + 1.2, m.pos.z, 50, 12, { color: [0.65, 0.3, 1.0], size: 0.1 });
      }
      else if (e.type === 'evokerSummon') {
        audio.bow();
        for (var vs = 0; vs < 2; vs++) {
          var vm = mobs.spawn('vex', m.pos.x + (vs === 0 ? -1.2 : 1.2), m.pos.y + 1.6, m.pos.z - 0.8);
          if (vm && raid) vm.raid = true;
        }
        if (entities) entities.spawnParticles(m.pos.x, m.pos.y + 1.8, m.pos.z, 0, 30, { color: [0.5, 0.7, 1.0], size: 0.15 });
      }
      else if (e.type === 'evokerCast') {
        audio.bow();
        evokerFangs.push({ x: player.pos.x, y: player.pos.y, z: player.pos.z, t: 0.7, life: 1.1, done: false });
        if (entities) entities.spawnParticles(m.pos.x, m.pos.y + 1.4, m.pos.z, 0, 25, { color: [0.7, 0.5, 0.9], size: 0.14 });
      }
      else if (e.type === 'pillagerShoot') {
        audio.bow();
        var pgdx = player.pos.x - m.pos.x;
        var pgdy = (player.pos.y + 1.0) - (m.pos.y + 1.4);
        var pgdz = player.pos.z - m.pos.z;
        var pgl = Math.sqrt(pgdx * pgdx + pgdy * pgdy + pgdz * pgdz) || 1;
        spawnArrow(m.pos.x, m.pos.y + 1.4, m.pos.z, pgdx / pgl, pgdy / pgl, pgdz / pgl, 22, 5, true);
        if (entities) entities.spawnParticles(m.pos.x, m.pos.y + 1.3, m.pos.z, 35, 4, { color: [0.6, 0.6, 0.62], size: 0.08 });
      }
      else if (e.type === 'blazeShoot') {
        var bdx = player.pos.x - m.pos.x;
        var bdy = (player.pos.y + 1.0) - (m.pos.y + 1.3);
        var bdz = player.pos.z - m.pos.z;
        var bl = Math.sqrt(bdx * bdx + bdy * bdy + bdz * bdz) || 1;
        spawnFireball(m.pos.x, m.pos.y + 1.3, m.pos.z, bdx / bl, bdy / bl, bdz / bl);
        if (entities) entities.spawnParticles(m.pos.x, m.pos.y + 1.3, m.pos.z, 35, 5, { color: [1.0, 0.55, 0.15], size: 0.1 });
      }
      else if (e.type === 'skeletonShoot') {
        audio.bow();
        var skdx = player.pos.x - m.pos.x;
        var skdy = (player.pos.y + 1.0) - (m.pos.y + 1.4);
        var skdz = player.pos.z - m.pos.z;
        var skl = Math.sqrt(skdx * skdx + skdy * skdy + skdz * skdz) || 1;
        spawnArrow(m.pos.x, m.pos.y + 1.4, m.pos.z, skdx / skl, skdy / skl, skdz / skl, 20, 4, true);
        var skHit = VC.raycast(world, [m.pos.x, m.pos.y + 1.4, m.pos.z], [skdx / skl, skdy / skl, skdz / skl], skl);
        if (!skHit || skHit.dist >= skl - 0.6) {
          if (player.damage(4, 'skeleton')) {
            player.vel.x += (skdx / skl) * 2.0;
            player.vel.z += (skdz / skl) * 2.0;
          }
        }
        if (entities) entities.spawnParticles(m.pos.x, m.pos.y + 1.3, m.pos.z, 45, 4, { color: [0.7, 0.7, 0.66], size: 0.08 });
      }
      else if (e.type === 'mobDeath') audio.mobDeath();
      else if (e.type === 'zombieBurn' && entities && m) {
        entities.spawnParticles(m.pos.x, m.pos.y + 1.1, m.pos.z, 45, 2, {
          color: [0.32, 0.32, 0.34], size: 0.1
        });
      }
    }
  }

  // 苦力怕爆炸: 破坏半径内方块 + 范围伤害 + 粒子
  // 通用爆炸: 破坏方块、伤害玩家与生物、点燃连锁 TNT
  function explodeAt(x, y, z, radius, cause) {
    if (!world || !player) return 0;
    radius = radius || 2.7;
    cause = cause || 'creeper';
    audio.explosion();
    var r = Math.ceil(radius);
    var removed = 0;
    var chain = [];
    for (var dx = -r; dx <= r; dx++) {
      for (var dy = -r; dy <= r; dy++) {
        for (var dz = -r; dz <= r; dz++) {
          if (dx * dx + dy * dy + dz * dz > radius * radius) continue;
          var bx = Math.floor(x) + dx, by = Math.floor(y) + dy, bz = Math.floor(z) + dz;
          var id = world.getBlock(bx, by, bz);
          if (!id || id === B.ID.BEDROCK || B.isLiquid(id)) continue;
          if (id === B.ID.TNT) { chain.push({ x: bx, y: by, z: bz }); continue; }
          if (id === B.ID.TNT_ACTIVE) continue;
          if (world.setBlock(bx, by, bz, 0)) removed++;
        }
      }
    }
    // 连锁点燃附近 TNT
    for (var ci = 0; ci < chain.length; ci++) {
      igniteTNT(chain[ci].x, chain[ci].y, chain[ci].z, 0.35 + Math.random() * 0.6);
    }
    // 生物伤害
    if (mobs) {
      var hit = radius + 2;
      for (var mi = 0; mi < mobs.mobs.length; mi++) {
        var m = mobs.mobs[mi];
        if (m.dead) continue;
        var mdx = m.pos.x - x, mdy = (m.pos.y + m.height * 0.5) - y, mdz = m.pos.z - z;
        var md = Math.sqrt(mdx * mdx + mdy * mdy + mdz * mdz);
        if (md > hit) continue;
        var mdmg = radius * 5 * (1 - md / hit);
        if (mdmg > 0.5) mobs.damageMob(m, mdmg, x, z, { entities: entities });
      }
    }
    // 玩家伤害
    var pdx = player.pos.x - x;
    var pdy = (player.pos.y + 0.9) - y;
    var pdz = player.pos.z - z;
    var d = Math.sqrt(pdx * pdx + pdy * pdy + pdz * pdz);
    var maxRange = radius + 1.5;
    if (d < maxRange) {
      var dmg = radius * 4 * (1 - d / maxRange);
      if (dmg > 0.4 && player.damage(dmg, cause)) {
        player.vel.y = Math.max(player.vel.y, 5.5 * (1 - d / maxRange));
      }
    }
    if (entities) {
      var n1 = Math.round(radius * 15), n2 = Math.round(radius * 7);
      entities.spawnParticles(x, y, z, 45, n1, { color: [0.6, 0.52, 0.42], size: 0.24 });
      entities.spawnParticles(x, y, z, 45, n2, { color: [0.18, 0.18, 0.18], size: 0.34 });
    }
    saveDirty = true;
    return removed;
  }

  // ---------------- TNT ----------------
  function igniteTNT(x, y, z, delay) {
    if (!world) return false;
    var key = x + ',' + y + ',' + z;
    var id = world.getBlock(x, y, z);
    if (id === B.ID.TNT_ACTIVE) {
      if (!primedTNT.has(key)) primedTNT.set(key, { x: x, y: y, z: z, t: delay || 3 });
      return true;
    }
    if (id !== B.ID.TNT) return false;
    if (!world.setBlock(x, y, z, B.ID.TNT_ACTIVE)) return false;
    primedTNT.set(key, { x: x, y: y, z: z, t: delay || 3 });
    audio.creeperHiss();
    saveDirty = true;
    return true;
  }

  function updateTNT(dt) {
    if (!primedTNT.size || !world) return;
    var boom = [];
    primedTNT.forEach(function (v, key) {
      if (world.getBlock(v.x, v.y, v.z) !== B.ID.TNT_ACTIVE) {
        primedTNT.delete(key);
        return;
      }
      v.t -= dt;
      if (v.t <= 0) {
        primedTNT.delete(key);
        boom.push(v);
      }
    });
    for (var i = 0; i < boom.length; i++) {
      var b = boom[i];
      if (world.getBlock(b.x, b.y, b.z) === B.ID.TNT_ACTIVE) world.setBlock(b.x, b.y, b.z, 0);
      explodeAt(b.x + 0.5, b.y + 0.5, b.z + 0.5, 4.2, 'tnt');
    }
  }

  function miningKey(hit) {
    return hit.x + ',' + hit.y + ',' + hit.z;
  }

  function updateMining(dt) {
    if (!target || !input.buttons[0]) { resetMining(); return; }
    var key = miningKey(target);
    if (!mining.active || mining.key !== key) {
      var total = VC.Mining.breakTime(target.id, heldId(), false);
      if (!isFinite(total)) { resetMining(); return; }
      if (total <= 0) {
        doBreak({ x: target.x, y: target.y, z: target.z, id: target.id }, heldId());
        resetMining();
        return;
      }
      mining.active = true;
      mining.key = key;
      mining.x = target.x; mining.y = target.y; mining.z = target.z;
      mining.id = target.id;
      mining.total = total;
      mining.progress = 0;
    }
    // 目标被其他方式改变则重置
    if (world.getBlock(mining.x, mining.y, mining.z) !== mining.id) { resetMining(); return; }
    mining.progress += (dt / mining.total) * (VC.Enchant ? VC.Enchant.efficiencyMul(heldStack()) : 1);
    VC.UI.setMiningProgress(mining.progress);
    if (mining.progress >= 1) {
      var hit = { x: mining.x, y: mining.y, z: mining.z, id: mining.id };
      doBreak(hit, heldId());
      resetMining();
    }
  }

  function doBreak(hit, toolId) {
    if (hit.id === B.ID.BEDROCK) return;
    if (hit.id === B.ID.DOOR || hit.id === B.ID.DOOR_UPPER ||
      hit.id === B.ID.DOOR_OPEN || hit.id === B.ID.DOOR_OPEN_UPPER) {
      breakDoorAt(hit);
      return;
    }
    if (hit.id === B.ID.CHEST) {
      var ck = furnaceKey(hit.x, hit.y, hit.z);
      var cInv = chests.get(ck);
      if (cInv) {
        var cOut = cInv.slots.filter(Boolean);
        if (cOut.length) dropStacks(cOut);
        chests.delete(ck);
      }
    }
    if (hit.id === B.ID.HOPPER) {
      var hk = furnaceKey(hit.x, hit.y, hit.z);
      var hInv = hoppers.get(hk);
      if (hInv) {
        var hOut = hInv.slots.filter(Boolean);
        if (hOut.length) dropStacks(hOut);
        hoppers.delete(hk);
      }
    }
    var canDrop = VC.Mining.canDrop(hit.id, toolId);
    if (hit.id >= B.ID.WHEAT0 && hit.id <= B.ID.WHEAT3) {
      crops.delete(furnaceKey(hit.x, hit.y, hit.z));
    }
    if (hit.id === B.ID.FARMLAND) {
      var aboveId = world.getBlock(hit.x, hit.y + 1, hit.z);
      if (aboveId >= B.ID.WHEAT0 && aboveId <= B.ID.WHEAT3) {
        world.setBlock(hit.x, hit.y + 1, hit.z, 0);
        crops.delete(furnaceKey(hit.x, hit.y + 1, hit.z));
        if (gameMode === 'survival' && entities) {
          entities.spawnItem(hit.x + 0.5, hit.y + 1.4, hit.z + 0.5, VC.Items.ID.SEEDS, 1);
        }
      }
    }
    if (hit.id === B.ID.FURNACE || hit.id === B.ID.FURNACE_LIT) {
      dropFurnaceContents(hit.x, hit.y, hit.z);
    }
    if (hit.id === B.ID.CHEST) {
      dropChestContents(hit.x, hit.y, hit.z);
    }
    if (!world.setBlock(hit.x, hit.y, hit.z, 0)) return;
    if (net && net.connected && !applyingNetEdit) net.sendEdit(hit.x, hit.y, hit.z, 0);
    var xpGain = 0;
    if (hit.id === B.ID.COAL_ORE) xpGain = 1;
    else if (hit.id === B.ID.REDSTONE_ORE) xpGain = 2;
    else if (hit.id === B.ID.IRON_ORE) xpGain = 2;
    else if (hit.id === B.ID.GOLD_ORE) xpGain = 3;
    else if (hit.id === B.ID.DIAMOND_ORE) xpGain = 5;
    if (xpGain > 0) {
      spawnXpOrb(hit.x + 0.5, hit.y + 0.6, hit.z + 0.5, xpGain);
    }
    if (gameMode === 'survival') wearHeldTool();
    audio.breakBlock(hit.id);
    entities.spawnBlockBreak(hit.x, hit.y, hit.z, hit.id, gameMode === 'creative' ? 8 : 14);
    if (gameMode === 'survival' && canDrop) {
      var heldSilk = heldStack() && VC.Enchant ? VC.Enchant.silkTouch(heldStack()) : false;
      if (heldSilk && VC.Items.isBlock(hit.id) && entities) {
        entities.spawnItem(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, hit.id, 1);
        saveDirty = true;
        return;
      }
      var drops = VC.Mining.dropsFor(hit.id);
      var fortune = heldStack() && VC.Enchant ? VC.Enchant.fortuneBonus(heldStack()) : 0;
      var isOre = hit.id === B.ID.COAL_ORE || hit.id === B.ID.DIAMOND_ORE || hit.id === B.ID.REDSTONE_ORE || hit.id === B.ID.IRON_ORE || hit.id === B.ID.GOLD_ORE;
      for (var i = 0; i < drops.length; i++) {
        var d = drops[i];
        if (d.chance == null || Math.random() < d.chance) {
          entities.spawnItem(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, d.id, d.count || 1);
          if (fortune > 0 && isOre && Math.random() < 0.5) entities.spawnItem(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, d.id, fortune);
        }
      }
    }
    saveDirty = true;
  }

  function breakBlockInstant(hit) {
    doBreak(hit, heldId());
  }

  function useSelectedOn(hit) {
    var stack = heldStack();
    if (!stack) return;
    var def = VC.Items.get(stack.id);
    if (!def) return;
    if (def.kind === 'tool' && def.tool && def.tool.kind === 'hoe') {
      tryTill(hit, stack);
      return;
    }
    if (stack.id === VC.Items.ID.SEEDS) {
      tryPlant(hit);
      return;
    }
    if (stack.id === VC.Items.ID.GOLDEN_APPLE) {
      if (gameMode === 'survival') consumeHeld(1);
      player.health = Math.min(player.maxHealth, player.health + 4);
      player.potionRegenTimer = 10;
      player.potionRegenTick = 0;
      player.eatCooldown = 0.9;
      audio.eat();
      if (entities) entities.spawnParticles(player.pos.x, player.pos.y + 1.0, player.pos.z, 40, 8, { color: [1.0, 0.85, 0.3], size: 0.1 });
      VC.UI.toast('金苹果：恢复 4 点生命 + 10 秒再生');
      saveDirty = true;
      refreshHotbar();
      return;
    }
    if (def.kind === 'food') {
      if (player.eat(def)) {
        if (gameMode === 'survival') consumeHeld(1);
        audio.eat();
        VC.UI.toast('吃掉了 ' + def.name);
      }
      return;
    }
    if (def.kind !== 'block') return;
    if (!hit) return;
    placeBlock(hit, stack);
  }

  function placeBlock(hit, stack) {
    var bx = hit.x + hit.nx, by = hit.y + hit.ny, bz = hit.z + hit.nz;
    if (by < 0 || by >= VC.CH) return;
    if (stack.id === B.ID.DOOR) {
      placeDoorAt(bx, by, bz);
      return;
    }
    var cur = world.getBlock(bx, by, bz);
    if (!B.isReplaceable(cur)) return;
    // 楼梯: 按玩家朝向选择四向变体
    if (stack.id === B.ID.STAIRS_N) {
      if (player.blockIntersects(bx, by, bz)) return;
      if (!world.setBlock(bx, by, bz, B.stairsForYaw(player.yaw))) return;
    if (net && net.connected && !applyingNetEdit) net.sendEdit(hit.x + hit.nx, hit.y + hit.ny, hit.z + hit.nz, stack.id);
      audio.placeBlock();
      if (gameMode === 'survival') consumeHeld(1);
      saveDirty = true;
      return;
    }
    if (stack.id === B.ID.REPEATER_N) {
      if (player.blockIntersects(bx, by, bz)) return;
      if (!B.isSolid(world.getBlock(bx, by - 1, bz))) return;
      var repOrient = B.repeaterForYaw(player.yaw);
      if (!world.setBlock(bx, by, bz, B.repeaterIds(repOrient, false))) return;
      audio.placeBlock();
      if (gameMode === 'survival') consumeHeld(1);
      saveDirty = true;
      return;
    }
    if (stack.id === B.ID.RAIL_X || stack.id === B.ID.POWERED_RAIL_X) {
      if (!B.isSolid(world.getBlock(bx, by - 1, bz))) return;
      var alongX = Math.abs(Math.sin(player.yaw)) > Math.abs(Math.cos(player.yaw));
      var railId = stack.id === B.ID.POWERED_RAIL_X
        ? (alongX ? B.ID.POWERED_RAIL_X : B.ID.POWERED_RAIL_Z)
        : (alongX ? B.ID.RAIL_X : B.ID.RAIL_Z);
      if (!world.setBlock(bx, by, bz, railId)) return;
      audio.placeBlock();
      if (gameMode === 'survival') consumeHeld(1);
      saveDirty = true;
      return;
    }
    var def = B.get(stack.id);
    if (!def) return;
    if (!def.solid && !def.cross && !def.hopper && !def.plate && !def.wire && !def.lever && !def.button && !def.repeater && !def.rail) return;
    // 十字方块/压力板/红石元件需要下方有支撑方块
    if ((def.cross || def.plate || def.wire || def.lever || def.button || def.repeater || def.rail) &&
      !B.isSolid(world.getBlock(bx, by - 1, bz))) return;
    if (player.blockIntersects(bx, by, bz)) return;
    if (!world.setBlock(bx, by, bz, stack.id)) return;
    if (stack.id === B.ID.FURNACE && VC.Smelting) {
      furnaces.set(furnaceKey(bx, by, bz), VC.Smelting.createState());
    }
    if (stack.id === B.ID.CHEST) {
      chests.set(furnaceKey(bx, by, bz), new VC.Inventory(27));
    }
    if (stack.id === B.ID.HOPPER) {
      hoppers.set(furnaceKey(bx, by, bz), new VC.Inventory(5));
    }
    audio.placeBlock();
    if (gameMode === 'survival') consumeHeld(1);
    saveDirty = true;
  }

  function tryTill(hit, stack) {
    if (!hit) return false;
    var id = world.getBlock(hit.x, hit.y, hit.z);
    if (id !== B.ID.GRASS && id !== B.ID.DIRT && id !== B.ID.SNOWGRASS) return false;
    if (world.getBlock(hit.x, hit.y + 1, hit.z) !== 0) return false;
    if (!world.setBlock(hit.x, hit.y, hit.z, B.ID.FARMLAND)) return false;
    audio.placeBlock();
    wearHeldTool();
    saveDirty = true;
    return true;
  }

  function tryPlant(hit) {
    if (!hit) return false;
    if (world.getBlock(hit.x, hit.y, hit.z) !== B.ID.FARMLAND) return false;
    var py = hit.y + 1;
    if (world.getBlock(hit.x, py, hit.z) !== 0) return false;
    if (!world.setBlock(hit.x, py, hit.z, B.ID.WHEAT0)) return false;
    crops.set(furnaceKey(hit.x, py, hit.z), 0);
    audio.placeBlock();
    if (gameMode === 'survival') consumeHeld(1);
    saveDirty = true;
    return true;
  }

  function growOneCrop(key, stage) {
    var parts = key.split(',');
    var x = Number(parts[0]), y = Number(parts[1]), z = Number(parts[2]);
    var id = world.getBlock(x, y, z);
    var cur = id - B.ID.WHEAT0;
    if (id < B.ID.WHEAT0 || id > B.ID.WHEAT3) return false;
    if (cur !== stage) stage = cur;
    if (stage >= 3) return false;
    if (!world.setBlock(x, y, z, B.ID.WHEAT0 + stage + 1)) return false;
    if (stage + 1 >= 3) crops.delete(key);
    else crops.set(key, stage + 1);
    return true;
  }

  // 小麦生长: 每秒按概率推进一阶段 (需要光照)
  function updateCrops(dt) {
    if (!crops.size) return;
    cropTimer += dt;
    if (cropTimer < 1) return;
    var steps = Math.floor(cropTimer);
    cropTimer -= steps;
    var removed = [];
    crops.forEach(function (stage, key) {
      if (stage >= 3) { removed.push(key); return; }
      var parts = key.split(',');
      var x = Number(parts[0]), y = Number(parts[1]), z = Number(parts[2]);
      var ch = world.getChunk(Math.floor(x / VC.CS), Math.floor(z / VC.CS));
      if (!ch || !ch.generated) return;
      var id = world.getBlock(x, y, z);
      if (id < B.ID.WHEAT0 || id > B.ID.WHEAT3) { removed.push(key); return; }
      var lit = world.isSkyLit(x, y, z) || (world.light && world.light.getBlockLight(x, y, z) > 7);
      if (!lit) return;
      if (Math.random() < 0.08 * steps) {
        if (growOneCrop(key, stage)) saveDirty = true;
      }
    });
    for (var i = 0; i < removed.length; i++) crops.delete(removed[i]);
  }

  // 调试/测试: 立即推进所有作物 stages 次
  function growCrops(stages) {
    var n = Math.max(1, stages || 1);
    for (var s = 0; s < n; s++) {
      var list = [];
      crops.forEach(function (stage, key) { list.push({ key: key, stage: stage }); });
      for (var i = 0; i < list.length; i++) growOneCrop(list[i].key, list[i].stage);
    }
    saveDirty = true;
    return crops.size;
  }

  // ---------------- 木门 ----------------
  function placeDoorAt(bx, by, bz) {
    if (by < 0 || by + 1 >= VC.CH) return false;
    if (!B.isReplaceable(world.getBlock(bx, by, bz))) return false;
    if (!B.isReplaceable(world.getBlock(bx, by + 1, bz))) return false;
    if (!B.isSolid(world.getBlock(bx, by - 1, bz))) return false;
    if (player.blockIntersects(bx, by, bz) || player.blockIntersects(bx, by + 1, bz)) return false;
    var orient = B.doorForYaw(player.yaw);
    var ids = B.doorVariantIds(orient, false);
    if (!world.setBlock(bx, by, bz, ids[0])) return false;
    world.setBlock(bx, by + 1, bz, ids[1]);
    audio.door();
    if (gameMode === 'survival') consumeHeld(1);
    saveDirty = true;
    return true;
  }

  function toggleDoorAt(x, y, z) {
    var id = world.getBlock(x, y, z);
    var info = B.doorInfo(id);
    if (!info) return;
    var by = info.upper ? y - 1 : y;
    var ids = B.doorVariantIds(info.orient, !info.open);
    world.setBlock(x, by, z, ids[0]);
    world.setBlock(x, by + 1, z, ids[1]);
    audio.door();
    saveDirty = true;
  }

  function breakDoorAt(hit) {
    var id = world.getBlock(hit.x, hit.y, hit.z);
    var info = B.doorInfo(id);
    if (!info) return;
    var by = info.upper ? hit.y - 1 : hit.y;
    world.setBlock(hit.x, by, hit.z, 0);
    world.setBlock(hit.x, by + 1, hit.z, 0);
    audio.breakBlock(B.ID.DOOR);
    if (gameMode === 'survival' && entities) {
      entities.spawnItem(hit.x + 0.5, by + 0.5, hit.z + 0.5, B.ID.DOOR, 1);
    }
    saveDirty = true;
  }

  // ---------------- 木质压力板 ----------------
  var plateKey = null;
  var plateDoorKeys = [];
  var redstoneTimer = 0;
  var buttonTimers = new Map();   // key -> 剩余按下秒数
  var redstoneDoors = new Map();  // 红石开启的门 (key -> {x,by,z})

  function closePlateDoors() {
    for (var i = 0; i < plateDoorKeys.length; i++) {
      var d = plateDoorKeys[i];
      var info = B.doorInfo(world.getBlock(d.x, d.by, d.z));
      if (info && info.open) {
        var ids = B.doorVariantIds(info.orient, false);
        world.setBlock(d.x, d.by, d.z, ids[0]);
        world.setBlock(d.x, d.by + 1, d.z, ids[1]);
      }
    }
    plateDoorKeys = [];
  }

  function updatePressurePlates() {
    if (!world || !player) return;
    var fx = Math.floor(player.pos.x), fy = Math.floor(player.pos.y), fz = Math.floor(player.pos.z);
    if (world.getBlock(fx, fy, fz) !== B.ID.PLATE) {
      if (plateKey) {
        closePlateDoors();
        plateKey = null;
      }
      return;
    }
    var key = fx + ',' + fy + ',' + fz;
    if (plateKey === key) return;
    closePlateDoors();
    plateKey = key;
    for (var dx = -2; dx <= 2; dx++) {
      for (var dz = -2; dz <= 2; dz++) {
        for (var dy = 0; dy <= 1; dy++) {
          var x = fx + dx, y = fy + dy, z = fz + dz;
          var info = B.doorInfo(world.getBlock(x, y, z));
          if (!info || info.open) continue;
          var by = info.upper ? y - 1 : y;
          var ids = B.doorVariantIds(info.orient, true);
          if (world.setBlock(x, by, z, ids[0])) {
            world.setBlock(x, by + 1, z, ids[1]);
            plateDoorKeys.push({ x: x, by: by, z: z });
          }
        }
      }
    }
  }

  function pickBlock(hit) {
    if (!hit || gameMode !== 'creative') return;
    inventory.set(selected, { id: hit.id, count: 64 });
    refreshHotbar();
    showHeldName(true);
    VC.UI.toast('已选取: ' + B.get(hit.id).name);
  }

  // ---------------- 主循环 ----------------
  function frame(now) {
    if (stopped) return;
    root.requestAnimationFrame(frame);
    var dt = (now - lastTime) / 1000;
    lastTime = now;
    if (dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;
    if (weather) weather.update(dt);
    gameClock += dt;
    if (dt > 0) { fpsSum += 1 / dt; fpsCount++; }
    try {
      if (state === 'playing') {
        update(dt);
      } else if ((state === 'inventory' || state === 'furnace' || state === 'chest' || state === 'shulker' || state === 'hopper' || state === 'enchant' || state === 'villager' || state === 'paused' || state === 'dead') && world) {
        if (state === 'inventory' || state === 'furnace' || state === 'chest' || state === 'shulker' || state === 'hopper' || state === 'enchant' || state === 'villager') {
          updateFurnaces(dt);
          if (state === 'furnace') {
            furnaceUiTimer += dt;
            if (furnaceUiTimer > 0.12) {
              furnaceUiTimer = 0;
              VC.UI.refreshFurnace();
            }
          }
        }
        renderWorld();
      }
    } catch (err) {
      fatal(err);
    }
  }

  function update(dt) {
    worldTime = U.mod(worldTime + dt / 600, 1);

    // 视角
    var md = input.consumeMouse();
    if (md[0] || md[1]) {
      player.yaw += md[0] * 0.0022 * settings.sensitivity;
      player.pitch -= md[1] * 0.0022 * settings.sensitivity;
      var lim = Math.PI / 2 - 0.02;
      if (player.pitch > lim) player.pitch = lim;
      if (player.pitch < -lim) player.pitch = -lim;
    }

    // 移动
    var f = (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0);
    var s = (input.isDown('KeyD') ? 1 : 0) - (input.isDown('KeyA') ? 1 : 0);
    var shift = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    var inWaterNow = player.isUnderwater() || player.inWater;
    if (inWaterNow && !wasInWater) audio.splash();
    wasInWater = inWaterNow;

    updateMinecarts(dt);
    updateBoats(dt);
    updateHorseRide(dt);
    if (net) net.update(dt, player);
    applyNetEdits();
    player.blocking = heldId() === VC.Items.ID.SHIELD && !!input.buttons[2];
    player.featherFallMul = armor[3] && VC.Enchant ? VC.Enchant.featherFallingMul(armor[3]) : 1;
    var riding = !!ridingCart || !!ridingBoat || !!ridingHorse;
    player.update(dt, {
      forward: riding ? 0 : f,
      strafe: riding ? 0 : s,
      jump: !riding && input.isDown('Space'),
      descend: !riding && shift && player.fly,
      sprint: !riding && shift && !player.fly
    });
    if (ridingCart) {
      player.pos.x = ridingCart.x;
      player.pos.z = ridingCart.z;
      player.pos.y = ridingCart.y + 0.2;
      player.vel.x = player.vel.y = player.vel.z = 0;
      player.onGround = true;
      player.fallStartY = player.pos.y;
    }

    if (ridingHorse) {
      player.pos.x = ridingHorse.pos.x; player.pos.z = ridingHorse.pos.z; player.pos.y = ridingHorse.pos.y + 1.25;
      player.vel.x = player.vel.y = player.vel.z = 0; player.onGround = true;
    }
    if (ridingBoat) {
      player.pos.x = ridingBoat.x;
      player.pos.z = ridingBoat.z;
      player.pos.y = ridingBoat.y + 0.3;
      player.vel.x = player.vel.y = player.vel.z = 0;
      player.onGround = true;
      player.fallStartY = player.pos.y;
    }
    player.gliding = false;
    var elytraWorn = armor[1] && armor[1].id === VC.Items.ID.ELYTRA;
    if (elytraWorn && !ridingBoat && input.isDown('Space') && !player.onGround && !player.fly && !player.inWater) {
      player.gliding = true;
      player.vel.y = Math.max(player.vel.y, -2.2);
      var glideLook = player.getLook();
      player.vel.x += glideLook.x * 14 * dt;
      player.vel.z += glideLook.z * 14 * dt;
      player.fallStartY = player.pos.y;
    }
    // 受伤事件
    var hurt = player.consumeHurt();
    if (hurt) {
      VC.UI.flashHurt();
      audio.hurt();
      var thornsLv = armorEnchantSum('thorns');
      var meleeCause = hurt.cause === 'zombie' || hurt.cause === 'skeleton' || hurt.cause === 'spider' || hurt.cause === 'pigman' || hurt.cause === 'witherSkeleton' || hurt.cause === 'slime' || hurt.cause === 'enderman' || hurt.cause === 'vindicator' || hurt.cause === 'vex';
      if (thornsLv > 0 && meleeCause && mobs) {
        var tBest = null, tBestD = 3.2 * 3.2;
        for (var ti = 0; ti < mobs.mobs.length; ti++) {
          var tm = mobs.mobs[ti];
          if (tm.dead) continue;
          var tdx = tm.pos.x - player.pos.x, tdz = tm.pos.z - player.pos.z;
          var td = tdx * tdx + tdz * tdz;
          if (td < tBestD) { tBestD = td; tBest = tm; }
        }
        if (tBest) {
          mobs.damageMob(tBest, 1 + thornsLv, tBest.pos.x, tBest.pos.z, { entities: entities });
          if (entities) entities.spawnParticles(tBest.pos.x, tBest.pos.y + 1.0, tBest.pos.z, 0, 25, { color: [0.9, 0.5, 0.5], size: 0.12 });
        }
      }
    }

    // 死亡 / 虚空
    if (player.pos.y < -24) {
      if (gameMode === 'survival') player.damage(999, 'void');
      else { player.respawn(); VC.UI.toast('你掉出了世界, 已传送回出生点'); }
    }
    if (player.dead) { die(player.hurtCause); }

    // 脚步声
    if (player.onGround && player.speed() > 1) {
      stepAccum += player.speed() * dt;
      if (stepAccum > 2.2) { stepAccum = 0; audio.step(); }
    } else if (player.speed() < 0.5) {
      stepAccum = Math.min(stepAccum, 1.6);
    }

    // 生物 AI / 生成 / 燃烧
    attackCd = Math.max(0, attackCd - dt);
    if (mobs) {
      var mobEvents = mobs.update(dt, {
        player: player,
        entities: entities,
        dayLight: renderer.skyState(worldTime).daylight,
        frozen: mobsFrozen
      });
      handleMobEvents(mobEvents);
    }

    // 盔甲耐久
    if (player.consumeArmorHit()) damageArmor();

    // 掉落物 / 粒子
    var pickups = entities.update(dt, player, inventory, null);
    if (pickups.length) {
      audio.pickup();
      refreshHotbar();
      showHeldName(false);
      saveDirty = true;
    }

    // 熔炉
    updateFurnaces(dt);
    // 作物生长
    updateCrops(dt);
    // 村民按需生成
    updateVillagers(dt);
    // 刷怪笼生成
    updateSpawners(dt);
    // TNT 引信
    updateTNT(dt);
    // 漏斗自动传输
    updateHoppers(dt);
    // 压力板开门
    updatePressurePlates();
    // 红石线传播
    updateRedstone(dt);
    updateArrows(dt);

    manageChunks();
    crossbowCd = Math.max(0, crossbowCd - dt);
    updateBow(dt);
    updateFishing(dt);
    updateEggs(dt);
    updatePortal(dt);
    updateXpOrbs(dt);
    updateEnderPearls(dt);
    updateTridents(dt);
    updateFireworks(dt);
    updateEvokerFangs(dt);
    updateDragon(dt);
    updateThunder(dt);
    updateLightning(dt);
    updateWither(dt);
    updateRaid(dt);
    updateOmenAndOutposts(dt);
    updateStructureDiscovery(dt);
    updateWitherSkulls(dt);
    updateShulkerBullets(dt);
    updateWitchBolts(dt);
    updateFireballs(dt);
    updateInteraction(dt);
    renderWorld();
    updateHud(dt);

    saveTimer += dt;
    if (saveTimer > 30) {
      saveTimer = 0;
      saveGame(true);
    }
  }

  function renderWorld() {
    if (!world || !player) return;
    var eye = player.getEye();
    var vd = settings.viewDistance;
    spriteList.length = 0;
    if (entities) entities.collectSprites(spriteList);
    if (mobs) mobs.collectSprites(spriteList);
    for (var fi = 0; fi < fireballs.length; fi++) {
      var fb = fireballs[fi];
      spriteList.push({ x: fb.x, y: fb.y, z: fb.z, box: [0.14, 0.14, 0.14], yaw: 0, color: [1.0, 0.5, 0.12], light: 1.0 });
    }
    if (dragon && !dragon.dead) {
      var wing = Math.sin(dragon.wing) * 0.5;
      spriteList.push({ x: dragon.x, y: dragon.y, z: dragon.z, box: [0.5, 0.5, 1.6], yaw: dragonAngle + Math.PI / 2, color: [0.16, 0.12, 0.22], light: 1.0 });
      spriteList.push({ x: dragon.x - 2.2, y: dragon.y + wing, z: dragon.z, box: [1.8, 0.12, 1.0], yaw: dragonAngle + Math.PI / 2, color: [0.22, 0.14, 0.34], light: 1.0 });
      spriteList.push({ x: dragon.x + 2.2, y: dragon.y - wing, z: dragon.z, box: [1.8, 0.12, 1.0], yaw: dragonAngle + Math.PI / 2, color: [0.12, 0.08, 0.2], light: 1.0 });
      spriteList.push({ x: dragon.x + Math.cos(dragonAngle) * 2.2, y: dragon.y + 0.4, z: dragon.z + Math.sin(dragonAngle) * 2.2, box: [0.5, 0.45, 0.5], yaw: dragonAngle, color: [0.18, 0.12, 0.26], light: 1.0 });
      spriteList.push({ x: dragon.x - Math.cos(dragonAngle) * 1.9, y: dragon.y + 0.55, z: dragon.z - Math.sin(dragonAngle) * 1.9, box: [0.22, 0.12, 0.22], yaw: dragonAngle, color: [0.9, 0.25, 1.0], light: 1.0 });
      spriteList.push({ x: dragon.x + Math.cos(dragonAngle) * 1.7, y: dragon.y + 0.7, z: dragon.z + Math.sin(dragonAngle) * 1.7, box: [0.18, 0.1, 0.18], yaw: dragonAngle, color: [1.0, 0.4, 1.0], light: 1.0 });
    }
    for (var rpid in remotePlayers) {
      var rp = remotePlayers[rpid];
      if (!rp) continue;
      spriteList.push({ x: rp.x, y: rp.y + 1.45, z: rp.z, box: [0.28, 0.28, 0.28], yaw: 0, color: [0.85, 0.65, 0.45], light: 1.0 });
      spriteList.push({ x: rp.x, y: rp.y + 0.9, z: rp.z, box: [0.34, 0.55, 0.22], yaw: 0, color: [0.2, 0.55, 0.9], light: 1.0 });
      spriteList.push({ x: rp.x, y: rp.y + 0.3, z: rp.z, box: [0.26, 0.6, 0.2], yaw: 0, color: [0.2, 0.25, 0.4], light: 1.0 });
    }
    for (var rpid in remotePlayers) {
      var rp = remotePlayers[rpid];
      if (!rp) continue;
      spriteList.push({ x: rp.x, y: rp.y + 1.45, z: rp.z, box: [0.28, 0.28, 0.28], yaw: 0, color: [0.85, 0.65, 0.45], light: 1.0 });
      spriteList.push({ x: rp.x, y: rp.y + 0.9, z: rp.z, box: [0.34, 0.55, 0.22], yaw: 0, color: [0.2, 0.55, 0.9], light: 1.0 });
      spriteList.push({ x: rp.x, y: rp.y + 0.3, z: rp.z, box: [0.26, 0.6, 0.2], yaw: 0, color: [0.2, 0.25, 0.4], light: 1.0 });
    }
    for (var fii = 0; fii < itemFrames.length; fii++) {
      var fr3 = itemFrames[fii];
      var fyaw = Math.atan2(fr3.nx, fr3.nz);
      spriteList.push({ x: fr3.x, y: fr3.y, z: fr3.z, box: [0.36, 0.36, 0.05], yaw: fyaw, color: [0.45, 0.3, 0.16], light: 1.0 });
      var ic = frameItemColor(fr3.item);
      if (ic) spriteList.push({ x: fr3.x + fr3.nx * 0.12, y: fr3.y, z: fr3.z + fr3.nz * 0.12, box: [0.3, 0.3, 0.03], yaw: fyaw, color: ic, light: 1.0 });
    }
    for (var asi = 0; asi < armorStands.length; asi++) {
      var as = armorStands[asi];
      spriteList.push({ x: as.x, y: as.y + 1.0, z: as.z, box: [0.12, 0.9, 0.12], yaw: as.yaw, color: [0.65, 0.48, 0.28], light: 1.0 });
      spriteList.push({ x: as.x, y: as.y + 2.0, z: as.z, box: [0.3, 0.12, 0.12], yaw: as.yaw, color: [0.65, 0.48, 0.28], light: 1.0 });
      var ac = standArmorColor(as.armor.chest && as.armor.chest.id);
      if (ac) spriteList.push({ x: as.x, y: as.y + 1.35, z: as.z, box: [0.3, 0.35, 0.22], yaw: as.yaw, color: ac, light: 1.0 });
      ac = standArmorColor(as.armor.head && as.armor.head.id);
      if (ac) spriteList.push({ x: as.x, y: as.y + 1.85, z: as.z, box: [0.24, 0.24, 0.24], yaw: as.yaw, color: ac, light: 1.0 });
      ac = standArmorColor(as.armor.legs && as.armor.legs.id);
      if (ac) spriteList.push({ x: as.x, y: as.y + 0.85, z: as.z, box: [0.2, 0.5, 0.18], yaw: as.yaw, color: ac, light: 1.0 });
      ac = standArmorColor(as.armor.feet && as.armor.feet.id);
      if (ac) spriteList.push({ x: as.x, y: as.y + 0.35, z: as.z, box: [0.22, 0.2, 0.2], yaw: as.yaw, color: ac, light: 1.0 });
    }
    var fwDay = renderer ? renderer.skyState(worldTime).daylight : 1;
    var fwLight = 1 / Math.max(0.15, fwDay);
    for (var fxb = 0; fxb < fireworkFx.length; fxb++) {
      var fx = fireworkFx[fxb];
      var fxk = fx.life / fx.max;
      var fwCore = fx.color.map(function (c) { return Math.min(1.4, c * fwLight * 1.3); });
      spriteList.push({ x: fx.x, y: fx.y, z: fx.z, box: [0.35, 0.35, 0.35], yaw: 0, color: fwCore, light: 1.0 });
      for (var fxp = 0; fxp < 42; fxp++) {
        var ang = (fxp / 36) * Math.PI * 2 + fxk * 2;
        var rad = 0.4 + (1 - fxk) * 2.4 * (0.4 + ((fxp * 7) % 5) / 5);
        spriteList.push({
          x: fx.x + Math.cos(ang) * rad,
          y: fx.y + Math.sin(ang * 2) * rad * 0.6,
          z: fx.z + Math.sin(ang) * rad,
          box: [0.14, 0.14, 0.14], yaw: 0, color: fx.color.map(function (c) { return Math.min(1.5, c * fwLight); }), light: 1.0
        });
      }
    }
    for (var fwi = 0; fwi < fireworks.length; fwi++) {
      var fw = fireworks[fwi];
      var fwRocketCol = fireworkColor(fw.hue).map(function (c) { return Math.min(1.5, c * fwLight); });
      spriteList.push({ x: fw.x, y: fw.y, z: fw.z, box: [0.08, 0.3, 0.08], yaw: 0, color: fwRocketCol, light: 1.0 });
    }
    for (var tri = 0; tri < thrownTridents.length; tri++) {
      var tr = thrownTridents[tri];
      spriteList.push({ x: tr.x, y: tr.y, z: tr.z, box: [0.04, 0.04, 0.8], yaw: Math.atan2(tr.vx, tr.vz), color: [0.6, 0.75, 0.8], light: 1.0 });
    }
    for (var bi2 = 0; bi2 < beaconBeams.length; bi2++) {
      var bb = beaconBeams[bi2];
      for (var bq = 0; bq < 8; bq++) spriteList.push({ x: bb.x, y: bb.y + bq, z: bb.z, box: [0.12, 0.5, 0.12], yaw: 0, color: [0.35, 1.0, 0.85], light: 1.0 });
    }
    for (var li = 0; li < lightningBolts.length; li++) {
      var lb = lightningBolts[li];
      spriteList.push({ x: lb.x, y: lb.y + 2, z: lb.z, box: [0.08, 4, 0.08], yaw: 0, color: [0.95, 0.95, 1.0], light: 1.0 });
    }
    for (var efi = 0; efi < evokerFangs.length; efi++) {
      var ef = evokerFangs[efi];
      var eh = ef.done ? 0.9 : 0.25;
      spriteList.push({ x: ef.x, y: ef.y + eh * 0.5, z: ef.z, box: [0.12, eh, 0.12], yaw: 0, color: [0.85, 0.8, 0.62], light: 1.0 });
    }
    for (var wi = 0; wi < witchBolts.length; wi++) {
      var wb = witchBolts[wi];
      spriteList.push({ x: wb.x, y: wb.y, z: wb.z, box: [0.14, 0.14, 0.14], yaw: 0, color: [0.65, 0.3, 0.95], light: 1.0 });
    }
    for (var wi = 0; wi < witherSkulls.length; wi++) {
      var wks = witherSkulls[wi];
      spriteList.push({ x: wks.x, y: wks.y, z: wks.z, box: [0.2, 0.2, 0.2], yaw: 0, color: [0.22, 0.15, 0.22], light: 1.0 });
    }
    if (wither && !wither.dead) {
      spriteList.push({ x: wither.x, y: wither.y, z: wither.z, box: [0.7, 0.7, 1.2], yaw: witherAngle, color: [0.18, 0.16, 0.2], light: 1.0 });
      spriteList.push({ x: wither.x - 0.6, y: wither.y + 0.8, z: wither.z, box: [0.4, 0.4, 0.4], yaw: witherAngle, color: [0.25, 0.22, 0.27], light: 1.0 });
      spriteList.push({ x: wither.x + 0.6, y: wither.y + 0.8, z: wither.z, box: [0.4, 0.4, 0.4], yaw: witherAngle, color: [0.25, 0.22, 0.27], light: 1.0 });
      spriteList.push({ x: wither.x, y: wither.y + 1.0, z: wither.z, box: [0.45, 0.45, 0.45], yaw: witherAngle, color: [0.3, 0.25, 0.32], light: 1.0 });
    }
    for (var si = 0; si < shulkerBullets.length; si++) {
      var sb = shulkerBullets[si];
      spriteList.push({ x: sb.x, y: sb.y, z: sb.z, box: [0.12, 0.12, 0.12], yaw: 0, color: [0.8, 0.45, 1.0], light: 1.0 });
    }
    for (var pi = 0; pi < thrownPearls.length; pi++) {
      var pe = thrownPearls[pi];
      spriteList.push({ x: pe.x, y: pe.y, z: pe.z, box: [0.1, 0.1, 0.1], yaw: 0, color: [0.35, 0.95, 0.8], light: 1.0 });
    }
    for (var xi = 0; xi < xpOrbs.length; xi++) {
      var xo = xpOrbs[xi];
      spriteList.push({ x: xo.x, y: xo.y, z: xo.z, box: [0.08, 0.08, 0.08], yaw: 0, color: [0.45, 1.0, 0.3], light: 1.0 });
    }
    for (var ei = 0; ei < thrownEggs.length; ei++) {
      var eg = thrownEggs[ei];
      spriteList.push({ x: eg.x, y: eg.y, z: eg.z, box: [0.07, 0.09, 0.07], yaw: 0, color: [0.96, 0.93, 0.82], light: 1.0 });
    }
    if (fishing) {
      spriteList.push({
        x: fishing.x, y: fishing.y - (fishing.bite ? 0.08 : 0),
        z: fishing.z, box: [0.06, 0.1, 0.06], yaw: 0,
        color: [0.92, 0.24, 0.2], light: 1.0
      });
    }
    for (var bi = 0; bi < boats.length; bi++) {
      var bo = boats[bi];
      spriteList.push({ x: bo.x, y: bo.y + 0.22, z: bo.z, box: [0.55, 0.18, 1.1], yaw: bo.yaw, color: [0.55, 0.38, 0.2], light: 1.0 });
      spriteList.push({ x: bo.x - 0.4, y: bo.y + 0.38, z: bo.z, box: [0.08, 0.18, 0.9], yaw: bo.yaw, color: [0.42, 0.28, 0.14], light: 1.0 });
      spriteList.push({ x: bo.x + 0.4, y: bo.y + 0.38, z: bo.z, box: [0.08, 0.18, 0.9], yaw: bo.yaw, color: [0.42, 0.28, 0.14], light: 1.0 });
    }
    for (var ai = 0; ai < arrows.length; ai++) {
      var ar = arrows[ai];
      spriteList.push({
        x: ar.x, y: ar.y, z: ar.z,
        box: [0.06, 0.06, 0.32],
        yaw: Math.atan2(ar.vx, -ar.vz),
        color: [0.72, 0.6, 0.4],
        light: 1.0
      });
    }
    for (var ci = 0; ci < minecarts.length; ci++) {
      var mc = minecarts[ci];
      spriteList.push({
        x: mc.x, y: mc.y + 0.3, z: mc.z,
        box: [0.55, 0.28, 0.8],
        yaw: 0,
        color: [0.32, 0.34, 0.4],
        light: 1.0
      });
    }
    renderer.render({
      world: world,
      eye: [eye.x, eye.y, eye.z],
      yaw: player.yaw,
      pitch: player.pitch,
      time: worldTime,
      clock: gameClock,
      dimension: world ? world.dimension : 'overworld',
      target: target ? { x: target.x, y: target.y, z: target.z } : null,
      sprites: spriteList,
      underwater: player.isUnderwater(),
      viewDistance: vd,
      fov: settings.fov,
      skipOpaque: renderOpts.skipOpaque,
      skipWater: renderOpts.skipWater,
      skipSky: renderOpts.skipSky,
      fogNear: Math.max(22, (vd - 1) * 15 * 0.6),
      fogFar: vd * 16 * 0.92
    });
  }

  function updateHud(dt) {
    hudTimer += dt;
    if (hudTimer < 0.1) return;
    hudTimer = 0;
    fpsAvg = Math.round(fpsSum / Math.max(1, fpsCount));
    fpsSum = 0;
    fpsCount = 0;
    frameMs = dt > 0 ? (frameMs * 0.9 + dt * 1000 * 0.1) : frameMs;
    var st = renderer.stats;
    var s = heldStack();
    var heldName = s ? VC.Items.name(s.id) : '空';
    VC.UI.updateSurvival({
      mode: gameMode,
      health: player.health,
      hunger: player.hunger,
      air: player.air,
      maxAir: player.maxAir,
      underwater: player.isUnderwater()
    });
    var effText = [];
    if (player.fireResistTimer > 0) effText.push('抗火 ' + Math.ceil(player.fireResistTimer) + 's');
    if (player.speedTimer > 0) effText.push('迅捷 ' + Math.ceil(player.speedTimer) + 's');
    if (player.strengthTimer > 0) effText.push('力量 ' + Math.ceil(player.strengthTimer) + 's');
    if (player.poisonTimer > 0) effText.push('中毒 ' + Math.ceil(player.poisonTimer) + 's');
    if (player.slownessTimer > 0) effText.push('迟缓 ' + Math.ceil(player.slownessTimer) + 's');
    if (player.potionRegenTimer > 0) effText.push('再生 ' + Math.ceil(player.potionRegenTimer) + 's');
    if (player.badOmenTimer > 0) effText.push('不祥之兆 ' + Math.ceil(player.badOmenTimer) + 's');
    if (player.gliding) effText.push('滑翔');
    if (player.blocking) effText.push('举盾');
    var toolText = '';
    var tid = heldId();
    if (tid === VC.Items.ID.COMPASS) {
      var sdx = player.spawn.x - player.pos.x, sdz = player.spawn.z - player.pos.z;
      var ang = Math.atan2(sdx, -sdz);
      var dirs = ['\u5317', '\u4e1c\u5317', '\u4e1c', '\u4e1c\u5357', '\u5357', '\u897f\u5357', '\u897f', '\u897f\u5317'];
      var di = Math.round(ang / (Math.PI / 4));
      di = ((di % 8) + 8) % 8;
      toolText = '\u6307\u5357\u9488 \u00b7 ' + dirs[di] + ' ' + Math.round(Math.hypot(sdx, sdz)) + 'm';
    } else if (tid === VC.Items.ID.CLOCK) {
      var total = Math.floor(worldTime * 1440);
      var hh = Math.floor(total / 60), mm = total % 60;
      toolText = '\u65f6\u949f \u00b7 ' + (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm + (worldTime > 0.25 && worldTime < 0.75 ? ' \u767d\u5929' : ' \u591c\u665a');
    }
    VC.UI.setTool(toolText);
    VC.UI.setEffects(effText.join('  '));
    if (wither && !wither.dead) VC.UI.setBoss('凋灵', wither.health, wither.maxHealth);
    else if (dragon && !dragon.dead) VC.UI.setBoss('末影龙', dragon.health, dragon.maxHealth);
    else if (raid && raid.active) VC.UI.setBoss('袭击 第' + raid.wave + '/' + raid.maxWave + ' 波', 1, 1);
    else VC.UI.setBoss('');
VC.UI.setArmor(armorPoints(), gameMode === 'survival');
    VC.UI.updateHud({
      fps: fpsAvg,
      frameMs: frameMs.toFixed(1),
      pos: player.pos,
      time: worldTime,
      dimension: currentDimension,
      mode: gameMode,
      fly: player.fly,
      speed: player.speed(),
      underwater: player.isUnderwater(),
      viewDistance: settings.viewDistance,
      chunkX: Math.floor(player.pos.x / VC.CS),
      chunkZ: Math.floor(player.pos.z / VC.CS),
      chunks: world.chunks.size,
      drawnChunks: st.chunksDrawn,
      triangles: Math.round(st.triangles),
      sprites: st.spritesDrawn || 0,
      entities: entities ? entities.items.length : 0,
      mobs: mobs ? mobs.count() : 0,
      health: player.health,
      hunger: player.hunger,
      air: player.air,
      heldName: heldName,
      yaw: player.yaw,
      pitch: player.pitch,
      target: target ? (B.get(target.id).name + ' @ ' + target.x + ',' + target.y + ',' + target.z) : '无'
    });
    showHeldName(false);
  }

  // ---------------- 存档 ----------------
  function saveGame(silent) {
    if (!world || !player || !inventory) return false;
    var savePos = ((currentDimension === 'nether' || currentDimension === 'end') && overworldReturn) ? overworldReturn : player.pos;
    var furnacesData = {};
    furnaces.forEach(function (st, key) {
      furnacesData[key] = {
        input: st.input, fuel: st.fuel, output: st.output,
        burn: st.burn, burnMax: st.burnMax, cook: st.cook, lit: st.burn > 0
      };
    });
    var chestsData = {};
    chests.forEach(function (inv, key) {
      chestsData[key] = inv.toJSON();
    });
    var hoppersData = {};
    hoppers.forEach(function (inv, key) {
      hoppersData[key] = inv.toJSON();
    });
    var cropsData = {};
    crops.forEach(function (stage, key) { cropsData[key] = stage; });
    var data = {
      v: 2,
      seed: world.seed,
      time: worldTime,
      mode: gameMode,
      player: {
        x: savePos.x, y: savePos.y, z: savePos.z,
        yaw: player.yaw, pitch: player.pitch, fly: player.fly,
        health: player.health, hunger: player.hunger, air: player.air,
        xp: player.xp, xpLevel: player.xpLevel
      },
      spawn: player.spawn ? { x: player.spawn.x, y: player.spawn.y, z: player.spawn.z } : null,
      inventory: inventory.toJSON(),
      armor: armor.map(function (st) {
        return st ? { id: st.id, count: 1, dur: st.dur } : null;
      }),
      selected: selected,
      edits: world.exportEdits(),
      nether: netherWorld ? netherWorld.exportEdits() : {},
      end: endWorld ? endWorld.exportEdits() : {},
      furnaces: furnacesData,
      chests: chestsData,
      hoppers: hoppersData,
      crops: cropsData,
      savedAt: Date.now()
    };
    var ok = VC.Save.write(data);
    if (!ok && !silent && !saveWarned) {
      saveWarned = true;
      VC.UI.toast('无法保存: 浏览器本地存储不可用');
    }
    if (ok) saveDirty = false;
    return ok;
  }

  root.addEventListener('beforeunload', function () {
    if (world && player) saveGame(true);
  });

  // ---------------- 自动化调试接口 ----------------
  function setupDebugApi() {
    root.__vc = {
      version: '0.96.0',
      stats: function () {
        var st = renderer ? renderer.stats : { chunksDrawn: 0, triangles: 0, spritesDrawn: 0 };
        return {
          state: state,
          seed: world ? world.seed : null,
          mode: gameMode,
          fps: fpsAvg,
          chunks: world ? world.chunks.size : 0,
          drawnChunks: st.chunksDrawn,
          triangles: Math.round(st.triangles),
          sprites: st.spritesDrawn || 0,
          pos: player ? {
            x: Number(player.pos.x.toFixed(2)),
            y: Number(player.pos.y.toFixed(2)),
            z: Number(player.pos.z.toFixed(2))
          } : null,
          spawn: player && player.spawn ? {
            x: Number(player.spawn.x.toFixed(2)),
            y: Number(player.spawn.y.toFixed(2)),
            z: Number(player.spawn.z.toFixed(2))
          } : null,
          yaw: player ? player.yaw : 0,
          pitch: player ? player.pitch : 0,
          fly: player ? player.fly : false,
          health: player ? player.health : 0,
          hunger: player ? player.hunger : 0,
          air: player ? player.air : 0,
          armorPoints: player ? player.armorPoints : 0,
          armor: armor.map(function (st) {
            return st ? { id: st.id, dur: st.dur } : null;
          }),
          heldDurability: heldDurabilityInfo(),
          dead: player ? !!player.dead : false,
          onGround: player ? !!player.onGround : false,
          invuln: player ? player.invuln : 0,
          fallStartY: player ? player.fallStartY : 0,
          falling: player ? !!player.falling : false,
          damageLog: player ? player.damageLog : [],
          hurtCause: player ? player.hurtCause : '',
          time: worldTime,
          selected: selected,
          hotbar: inventory ? inventory.slots.slice(0, 9) : [],
          inventory: inventory ? inventory.toJSON() : null,
          entities: entities ? entities.items.length : 0,
          particles: entities ? entities.particles.length : 0,
          mobCount: mobs ? mobs.count() : 0,
          villagers: mobs ? mobs.count('villager') : 0,
          mobList: mobs ? mobs.summary() : [],
          furnaces: furnaces.size,
          chests: chests.size,
          hoppers: hoppers.size,
          redstoneBlocks: world ? world.redstoneBlocks.size : 0,
          weather: weather ? weather.stats() : null,
          crops: crops.size,
          structures: world ? world.structureCount : 0,
          dungeons: world ? world.dungeonCount : 0,
          mineshafts: world ? world.mineshaftCount : 0,
          spawners: world ? world.spawnerPositions.length : 0,
          tnts: primedTNT.size,
          mining: mining.active ? Number(mining.progress.toFixed(3)) : 0,
          attackCd: Number(attackCd.toFixed(3)),
          mouse0: !!(input && input.buttons[0]),
          targetDist: target ? Number(target.dist.toFixed(2)) : null,
          mobHit: lastMobHit ? { id: lastMobHit.mob.id, dist: Number(lastMobHit.dist.toFixed(2)) } : null,
          target: target ? {
            x: target.x, y: target.y, z: target.z, id: target.id,
            nx: target.nx, ny: target.ny, nz: target.nz, dist: target.dist
          } : null,
          gl: renderer ? renderer.glInfo() : null,
          lastError: lastError,
          ui: {
            start: !$('start').classList.contains('hidden'),
            pause: !$('pause').classList.contains('hidden'),
            hud: !$('hud').classList.contains('hidden'),
            inventory: !$('inventory').classList.contains('hidden'),
            death: !$('death').classList.contains('hidden'),
            fatal: !$('fatal').classList.contains('hidden')
          }
        };
      },
      getBlock: function (x, y, z) { return world ? world.getBlock(x, y, z) : null; },
      lightAt: function (x, y, z) { return (world && world.light) ? world.light.getBlockLight(x, y, z) : 0; },
      skyAt: function (x, y, z) { return world ? (world.isSkyLit(x, y, z) ? 1 : 0) : 0; },
      setBlock: function (x, y, z, id) { return world ? world.setBlock(x, y, z, id) : false; },
      breakBlock: function (x, y, z) { return world ? world.setBlock(x, y, z, 0) : false; },
      furnaces: function () {
        var out = {};
        furnaces.forEach(function (st, key) {
          out[key] = {
            input: st.input, fuel: st.fuel, output: st.output,
            burn: Number(st.burn.toFixed(2)), burnMax: st.burnMax,
            cook: Number(st.cook.toFixed(2)), lit: st.burn > 0
          };
        });
        return out;
      },
      furnaceAt: function (x, y, z) {
        var st = furnaces.get(furnaceKey(x, y, z));
        if (!st) return null;
        return {
          input: st.input, fuel: st.fuel, output: st.output,
          burn: Number(st.burn.toFixed(2)), burnMax: st.burnMax,
          cook: Number(st.cook.toFixed(2)), lit: st.burn > 0
        };
      },
      setFurnaceSlot: function (x, y, z, index, id, count) {
        var st = furnaces.get(furnaceKey(x, y, z));
        if (!st) {
          st = normalizeFurnaceState(null);
          furnaces.set(furnaceKey(x, y, z), st);
        }
        var slot = (id && count > 0) ? { id: id | 0, count: count | 0 } : null;
        if (index === 0) st.input = slot;
        else if (index === 1) st.fuel = slot;
        else if (index === 2) st.output = slot;
        return true;
      },
      openFurnaceAt: function (x, y, z) { openFurnaceAt(x, y, z); return state; },
      closeFurnace: function () { closeFurnace(); return state; },
      chests: function () {
        var out = {};
        chests.forEach(function (inv, key) { out[key] = inv.toJSON(); });
        return out;
      },
      chestAt: function (x, y, z) {
        var inv = chests.get(furnaceKey(x, y, z));
        return inv ? inv.toJSON() : null;
      },
      setChestSlot: function (x, y, z, index, id, count) {
        var key = furnaceKey(x, y, z);
        var inv = chests.get(key);
        if (!inv) { inv = new VC.Inventory(27); chests.set(key, inv); }
        inv.set(index, (id && count > 0) ? { id: id | 0, count: count | 0 } : null);
        saveDirty = true;
        return true;
      },
      placeHopperAt: function (x, y, z) {
        if (!world) return false;
        if (!world.setBlock(x, y, z, B.ID.HOPPER)) return false;
        hoppers.set(furnaceKey(x, y, z), new VC.Inventory(5));
        saveDirty = true;
        return true;
      },
      hopperAt: function (x, y, z) {
        var inv = hoppers.get(furnaceKey(x, y, z));
        return inv ? inv.toJSON() : null;
      },
      setHopperSlot: function (x, y, z, index, id, count) {
        if (!world) return false;
        var inv = getHopper(x, y, z);
        inv.set(index, (id && count > 0) ? { id: id | 0, count: count | 0 } : null);
        saveDirty = true;
        return true;
      },
      doorInfoAt: function (x, y, z) {
        return world ? B.doorInfo(world.getBlock(x, y, z)) : null;
      },
      toggleDoorAt: function (x, y, z) { toggleDoorAt(x, y, z); return true; },
      toggleLeverAt: function (x, y, z) {
        if (!world) return false;
        var id = world.getBlock(x, y, z);
        if (id !== B.ID.LEVER && id !== B.ID.LEVER_ON) return false;
        world.setBlock(x, y, z, id === B.ID.LEVER ? B.ID.LEVER_ON : B.ID.LEVER);
        return true;
      },
      pressButtonAt: function (x, y, z) {
        if (!world) return false;
        if (world.getBlock(x, y, z) !== B.ID.BUTTON) return false;
        world.setBlock(x, y, z, B.ID.BUTTON_ON);
        buttonTimers.set(x + ',' + y + ',' + z, 1.2);
        return true;
      },
      redstoneState: function () {
        if (!world) return null;
        return {
          blocks: Array.from(world.redstoneBlocks),
          doors: Array.from(redstoneDoors.keys())
        };
      },
      hoppers: function () {
        var out = {};
        hoppers.forEach(function (inv, key) { out[key] = inv.toJSON(); });
        return out;
      },
      openChestAt: function (x, y, z) { openChestAt(x, y, z); return state; },
      closeChest: function () { closeChest(); return state; },
      openHopperAt: function (x, y, z) { openHopperAt(x, y, z); return state; },
      closeHopper: function () { closeHopper(); return state; },
      silkTest: function () {
        if (!world || !player) return null;
        var bx = Math.floor(player.pos.x), by = Math.floor(player.pos.y), bz = Math.floor(player.pos.z) - 1;
        world.setBlock(bx, by, bz, B.ID.DIAMOND_ORE);
        inventory.slots[selected] = VC.Items.makeStack(VC.Items.ID.IRON_PICKAXE, 1);
        inventory.slots[selected].ench = { silkTouch: 1 };
        refreshHotbar();
        var before = inventory.countOf(B.ID.DIAMOND_ORE);
        doBreak({ x: bx, y: by, z: bz, id: B.ID.DIAMOND_ORE }, VC.Items.ID.IRON_PICKAXE);
        var dropId = null, dropCount = 0;
        if (entities && entities.items.length) {
          var ie = entities.items[entities.items.length - 1];
          dropId = ie.id; dropCount = ie.count;
          var left = inventory.add(ie.id, ie.count);
          if (left === 0) entities.items.pop();
        }
        return { before: before, block: world.getBlock(bx, by, bz), dropId: dropId, dropCount: dropCount };
      },
      breakBlockAt: function (x, y, z) {
        if (!world) return false;
        var id = world.getBlock(x, y, z);
        if (!id) return false;
        doBreak({ x: x, y: y, z: z, id: id }, heldId());
        return true;
      },
      explodeAt: function (x, y, z) { return explodeAt(x, y, z); },
      growCrops: function (n) { return growCrops(n); },
      crops: function () {
        var out = [];
        crops.forEach(function (stage, key) { out.push({ pos: key, stage: stage }); });
        return out;
      },
      buildHouseNear: function () {
        if (!world || !player) return null;
        var info = world.buildHouseNear(player.pos.x, player.pos.z, 22);
        if (info) saveDirty = true;
        return info;
      },
      buildVillageNear: function () {
        if (!world || !player) return null;
        var info = world.buildVillageNear(player.pos.x, player.pos.z, 26);
        if (info) saveDirty = true;
        return info;
      },
      buildDungeonNear: function () {
        if (!world || !player) return null;
        var info = world.buildDungeonNear(player.pos.x, player.pos.z);
        if (info) saveDirty = true;
        return info;
      },
      buildMineshaftNear: function () {
        if (!world || !player) return null;
        var info = world.buildMineshaftNear(player.pos.x, player.pos.z);
        if (info) saveDirty = true;
        return info;
      },
      mineshafts: function () {
        return world ? { count: world.mineshaftCount } : null;
      },
      dungeons: function () {
        return world ? { count: world.dungeonCount, spawners: world.spawnerPositions.length } : null;
      },
      igniteTNTAt: function (x, y, z, delay) { return igniteTNT(x, y, z, delay || 3); },
      tnts: function () {
        var out = [];
        primedTNT.forEach(function (v) {
          out.push({ x: v.x, y: v.y, z: v.z, t: Number(v.t.toFixed(2)) });
        });
        return out;
      },
      structures: function () {
        return world ? { count: world.structureCount, loot: world.lootChests.size } : null;
      },
      give: function (id, count) { return giveItem(id, count == null ? 1 : count); },
      setHeld: function (id, count) { if (!inventory) return false; inventory.slots[selected] = VC.Items.makeStack(id, count == null ? 1 : count); refreshHotbar(); return true; },
      clearEffects: function () { if (!player) return false; player.poisonTimer = 0; player.slownessTimer = 0; player.fireResistTimer = 0; player.speedTimer = 0; player.strengthTimer = 0; return true; },
      countItem: function (id) { return inventory ? inventory.countOf(id) : 0; },
      heldDurability: function () { return heldDurabilityInfo(); },
      setHeldDurability: function (n) {
        var s = heldStack();
        if (!s) return false;
        var max = VC.Items.maxDurability(s.id);
        if (!max) return false;
        s.dur = Math.max(0, Math.min(max, n | 0));
        refreshHotbar();
        if (state === 'inventory') VC.UI.refreshInventory();
        saveDirty = true;
        return s.dur;
      },
      armorPoints: function () { return armorPoints(); },
      armor: function () {
        return armor.map(function (st) { return st ? { id: st.id, dur: st.dur } : null; });
      },
      setArmorSlot: function (index, id, dur) {
        if (index < 0 || index > 3) return false;
        if (!id) { armor[index] = null; }
        else {
          var st = VC.Items.makeStack(id, 1);
          var max = VC.Items.maxDurability(id);
          st.dur = (dur != null) ? Math.max(1, Math.min(max, dur | 0)) : max;
          armor[index] = st;
        }
        updateArmorPoints();
        refreshHotbar();
        if (state === 'inventory') VC.UI.refreshInventory();
        saveDirty = true;
        return true;
      },
      equip: function (id) {
        if (!inventory) return -1;
        var idx = -1;
        for (var i = 0; i < inventory.slots.length; i++) {
          var s = inventory.slots[i];
          if (s && s.id === id) { idx = i; break; }
        }
        if (idx < 0) return -1;
        if (idx < 9) { selectSlot(idx); return idx; }
        var tmp = inventory.slots[selected];
        inventory.slots[selected] = inventory.slots[idx];
        inventory.slots[idx] = tmp || null;
        refreshHotbar();
        showHeldName(true);
        return selected;
      },
      selectSlot: function (i) { selectSlot(i); return selected; },
      damage: function (amount, cause) { return player ? player.damage(amount, cause || 'debug') : false; },
      clearItem: function (id) { if (!inventory) return 0; var n = inventory.countOf(id | 0); if (n > 0) inventory.remove(id | 0, n); refreshHotbar(); return n; },
      setHealth: function (v) { if (player) player.health = Math.max(0, Math.min(player.maxHealth, v)); return player ? player.health : 0; },
      setHunger: function (v) { if (player) player.hunger = Math.max(0, Math.min(player.maxHunger, v)); return player ? player.hunger : 0; },
      setAir: function (v) { if (player) player.air = Math.max(0, Math.min(player.maxAir, v)); return player ? player.air : 0; },
      sleepAt: function (x, y, z) {
        trySleep({ x: x, y: y, z: z });
        return state;
      },
      setSpawnPoint: function (x, y, z) {
        if (!player) return null;
        player.spawn = { x: Number(x), y: Number(y), z: Number(z) };
        saveDirty = true;
        return player.spawn;
      },
      setMode: function (mode) {
        gameMode = mode === 'survival' ? 'survival' : 'creative';
        if (player) player.setMode(gameMode);
        refreshHotbar();
        return gameMode;
      },
      teleport: function (x, y, z) {
        if (!player) return;
        player.pos.x = x; player.pos.y = y; player.pos.z = z;
        player.vel.x = player.vel.y = player.vel.z = 0;
        player.fixSpawn();
        player.fallStartY = player.pos.y;
        lastChunkX = 999999;
      },
      look: function (yaw, pitch) {
        if (!player) return;
        player.yaw = yaw;
        if (pitch != null) player.pitch = pitch;
      },
      setWeather: function (type) {
        if (weather) weather.set(type);
        return weather ? weather.stats() : null;
      },
      weather: function () { return weather ? weather.stats() : null; },
      setTime: function (t) { worldTime = U.mod(t, 1); },
      getTime: function () { return worldTime; },
      setViewDistance: function (v) {
        settings.viewDistance = U.clamp(Number(v) || 6, 3, 10);
        VC.UI.settings.viewDistance = settings.viewDistance;
        VC.UI._syncSettingsUI();
        buildChunkQueue();
        manageChunks();
        return settings.viewDistance;
      },
      setHud: function (v) { VC.UI.showHud(!!v); return !!v; },
      setRenderOpts: function (o) { renderOpts = o || {}; return renderOpts; },
      toggleFly: function () {
        if (player && gameMode === 'creative') {
          player.fly = !player.fly;
          player.vel.y = 0;
        }
        return player ? player.fly : false;
      },
      pause: function () { openPause(); return state; },
      resume: function () { resumeGame(); return state; },
      openInventory: function () { openInventory(); return state; },
      closeOverlay: function () {
        if (state === 'inventory') closeInventory();
        else if (state === 'furnace') closeFurnace();
        else if (state === 'chest') closeChest();
        else if (state === 'hopper') closeHopper();
        else if (state === 'shulker') closeShulker();
        else if (state === 'enchant') closeEnchant();
        else if (state === 'villager') closeVillager();
        else if (state === 'paused') resumeGame();
        else if (state === 'dead') respawn();
        return state;
      },
      respawn: function () { respawn(); return state; },
      spawnItemEntity: function (id, count) {
        if (!entities || !player) return 0;
        entities.spawnItem(player.pos.x, player.pos.y + 1.2, player.pos.z, id, count || 1);
        return entities.items.length;
      },
      spawnItemAt: function (x, y, z, id, count) {
        if (!entities) return 0;
        entities.spawnItem(x, y, z, id, count || 1, { vx: 0, vy: 0.6, vz: 0 });
        return entities.items.length;
      },
      spawnMob: function (kind, x, y, z) {
        if (!mobs || !player) return null;
        if (x == null) {
          var yaw = player.yaw;
          x = player.pos.x + Math.sin(yaw) * 2.5;
          z = player.pos.z - Math.cos(yaw) * 2.5;
          y = player.pos.y;
        }
        var m = mobs.spawn((typeof kind === 'string' && kind) ? kind : 'pig', x, y, z);
        return m ? m.id : null;
      },
      clearMobs: function () { if (mobs) mobs.clear(); return true; },
      freezeMobs: function (v) { mobsFrozen = !!v; return mobsFrozen; },
      itemList: function () {
        if (!entities) return [];
        var out = [];
        for (var i = 0; i < entities.items.length; i++) {
          var e = entities.items[i];
          out.push({ id: e.id, count: e.count, x: Number(e.x.toFixed(2)), y: Number(e.y.toFixed(2)), z: Number(e.z.toFixed(2)) });
        }
        return out;
      },
      hurtMob: function (id, amount) {
        if (!mobs) return false;
        for (var i = 0; i < mobs.mobs.length; i++) {
          if (mobs.mobs[i].id === id) {
            mobs.damageMob(mobs.mobs[i], amount || 1, player.pos.x, player.pos.z, { entities: entities });
            return true;
          }
        }
        return false;
      },
      shootAtMob: function (id) {
        if (!mobs || !player) return false;
        for (var i = 0; i < mobs.mobs.length; i++) {
          var m = mobs.mobs[i];
          if (m.id !== id || m.dead) continue;
          var eye = player.getEye();
          var tx = m.pos.x - eye.x;
          var ty = (m.pos.y + m.height * 0.5) - eye.y;
          var tz = m.pos.z - eye.z;
          var len = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
          spawnArrow(eye.x, eye.y, eye.z, tx / len, ty / len, tz / len, 30, 9);
          return true;
        }
        return false;
      },
      arrows: function () {
        return arrows.map(function (a) {
          return { x: Number(a.x.toFixed(2)), y: Number(a.y.toFixed(2)), z: Number(a.z.toFixed(2)) };
        });
      },      spawnMinecart: function (x, y, z, axis) {
        var c = spawnMinecartAt(Number(x), Number(y), Number(z), axis || 'x');
        return c.id;
      },
      minecarts: function () {
        return minecarts.map(function (c) {
          return { id: c.id, x: Number(c.x.toFixed(2)), y: Number(c.y.toFixed(2)), z: Number(c.z.toFixed(2)), axis: c.axis, riding: c === ridingCart };
        });
      },
      rideMinecart: function (id) {
        for (var i = 0; i < minecarts.length; i++) {
          if (minecarts[i].id === id) { mountCart(minecarts[i]); return ridingCart ? ridingCart.id : null; }
        }
        return null;
      },
      clearMinecarts: function () { minecarts.length = 0; ridingCart = null; return true; },
      skeletonShoot: function (id) {
        if (!mobs || !player) return false;
        for (var i = 0; i < mobs.mobs.length; i++) {
          var m = mobs.mobs[i];
          if (m.id !== id || m.dead) continue;
          var dx = player.pos.x - m.pos.x;
          var dy = (player.pos.y + 1.0) - (m.pos.y + 1.4);
          var dz = player.pos.z - m.pos.z;
          var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
          spawnArrow(m.pos.x, m.pos.y + 1.4, m.pos.z, dx / len, dy / len, dz / len, 20, 4, true);
          return true;
        }
        return false;
      },      dismountMinecart: function () { dismountCart(); return true; },      castFishingAt: function (x, y, z) { return castFishingAt(Number(x), Number(y), Number(z)); },
      fishing: function () {
        return fishing ? { x: Number(fishing.x.toFixed(2)), y: Number(fishing.y.toFixed(2)), z: Number(fishing.z.toFixed(2)), bite: fishing.bite, timer: Number(fishing.timer.toFixed(2)) } : null;
      },
      forceFishBite: function () {
        if (!fishing) return false;
        fishing.timer = 0;
        fishing.bite = true;
        return true;
      },
      reelFishing: function () { return reelFishing(); },      repairHeld: function () { return tryRepairHeld(); },
      combineHeld: function () { return tryAnvilUse(); },
      enchantDuplicate: function (type, level) {
        var st = heldStack();
        if (!st) return -1;
        for (var i = 0; i < inventory.slots.length; i++) {
          if (i === selected) continue;
          var other = inventory.slots[i];
          if (other && other.id === st.id) {
            if (!other.ench) other.ench = {};
            other.ench[type] = Math.max(0, Math.min(3, level | 0));
            return i;
          }
        }
        return -1;
      },
      anvilQuote: function () { return heldStack() && VC.Anvil ? VC.Anvil.quote(heldStack()) : null; },      throwEgg: function (force) { return throwEgg(!!force); },
      eggs: function () { return thrownEggs.map(function (e) { return { x: Number(e.x.toFixed(2)), y: Number(e.y.toFixed(2)), z: Number(e.z.toFixed(2)) }; }); },      attackMobById: function (id) {
        if (!mobs) return null;
        for (var i = 0; i < mobs.mobs.length; i++) {
          if (mobs.mobs[i].id === id) { attackMob(mobs.mobs[i]); return mobs.mobs[i]; }
        }
        return null;
      },
      waterEnchants: function () { return { respiration: player.respirationLevel || 0, depthStrider: player.depthStriderLevel || 0, air: Number((player.air || 0).toFixed(1)), underwater: player.isUnderwater() }; },
      setAir: function (v) { player.air = Math.max(0, Math.min(player.maxAir, Number(v) || 0)); return player.air; },
      setArmorEnchant: function (slot, type, level) {
        var st = armor[slot];
        if (!st) return false;
        if (!st.ench) st.ench = {};
        st.ench[type] = Math.max(0, Math.min(5, level | 0));
        updateArmorEnchantLevels();
        saveDirty = true;
        return true;
      },
      tameCat: function (id) {
        if (!mobs) return false;
        for (var i = 0; i < mobs.mobs.length; i++) {
          if (mobs.mobs[i].id === id) return mobs.tameMob(mobs.mobs[i]);
        }
        return false;
      },
      tameWolf: function (id) {
        if (!mobs) return false;
        for (var i = 0; i < mobs.mobs.length; i++) {
          if (mobs.mobs[i].id === id) return mobs.tameMob(mobs.mobs[i]);
        }
        return false;
      },
      forceChickenEgg: function (id) {
        if (!mobs || !entities) return false;
        for (var i = 0; i < mobs.mobs.length; i++) {
          var m = mobs.mobs[i];
          if (m.id === id && m.kind === 'chicken') {
            entities.spawnItem(m.pos.x, m.pos.y + 0.4, m.pos.z, VC.Items.ID.EGG, 1);
            return true;
          }
        }
        return false;
      },      portalDebug: function () {
        var fx = Math.floor(player.pos.x), fy = Math.floor(player.pos.y + 0.1), fz = Math.floor(player.pos.z);
        var hy = Math.floor(player.pos.y + 1.4);
        return {
          state: state, timer: Number(portalTimer.toFixed(2)), cooldown: Number(portalCooldown.toFixed(2)),
          feet: world.getBlock(fx, fy, fz), head: world.getBlock(fx, hy, fz),
          pos: { x: Number(player.pos.x.toFixed(2)), y: Number(player.pos.y.toFixed(2)), z: Number(player.pos.z.toFixed(2)) }
        };
      },      dimension: function () { return currentDimension; },
      buildPortalAt: function (x, y, z, axis) {
        return buildPortalPlane(x | 0, y | 0, z | 0, axis === 'z' ? 'z' : 'x');
      },
      enterNether: function () { switchDimension('nether'); return currentDimension; },
      exitNether: function () { switchDimension('overworld'); return currentDimension; },
      netherFortress: function () { return netherFortressPos; },
      netherStats: function () {
        return { dimension: currentDimension, nether: !!netherWorld, pos: { x: player.pos.x, y: player.pos.y, z: player.pos.z } };
      },
      spawnXpOrb: function (x, y, z, n) { spawnXpOrb(Number(x), Number(y), Number(z), n || 1); return xpOrbs.length; },
      xpOrbs: function () { return xpOrbs.map(function (o) { return { x: Number(o.x.toFixed(2)), y: Number(o.y.toFixed(2)), z: Number(o.z.toFixed(2)), amount: o.amount }; }); },
      fireballs: function () { return fireballs.map(function (f) { return { x: Number(f.x.toFixed(2)), y: Number(f.y.toFixed(2)), z: Number(f.z.toFixed(2)) }; }); },
      shootCrossbow: function () { return shootCrossbow(); },
      bowTest: function (id) {
        var slot = 20;
        inventory.slots[slot] = VC.Items.makeStack(VC.Items.ID.ARROW, 16);
        inventory.slots[selected] = VC.Items.makeStack(VC.Items.ID.BOW, 1);
        inventory.slots[selected].ench = { power: 3, flame: 1 };
        refreshHotbar();
        var target = null;
        if (mobs) {
          for (var bi = 0; bi < mobs.mobs.length; bi++) {
            var bm = mobs.mobs[bi];
            if (bm.dead) continue;
            if (id != null ? bm.id === id : bm.kind === 'cow') { target = bm; break; }
          }
        }
        if (target) {
          var look0 = player.getLook();
          target.pos.x = player.pos.x + look0.x * 4;
          target.pos.y = player.pos.y + 1.0;
          target.pos.z = player.pos.z + look0.z * 4;
          target.vel.x = 0; target.vel.y = 0; target.vel.z = 0;
          var bdx = target.pos.x - player.pos.x;
          var bdz = target.pos.z - player.pos.z;
          var bdy = (target.pos.y + target.height * 0.5) - (player.pos.y + 1.62);
          player.yaw = Math.atan2(bdx, -bdz);
          player.pitch = Math.atan2(bdy, Math.hypot(bdx, bdz) || 1);
        }
        return (function () {
          var bowOk = shootArrow(1);
          var lastA = arrows[arrows.length - 1];
          return bowOk && lastA ? { ok: true, dmg: lastA.dmg, flame: !!lastA.flame, knockback: lastA.knockback || 0 } : { ok: false };
        })();
      },
      shootBow: function (c) { return shootArrow(Math.max(0.2, Math.min(1, Number(c) || 1))); },
      crossbowCd: function () { return Number(crossbowCd.toFixed(2)); },
      drinkPotion: function () { var st = heldStack(); return st && VC.Items.get(st.id) && VC.Items.get(st.id).potion ? usePotion(st) : false; },
      blocking: function () { return { blocking: !!player.blocking }; },
      gliding: function () { return { gliding: !!player.gliding, vy: Number(player.vel.y.toFixed(2)), onGround: !!player.onGround }; },
      effects: function () { return { fireResist: Number((player.fireResistTimer || 0).toFixed(1)), speed: Number((player.speedTimer || 0).toFixed(1)), strength: Number((player.strengthTimer || 0).toFixed(1)), poison: Number((player.poisonTimer || 0).toFixed(1)), slowness: Number((player.slownessTimer || 0).toFixed(1)), regen: Number((player.potionRegenTimer || 0).toFixed(1)) }; },
      fillBucket: function (kind) { return fillBucket(kind === 'lava' ? 'lava' : 'water'); },
      placeBucketAt: function (x, y, z) {
        var st = heldStack();
        if (!st) return false;
        var liquid = st.id === VC.Items.ID.WATER_BUCKET ? B.ID.WATER : (st.id === VC.Items.ID.LAVA_BUCKET ? B.ID.LAVA : 0);
        if (!liquid) return false;
        if (!world.setBlock(x | 0, y | 0, z | 0, liquid)) return false;
        inventory.set(selected, { id: VC.Items.ID.BUCKET, count: 1 });
        refreshHotbar(); saveDirty = true; return true;
      },
      throwPearl: function () { return throwEnderPearl(); },
      pearls: function () { return thrownPearls.map(function (e) { return { x: Number(e.x.toFixed(2)), y: Number(e.y.toFixed(2)), z: Number(e.z.toFixed(2)) }; }); },
      enterEnd: function () { enterEnd(); return currentDimension; },
      exitEnd: function () { exitEnd(); return currentDimension; },
      buildEndPortalAt: function (x, y, z) {
        for (var w = 0; w < 2; w++) for (var h = 0; h < 3; h++) world.setBlock((x | 0) + w, (y | 0) + h, z | 0, B.ID.END_PORTAL);
        return true;
      },
      endStats: function () { return { dimension: currentDimension, end: !!endWorld, pos: { x: player.pos.x, y: player.pos.y, z: player.pos.z } }; },
      dragon: function () { return dragon ? { health: dragon.health, max: dragon.maxHealth, dead: dragon.dead, x: Number(dragon.x.toFixed(1)), y: Number(dragon.y.toFixed(1)), z: Number(dragon.z.toFixed(1)) } : null; },
      damageDragon: function (n) { return damageDragon(n || 10); },
      spawnDragon: function () { return !!spawnDragon(); },
      poseDragon: function (x, y, z) {
        if (!dragon) return false;
        dragonPaused = true;
        dragon.x = Number(x); dragon.y = Number(y); dragon.z = Number(z);
        return true;
      },
      resumeDragon: function () { dragonPaused = false; return true; },
      endCity: function () { return endCityPos; },
      shulkerBullets: function () { return shulkerBullets.length; },
      openShulker: function () { openShulker(); return state; },
      closeShulker: function () { closeShulker(); return state; },
      heldShulker: function () { var st = heldStack(); return st && st.id === VC.Items.ID.SHULKER_BOX ? (st.shulker || []) : null; },
      spawnBoat: function (x, y, z, yaw) { var b = spawnBoatAt(Number(x), Number(y), Number(z), Number(yaw) || 0); return b.id; },
      boats: function () { return boats.map(function (b) { return { id: b.id, x: Number(b.x.toFixed(2)), y: Number(b.y.toFixed(2)), z: Number(b.z.toFixed(2)), riding: b === ridingBoat }; }); },
      rideBoat: function (id) { for (var i = 0; i < boats.length; i++) if (boats[i].id === id) { mountBoat(boats[i]); return true; } return false; },
      dismountBoat: function () { dismountBoat(); return true; },
      witchBolts: function () { return witchBolts.length; },
      ghastShots: function () { return ghastShots; },
      setGhastYaw: function (v) { if (!mobs) return false; for (var i = 0; i < mobs.mobs.length; i++) { if (mobs.mobs[i].kind === 'ghast') mobs.mobs[i].yaw = Number(v) || 0; } return true; },
      setGhastCd: function (v) { if (!mobs) return false; for (var i = 0; i < mobs.mobs.length; i++) { if (mobs.mobs[i].kind === 'ghast') mobs.mobs[i].attackCd = Number(v) || 0; } return true; },
      ghastInfo: function () { if (!mobs) return null; for (var i = 0; i < mobs.mobs.length; i++) { var g = mobs.mobs[i]; if (g.kind === 'ghast') return { id: g.id, health: g.health, attackCd: Number((g.attackCd || 0).toFixed(2)), x: Number(g.pos.x.toFixed(1)), y: Number(g.pos.y.toFixed(1)), z: Number(g.pos.z.toFixed(1)), dead: !!g.dead }; } return null; },
      clearProjectiles: function () { fireballs = []; witchBolts = []; shulkerBullets = []; thrownPearls = []; return true; },
      revive: function () { if (state === 'dead') { player.respawn(); VC.UI.hideDeath(); state = 'playing'; input.enabled = true; } player.health = player.maxHealth; return state; },
      testSlimeDrop: function () { if (!mobs) return []; var m = mobs.spawn('slime', player.pos.x + 2, player.pos.y + 1, player.pos.z); return m ? mobs.kill(m, { entities: entities }) : []; },
      killFirstMob: function (kind) { if (!mobs) return []; for (var i = 0; i < mobs.mobs.length; i++) { if (mobs.mobs[i].kind === kind) return mobs.kill(mobs.mobs[i], { entities: entities }); } return []; },
      killMob: function (id) { if (!mobs) return []; for (var i = 0; i < mobs.mobs.length; i++) { if (mobs.mobs[i].id === id) return mobs.kill(mobs.mobs[i], { entities: entities }); } return []; },
      rideHorse: function (id) { if (!mobs) return false; for (var i = 0; i < mobs.mobs.length; i++) { if (mobs.mobs[i].id === id) { mountHorse(mobs.mobs[i]); return true; } } return false; },
      dismountHorse: function () { dismountHorse(); return true; },
      saddleHorse: function (id) { if (!mobs) return false; for (var i = 0; i < mobs.mobs.length; i++) { if (mobs.mobs[i].id === id) { mobs.mobs[i].saddled = true; return true; } } return false; },
      summonWither: function (x, y, z) { if (!world) return false; var hit = { x: Math.floor(x), y: Math.floor(y), z: Math.floor(z), id: B.ID.SOUL_SAND }; if (!wither) { trySummonWither(hit); } else return false; return !!wither; },
      wither: function () { return wither ? { health: wither.health, max: wither.maxHealth, dead: wither.dead } : null; },
      witherPos: function () { return wither ? { x: Number(wither.x.toFixed(1)), y: Number(wither.y.toFixed(1)), z: Number(wither.z.toFixed(1)) } : null; },
      damageWither: function (n) { return damageWither(n || 10); },
      witherSkulls: function () { return witherSkulls.length; },
      thunderStrikes: function () { return thunderStrikes; },
      lightning: function () { return lightningBolts.length; },
      throwTrident: function () { return throwTrident(); },
      tridents: function () { return thrownTridents.length; },
      brewTest: function () { inventory.slots[selected] = VC.Items.makeStack(VC.Items.ID.WATER_BOTTLE, 1); var backup = inventory.slots[20]; inventory.slots[20] = VC.Items.makeStack(VC.Items.ID.SUGAR, 1); refreshHotbar(); var ok = brewAt({ x: Math.floor(player.pos.x), y: Math.floor(player.pos.y), z: Math.floor(player.pos.z) }); if (backup) inventory.slots[20] = backup; else inventory.slots[20] = null; return ok; },
      brewAt: function (x, y, z) { return brewAt({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) }); },
      activateBeaconAt: function (x, y, z) { return activateBeacon({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) }); },
      beacons: function () { return beaconBeams.length; },
      clearBeacons: function () { beaconBeams = []; return true; },
      forceThunderStrike: function () { thunderStrikes++; var lx = player.pos.x, lz = player.pos.z - 4; lightningBolts.push({ x: lx, y: player.pos.y, z: lz, life: 0.5 }); if (entities) entities.spawnParticles(lx, player.pos.y + 1, lz, 40, 10, { color: [0.95, 0.95, 1.0], size: 0.15 }); return true; },
      strikeLightning: function () { var lx = player.pos.x, lz = player.pos.z - 4; lightningBolts.push({ x: lx, y: player.pos.y, z: lz, life: 0.5 }); if (entities) entities.spawnParticles(lx, player.pos.y + 1, lz, 60, 14, { color: [0.95, 0.95, 1.0], size: 0.15 }); return true; },
      placeArmorStand: function (x, y, z) { var st = spawnArmorStandAt(Number(x), Number(y), Number(z), player.yaw); return st.id; },
      standEquip: function (id, slot, itemId) { for (var i = 0; i < armorStands.length; i++) if (armorStands[i].id === id) { var st = armorStands[i]; st.armor[slot] = { id: itemId, count: 1 }; return true; } return false; },
      armorStands: function () { return armorStands.map(function (a) { return { id: a.id, x: a.x, y: a.y, z: a.z, armor: a.armor }; }); },
      placeFrame: function (x, y, z, nx, ny, nz) { var f = placeItemFrame(Number(x), Number(y), Number(z), Number(nx) || 0, Number(ny) || 0, Number(nz) || -1); return f.id; },
      framePut: function (id, itemId) { for (var i = 0; i < itemFrames.length; i++) if (itemFrames[i].id === id) { itemFrames[i].item = itemId; return true; } return false; },
      frames: function () { return itemFrames.map(function (f) { return { id: f.id, x: f.x, y: f.y, z: f.z, item: f.item }; }); },
      netChest: function (key) { var inv = chests.get(String(key)); return inv ? inv.toJSON() : null; },
      mpConnect: function (url) { initNet(url); return !!net; },
      mpStatus: function () { return { connected: net ? net.connected : false, id: net ? net.id : null, remote: Object.keys(remotePlayers).length, pending: netPendingEdits.length }; },
      remotePlayers: function () { return remotePlayers; },
      buildMansionNear: function (x, z, y) { return world && world.buildMansionNear ? world.buildMansionNear(x, z, y) : null; },
      mansions: function () { return world && world.mansions ? world.mansions.length : 0; },
      buildIglooNear: function (x, z, y) { return world && world.buildIglooNear ? world.buildIglooNear(x, z, y) : null; },
      igloos: function () { return world && world.igloos ? world.igloos.length : 0; },
      buildOutpostNear: function (x, z, y) { return world && world.buildPillagerOutpostNear ? world.buildPillagerOutpostNear(x, z, y) : null; },
      outposts: function () { return world && world.outposts ? world.outposts.length : 0; },
      buildDesertTempleAt: function (x, z, y) { return world && world._buildDesertTemple ? world._buildDesertTemple(Math.round(x), Math.round(z), Math.round(y), true) : null; },
      buildDesertTempleNear: function (px, pz) { return world && world.buildDesertTempleNear ? world.buildDesertTempleNear(px, pz) : null; },
      desertTemples: function () { return world && world.desertTemples ? world.desertTemples.length : 0; },
      startRaid: function () { return startRaid(); },
      clearRaid: function () { raid = null; VC.UI.setBoss(''); return true; },
      raidStatus: function () { return raid ? { active: raid.active, wave: raid.wave, maxWave: raid.maxWave, alive: raidAlive() } : null; },
      killRaid: function () { if (!mobs) return 0; var n = 0; for (var i = 0; i < mobs.mobs.length; i++) { var m = mobs.mobs[i]; if (!m.dead && m.raid) { mobs.kill(m, { entities: entities }); n++; } } return n; },
      discoverStructure: function (kind) { return discoverStructure(kind || 'igloo'); },
      structureDiscoverCd: function () { return Number(structureDiscoverCd.toFixed(1)); },
      addVillageHere: function () { if (!world || !world.villageSpawns) return null; var v = { x: player.pos.x + 2, y: player.pos.y + 1.001, z: player.pos.z }; world.villageSpawns.push(v); return v; },
      giveOmen: function (sec) { player.badOmenTimer = Number(sec) || 30; return player.badOmenTimer; },
      omen: function () { return Number((player.badOmenTimer || 0).toFixed(1)); },
      evokerSummonNow: function (id) {
        if (!mobs) return 0;
        var src = null;
        for (var i = 0; i < mobs.mobs.length; i++) {
          if (mobs.mobs[i].kind === 'evoker' && !mobs.mobs[i].dead && (id == null || mobs.mobs[i].id === id)) { src = mobs.mobs[i]; break; }
        }
        if (!src) return 0;
        var n = 0;
        for (var v = 0; v < 2; v++) {
          var vm = mobs.spawn('vex', src.pos.x + (v === 0 ? -1.2 : 1.2), src.pos.y + 1.6, src.pos.z - 0.8);
          if (vm) n++;
        }
        return n;
      },
      spawnVex: function () { var m = mobs.spawn('vex', player.pos.x + 2, player.pos.y + 2, player.pos.z - 2); return m ? m.id : null; },
      spawnEvoker: function () { var m = mobs.spawn('evoker', player.pos.x + 4, player.pos.y + 1, player.pos.z - 4); return m ? m.id : null; },
      evokerFangs: function () { return evokerFangs.map(function (f) { return { x: Number(f.x.toFixed(2)), z: Number(f.z.toFixed(2)), done: f.done }; }); },
      spawnCaptain: function () { var m = spawnCaptainAt(player.pos.x + 2, player.pos.z - 3); return m ? m.id : null; },
      nearestVillage: function () { return nearestVillageSpawn(); },
      outpostCount: function () { return world && world.outposts ? world.outposts.length : 0; },
      launchFirework: function () { return launchFirework(); },
      fireworks: function () { return fireworks.length; },
      fireworkFx: function () { return fireworkFx.map(function (f) { return { x: Number(f.x.toFixed(2)), y: Number(f.y.toFixed(2)), z: Number(f.z.toFixed(2)), life: Number(f.life.toFixed(2)) }; }); },
      fireworkBursts: function () { return fireworkBursts; },
      spawnXpOrb: function (x, y, z, n) { spawnXpOrb(Number(x), Number(y), Number(z), Math.max(1, Number(n) || 5)); return true; },
      mendGear: function (n) { return mendGear(n || 5); },
      itemEntities: function () { return entities ? entities.items.map(function (i) { return { id: i.id, count: i.count }; }) : []; },
      giveXp: function (n) { player.addXp(n || 0); refreshXp(); return { xp: player.xp, level: player.xpLevel }; },
      xp: function () { return { xp: player.xp, level: player.xpLevel }; },
      openEnchantAt: function (x, y, z) { openEnchantAt(x, y, z); return state; },
      closeEnchant: function () { closeEnchant(); return state; },
      enchantHeld: function () {
        var st = heldStack();
        return st ? { id: st.id, ench: st.ench || {}, name: VC.Items.name(st.id) } : null;
      },
      enchantOptions: function () { return enchantContext ? enchantContext.options : null; },
      setHeldEnchant: function (type, level) {
        var st = heldStack();
        if (!st) return false;
        if (!st.ench) st.ench = {};
        st.ench[type] = Math.max(0, Math.min(3, level | 0));
        refreshHotbar();
        return true;
      },      feedMob: function (id) {
        if (!mobs) return null;
        for (var i = 0; i < mobs.mobs.length; i++) {
          var m = mobs.mobs[i];
          if (m.id !== id || m.dead) continue;
          var res = mobs.feed(m);
          if (res.ok && entities) {
            entities.spawnParticles(m.pos.x, m.pos.y + 0.8, m.pos.z, 40, 10,
              { color: [1.0, 0.42, 0.62], size: 0.14 });
          }
          return { ok: res.ok, baby: res.baby ? res.baby.id : null };
        }
        return null;
      },
      ageMobs: function (sec) {
        if (!mobs) return null;
        mobs.ageMobs(sec || 1);
        return mobs.summary();
      },
      spawnVillager: function () {
        if (!mobs || !player) return null;
        var yaw = player.yaw;
        var m = mobs.spawn('villager',
          player.pos.x + Math.sin(yaw) * 2.5,
          player.pos.y,
          player.pos.z - Math.cos(yaw) * 2.5);
        return m ? m.id : null;
      },
      villagers: function () {
        if (!mobs) return [];
        var out = [];
        for (var i = 0; i < mobs.mobs.length; i++) {
          var m = mobs.mobs[i];
          if (!m.dead && m.kind === 'villager') {
            out.push({ id: m.id, x: Number(m.pos.x.toFixed(2)), y: Number(m.pos.y.toFixed(2)), z: Number(m.pos.z.toFixed(2)) });
          }
        }
        return out;
      },
      villageSpawns: function () { return world ? world.villageSpawns.length : 0; },
      nearestVillager: function () {
        if (!mobs || !player) return null;
        var best = null, bd = 1e9;
        for (var i = 0; i < mobs.mobs.length; i++) {
          var m = mobs.mobs[i];
          if (m.dead || m.kind !== 'villager') continue;
          var dx = m.pos.x - player.pos.x, dz = m.pos.z - player.pos.z;
          var d = dx * dx + dz * dz;
          if (d < bd) { bd = d; best = m; }
        }
        return best ? { id: best.id, dist: Number(Math.sqrt(bd).toFixed(2)) } : null;
      },
      villagerOffers: function (id) {
        if (!mobs || !VC.Trading) return null;
        var m = null;
        for (var i = 0; i < mobs.mobs.length; i++) {
          if (mobs.mobs[i].kind === 'villager' && !mobs.mobs[i].dead && (id == null || mobs.mobs[i].id === id)) {
            m = mobs.mobs[i];
            break;
          }
        }
        if (!m) return null;
        var prof = m.profession || 'farmer';
        var level = m.level || 1;
        return {
          id: m.id,
          profession: prof,
          level: level,
          trades: m.tradeCount || 0,
          offers: VC.Trading.offersFor(villagerSeed(m), prof, level)
        };
      },
      tradeOffers: function () { return tradeContext ? tradeContext.offers : null; },
      openVillager: function (id) {
        if (!mobs) return null;
        for (var i = 0; i < mobs.mobs.length; i++) {
          var m = mobs.mobs[i];
          if (!m.dead && (m.kind === 'villager' || m.kind === 'trader') && (id == null || m.id === id)) {
            openVillager(m);
            return { state: state, id: m.id };
          }
        }
        return null;
      },
      tradeOffer: function (i) { tradeOffer(i | 0); return true; },
      closeVillager: function () { closeVillager(); return state; },
      craft: function () {
        if (!VC.Crafting) return null;
        return VC.Crafting.match(VC.UI.craftGrid);
      },
      save: function () { return saveGame(true); },
      load: function () { return VC.Save.read(); },
      hasSave: function () { return VC.Save.hasSave(); },
      setPixelRatio: function (n) { root.devicePixelRatio = n; },
      renderNow: function () { if (world && player) { renderWorld(); return true; } return false; },
      debug: function () { return debugInfo; }
    };
  }

  // 兼容性: 若页面已加载完成立即初始化
  if (root.document.readyState === 'loading') {
    root.document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
