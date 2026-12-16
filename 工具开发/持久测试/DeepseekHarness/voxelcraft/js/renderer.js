/* VoxelCraft - renderer.js
 * WebGL2 渲染器: 天空 / 地形 / 水面 / 方块高亮。
 */
(function (root) {
  'use strict';
  var VC = root.VC;
  var U = VC.Util;
  var CS = 16, CH = 96;

  var VS_TERRAIN = [
    '#version 300 es',
    'precision highp float;',
    'layout(location=0) in vec3 aPos;',
    'layout(location=1) in vec2 aUV;',
    'layout(location=2) in float aLight;',
    'layout(location=3) in float aBlockLight;',
    'layout(location=4) in float aSkyLight;',
    'uniform mat4 uViewProj;',
    'uniform vec3 uChunkPos;',
    'uniform vec3 uCamPos;',
    'out vec2 vUV;',
    'out float vLight;',
    'out float vBlock;',
    'out float vSky;',
    'out float vFog;',
    'out vec3 vWorld;',
    'void main(){',
    '  vec3 w = aPos + uChunkPos;',
    '  vWorld = w;',
    '  gl_Position = uViewProj * vec4(w, 1.0);',
    '  vUV = aUV; vLight = aLight; vBlock = aBlockLight; vSky = aSkyLight;',
    '  vFog = length(w - uCamPos);',
    '}'
  ].join('\n');

  var FS_TERRAIN = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUV;',
    'in float vLight;',
    'in float vBlock;',
    'in float vSky;',
    'in float vFog;',
    'in vec3 vWorld;',
    'uniform sampler2D uAtlas;',
    'uniform vec3 uFogColor;',
    'uniform float uFogNear;',
    'uniform float uFogFar;',
    'uniform float uDayLight;',
    'uniform float uUnderwater;',
    'out vec4 outColor;',
    'void main(){',
    '  vec4 tex = texture(uAtlas, vUV);',
    '  if (tex.a < 0.5) discard;',
    '  float daySky = vSky * uDayLight;',
    '  float illum = max(daySky, vBlock);',
    '  illum = 0.06 + 0.94 * illum;',
    '  float torchMix = clamp((vBlock - daySky) * 1.6, 0.0, 1.0);',
    '  vec3 tint = mix(vec3(1.0), vec3(1.0, 0.78, 0.52), torchMix);',
    '  vec3 c = tex.rgb * vLight * illum * tint;',
    '  c = mix(c, c * vec3(0.45, 0.72, 1.0), uUnderwater);',
    '  float f = clamp((vFog - uFogNear) / max(0.001, uFogFar - uFogNear), 0.0, 1.0);',
    '  c = mix(c, uFogColor, f);',
    '  outColor = vec4(c, 1.0);',
    '}'
  ].join('\n');

  var FS_WATER = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUV;',
    'in float vLight;',
    'in float vBlock;',
    'in float vSky;',
    'in float vFog;',
    'in vec3 vWorld;',
    'uniform sampler2D uAtlas;',
    'uniform vec3 uFogColor;',
    'uniform float uFogNear;',
    'uniform float uFogFar;',
    'uniform float uDayLight;',
    'uniform float uTime;',
    'uniform float uUnderwater;',
    'out vec4 outColor;',
    'void main(){',
    '  vec4 tex = texture(uAtlas, vUV);',
    '  float daySky = vSky * uDayLight;',
    '  float illum = max(daySky, vBlock);',
    '  illum = 0.06 + 0.94 * illum;',
    '  float torchMix = clamp((vBlock - daySky) * 1.6, 0.0, 1.0);',
    '  vec3 tint = mix(vec3(1.0), vec3(1.0, 0.78, 0.52), torchMix);',
    '  vec3 c = tex.rgb * vLight * illum * tint;',
    '  float w = sin(vWorld.x * 0.55 + uTime * 1.3) + sin(vWorld.z * 0.47 - uTime * 0.9);',
    '  c *= 1.0 + w * 0.035;',
    '  c = mix(c, c * vec3(0.5, 0.75, 1.0), uUnderwater);',
    '  float f = clamp((vFog - uFogNear) / max(0.001, uFogFar - uFogNear), 0.0, 1.0);',
    '  c = mix(c, uFogColor, f);',
    '  outColor = vec4(c, mix(0.78, 0.35, f));',
    '}'
  ].join('\n');

  var VS_SKY = [
    '#version 300 es',
    'out vec2 vNdc;',
    'void main(){',
    '  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);',
    '  vNdc = p;',
    '  gl_Position = vec4(p, 1.0, 1.0);',
    '}'
  ].join('\n');

  var FS_SKY = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vNdc;',
    'uniform mat4 uInvViewProj;',
    'uniform vec3 uCamPos;',
    'uniform vec3 uZenith;',
    'uniform vec3 uHorizon;',
    'uniform vec3 uGround;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uSunColor;',
    'uniform float uNight;',
    'uniform float uDaylight;',
    'uniform float uUnderwater;',
    'out vec4 outColor;',
    'float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }',
    'float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float vnoise(vec2 p){',
    '  vec2 i = floor(p), f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));',
    '  float c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
    '}',
    'float cfbm(vec2 p){ return vnoise(p) * 0.55 + vnoise(p * 2.3) * 0.3 + vnoise(p * 5.1) * 0.15; }',
    'void main(){',
    '  vec4 p = uInvViewProj * vec4(vNdc, 1.0, 1.0);',
    '  vec3 dir = normalize(p.xyz / p.w - uCamPos);',
    '  float h = dir.y;',
    '  vec3 sky = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55));',
    '  sky = mix(sky, uGround, smoothstep(0.0, -0.18, h));',
    '  float sd = max(dot(dir, uSunDir), 0.0);',
    '  sky += uSunColor * (pow(sd, 1200.0) * 2.2 + pow(sd, 18.0) * 0.2);',
    '  vec3 moonDir = -uSunDir;',
    '  float md = max(dot(dir, moonDir), 0.0);',
    '  sky += vec3(0.86, 0.92, 1.0) * (pow(md, 2600.0) * 1.8 + pow(md, 50.0) * 0.07) * uNight;',
    '  if (uNight > 0.02 && h > 0.0) {',
    '    vec3 q = floor(dir * 260.0);',
    '    float n = hash(q);',
    '    if (n > 0.995) {',
    '      float tw = 0.55 + 0.45 * sin(n * 900.0 + uCamPos.x);',
    '      sky += vec3(0.9, 0.95, 1.0) * (n - 0.995) * 520.0 * uNight * tw * smoothstep(0.0, 0.18, h);',
    '    }',
    '  }',
    '  if (h > 0.02) {',
    '    float t = (110.0 - uCamPos.y) / max(h, 0.02);',
    '    vec2 cp = uCamPos.xz + dir.xz * t;',
    '    float cn = cfbm(cp * 0.012);',
    '    float cover = smoothstep(0.50, 0.72, cn);',
    '    float fade = smoothstep(0.0, 0.22, h) * (1.0 - smoothstep(260.0, 620.0, t));',
    '    vec3 cloudCol = mix(vec3(0.10, 0.12, 0.17), vec3(1.0, 0.99, 0.97), uDaylight);',
    '    sky = mix(sky, cloudCol, cover * fade * 0.85);',
    '  }',
    '  sky = mix(sky, vec3(0.06, 0.18, 0.34), uUnderwater);',
    '  outColor = vec4(sky, 1.0);',
    '}'
  ].join('\n');

  var VS_LINE = [
    '#version 300 es',
    'precision highp float;',
    'layout(location=0) in vec3 aPos;',
    'uniform mat4 uViewProj;',
    'uniform vec3 uMin;',
    'uniform vec3 uSize;',
    'void main(){',
    '  vec3 p = uMin + aPos * uSize;',
    '  gl_Position = uViewProj * vec4(p, 1.0);',
    '}'
  ].join('\n');

  var FS_LINE = [
    '#version 300 es',
    'precision highp float;',
    'uniform vec4 uColor;',
    'out vec4 outColor;',
    'void main(){ outColor = uColor; }'
  ].join('\n');

  // 物品/粒子/生物 billboard 与立方体
  var VS_SPRITE = [
    '#version 300 es',
    'precision highp float;',
    'layout(location=0) in vec3 aPos;',
    'layout(location=1) in vec2 aUV;',
    'layout(location=2) in float aLight;',
    'layout(location=3) in vec3 aColor;',
    'uniform mat4 uViewProj;',
    'uniform vec3 uCamPos;',
    'out vec2 vUV;',
    'out float vLight;',
    'out float vFog;',
    'out vec3 vColor;',
    'void main(){',
    '  gl_Position = uViewProj * vec4(aPos, 1.0);',
    '  vUV = aUV; vLight = aLight; vColor = aColor;',
    '  vFog = length(aPos - uCamPos);',
    '}'
  ].join('\n');

  var FS_SPRITE = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUV;',
    'in float vLight;',
    'in float vFog;',
    'in vec3 vColor;',
    'uniform sampler2D uAtlas;',
    'uniform vec3 uFogColor;',
    'uniform float uFogNear;',
    'uniform float uFogFar;',
    'uniform float uDayLight;',
    'out vec4 outColor;',
    'void main(){',
    '  vec4 tex = texture(uAtlas, vUV);',
    '  if (tex.a < 0.08) discard;',
    '  vec3 c = tex.rgb * vColor * vLight * uDayLight;',
    '  float f = clamp((vFog - uFogNear) / max(0.001, uFogFar - uFogNear), 0.0, 1.0);',
    '  c = mix(c, uFogColor, f);',
    '  outColor = vec4(c, tex.a * (1.0 - f));',
    '}'
  ].join('\n');

  function mix3(a, b, t) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    ];
  }

  function extractPlanes(m) {
    var planes = [];
    function add(a, b, c, d) {
      var l = Math.hypot(a, b, c) || 1;
      planes.push([a / l, b / l, c / l, d / l]);
    }
    add(m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]);
    add(m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]);
    add(m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]);
    add(m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]);
    add(m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]);
    add(m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]);
    return planes;
  }

  function aabbVisible(planes, minx, miny, minz, maxx, maxy, maxz) {
    for (var i = 0; i < 6; i++) {
      var p = planes[i];
      var x = p[0] >= 0 ? maxx : minx;
      var y = p[1] >= 0 ? maxy : miny;
      var z = p[2] >= 0 ? maxz : minz;
      if (p[0] * x + p[1] * y + p[2] * z + p[3] < 0) return false;
    }
    return true;
  }

  // ---------------- Renderer ----------------
  function Renderer(canvas) {
    this.canvas = canvas;
    var gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance'
    });
    if (!gl) throw new Error('当前浏览器不支持 WebGL2, 无法启动游戏');
    this.gl = gl;
    this.time = 0;
    this.atlasTex = null;
    this.stats = { chunksDrawn: 0, triangles: 0, spritesDrawn: 0 };

    this.progTerrain = this._program(VS_TERRAIN, FS_TERRAIN, 'terrain');
    this.progWater = this._program(VS_TERRAIN, FS_WATER, 'water');
    this.progSky = this._program(VS_SKY, FS_SKY, 'sky');
    this.progLine = this._program(VS_LINE, FS_LINE, 'line');
    this.progSprite = this._program(VS_SPRITE, FS_SPRITE, 'sprite');

    this.uTerrain = this._uniforms(this.progTerrain,
      ['uViewProj', 'uChunkPos', 'uCamPos', 'uAtlas', 'uFogColor', 'uFogNear', 'uFogFar', 'uDayLight', 'uUnderwater']);
    this.uWater = this._uniforms(this.progWater,
      ['uViewProj', 'uChunkPos', 'uCamPos', 'uAtlas', 'uFogColor', 'uFogNear', 'uFogFar', 'uDayLight', 'uUnderwater', 'uTime']);
    this.uSky = this._uniforms(this.progSky,
      ['uInvViewProj', 'uCamPos', 'uZenith', 'uHorizon', 'uGround', 'uSunDir', 'uSunColor', 'uNight', 'uDaylight', 'uUnderwater']);
    this.uLine = this._uniforms(this.progLine, ['uViewProj', 'uMin', 'uSize', 'uColor']);
    this.uSprite = this._uniforms(this.progSprite,
      ['uViewProj', 'uCamPos', 'uAtlas', 'uFogColor', 'uFogNear', 'uFogFar', 'uDayLight']);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CCW);
    gl.clearColor(0.5, 0.7, 0.95, 1);

    this._initLines();
  }
  VC.Renderer = Renderer;

  Renderer.prototype._shader = function (type, src, name) {
    var gl = this.gl;
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('着色器编译失败 [' + name + ']: ' + log);
    }
    return sh;
  };

  Renderer.prototype._program = function (vsSrc, fsSrc, name) {
    var gl = this.gl;
    var vs = this._shader(gl.VERTEX_SHADER, vsSrc, name + '.vs');
    var fs = this._shader(gl.FRAGMENT_SHADER, fsSrc, name + '.fs');
    var p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('着色器链接失败 [' + name + ']: ' + gl.getProgramInfoLog(p));
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return p;
  };

  Renderer.prototype._uniforms = function (prog, names) {
    var out = {};
    for (var i = 0; i < names.length; i++) {
      out[names[i]] = this.gl.getUniformLocation(prog, names[i]);
    }
    return out;
  };

  Renderer.prototype._initLines = function () {
    var gl = this.gl;
    var c = [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]];
    var e = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    var data = new Float32Array(e.length * 6);
    for (var i = 0; i < e.length; i++) {
      data[i * 6] = c[e[i][0]][0]; data[i * 6 + 1] = c[e[i][0]][1]; data[i * 6 + 2] = c[e[i][0]][2];
      data[i * 6 + 3] = c[e[i][1]][0]; data[i * 6 + 4] = c[e[i][1]][1]; data[i * 6 + 5] = c[e[i][1]][2];
    }
    var vao = gl.createVertexArray();
    var vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.bindVertexArray(null);
    this.lineVao = vao;
    this.lineVbo = vbo;
    this.lineCount = e.length * 2;
  };

  Renderer.prototype.uploadAtlas = function (canvas) {
    var gl = this.gl;
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    var ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ext) {
      var max = gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
      gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, max));
    }
    this.atlasTex = tex;
  };

  Renderer.prototype._uploadPass = function (ch, name, data) {
    var gl = this.gl;
    if (!ch.gpu) return;
    var slot = ch.gpu[name];
    var count = data ? (data.length / 8) : 0;
    if (count === 0) {
      if (slot) {
        gl.deleteBuffer(slot.vbo);
        gl.deleteVertexArray(slot.vao);
        ch.gpu[name] = null;
      }
      return;
    }
    if (!slot) {
      var vao = gl.createVertexArray();
      var vbo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 20);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 32, 24);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 32, 28);
      gl.bindVertexArray(null);
      slot = ch.gpu[name] = { vao: vao, vbo: vbo, count: 0 };
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, slot.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    slot.count = count;
  };

  Renderer.prototype.uploadChunk = function (ch) {
    if (!ch.mesh) return;
    if (!ch.gpu) ch.gpu = { opaque: null, water: null };
    this._uploadPass(ch, 'opaque', ch.mesh.opaque);
    this._uploadPass(ch, 'water', ch.mesh.water);
  };

  Renderer.prototype.deleteChunk = function (ch) {
    if (!ch.gpu) return;
    var gl = this.gl;
    ['opaque', 'water'].forEach(function (name) {
      var slot = ch.gpu[name];
      if (slot) {
        gl.deleteBuffer(slot.vbo);
        gl.deleteVertexArray(slot.vao);
      }
    });
    ch.gpu = null;
  };

  // 物品/粒子/生物绘制: billboard + 彩色立方体 (顶点含颜色)
  Renderer.prototype._drawSprites = function (sprites, vp, eye, fog, fogNear, fogFar, dayLight, dir, clock) {
    if (!sprites || !sprites.length) return 0;
    var gl = this.gl;
    var need = sprites.length * 324;
    if (!this.spriteData || this.spriteData.length < need) {
      this.spriteData = new Float32Array(Math.max(need, 324 * 128));
    }
    var data = this.spriteData;
    var p = 0;
    // 相机右/上基向量 (非方块物品使用 billboard)
    var rx = -dir[2], rz = dir[0];
    var rl = Math.hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;
    var ux = -rz * dir[1];
    var uy = rz * dir[0] - rx * dir[2];
    var uz = rx * dir[1];
    var AT = VC.Atlas;
    var Blocks = VC.Blocks;
    var quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    var order = [0, 1, 2, 0, 2, 3];
    var FACE_SHADES = [1.0, 0.55, 0.82, 0.72, 0.78, 0.68];
    var CUBE_FACES = [
      { tile: 0, v: [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]] },
      { tile: 1, v: [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1]] },
      { tile: 2, v: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
      { tile: 2, v: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
      { tile: 2, v: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
      { tile: 2, v: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] }
    ];
    var faceUV = [[0, 1], [1, 1], [1, 0], [0, 0]];
    var t = clock || 0;
    var WHITE = [1, 1, 1];

    function vtx(x, y, z, u, v, light, cr, cg, cb) {
      data[p++] = x; data[p++] = y; data[p++] = z;
      data[p++] = u; data[p++] = v; data[p++] = light;
      data[p++] = cr; data[p++] = cg; data[p++] = cb;
    }
    function pushCube(cx, cy, cz, hx, hy, hz, ca, sa, tiles, color, ambient) {
      for (var f = 0; f < 6; f++) {
        var face = CUBE_FACES[f];
        var tile = tiles.length >= 3 ? tiles[face.tile] : tiles[0];
        var rect = AT.uv(tile);
        var light = ambient * FACE_SHADES[f];
        for (var q = 0; q < 6; q++) {
          var ci = order[q];
          var vv = face.v[ci];
          var lx = vv[0] * hx, ly = vv[1] * hy, lz = vv[2] * hz;
          var uv = faceUV[ci];
          vtx(cx + lx * ca - lz * sa, cy + ly, cz + lx * sa + lz * ca,
            rect[0] + uv[0] * (rect[2] - rect[0]),
            rect[1] + uv[1] * (rect[3] - rect[1]),
            light, color[0], color[1], color[2]);
        }
      }
    }

    for (var i = 0; i < sprites.length; i++) {
      var s = sprites[i];
      var light = s.light == null ? 1.0 : s.light;
      var color = s.color || WHITE;
      if (s.box) {
        var ang = s.yaw || 0;
        pushCube(s.x, s.y, s.z, s.box[0], s.box[1], s.box[2],
          Math.cos(ang), Math.sin(ang), [45], color, light);
      } else if (s.blockId) {
        var def = Blocks.get(s.blockId);
        var ang2 = t * 2.0 + s.x * 1.7 + s.z * 1.3;
        var hs = (s.size || 0.4) * 0.5;
        pushCube(s.x, s.y, s.z, hs, hs, hs, Math.cos(ang2), Math.sin(ang2), def.tex, color, light);
      } else {
        var rect2 = AT.uv(s.tile | 0);
        var hs2 = (s.size || 0.4) * 0.5;
        for (var q2 = 0; q2 < 6; q2++) {
          var corner = quad[order[q2]];
          var sx = corner[0], sy = corner[1];
          vtx(s.x + rx * hs2 * sx + ux * hs2 * sy,
            s.y + uy * hs2 * sy,
            s.z + rz * hs2 * sx + uz * hs2 * sy,
            sx > 0 ? rect2[2] : rect2[0],
            sy > 0 ? rect2[1] : rect2[3],
            light, color[0], color[1], color[2]);
        }
      }
    }
    if (!this.spriteVao) {
      var vao = gl.createVertexArray();
      var vbo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 36, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 36, 20);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 36, 24);
      gl.bindVertexArray(null);
      this.spriteVao = vao;
      this.spriteVbo = vbo;
    }
    gl.useProgram(this.progSprite);
    gl.uniformMatrix4fv(this.uSprite.uViewProj, false, vp);
    gl.uniform3fv(this.uSprite.uCamPos, eye);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(this.uSprite.uAtlas, 0);
    gl.uniform3fv(this.uSprite.uFogColor, fog);
    gl.uniform1f(this.uSprite.uFogNear, fogNear);
    gl.uniform1f(this.uSprite.uFogFar, fogFar);
    gl.uniform1f(this.uSprite.uDayLight, dayLight);
    gl.bindVertexArray(this.spriteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteVbo);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, p), gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.drawArrays(gl.TRIANGLES, 0, p / 9);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    return sprites.length;
  };

  Renderer.prototype._resize = function () {
    var c = this.canvas;
    var dpr = Math.min(root.devicePixelRatio || 1, 2);
    var w = Math.floor((c.clientWidth || root.innerWidth) * dpr);
    var h = Math.floor((c.clientHeight || root.innerHeight) * dpr);
    if (w > 0 && h > 0 && (c.width !== w || c.height !== h)) {
      c.width = w;
      c.height = h;
    }
  };

  Renderer.prototype.skyState = function (time) {
    var t = U.mod(time, 1);
    var ang = t * Math.PI * 2;
    var alt = Math.sin(ang);
    var horiz = Math.cos(ang);
    var daylight = U.smooth(-0.08, 0.30, alt);
    var night = 1 - daylight;
    var sunset = (1 - U.smooth(0.0, 0.38, Math.abs(alt))) * (0.3 + 0.7 * daylight);
    var dayZ = [0.28, 0.52, 0.92], dayH = [0.70, 0.85, 0.98];
    var nightZ = [0.012, 0.018, 0.055], nightH = [0.045, 0.065, 0.13];
    var sunsetC = [1.0, 0.44, 0.20];
    var zenith = mix3(nightZ, dayZ, daylight);
    var horizon = mix3(nightH, dayH, daylight);
    horizon = mix3(horizon, sunsetC, sunset * 0.55);
    // 地平线以下与雾色接近, 避免远处地面与天空交界出现突兀色带
    var ground = [horizon[0] * 0.90, horizon[1] * 0.90, horizon[2] * 0.94];
    var sunDir = U.normalize3(horiz, alt, 0.32);
    var sunColor = mix3([1.0, 0.52, 0.2], [1.0, 0.95, 0.85], U.smooth(0.0, 0.35, alt));
    var light = 0.32 + 0.68 * daylight;
    return {
      zenith: zenith, horizon: horizon, ground: ground,
      sunDir: sunDir, sunColor: sunColor, night: night,
      daylight: daylight, light: light
    };
  };

  Renderer.prototype.render = function (s) {
    var gl = this.gl;
    this._resize();
    var W = this.canvas.width, H = this.canvas.height;
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    var eye = s.eye;
    var cp = Math.cos(s.pitch);
    var dir = [Math.sin(s.yaw) * cp, Math.sin(s.pitch), -Math.cos(s.yaw) * cp];
    var view = VC.Mat4.lookAt(eye, [eye[0] + dir[0], eye[1] + dir[1], eye[2] + dir[2]], [0, 1, 0]);
    var proj = VC.Mat4.perspective((s.fov || 70) * Math.PI / 180, W / H, 0.06, 700);
    var vp = VC.Mat4.multiply(proj, view);
    var invVP = VC.Mat4.invert(vp);
    var sky = this.skyState(s.time);
    if (s.dimension === 'nether') {
      sky = {
        zenith: [0.16, 0.025, 0.02], horizon: [0.52, 0.09, 0.035], ground: [0.18, 0.03, 0.02],
        sunDir: [0, 1, 0], sunColor: [0, 0, 0], night: 1, daylight: 0, light: 1.0
      };
    }
    if (s.dimension === 'end') {
      sky = {
        zenith: [0.015, 0.01, 0.035], horizon: [0.08, 0.04, 0.14], ground: [0.02, 0.01, 0.04],
        sunDir: [0, 1, 0], sunColor: [0, 0, 0], night: 1, daylight: 0, light: 0.9
      };
    }
    var underwater = !!s.underwater ? 1 : 0;
    var fog = s.underwater ? [0.05, 0.17, 0.34] : (s.dimension === 'nether' ? [0.38, 0.07, 0.03] : (s.dimension === 'end' ? [0.06, 0.03, 0.1] : sky.horizon));
    var fogNear = s.underwater ? 0.4 : (s.fogNear || 48);
    var fogFar = s.underwater ? 26 : (s.fogFar || 96);
    var time = (s.clock || 0);

    // --- 天空 ---
    if (!s.skipSky) {
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.progSky);
    gl.uniformMatrix4fv(this.uSky.uInvViewProj, false, invVP);
    gl.uniform3fv(this.uSky.uCamPos, eye);
    gl.uniform3fv(this.uSky.uZenith, sky.zenith);
    gl.uniform3fv(this.uSky.uHorizon, sky.horizon);
    gl.uniform3fv(this.uSky.uGround, sky.ground);
    gl.uniform3fv(this.uSky.uSunDir, sky.sunDir);
    gl.uniform3fv(this.uSky.uSunColor, sky.sunColor);
    gl.uniform1f(this.uSky.uNight, sky.night);
    gl.uniform1f(this.uSky.uDaylight, sky.daylight);
    gl.uniform1f(this.uSky.uUnderwater, underwater);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    }

    var planes = extractPlanes(vp);
    var R = s.viewDistance || 6;
    var maxDist2 = (R * CS + 40) * (R * CS + 40);

    // --- 不透明地形 ---
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.useProgram(this.progTerrain);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(this.uTerrain.uAtlas, 0);
    gl.uniformMatrix4fv(this.uTerrain.uViewProj, false, vp);
    gl.uniform3fv(this.uTerrain.uCamPos, eye);
    gl.uniform3fv(this.uTerrain.uFogColor, fog);
    gl.uniform1f(this.uTerrain.uFogNear, fogNear);
    gl.uniform1f(this.uTerrain.uFogFar, fogFar);
    gl.uniform1f(this.uTerrain.uDayLight, sky.light);
    gl.uniform1f(this.uTerrain.uUnderwater, underwater);

    var chunks = s.world.chunks;
    var drawn = 0, tris = 0;
    var waterList = [];
    chunks.forEach(function (ch) {
      if (!ch.gpu || !ch.mesh) return;
      var ox = ch.cx * CS, oz = ch.cz * CS;
      var dx = ox + 8 - eye[0], dz = oz + 8 - eye[2];
      if (dx * dx + dz * dz > maxDist2) return;
      if (!aabbVisible(planes, ox, 0, oz, ox + CS, CH, oz + CS)) return;
      if (ch.gpu.opaque && !s.skipOpaque) {
        gl.uniform3f(this.uTerrain.uChunkPos, ox, 0, oz);
        gl.bindVertexArray(ch.gpu.opaque.vao);
        gl.drawArrays(gl.TRIANGLES, 0, ch.gpu.opaque.count);
        drawn++;
        tris += ch.gpu.opaque.count / 3;
      }
      if (ch.gpu.water) {
        waterList.push({ ch: ch, ox: ox, oz: oz, d: dx * dx + dz * dz });
      }
    }, this);

    // --- 掉落物 / 粒子 (billboard) ---
    var spriteDrawn = 0;
    if (s.sprites && s.sprites.length) {
      spriteDrawn = this._drawSprites(s.sprites, vp, eye, fog, fogNear, fogFar, sky.light, dir, time);
    }

    // --- 方块高亮 ---
    if (s.target) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.progLine);
      gl.uniformMatrix4fv(this.uLine.uViewProj, false, vp);
      gl.uniform3f(this.uLine.uMin, s.target.x - 0.004, s.target.y - 0.004, s.target.z - 0.004);
      gl.uniform3f(this.uLine.uSize, 1.008, 1.008, 1.008);
      gl.uniform4f(this.uLine.uColor, 0.02, 0.02, 0.02, 0.65);
      gl.bindVertexArray(this.lineVao);
      gl.drawArrays(gl.LINES, 0, this.lineCount);
      gl.disable(gl.BLEND);
    }

    // --- 水面 (半透明, 由远到近) ---
    if (!s.skipWater && waterList.length) {
      waterList.sort(function (a, b) { return b.d - a.d; });
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(this.progWater);
      gl.uniformMatrix4fv(this.uWater.uViewProj, false, vp);
      gl.uniform3fv(this.uWater.uCamPos, eye);
      gl.uniform3fv(this.uWater.uFogColor, fog);
      gl.uniform1f(this.uWater.uFogNear, fogNear);
      gl.uniform1f(this.uWater.uFogFar, fogFar);
      gl.uniform1f(this.uWater.uDayLight, sky.light);
      gl.uniform1f(this.uWater.uUnderwater, underwater);
      gl.uniform1f(this.uWater.uTime, time);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
      gl.uniform1i(this.uWater.uAtlas, 0);
      for (var i = 0; i < waterList.length; i++) {
        var w = waterList[i];
        gl.uniform3f(this.uWater.uChunkPos, w.ox, 0, w.oz);
        gl.bindVertexArray(w.ch.gpu.water.vao);
        gl.drawArrays(gl.TRIANGLES, 0, w.ch.gpu.water.count);
        drawn++;
        tris += w.ch.gpu.water.count / 3;
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
    }

    gl.bindVertexArray(null);
    this.stats.chunksDrawn = drawn;
    this.stats.triangles = tris;
    this.stats.spritesDrawn = spriteDrawn;
    return { chunksDrawn: drawn, triangles: tris, sprites: spriteDrawn };
  };

  Renderer.prototype.glInfo = function () {
    var gl = this.gl;
    return {
      version: gl.getParameter(gl.VERSION),
      renderer: gl.getParameter(gl.RENDERER),
      error: gl.getError()
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
