/* VoxelCraft - input.js
 * 键盘 / 鼠标 / 指针锁定输入。
 */
(function (root) {
  'use strict';
  var VC = root.VC;
  var doc = root.document;

  function Input(canvas) {
    this.canvas = canvas;
    this.keys = Object.create(null);
    this.buttons = [false, false, false];
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.locked = false;
    this.enabled = false;
    this.onKeyDown = null;
    this.onKeyUp = null;
    this.onLockChange = null;
    this.onWheel = null;
    this._bind();
  }
  VC.Input = Input;

  Input.prototype._bind = function () {
    var self = this;

    doc.addEventListener('keydown', function (e) {
      if (['Space', 'F3', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.code) >= 0) {
        e.preventDefault();
      }
      if (e.repeat) return;
      self.keys[e.code] = true;
      if (self.onKeyDown) self.onKeyDown(e.code, e);
    }, false);

    doc.addEventListener('keyup', function (e) {
      self.keys[e.code] = false;
      if (self.onKeyUp) self.onKeyUp(e.code, e);
    }, false);

    root.addEventListener('blur', function () {
      self.keys = Object.create(null);
      self.buttons = [false, false, false];
    }, false);

    doc.addEventListener('mousedown', function (e) {
      if (e.button >= 0 && e.button <= 2) self.buttons[e.button] = true;
    }, false);
    doc.addEventListener('mouseup', function (e) {
      if (e.button >= 0 && e.button <= 2) self.buttons[e.button] = false;
    }, false);

    doc.addEventListener('mousemove', function (e) {
      if (!self.locked) return;
      self.mouseDX += (e.movementX || 0);
      self.mouseDY += (e.movementY || 0);
    }, false);

    self.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); }, false);

    doc.addEventListener('pointerlockchange', function () {
      self.locked = (doc.pointerLockElement === self.canvas);
      if (self.onLockChange) self.onLockChange(self.locked);
    }, false);
    doc.addEventListener('pointerlockerror', function () {
      self.locked = false;
      if (self.onLockChange) self.onLockChange(false);
    }, false);

    self.canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      if (self.enabled && self.onWheel) self.onWheel(e.deltaY);
    }, { passive: false });
  };

  Input.prototype.isDown = function (code) { return !!this.keys[code]; };

  Input.prototype.key = Input.prototype.isDown;

  Input.prototype.consumeMouse = function () {
    var dx = this.mouseDX, dy = this.mouseDY;
    this.mouseDX = 0;
    this.mouseDY = 0;
    return [dx, dy];
  };

  Input.prototype.requestLock = function () {
    if (doc.pointerLockElement === this.canvas) return;
    try {
      var p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 某些环境不支持指针锁定 */ }
  };

  Input.prototype.exitLock = function () {
    if (doc.exitPointerLock) {
      try { doc.exitPointerLock(); } catch (e) { /* ignore */ }
    }
  };

  Input.prototype.clear = function () {
    this.keys = Object.create(null);
    this.buttons = [false, false, false];
    this.mouseDX = 0;
    this.mouseDY = 0;
  };
})(typeof window !== 'undefined' ? window : globalThis);
