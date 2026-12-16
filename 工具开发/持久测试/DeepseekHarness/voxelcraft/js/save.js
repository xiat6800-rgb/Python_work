/* VoxelCraft - save.js
 * localStorage 存档 (世界编辑 + 玩家状态 + 设置)。
 */
(function (root) {
  'use strict';
  var VC = root.VC;
  var SAVE_KEY = 'voxelcraft.world.v1';
  var SETTINGS_KEY = 'voxelcraft.settings.v1';
  var Save = VC.Save = {};
  var _ls = undefined;

  function storage() {
    if (_ls !== undefined) return _ls;
    try {
      var ls = root.localStorage;
      ls.setItem('__vc_test__', '1');
      ls.removeItem('__vc_test__');
      _ls = ls;
    } catch (e) {
      _ls = null;
    }
    return _ls;
  }

  Save.available = function () { return !!storage(); };

  Save.hasSave = function () {
    var ls = storage();
    if (!ls) return false;
    try { return !!ls.getItem(SAVE_KEY); } catch (e) { return false; }
  };

  Save.write = function (data) {
    var ls = storage();
    if (!ls) return false;
    try {
      ls.setItem(SAVE_KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  };

  Save.read = function () {
    var ls = storage();
    if (!ls) return null;
    try {
      var raw = ls.getItem(SAVE_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || (d.v !== 1 && d.v !== 2)) return null;
      return d;
    } catch (e) {
      return null;
    }
  };

  Save.clear = function () {
    var ls = storage();
    if (!ls) return;
    try { ls.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
  };

  Save.loadSettings = function () {
    var ls = storage();
    if (!ls) return null;
    try {
      var raw = ls.getItem(SETTINGS_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  };

  Save.saveSettings = function (s) {
    var ls = storage();
    if (!ls) return;
    try { ls.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
  };
})(typeof window !== 'undefined' ? window : globalThis);
