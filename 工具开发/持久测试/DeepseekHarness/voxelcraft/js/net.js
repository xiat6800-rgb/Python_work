/* VoxelCraft - net.js
 * 可选联机客户端：连接 tools/mp-server.mjs。
 * 单机模式不加载/不连接，不影响原有玩法。
 */
(function (root) {
  'use strict';
  var VC = root.VC = root.VC || {};

  function Net(url, handlers) {
    this.url = url;
    this.handlers = handlers || {};
    this.socket = null;
    this.connected = false;
    this.id = null;
    this.seed = null;
    this.players = {};
    this.sentPos = { x: 0, y: 0, z: 0 };
    this.posTimer = 0;
    this.connect();
  }

  Net.prototype.connect = function () {
    var self = this;
    var ws;
    try { ws = new WebSocket(this.url); } catch (e) {
      if (this.handlers.onError) this.handlers.onError(e);
      return;
    }
    this.socket = ws;
    ws.onopen = function () {
      self.connected = true;
      self.send({ type: 'hello', name: self.handlers.name || ('玩家' + Math.floor(Math.random() * 900 + 100)) });
      if (self.handlers.onOpen) self.handlers.onOpen();
    };
    ws.onclose = function () {
      self.connected = false;
      if (self.handlers.onClose) self.handlers.onClose();
    };
    ws.onerror = function (e) {
      if (self.handlers.onError) self.handlers.onError(e);
    };
    ws.onmessage = function (ev) {
      var msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      self.handle(msg);
    };
  };

  Net.prototype.send = function (obj) {
    if (!this.socket || this.socket.readyState !== 1) return false;
    try { this.socket.send(JSON.stringify(obj)); return true; } catch (e) { return false; }
  };

  Net.prototype.handle = function (msg) {
    if (!msg || !msg.type) return;
    if (msg.type === 'welcome') {
      this.id = msg.id;
      this.seed = msg.seed;
      this.players = {};
      for (var i = 0; i < (msg.players || []).length; i++) {
        var p = msg.players[i];
        this.players[p.id] = p;
      }
      if (this.handlers.onWelcome) this.handlers.onWelcome(msg);
    } else if (msg.type === 'join') {
      this.players[msg.id] = { id: msg.id, name: msg.name, x: 0, y: 0, z: 0 };
      if (this.handlers.onJoin) this.handlers.onJoin(msg);
    } else if (msg.type === 'leave') {
      delete this.players[msg.id];
      if (this.handlers.onLeave) this.handlers.onLeave(msg);
    } else if (msg.type === 'container') {
      if (this.handlers.onContainer) this.handlers.onContainer(msg);
    } else if (msg.type === 'time') {
      if (this.handlers.onTime) this.handlers.onTime(msg);
    } else if (msg.type === 'weather') {
      if (this.handlers.onWeather) this.handlers.onWeather(msg);
    } else if (msg.type === 'chat') {
      if (this.handlers.onChat) this.handlers.onChat(msg);
    } else if (msg.type === 'edit') {
      if (this.handlers.onEdit) this.handlers.onEdit(msg);
    } else if (msg.type === 'pos') {
      this.players[msg.id] = { id: msg.id, name: msg.name, x: msg.x, y: msg.y, z: msg.z };
      if (this.handlers.onPos) this.handlers.onPos(msg);
    }
  };

  Net.prototype.update = function (dt, player) {
    if (!this.connected || !player) return;
    this.posTimer += dt;
    if (this.posTimer < 0.12) return;
    this.posTimer = 0;
    var p = player.pos;
    if (Math.abs(p.x - this.sentPos.x) + Math.abs(p.y - this.sentPos.y) + Math.abs(p.z - this.sentPos.z) < 0.002) return;
    this.sentPos.x = p.x; this.sentPos.y = p.y; this.sentPos.z = p.z;
    this.send({ type: 'pos', x: Number(p.x.toFixed(3)), y: Number(p.y.toFixed(3)), z: Number(p.z.toFixed(3)) });
  };

  Net.prototype.sendContainer = function (key, data) {
    if (!this.connected) return;
    this.send({ type: 'container', key: key, data: data });
  };

  Net.prototype.sendEdit = function (x, y, z, id) {
    if (!this.connected) return;
    this.send({ type: 'edit', x: x | 0, y: y | 0, z: z | 0, id: id | 0 });
  };

  VC.Net = Net;
})(typeof window !== 'undefined' ? window : globalThis);
