/* VoxelCraft - weather.js
 * 天气系统: 晴 / 雨 / 雪 / 雷暴。2D 叠加层绘制雨雪与暗色滤镜。
 */
(function (root) {
  'use strict';
  var VC = root.VC = root.VC || {};

  function Weather(canvas, tint) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.tint = tint;
    this.state = 'clear';
    this.intensity = 0;
    this.target = 0;
    this.timer = 120;
    this.flash = 0;
    this.particles = [];
    this.resize();
    var self = this;
    if (root.addEventListener) root.addEventListener('resize', function () { self.resize(); });
  }

  Weather.prototype.resize = function () {
    if (!this.canvas) return;
    var w = root.innerWidth || 1280;
    var h = root.innerHeight || 720;
    this.canvas.width = w;
    this.canvas.height = h;
    this.w = w;
    this.h = h;
  };

  Weather.prototype.set = function (type) {
    if (type !== 'clear' && type !== 'rain' && type !== 'snow' && type !== 'thunder') type = 'clear';
    this.state = type;
    this.target = type === 'clear' ? 0 : (type === 'snow' ? 0.75 : 1.0);
    if (type === 'thunder') this.flash = 0.6;
    this.timer = type === 'clear' ? 90 : 35;
    if (type === 'clear') {
      this.particles.length = 0;
    }
    return this.state;
  };

  Weather.prototype.update = function (dt) {
    dt = Math.max(0, Math.min(0.2, dt || 0));
    this.timer -= dt;
    if (this.timer <= 0) {
      var next;
      if (this.state === 'clear') next = Math.random() < 0.2 ? 'thunder' : 'rain';
      else next = 'clear';
      this.set(next);
    }
    var k = Math.min(1, dt * 1.8);
    this.intensity += (this.target - this.intensity) * k;
    if (this.intensity < 0.01) this.intensity = 0;

    var rain = this.state === 'rain' || this.state === 'thunder';
    var snow = this.state === 'snow';
    var want = rain || snow ? Math.floor((rain ? 320 : 180) * this.intensity) : 0;
    while (this.particles.length < want) {
      this.particles.push({
        x: Math.random() * this.w,
        y: Math.random() * this.h - this.h,
        len: 8 + Math.random() * 14,
        speed: snow ? 60 + Math.random() * 60 : 520 + Math.random() * 320,
        sway: Math.random() * Math.PI * 2
      });
    }
    while (this.particles.length > want) this.particles.pop();
    if (this.intensity > 0) {
      for (var i = 0; i < this.particles.length; i++) {
        var p = this.particles[i];
        p.y += p.speed * dt;
        if (snow) { p.sway += dt * 2; p.x += Math.sin(p.sway) * 18 * dt; }
        else p.x -= 60 * dt;
        if (p.y > this.h + 20) {
          p.y = -20;
          p.x = Math.random() * this.w;
        }
        if (p.x < -20) p.x = this.w + 20;
      }
    }
    if (this.state === 'thunder') {
      this.flash -= dt;
      if (this.flash <= 0 && Math.random() < dt * 0.35) this.flash = 0.25 + Math.random() * 0.25;
    } else this.flash = 0;
    this.draw(rain, snow);
  };

  Weather.prototype.draw = function (rain, snow) {
    var ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.w, this.h);
    if (this.tint) {
      var dark = this.intensity * (this.state === 'thunder' ? 0.42 : (snow ? 0.16 : 0.3));
      this.tint.style.background = 'rgba(18, 28, 44, ' + dark.toFixed(3) + ')';
    }
    if (!rain && !snow) return;
    if (rain) {
      ctx.strokeStyle = 'rgba(170, 205, 235, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var i = 0; i < this.particles.length; i++) {
        var p = this.particles[i];
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - 2, p.y - p.len);
      }
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(245, 250, 255, 0.8)';
      for (var j = 0; j < this.particles.length; j++) {
        var s = this.particles[j];
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.3 + (j % 3) * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (this.flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.55, this.flash).toFixed(3) + ')';
      ctx.fillRect(0, 0, this.w, this.h);
    }
  };

  Weather.prototype.stats = function () {
    return { state: this.state, intensity: Number(this.intensity.toFixed(2)) };
  };

  VC.Weather = Weather;
})(typeof window !== 'undefined' ? window : globalThis);
