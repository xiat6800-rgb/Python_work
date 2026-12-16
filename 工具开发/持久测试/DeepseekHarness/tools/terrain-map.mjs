/* terrain-map.mjs — 导出一块区域的地形高度/表层方块, 用于可视化检查世界生成。
 * 输出: temp/terrain-map.json
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve('voxelcraft');
const ctx = vm.createContext({ console });
for (const f of ['util.js', 'blocks.js', 'world.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), ctx, { filename: f });
}
const VC = ctx.VC;
const B = VC.Blocks;
const SEED = Number(process.argv[2] || 2024);
const world = new VC.World(SEED);
const HALF = 512, STEP = 4;
const N = (HALF * 2) / STEP + 1;
const heights = [];
const types = [];
const temps = [];
const moists = [];
let minH = 999, maxH = -1, water = 0;
for (let iz = 0; iz < N; iz++) {
  for (let ix = 0; ix < N; ix++) {
    const wx = -HALF + ix * STEP;
    const wz = -HALF + iz * STEP;
    const info = world.columnInfo(wx, wz);
    heights.push(info.h);
    types.push(info.top);
    temps.push(Math.round(info.t * 100) / 100);
    moists.push(Math.round(info.m * 100) / 100);
    minH = Math.min(minH, info.h);
    maxH = Math.max(maxH, info.h);
    if (info.h < VC.SEA) water++;
  }
}
const out = { seed: SEED, half: HALF, step: STEP, n: N, sea: VC.SEA, minH, maxH, water, heights, types, temps, moists };
fs.mkdirSync('temp', { recursive: true });
fs.writeFileSync('temp/terrain-map.json', JSON.stringify(out));
console.log('地图导出完成: ' + N + 'x' + N + ', 高度 ' + minH + '..' + maxH +
  ', 海洋占比 ' + ((water / (N * N)) * 100).toFixed(1) + '%');
