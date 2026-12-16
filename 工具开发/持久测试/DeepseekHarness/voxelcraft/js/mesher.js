/* VoxelCraft - mesher.js
 * 把区块体素数据转换为带 AO / 天空光 / 方块光的三角面顶点数组。
 * 顶点格式: [x, y, z, u, v, light, blockLight, skyLight] 共 8 个 float。
 * 不依赖 DOM, 可在 Node 中测试。
 */
(function (root) {
  'use strict';
  var VC = root.VC;
  var B = VC.Blocks;
  var AT = VC.Atlas;
  var CS = 16, CH = 96;
  var WATER = B.ID.WATER, TORCH = B.ID.TORCH;
  var VERT = 8;

  var AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  var FACES = [];
  (function () {
    for (var axis = 0; axis < 3; axis++) {
      for (var si = 0; si < 2; si++) {
        var sign = si === 0 ? -1 : 1;
        FACES.push({
          axis: axis,
          sign: sign,
          normal: [AXES[axis][0] * sign, AXES[axis][1] * sign, AXES[axis][2] * sign],
          t1: AXES[(axis + 1) % 3],
          t2: AXES[(axis + 2) % 3],
          plane: sign > 0 ? 1 : 0,
          tileIndex: axis === 1 ? (sign > 0 ? 0 : 1) : 2,
          shade: axis === 1 ? (sign > 0 ? 1.0 : 0.55) : (axis === 0 ? 0.82 : 0.70),
          corners: sign > 0
            ? [[0, 0], [1, 0], [1, 1], [0, 1]]
            : [[0, 0], [0, 1], [1, 1], [1, 0]]
        });
      }
    }
  })();

  function sample(ch, world, x, y, z) {
    if (y < 0 || y >= CH) return 0;
    if (x >= 0 && x < CS && z >= 0 && z < CS) {
      return ch.blocks[x + z * CS + y * CS * CS];
    }
    return world.getBlock(ch.cx * CS + x, y, ch.cz * CS + z);
  }

  function faceVisible(selfId, nbId) {
    if (nbId === 0) return true;
    if (B.isOpaque(nbId)) return false;
    if (nbId === selfId) return false;
    if (selfId === WATER && B.isLiquid(nbId)) return false;
    return true;
  }

  // 方块光: 0..1, 略微加强衰减曲线
  function blockLightAt(world, wx, wy, wz) {
    if (!world.light) return 0;
    var l = world.light.getBlockLight(wx, wy, wz);
    if (!l) return 0;
    return Math.pow(l / 15, 1.35);
  }

  // 天空光: 该格是否暴露在天空下 (0/1)
  function skyLightAt(world, wx, wy, wz) {
    if (!world.isSkyLit) return 1;
    return world.isSkyLit(wx, wy, wz) ? 1 : 0;
  }

  function pushVert(pass, x, y, z, u, v, light, bl, sky) {
    pass.push(x, y, z, u, v, light, bl, sky);
  }

  function emit(pass, ch, world, x, y, z, face, tile, isWater, yTop) {
    var rect = AT.uv(tile);
    var u0 = rect[0], v0 = rect[1], du = rect[2] - rect[0], dv = rect[3] - rect[1];
    var ax = face.axis, t1 = face.t1, t2 = face.t2, n = face.normal;
    var ox = x + (ax === 0 ? face.plane : 0);
    var oy = y + (ax === 1 ? face.plane : 0);
    var oz = z + (ax === 2 ? face.plane : 0);
    var nx = x + n[0], ny = y + n[1], nz = z + n[2];
    var wxN = ch.cx * CS + nx, wzN = ch.cz * CS + nz;
    var bl = blockLightAt(world, wxN, ny, wzN);
    var sky = skyLightAt(world, wxN, ny, wzN);
    var vx = [0, 0, 0, 0], vy = [0, 0, 0, 0], vz = [0, 0, 0, 0];
    var uvs = [0, 0, 0, 0, 0, 0, 0, 0], lights = [0, 0, 0, 0];
    for (var k = 0; k < 4; k++) {
      var c1 = face.corners[k][0], c2 = face.corners[k][1];
      var px = ox + t1[0] * c1 + t2[0] * c2;
      var py = oy + t1[1] * c1 + t2[1] * c2;
      var pz = oz + t1[2] * c1 + t2[2] * c2;
      if (isWater && py === y + 1) py = yTop;
      vx[k] = px; vy[k] = py; vz[k] = pz;
      var uu, vv;
      if (ax === 0) { uu = c2; vv = 1 - c1; }
      else if (ax === 2) { uu = c1; vv = 1 - c2; }
      else { uu = c2; vv = c1; }
      uvs[k * 2] = u0 + uu * du;
      uvs[k * 2 + 1] = v0 + vv * dv;
      var light;
      if (isWater) {
        light = face.shade * 0.95;
      } else {
        var s1 = c1 ? 1 : -1, s2 = c2 ? 1 : -1;
        var a1 = B.isOpaque(sample(ch, world, nx + t1[0] * s1, ny + t1[1] * s1, nz + t1[2] * s1)) ? 1 : 0;
        var a2 = B.isOpaque(sample(ch, world, nx + t2[0] * s2, ny + t2[1] * s2, nz + t2[2] * s2)) ? 1 : 0;
        var ac = B.isOpaque(sample(ch, world,
          nx + t1[0] * s1 + t2[0] * s2,
          ny + t1[1] * s1 + t2[1] * s2,
          nz + t1[2] * s1 + t2[2] * s2)) ? 1 : 0;
        var level = (a1 && a2) ? 0 : (3 - (a1 + a2 + ac));
        var ao = 0.55 + 0.45 * (level / 3);
        light = face.shade * ao;
      }
      lights[k] = light;
    }
    // 两个三角形: (0,1,2) 与 (0,2,3)
    var order = [0, 1, 2, 0, 2, 3];
    for (var q = 0; q < 6; q++) {
      var i = order[q];
      pushVert(pass, vx[i], vy[i], vz[i], uvs[i * 2], uvs[i * 2 + 1], lights[i], bl, sky);
    }
  }

  // 十字方块 (火把): 两片交叉平面, 正反双面
  function emitCross(pass, ch, world, x, y, z, tile) {
    var rect = AT.uv(tile);
    var wx = ch.cx * CS + x, wz = ch.cz * CS + z;
    var bl = blockLightAt(world, wx, y, wz);
    var sky = skyLightAt(world, wx, y, wz);
    var light = 1.0;
    var planes = [
      [[0.15, 0, 0.15], [0.85, 0, 0.85]],
      [[0.85, 0, 0.15], [0.15, 0, 0.85]]
    ];
    var h = 0.68;
    var u0 = rect[0], v0 = rect[1], du = rect[2] - rect[0], dv = rect[3] - rect[1];
    for (var p = 0; p < 2; p++) {
      var a = planes[p][0], b = planes[p][1];
      var corners = [
        [a[0], 0, a[2], 0, 1],
        [b[0], 0, b[2], 1, 1],
        [b[0], h, b[2], 1, 0],
        [a[0], h, a[2], 0, 0]
      ];
      var order = [0, 1, 2, 0, 2, 3];
      for (var side = 0; side < 2; side++) {
        for (var q = 0; q < 6; q++) {
          var ci = side === 0 ? order[q] : order[5 - q];
          var c = corners[ci];
          pushVert(pass, x + c[0], y + c[1], z + c[2],
            u0 + c[3] * du, v0 + c[4] * dv, light, bl, sky);
        }
      }
    }
  }

  // 任意长方体 (木门/栅栏等非立方体) 的 6 个面
  function emitBox(pass, ch, world, x, y, z, bmin, bmax, tile) {
    var rect = AT.uv(tile);
    var u0 = rect[0], v0 = rect[1], du = rect[2] - rect[0], dv = rect[3] - rect[1];
    var wx = ch.cx * CS + x, wz = ch.cz * CS + z;
    for (var f = 0; f < 6; f++) {
      var face = FACES[f];
      var nx = face.normal[0], ny = face.normal[1], nz = face.normal[2];
      var bl = blockLightAt(world, wx + nx, y + ny, wz + nz);
      var sky = skyLightAt(world, wx + nx, y + ny, wz + nz);
      var ax = face.axis, t1 = face.t1, t2 = face.t2;
      var i1 = t1[0] ? 0 : (t1[1] ? 1 : 2);
      var i2 = t2[0] ? 0 : (t2[1] ? 1 : 2);
      var pts = [];
      for (var k = 0; k < 4; k++) {
        var c1 = face.corners[k][0], c2 = face.corners[k][1];
        var p = [bmin[0], bmin[1], bmin[2]];
        p[ax] = face.sign > 0 ? bmax[ax] : bmin[ax];
        p[i1] = bmin[i1] + c1 * (bmax[i1] - bmin[i1]);
        p[i2] = bmin[i2] + c2 * (bmax[i2] - bmin[i2]);
        var uu, vv;
        if (ax === 0) { uu = c2; vv = 1 - c1; }
        else if (ax === 2) { uu = c1; vv = 1 - c2; }
        else { uu = c2; vv = c1; }
        pts.push({ x: x + p[0], y: y + p[1], z: z + p[2], u: u0 + uu * du, v: v0 + vv * dv });
      }
      var order = [0, 1, 2, 0, 2, 3];
      for (var q = 0; q < 6; q++) {
        var pt = pts[order[q]];
        pushVert(pass, pt.x, pt.y, pt.z, pt.u, pt.v, face.shade, bl, sky);
      }
    }
  }

  function fenceNeighbor(id) {
    if (!id) return false;
    if (B.isSolid(id)) return true;
    var d = B.LIST[id];
    return !!(d && d.fence);
  }

  function emitFence(pass, ch, world, x, y, z, tile) {
    emitBox(pass, ch, world, x, y, z, [0.375, 0, 0.375], [0.625, 1, 0.625], tile);
    var dirs = [[0, 0, -1, [0.4375, 0.3, 0, 0.5625, 0.44, 0.5]],
      [0, 0, 1, [0.4375, 0.3, 0.5, 0.5625, 0.44, 1]],
      [-1, 0, 0, [0, 0.3, 0.4375, 0.5, 0.44, 0.5625]],
      [1, 0, 0, [0.5, 0.3, 0.4375, 1, 0.44, 0.5625]]];
    var dirsHi = [[0, 0, -1, [0.4375, 0.68, 0, 0.5625, 0.82, 0.5]],
      [0, 0, 1, [0.4375, 0.68, 0.5, 0.5625, 0.82, 1]],
      [-1, 0, 0, [0, 0.68, 0.4375, 0.5, 0.82, 0.5625]],
      [1, 0, 0, [0.5, 0.68, 0.4375, 1, 0.82, 0.5625]]];
    for (var d = 0; d < 4; d++) {
      var nb = sample(ch, world, x + dirs[d][0], y + dirs[d][1], z + dirs[d][2]);
      if (!fenceNeighbor(nb)) continue;
      var b1 = dirs[d][3], b2 = dirsHi[d][3];
      emitBox(pass, ch, world, x, y, z, [b1[0], b1[1], b1[2]], [b1[3], b1[4], b1[5]], tile);
      emitBox(pass, ch, world, x, y, z, [b2[0], b2[1], b2[2]], [b2[3], b2[4], b2[5]], tile);
    }
  }

  function emitDoor(pass, ch, world, x, y, z, tile, open, orient) {
    var ns = (orient === 'n' || orient === 's');
    if (ns) {
      if (open) emitBox(pass, ch, world, x, y, z, [0.44, 0, 0.02], [0.56, 1, 0.98], tile);
      else emitBox(pass, ch, world, x, y, z, [0.02, 0, 0.44], [0.98, 1, 0.56], tile);
    } else {
      if (open) emitBox(pass, ch, world, x, y, z, [0.02, 0, 0.44], [0.98, 1, 0.56], tile);
      else emitBox(pass, ch, world, x, y, z, [0.44, 0, 0.02], [0.56, 1, 0.98], tile);
    }
  }

  function emitPlate(pass, ch, world, x, y, z, tile) {
    emitBox(pass, ch, world, x, y, z, [0.05, 0, 0.05], [0.95, 0.08, 0.95], tile);
  }

  function emitSlab(pass, ch, world, x, y, z, tile) {
    emitBox(pass, ch, world, x, y, z, [0, 0, 0], [1, 0.5, 1], tile);
  }

  function emitStairs(pass, ch, world, x, y, z, tile, orient) {
    emitBox(pass, ch, world, x, y, z, [0, 0, 0], [1, 0.5, 1], tile);
    if (orient === 'n') emitBox(pass, ch, world, x, y, z, [0, 0.5, 0], [1, 1, 0.5], tile);
    else if (orient === 'e') emitBox(pass, ch, world, x, y, z, [0.5, 0.5, 0], [1, 1, 1], tile);
    else if (orient === 's') emitBox(pass, ch, world, x, y, z, [0, 0.5, 0.5], [1, 1, 1], tile);
    else emitBox(pass, ch, world, x, y, z, [0, 0.5, 0], [0.5, 1, 1], tile);
  }

  function emitHopper(pass, ch, world, x, y, z, tile) {
    emitBox(pass, ch, world, x, y, z, [0.25, 0, 0.25], [0.75, 0.35, 0.75], tile);
    emitBox(pass, ch, world, x, y, z, [0.15, 0.35, 0.15], [0.85, 0.62, 0.85], tile);
    emitBox(pass, ch, world, x, y, z, [0.06, 0.62, 0.06], [0.94, 0.95, 0.94], tile);
  }

  function emitWire(pass, ch, world, x, y, z, tile) {
    emitBox(pass, ch, world, x, y, z, [0, 0, 0.43], [1, 0.06, 0.57], tile);
    emitBox(pass, ch, world, x, y, z, [0.43, 0, 0], [0.57, 0.06, 1], tile);
  }

  function emitLever(pass, ch, world, x, y, z, tile) {
    emitBox(pass, ch, world, x, y, z, [0.32, 0, 0.32], [0.68, 0.2, 0.68], tile);
    emitBox(pass, ch, world, x, y, z, [0.44, 0.2, 0.44], [0.56, 0.85, 0.56], tile);
  }

  function emitButton(pass, ch, world, x, y, z, tile) {
    emitBox(pass, ch, world, x, y, z, [0.3, 0.05, 0.3], [0.7, 0.5, 0.7], tile);
  }

  var Mesher = VC.Mesher = {
    VERT: VERT,
    // 构建区块网格
    build: function (world, ch) {
      var opaque = [], waterOut = [];
      var blocks = ch.blocks;
      for (var y = 0; y < CH; y++) {
        for (var z = 0; z < CS; z++) {
          var rowBase = z * CS + y * CS * CS;
          for (var x = 0; x < CS; x++) {
            var id = blocks[rowBase + x];
            if (id === 0) continue;
            var def = B.LIST[id];
            if (!def) continue;
            if (def.fence) {
              emitFence(opaque, ch, world, x, y, z, def.tex[0]);
              continue;
            }
            if (def.door) {
              emitDoor(opaque, ch, world, x, y, z, def.tex[0], !!def.open, def.orient);
              continue;
            }
            if (def.plate) {
              emitPlate(opaque, ch, world, x, y, z, def.tex[0]);
              continue;
            }
            if (def.wire) {
              emitWire(opaque, ch, world, x, y, z, def.tex[0]);
              continue;
            }
            if (def.lever) {
              emitLever(opaque, ch, world, x, y, z, def.tex[0]);
              continue;
            }
            if (def.button) {
              emitButton(opaque, ch, world, x, y, z, def.tex[0]);
              continue;
            }
            if (def.repeater) {
              emitBox(opaque, ch, world, x, y, z, [0.08, 0, 0.08], [0.92, 0.14, 0.92], def.tex[0]);
              continue;
            }
            if (def.rail) {
              emitBox(opaque, ch, world, x, y, z, [0, 0, 0], [1, 0.05, 1], def.tex[0]);
              continue;
            }
            if (def.slab) {
              emitSlab(opaque, ch, world, x, y, z, def.tex[0]);
              continue;
            }
            if (def.stairs) {
              emitStairs(opaque, ch, world, x, y, z, def.tex[0], def.orient);
              continue;
            }
            if (def.hopper) {
              emitHopper(opaque, ch, world, x, y, z, def.tex[0]);
              continue;
            }
            if (def.cross) {
              emitCross(opaque, ch, world, x, y, z, def.tex[0]);
              continue;
            }
            if (def.liquid) {
              var above = sample(ch, world, x, y + 1, z);
              var yTop = above === id ? y + 1 : y + 0.9;
              for (var wi = 0; wi < 6; wi++) {
                var wf = FACES[wi];
                var wnb = sample(ch, world, x + wf.normal[0], y + wf.normal[1], z + wf.normal[2]);
                if (!faceVisible(id, wnb)) continue;
                emit(waterOut, ch, world, x, y, z, wf, def.tex[wf.tileIndex], true, yTop);
              }
              continue;
            }
            for (var f = 0; f < 6; f++) {
              var face = FACES[f];
              var nb = sample(ch, world, x + face.normal[0], y + face.normal[1], z + face.normal[2]);
              if (!faceVisible(id, nb)) continue;
              var pass = def.transparent ? waterOut : opaque;
              emit(pass, ch, world, x, y, z, face, def.tex[face.tileIndex], false, y + 1);
            }
          }
        }
      }
      return {
        opaque: opaque.length ? new Float32Array(opaque) : null,
        water: waterOut.length ? new Float32Array(waterOut) : null,
        faces: (opaque.length + waterOut.length) / (6 * VERT)
      };
    },
    FACES: FACES
  };
})(typeof window !== 'undefined' ? window : globalThis);
