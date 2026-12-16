/* VoxelCraft - audio.js
 * 用 WebAudio 实时合成音效, 不依赖任何音频文件。
 */
(function (root) {
  'use strict';
  var VC = root.VC;

  function AudioEngine() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.volume = 0.6;
  }
  VC.AudioEngine = AudioEngine;

  AudioEngine.prototype.init = function () {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
      return;
    }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      var len = Math.floor(this.ctx.sampleRate * 0.6);
      var buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    } catch (e) {
      this.ctx = null;
    }
  };

  AudioEngine.prototype.setVolume = function (v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.volume;
  };

  AudioEngine.prototype._noise = function (opts) {
    if (!this.ctx || !this.noiseBuf || this.volume <= 0.001) return;
    var ctx = this.ctx;
    var src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    var filter = ctx.createBiquadFilter();
    filter.type = opts.filter || 'lowpass';
    filter.frequency.value = opts.freq || 800;
    filter.Q.value = opts.q || 1;
    var gain = ctx.createGain();
    var t = ctx.currentTime;
    var g = (opts.gain == null ? 0.2 : opts.gain);
    gain.gain.setValueAtTime(g, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (opts.dur || 0.12));
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + (opts.dur || 0.12) + 0.02);
  };

  AudioEngine.prototype._tone = function (opts) {
    if (!this.ctx || this.volume <= 0.001) return;
    var ctx = this.ctx;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    var t = ctx.currentTime;
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.from || 160, t);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.dur || 0.1));
    gain.gain.setValueAtTime(opts.gain == null ? 0.12 : opts.gain, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (opts.dur || 0.1));
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + (opts.dur || 0.1) + 0.02);
  };

  AudioEngine.prototype.breakBlock = function (blockId) {
    this._noise({ filter: 'bandpass', freq: 620 + Math.random() * 500, q: 1.2, gain: 0.22, dur: 0.14 });
    this._tone({ type: 'triangle', from: 150 + Math.random() * 40, to: 70, gain: 0.08, dur: 0.1 });
  };

  AudioEngine.prototype.placeBlock = function () {
    this._noise({ filter: 'lowpass', freq: 700 + Math.random() * 300, q: 0.8, gain: 0.16, dur: 0.09 });
    this._tone({ type: 'sine', from: 190, to: 90, gain: 0.1, dur: 0.09 });
  };

  AudioEngine.prototype.step = function () {
    this._noise({ filter: 'lowpass', freq: 320 + Math.random() * 180, q: 0.6, gain: 0.055, dur: 0.07 });
  };

  AudioEngine.prototype.splash = function () {
    this._noise({ filter: 'bandpass', freq: 900, q: 0.7, gain: 0.12, dur: 0.25 });
  };

  AudioEngine.prototype.hurt = function () {
    this._tone({ type: 'sawtooth', from: 260, to: 120, gain: 0.14, dur: 0.18 });
    this._noise({ filter: 'bandpass', freq: 500, q: 0.8, gain: 0.10, dur: 0.12 });
  };

  AudioEngine.prototype.eat = function () {
    this._noise({ filter: 'lowpass', freq: 1200, q: 0.7, gain: 0.09, dur: 0.08 });
    this._tone({ type: 'sine', from: 200, to: 140, gain: 0.05, dur: 0.09 });
  };

  AudioEngine.prototype.pickup = function () {
    this._tone({ type: 'sine', from: 720, to: 1100, gain: 0.06, dur: 0.07 });
  };

  AudioEngine.prototype.craft = function () {
    this._noise({ filter: 'highpass', freq: 2000, gain: 0.05, dur: 0.05 });
    this._tone({ type: 'triangle', from: 520, to: 660, gain: 0.05, dur: 0.08 });
  };

  AudioEngine.prototype.pigOink = function () {
    this._tone({ type: 'sawtooth', from: 240, to: 150, gain: 0.07, dur: 0.16 });
    this._noise({ filter: 'lowpass', freq: 700, gain: 0.05, dur: 0.12 });
  };

  AudioEngine.prototype.zombieGroan = function () {
    this._tone({ type: 'sawtooth', from: 95, to: 62, gain: 0.09, dur: 0.55 });
    this._noise({ filter: 'lowpass', freq: 420, gain: 0.05, dur: 0.5 });
  };

  AudioEngine.prototype.zombieAttack = function () {
    this._tone({ type: 'sawtooth', from: 140, to: 70, gain: 0.12, dur: 0.22 });
    this._noise({ filter: 'bandpass', freq: 600, q: 0.8, gain: 0.08, dur: 0.16 });
  };

  AudioEngine.prototype.mobHurt = function () {
    this._tone({ type: 'square', from: 330, to: 170, gain: 0.07, dur: 0.13 });
  };

  AudioEngine.prototype.mobDeath = function () {
    this._tone({ type: 'sawtooth', from: 220, to: 55, gain: 0.10, dur: 0.4 });
    this._noise({ filter: 'lowpass', freq: 500, gain: 0.07, dur: 0.3 });
  };

  AudioEngine.prototype.hit = function () {
    this._noise({ filter: 'bandpass', freq: 900, q: 1.0, gain: 0.12, dur: 0.08 });
    this._tone({ type: 'square', from: 180, to: 90, gain: 0.05, dur: 0.07 });
  };

  AudioEngine.prototype.sheepBaa = function () {
    this._tone({ type: 'sawtooth', from: 420, to: 330, gain: 0.055, dur: 0.28 });
    this._noise({ filter: 'bandpass', freq: 1200, q: 0.7, gain: 0.035, dur: 0.2 });
  };

  AudioEngine.prototype.cowMoo = function () {
    this._tone({ type: 'sawtooth', from: 150, to: 105, gain: 0.08, dur: 0.5 });
    this._noise({ filter: 'lowpass', freq: 520, gain: 0.04, dur: 0.4 });
  };

  AudioEngine.prototype.spiderHiss = function () {
    this._noise({ filter: 'highpass', freq: 2400, gain: 0.05, dur: 0.18 });
  };

  AudioEngine.prototype.creeperHiss = function () {
    this._noise({ filter: 'bandpass', freq: 3200, q: 1.2, gain: 0.09, dur: 0.3 });
  };

  AudioEngine.prototype.explosion = function () {
    this._noise({ filter: 'lowpass', freq: 900, gain: 0.35, dur: 0.7 });
    this._tone({ type: 'sawtooth', from: 90, to: 30, gain: 0.18, dur: 0.55 });
    this._noise({ filter: 'bandpass', freq: 400, q: 0.6, gain: 0.2, dur: 0.4 });
  };

  AudioEngine.prototype.villagerHum = function () {
    this._tone({ type: 'square', from: 175, to: 140, gain: 0.05, dur: 0.3 });
    this._tone({ type: 'triangle', from: 210, to: 180, gain: 0.035, dur: 0.24 });
  };

  AudioEngine.prototype.trade = function () {
    this._tone({ type: 'triangle', from: 620, to: 880, gain: 0.08, dur: 0.16 });
    this._tone({ type: 'triangle', from: 880, to: 1180, gain: 0.07, dur: 0.18 });
  };

  AudioEngine.prototype.bow = function () {
    this._noise({ filter: 'bandpass', freq: 900, q: 2.2, gain: 0.1, dur: 0.12 });
    this._tone({ type: 'triangle', from: 420, to: 180, gain: 0.05, dur: 0.18 });
  };

  AudioEngine.prototype.door = function () {
    this._noise({ filter: 'bandpass', freq: 520, q: 1.4, gain: 0.08, dur: 0.22 });
    this._tone({ type: 'triangle', from: 160, to: 110, gain: 0.05, dur: 0.2 });
  };
})(typeof window !== 'undefined' ? window : globalThis);
