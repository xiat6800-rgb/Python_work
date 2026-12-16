"""把 tools/terrain-map.mjs 导出的地形数据渲染成 PNG 地图。
用法: python tools/render_terrain_map.py
"""
import json
import os
import numpy as np
from PIL import Image, ImageDraw

with open("temp/terrain-map.json", "r", encoding="utf-8") as f:
    data = json.load(f)

n = data["n"]
half = data["half"]
step = data["step"]
sea = data["sea"]
H = np.array(data["heights"], dtype=np.float32).reshape(n, n)
T = np.array(data["types"], dtype=np.int32).reshape(n, n)
MO = np.array(data["moists"], dtype=np.float32).reshape(n, n)

# 方块 id
SAND, GRASS, SNOWGRASS, GRAVEL = 5, 1, 14, 7

# 基础颜色
img = np.zeros((n, n, 3), dtype=np.float32)
# 山坡光照 (西北方向)
dz, dx = np.gradient(H)
shade = np.clip(1.0 - (dx * 0.9 + dz * 0.7) * 0.14, 0.62, 1.28)

for iz in range(n):
    for ix in range(n):
        h = H[iz, ix]
        top = T[iz, ix]
        if h < sea:
            depth = min(1.0, (sea - h) / 16.0)
            base = np.array([58, 116, 200], dtype=np.float32) * (1.0 - depth * 0.55) + \
                   np.array([16, 40, 90], dtype=np.float32) * (depth * 0.55)
            base = base + np.array([12, 20, 30]) * (1.0 - depth) * 0.4
            s = 1.0
        elif top == SAND:
            base = np.array([224, 211, 160], dtype=np.float32)
            s = shade[iz, ix]
        elif top == SNOWGRASS:
            base = np.array([240, 246, 252], dtype=np.float32)
            s = shade[iz, ix]
        elif top == GRAVEL:
            base = np.array([140, 134, 128], dtype=np.float32)
            s = shade[iz, ix]
        else:
            # 草地: 湿度影响绿色深浅
            m = MO[iz, ix]
            base = np.array([116, 168, 74], dtype=np.float32) * (0.86 + 0.16 * m) + \
                   np.array([70, 128, 48], dtype=np.float32) * (1 - (0.86 + 0.16 * m))
            if h > 58:
                base = base * 0.92 + np.array([150, 150, 150]) * 0.08
            s = shade[iz, ix]
        img[iz, ix] = np.clip(base * s, 0, 255)

out = Image.fromarray(img.astype(np.uint8), "RGB")
scale = 3
out = out.resize((n * scale, n * scale), Image.NEAREST)

# 网格线: 每 128 方块
draw = ImageDraw.Draw(out)
grid = int(128 / step) * scale
for i in range(grid, n * scale, grid):
    draw.line([(i, 0), (i, n * scale)], fill=(255, 255, 255), width=1)
    draw.line([(0, i), (n * scale, i)], fill=(255, 255, 255), width=1)

# 标注种子与比例
draw.rectangle([8, 8, 372, 62], fill=(10, 14, 20))
draw.text((16, 14), "VoxelCraft terrain map", fill=(190, 230, 170))
draw.text((16, 34), f"seed={data['seed']}  {n}x{n} samples  step={step}  "
                    f"h={data['minH']}..{data['maxH']}  water={data['water']/ (n*n) *100:.1f}%",
          fill=(220, 230, 235))

os.makedirs("screenshots", exist_ok=True)
out.save("screenshots/terrain-map.png")
print("已保存 screenshots/terrain-map.png", out.size)
