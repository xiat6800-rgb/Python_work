/* ============================================================
   HEW — canvas.js
   仕様決定事項 2章・3章 に対応：
   ・キャンバスは 1,024×1,024px 固定、最大10レイヤー
   ・元に戻す・やり直しは作品全体で直近50操作
   ・ペンを離した時点とレイヤー操作完了時に IndexedDB へ一時保存
   ・合成PNG と全レイヤーZIP の両方が保存できた時点で正式保存成功
   ============================================================ */
(function () {
  'use strict';

  const SIZE = 1024;          // 仕様：1,024×1,024px 固定
  const MAX_LAYERS = 10;      // 仕様：最大10レイヤー
  const MAX_HISTORY = 50;     // 仕様：直近50操作
  const PEN_TYPES = [
    { id: 'gpen',   label: 'Gペン',    color: '#1b1b1b', size: 6,  alpha: 1,   blur: 0,  erase: false },
    { id: 'maru',   label: '丸ペン',   color: '#1b1b1b', size: 16, alpha: .72, blur: 0,  erase: false },
    { id: 'blur',   label: 'ぼかし',   color: '#1b1b1b', size: 34, alpha: .45, blur: 20, erase: false },
    { id: 'eraser', label: '消しゴム', color: '#000000', size: 44, alpha: 1,   blur: 0,  erase: true  }
  ];
  const SWATCHES = ['#1b1b1b', '#5b5b5b', '#c8342a', '#e07a3c', '#e8c33a', '#15705f',
                    '#1b3a5f', '#3b6fb5', '#7a4b8c', '#c76b8f', '#8b5a2b', '#ffffff'];
  const DURATIONS = [
    { sec: 10,  label: '10秒' },
    { sec: 30,  label: '30秒' },
    { sec: 60,  label: '1分' },
    { sec: 300, label: '5分' }
  ];

  const state = {
    layers: [],
    activeIndex: 0,
    history: [],
    redoStack: [],
    pen: PEN_TYPES[0],
    color: '#1b1b1b',
    size: 6,
    layerOpacity: 1,
    deadline: 0,
    duration: 60,
    frozen: false,
    saved: false,
    drawing: false,
    current: null,
    tempId: 'hew.draw.session'
  };

  const el = {};
  const ctx = {};

  /* ---------- IndexedDB（端末への一時保存） ---------- */
  /* IndexedDB 封装：画布图层与编辑履历的临时保存 */
  function openDB() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('IndexedDB を利用できません')); return; }
      const req = indexedDB.open('hew_draw', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('sessions')) db.createObjectStore('sessions');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function idbPut(key, value) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('sessions', 'readwrite');
        tx.objectStore('sessions').put(value, key);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return true;
    } catch (e) { return false; }
  }
  async function idbGet(key) {
    try {
      const db = await openDB();
      const value = await new Promise((resolve, reject) => {
        const tx = db.transaction('sessions', 'readonly');
        const req = tx.objectStore('sessions').get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return value;
    } catch (e) { return null; }
  }
  async function idbDel(key) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('sessions', 'readwrite');
        tx.objectStore('sessions').delete(key);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return true;
    } catch (e) { return false; }
  }

  /* ---------- レイヤー ---------- */
  /* 图层：每层一个离屏 canvas + 一串笔画数据 */
  function createLayer(name, index) {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE; canvas.height = SIZE;
    return {
      id: 'L' + Date.now() + '-' + index,
      name: name,
      visible: true,
      opacity: 1,
      strokes: [],
      canvas: canvas,
      ctx: canvas.getContext('2d')
    };
  }
  function renderLayer(layer) {
    const c = layer.ctx;
    c.clearRect(0, 0, SIZE, SIZE);
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    layer.strokes.forEach((st) => drawStroke(c, st));
    c.restore();
  }
  function drawStroke(c, st) {
    if (!st.points.length) return;
    c.save();
    c.globalAlpha = st.alpha;
    c.strokeStyle = st.color;
    c.fillStyle = st.color;
    c.lineWidth = st.size;
    if (st.blur) { c.shadowBlur = st.blur; c.shadowColor = st.color; }
    if (st.erase) {
      c.globalCompositeOperation = 'destination-out';
      c.globalAlpha = 1;
    }
    c.beginPath();
    const p = st.points;
    c.moveTo(p[0].x, p[0].y);
    if (p.length === 1) {
      c.arc(p[0].x, p[0].y, st.size / 2, 0, Math.PI * 2);
      c.fill();
    } else {
      for (let i = 1; i < p.length - 1; i++) {
        const mx = (p[i].x + p[i + 1].x) / 2;
        const my = (p[i].y + p[i + 1].y) / 2;
        c.quadraticCurveTo(p[i].x, p[i].y, mx, my);
      }
      c.lineTo(p[p.length - 1].x, p[p.length - 1].y);
      c.stroke();
    }
    c.restore();
  }
  function composite() {
    ctx.main.clearRect(0, 0, SIZE, SIZE);
    state.layers.forEach((layer) => {
      if (!layer.visible) return;
      ctx.main.globalAlpha = layer.opacity;
      ctx.main.drawImage(layer.canvas, 0, 0);
    });
    ctx.main.globalAlpha = 1;
  }

  /* ---------- 履歴（直近50操作） ---------- */
  /* 撤销栈：最多 50 条操作，redo 栈在产生新操作时清空 */
  function pushHistory(op) {
    state.history.push(op);
    if (state.history.length > MAX_HISTORY) state.history.shift();
    state.redoStack.length = 0;
    updateHistoryButtons();
  }
  function applyOp(op, direction) {
    // 同一条操作记录能正着做也能反着做，撤销/重做就都靠它
    if (op.type === 'stroke') {
      const layer = state.layers.find((l) => l.id === op.layerId);
      if (!layer) return;
      if (direction === 'undo') layer.strokes.pop();
      else layer.strokes.push(op.stroke);
      renderLayer(layer);
    } else if (op.type === 'layer-add') {
      if (direction === 'undo') {
        const i = state.layers.findIndex((l) => l.id === op.layer.id);
        if (i > -1) state.layers.splice(i, 1);
        state.activeIndex = Math.min(state.activeIndex, state.layers.length - 1);
      } else {
        state.layers.splice(op.index, 0, op.layer);
        state.activeIndex = op.index;
      }
    } else if (op.type === 'layer-delete') {
      if (direction === 'undo') {
        state.layers.splice(op.index, 0, op.layer);
        state.activeIndex = op.index;
      } else {
        const i = state.layers.findIndex((l) => l.id === op.layer.id);
        if (i > -1) state.layers.splice(i, 1);
        state.activeIndex = Math.max(0, Math.min(state.activeIndex, state.layers.length - 1));
      }
    } else if (op.type === 'layer-prop') {
      const layer = state.layers.find((l) => l.id === op.layerId);
      if (!layer) return;
      if (direction === 'undo') { layer[op.prop] = op.before; }
      else { layer[op.prop] = op.after; }
      renderLayer(layer);
    } else if (op.type === 'layer-order') {
      const from = direction === 'undo' ? op.to : op.from;
      const to = direction === 'undo' ? op.from : op.to;
      const [moved] = state.layers.splice(from, 1);
      state.layers.splice(to, 0, moved);
    }
    composite();
    renderLayerList();
  }
  function undo() {
    if (!state.history.length || state.frozen) return;
    const op = state.history.pop();
    applyOp(op, 'undo');
    state.redoStack.push(op);
    updateHistoryButtons();
    scheduleTempSave();
  }
  function redo() {
    if (!state.redoStack.length || state.frozen) return;
    const op = state.redoStack.pop();
    applyOp(op, 'redo');
    state.history.push(op);
    updateHistoryButtons();
    scheduleTempSave();
  }
  function updateHistoryButtons() {
    el.undoBtn.disabled = state.history.length === 0;
    el.redoBtn.disabled = state.redoStack.length === 0;
    el.histCount.textContent = state.history.length + ' / ' + MAX_HISTORY;
  }

  /* ---------- 描画 ---------- */
  /* 指针事件：把屏幕坐标换算成 1024×1024 的画布坐标 */
  function pointFromEvent(ev) {
    // 画布显示时会被缩放，这里把屏幕坐标换算回 1024×1024 的真实坐标
    const rect = el.holder.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * SIZE;
    const y = ((ev.clientY - rect.top) / rect.height) * SIZE;
    return {
      x: Math.max(0, Math.min(SIZE - 1, x)),
      y: Math.max(0, Math.min(SIZE - 1, y))
    };
  }
  function onPointerDown(ev) {
    if (state.frozen || state.saved) return;
    ev.preventDefault();
    el.holder.setPointerCapture(ev.pointerId);
    state.drawing = true;
    const layer = state.layers[state.activeIndex];
    state.current = {
      layerId: layer.id,
      stroke: {
        tool: state.pen.id,
        color: state.pen.erase ? state.color : state.color,
        size: state.size || state.pen.size,
        alpha: state.pen.alpha,
        blur: state.pen.blur,
        erase: state.pen.erase,
        points: []
      }
    };
    state.current.stroke.points.push(pointFromEvent(ev));
  }
  function onPointerMove(ev) {
    if (!state.drawing || !state.current) return;
    ev.preventDefault();
    state.current.stroke.points.push(pointFromEvent(ev));
    // 描画中は現在レイヤーを即時描画
    const layer = state.layers[state.activeIndex];
    drawStroke(layer.ctx, state.current.stroke);
    composite();
  }
  async function onPointerUp(ev) {
    if (!state.drawing || !state.current) return;
    state.drawing = false;
    try { el.holder.releasePointerCapture(ev.pointerId); } catch (e) {}
    const layer = state.layers[state.activeIndex];
    layer.strokes.push(state.current.stroke);
    const op = { type: 'stroke', layerId: layer.id, stroke: state.current.stroke };
    state.current = null;
    pushHistory(op);
    renderLayerList();
    // 仕様：ペンを離した時点とレイヤー操作完了時に IndexedDB へ一時保存
    await saveTemp();
  }

  /* ---------- 一時保存（IndexedDB） ---------- */
  /* 临时保存：抬笔与图层操作完成后落盘，恢复时按期限决定能不能继续画 */
  let tempTimer = null;
  function scheduleTempSave() {
    clearTimeout(tempTimer);
    tempTimer = setTimeout(saveTemp, 400);
  }
  async function saveTemp() {
    if (state.saved) return;
    const payload = {
      deadline: state.deadline,
      duration: state.duration,
      savedAt: Date.now(),
      activeIndex: state.activeIndex,
      layers: state.layers.map((l) => ({
        id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, strokes: l.strokes
      })),
      history: state.history
    };
    const ok = await idbPut(state.tempId, payload);
    el.saveState.textContent = ok ? '端末に一時保存しました' : '端末への一時保存に失敗しました';
  }
  async function clearTemp() {
    await idbDel(state.tempId);
    el.saveState.textContent = '';
  }

  /* ---------- 画面描画 ---------- */
  /* 图层列表渲染：缩略图、显示状态、顺序与不透明度 */
  function renderLayerList() {
    const list = el.layerList;
    list.innerHTML = '';
    state.layers.forEach((layer, i) => {
      const li = document.createElement('li');
      li.className = 'layer-item' + (i === state.activeIndex ? ' is-active' : '') + (layer.visible ? '' : ' is-hidden');
      li.dataset.index = i;
      const thumb = layer.canvas.toDataURL('image/png');
      li.innerHTML = `
        <img class="layer-item__thumb" src="${thumb}" alt="${layer.name} のプレビュー">
        <div>
          <div class="layer-item__name">${layer.name}</div>
          <div class="layer-item__meta">不透明度 ${Math.round(layer.opacity * 100)}%${layer.visible ? '' : '・非表示'}</div>
        </div>
        <div class="row" style="gap:4px">
          <button class="icon-btn" data-act="up" ${i === 0 ? 'disabled' : ''} title="上へ">↑</button>
          <button class="icon-btn" data-act="down" ${i === state.layers.length - 1 ? 'disabled' : ''} title="下へ">↓</button>
          <button class="icon-btn" data-act="vis" title="表示切替" ${state.frozen || state.saved ? 'disabled' : ''}>${layer.visible ? '目' : '—'}</button>
          <button class="icon-btn" data-act="del" ${state.layers.length <= 1 ? 'disabled' : ''} title="削除">×</button>
        </div>`;
      li.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-act]');
        if (btn) { layerAction(btn.dataset.act, i); return; }
        state.activeIndex = i;
        renderLayerList();
      });
      list.appendChild(li);
    });
    el.layerCount.textContent = state.layers.length + ' / ' + MAX_LAYERS;
    el.addLayerBtn.disabled = state.layers.length >= MAX_LAYERS;
    const active = state.layers[state.activeIndex];
    if (active) {
      el.opacityRange.value = Math.round(active.opacity * 100);
      el.opacityValue.textContent = Math.round(active.opacity * 100) + '%';
    }
  }

  function layerAction(act, index) {
    // 保存・固定後はレイヤー編集も不可（仕様：保存後は加筆・レイヤー編集不可）
    if (state.frozen || state.saved) {
      window.HEW.toast('保存済みの作品はレイヤー編集できません', 'err');
      return;
    }
    const layer = state.layers[index];
    if (act === 'up' && index > 0) {
      state.layers.splice(index, 1);
      state.layers.splice(index - 1, 0, layer);
      state.activeIndex = index - 1;
      pushHistory({ type: 'layer-order', from: index, to: index - 1 });
    } else if (act === 'down' && index < state.layers.length - 1) {
      state.layers.splice(index, 1);
      state.layers.splice(index + 1, 0, layer);
      state.activeIndex = index + 1;
      pushHistory({ type: 'layer-order', from: index, to: index + 1 });
    } else if (act === 'vis') {
      const before = layer.visible;
      layer.visible = !before;
      pushHistory({ type: 'layer-prop', layerId: layer.id, prop: 'visible', before, after: layer.visible });
    } else if (act === 'del' && state.layers.length > 1) {
      state.layers.splice(index, 1);
      state.activeIndex = Math.max(0, Math.min(state.activeIndex, state.layers.length - 1));
      pushHistory({ type: 'layer-delete', index, layer });
    }
    composite();
    renderLayerList();
    saveTemp();
  }

  /* ---------- タイマー ---------- */
  /* 计时器：deadline 是唯一真相，到点即固定画布 */
  function tick() {
    const left = state.deadline - Date.now();
    el.timerValue.textContent = left > 0 ? formatTime(left) : '00:00';
    el.timer.classList.toggle('timer--urgent', left > 0 && left <= 30000);
    if (left <= 0 && !state.frozen) {
      finishDrawing('時間切れ');
    }
  }
  function formatTime(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(s / 60);
    return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function finishDrawing(reason) {
    state.frozen = true;
    el.holder.classList.add('is-frozen');
    el.holder.dataset.lock = reason;
    el.completeBtn.disabled = true;
    el.undoBtn.disabled = true;
    el.redoBtn.disabled = true;
    el.addLayerBtn.disabled = true;
    el.timer.classList.remove('timer--urgent');
    el.timer.classList.add('timer--done');
    el.timerValue.textContent = '00:00';
    el.drawNote.textContent = reason + ' — 描画を固定しました。PNGとレイヤーZIPを保存してください（保存の猶予は60秒です）。';
    el.drawNote.className = 'note note--warn';
    el.saveBtn.disabled = false;
    window.HEW.toast(reason + '。描画を固定しました。', 'ok');
  }

  /* ---------- 保存（PNG + レイヤーZIP） ---------- */
  /* 正式保存：合成 PNG 与全图层 ZIP 都成功才算成功 */
  function canvasToBytes(canvas) {
    return new Promise((resolve) => {
      canvas.toBlob(async (blob) => {
        const buf = new Uint8Array(await blob.arrayBuffer());
        resolve(buf);
      }, 'image/png');
    });
  }
  /* ZIP 生成は common.js の makeZip を使う */

  async function saveFormal() {
    // 设计文档要求：合成 PNG 与全图层 ZIP 都保存成功，才算"正式保存成功"
    el.saveBtn.disabled = true;
    el.saveBtn.textContent = '保存中…';
    try {
      composite();
      const pngBytes = await canvasToBytes(ctx.canvas);
      const entries = [];
      for (let i = 0; i < state.layers.length; i++) {
        const layer = state.layers[i];
        const bytes = await canvasToBytes(layer.canvas);
        entries.push({ name: `layers/${String(i + 1).padStart(2, '0')}_${layer.name}.png`, data: bytes });
      }
      const manifest = {
        format: 'hew-layers/1',
        artworkId: 'draft-' + Date.now(),
        canvas: { width: SIZE, height: SIZE },
        createdAt: new Date().toISOString(),
        note: '編集履歴（元に戻す・やり直し）は含みません。非表示レイヤーも含みます。',
        layers: state.layers.map((l, i) => ({
          index: i, name: l.name, file: entries[i].name, visible: l.visible, opacity: l.opacity
        }))
      };
      entries.push({ name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) });
      const zipBlob = window.HEW.makeZip(entries);
      const zipBytes = new Uint8Array(await zipBlob.arrayBuffer());

      const draft = {
        id: 'd-' + Date.now(),
        title: '無題の作品',
        saved: true,
        createdAt: Date.now(),
        pngSize: pngBytes.length,
        zipSize: zipBytes.length,
        layerCount: state.layers.length,
        preview: ctx.canvas.toDataURL('image/png')
      };
      const drafts = window.HEW.store.get('hew.drafts', []);
      drafts.unshift(draft);
      window.HEW.store.set('hew.drafts', drafts);

      // 端末の一時データは正式保存成功後に削除
      await clearTemp();
      state.saved = true;
      state.frozen = true;
      el.holder.classList.remove('is-frozen');
      el.holder.classList.add('is-locked');
      el.holder.dataset.lock = '保存済み・加筆できません';
      el.drawNote.className = 'note note--ok';
      el.drawNote.textContent = `正式保存が完了しました（合成PNG ${(pngBytes.length / 1048576).toFixed(2)}MiB / レイヤーZIP ${(zipBytes.length / 1048576).toFixed(2)}MiB / 全${state.layers.length}レイヤー）。保存後は加筆できません。`;
      el.saveBtn.textContent = '保存済み';
      el.toListingBtn.classList.remove('hide');
      window.HEW.toast('下書きとして保存しました。出品設定へ進めます。', 'ok');
    } catch (e) {
      console.error('保存に失敗しました', e);
      el.saveBtn.disabled = false;
      el.saveBtn.textContent = 'PNGとZIPを保存する';
      el.drawNote.className = 'note note--danger';
      el.drawNote.textContent = '保存に失敗しました。60秒の猶予内に再試行してください。';
      window.HEW.toast('保存に失敗しました', 'err');
    }
  }

  /* ---------- 復元 ---------- */
  /* 恢复：期限内可继续画，期限外只能读取固定图像 */
  async function offerRestore() {
    const data = await idbGet(state.tempId);
    if (!data || !data.layers || !data.layers.length) return;
    const left = data.deadline - Date.now();
    el.restoreBox.classList.remove('hide');
    if (left > 0) {
      el.restoreText.textContent = `このブラウザには前回の描画が残っています（期限まで残り ${formatTime(left)}）。`;
      el.restoreBtn.textContent = '前回の描画を復元する';
      el.restoreBtn.onclick = async () => {
        applySession(data);
        el.restoreBox.classList.add('hide');
        window.HEW.toast('前回の描画を復元しました', 'ok');
      };
    } else {
      el.restoreText.textContent = 'このブラウザには前回の描画が残っていますが、期限を過ぎています。加筆はできません。固定画像の保存のみ行えます。';
      el.restoreBtn.textContent = '固定された画像を読み込む';
      el.restoreBtn.onclick = async () => {
        applySession(data);
        state.frozen = true;
        el.holder.classList.add('is-frozen');
        el.holder.dataset.lock = '期限切れ・固定画像';
        el.drawNote.className = 'note note--warn';
        el.drawNote.textContent = '期限を過ぎているため加筆はできません。保存のみ行えます。';
        el.completeBtn.disabled = true;
        el.saveBtn.disabled = false;
        el.restoreBox.classList.add('hide');
      };
    }
  }
  function applySession(data) {
    state.deadline = data.deadline;
    state.duration = data.duration;
    state.layers = data.layers.map((l, i) => {
      const layer = createLayer(l.name, i);
      layer.id = l.id; layer.visible = l.visible; layer.opacity = l.opacity; layer.strokes = l.strokes || [];
      renderLayer(layer);
      return layer;
    });
    state.activeIndex = Math.min(data.activeIndex || 0, state.layers.length - 1);
    state.history = data.history || [];
    composite();
    renderLayerList();
    updateHistoryButtons();
    el.setup.classList.add('hide');
    el.main.classList.remove('hide');
    startSessionUi();
  }

  /* ---------- セッション開始 ---------- */
  /* 会话开始：选定限制时间 → 设定截止时刻 → 建第一层 */
  function startSessionUi() {
    el.main.classList.remove('hide');
    el.setup.classList.add('hide');
    tick();
    setInterval(tick, 500);
  }
  function startDrawing(sec) {
    state.duration = sec;
    state.deadline = Date.now() + sec * 1000;
    state.layers = [createLayer('レイヤー 1', 0)];
    state.activeIndex = 0;
    state.history = [];
    state.redoStack = [];
    composite();
    renderLayerList();
    updateHistoryButtons();
    startSessionUi();
    saveTemp();
    window.HEW.toast(sec + '秒の描画を開始しました。加筆は期限までです。', 'ok');
  }

  /* ---------- 初期化 ---------- */
  /* 初始化：绑定 DOM、工具、图层、快捷键，并检查是否可恢复上次进度 */
  function init() {
    el.setup = document.getElementById('drawSetup');
    el.main = document.getElementById('drawMain');
    el.holder = document.getElementById('canvasHolder');
    el.layerList = document.getElementById('layerList');
    el.layerCount = document.getElementById('layerCount');
    el.addLayerBtn = document.getElementById('addLayerBtn');
    el.undoBtn = document.getElementById('undoBtn');
    el.redoBtn = document.getElementById('redoBtn');
    el.histCount = document.getElementById('histCount');
    el.timer = document.getElementById('drawTimer');
    el.timerValue = document.getElementById('drawTimerValue');
    el.completeBtn = document.getElementById('completeBtn');
    el.saveBtn = document.getElementById('saveBtn');
    el.drawNote = document.getElementById('drawNote');
    el.saveState = document.getElementById('saveState');
    el.restoreBox = document.getElementById('restoreBox');
    el.restoreText = document.getElementById('restoreText');
    el.restoreBtn = document.getElementById('restoreBtn');
    el.toListingBtn = document.getElementById('toListingBtn');
    el.sizeRange = document.getElementById('sizeRange');
    el.sizeValue = document.getElementById('sizeValue');
    el.opacityRange = document.getElementById('opacityRange');
    el.opacityValue = document.getElementById('opacityValue');

    const canvas = document.getElementById('drawCanvas');
    canvas.width = SIZE; canvas.height = SIZE;
    ctx.canvas = canvas;
    ctx.main = canvas.getContext('2d');

    // 時間選択
    const durGrid = document.getElementById('durGrid');
    durGrid.innerHTML = DURATIONS.map((d) => `
      <button class="dur" data-sec="${d.sec}">
        <span class="dur__t">${d.label}</span>
        <span class="dur__l">制限時間</span>
      </button>`).join('');
    durGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.dur');
      if (!btn) return;
      qsa('.dur', durGrid).forEach((b) => b.classList.remove('is-on'));
      btn.classList.add('is-on');
    });

    document.getElementById('startDrawBtn').addEventListener('click', () => {
      const on = qs('.dur.is-on');
      startDrawing(on ? Number(on.dataset.sec) : 60);
    });

    // ツール
    const penRow = document.getElementById('penRow');
    penRow.innerHTML = PEN_TYPES.map((p) => `<button class="tool${p.id === 'gpen' ? ' is-on' : ''}" data-pen="${p.id}">${p.label}</button>`).join('');
    penRow.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pen]');
      if (!btn) return;
      qsa('.tool', penRow).forEach((b) => b.classList.remove('is-on'));
      btn.classList.add('is-on');
      const pen = PEN_TYPES.find((p) => p.id === btn.dataset.pen);
      state.pen = pen;
      state.size = pen.size;
      el.sizeRange.value = pen.size;
      el.sizeValue.textContent = pen.size + 'px';
    });

    const swatchRow = document.getElementById('swatchRow');
    swatchRow.innerHTML = SWATCHES.map((c) => `<button class="swatch${c === '#1b1b1b' ? ' is-on' : ''}" data-color="${c}" style="background:${c}" aria-label="色 ${c}"></button>`).join('');
    swatchRow.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-color]');
      if (!btn) return;
      qsa('.swatch', swatchRow).forEach((b) => b.classList.remove('is-on'));
      btn.classList.add('is-on');
      state.color = btn.dataset.color;
    });

    el.sizeRange.addEventListener('input', () => {
      state.size = Number(el.sizeRange.value);
      el.sizeValue.textContent = state.size + 'px';
    });
    let opacityBefore = 1;
    el.opacityRange.addEventListener('input', () => {
      const v = Number(el.opacityRange.value);
      el.opacityValue.textContent = v + '%';
      const layer = state.layers[state.activeIndex];
      if (!layer) return;
      layer.opacity = v / 100;
      composite();
    });
    el.opacityRange.addEventListener('change', () => {
      const layer = state.layers[state.activeIndex];
      if (!layer) return;
      pushHistory({ type: 'layer-prop', layerId: layer.id, prop: 'opacity', before: opacityBefore, after: layer.opacity });
      opacityBefore = layer.opacity;
      renderLayerList();
      saveTemp();
    });

    el.addLayerBtn.addEventListener('click', () => {
      if (state.frozen || state.saved) { window.HEW.toast('保存済みの作品はレイヤーを追加できません', 'err'); return; }
      if (state.layers.length >= MAX_LAYERS) { window.HEW.toast('レイヤー数は最大10までです', 'err'); return; }
      const layer = createLayer('レイヤー ' + (state.layers.length + 1), state.layers.length);
      const index = state.layers.length;
      state.layers.push(layer);
      state.activeIndex = index;
      pushHistory({ type: 'layer-add', index, layer });
      composite();
      renderLayerList();
      saveTemp();
    });

    el.undoBtn.addEventListener('click', undo);
    el.redoBtn.addEventListener('click', redo);
    el.completeBtn.addEventListener('click', () => finishDrawing('完成操作'));
    el.saveBtn.addEventListener('click', saveFormal);
    el.toListingBtn.addEventListener('click', () => { location.href = 'listing.html'; });

    // ポインタ操作
    el.holder.addEventListener('pointerdown', onPointerDown);
    el.holder.addEventListener('pointermove', onPointerMove);
    el.holder.addEventListener('pointerup', onPointerUp);
    el.holder.addEventListener('pointercancel', onPointerUp);
    el.holder.addEventListener('pointerleave', onPointerUp);

    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
    });

    // 前回のセッション確認
    offerRestore();
  }

  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

  document.addEventListener('DOMContentLoaded', () => {
    if (!document.getElementById('drawCanvas')) return;
    init();
  });

  window.HEWDraw = { state, startDrawing, undo, redo };
})();
