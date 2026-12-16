# 贪吃蛇 · Snake Game

零依赖的浏览器贪吃蛇小游戏，原生 HTML + CSS + JavaScript 实现。

## 运行方式

双击 `index.html` 即可在浏览器中直接运行；也可以用任意静态服务器打开本目录，例如：

```bash
cd snake-game
python -m http.server 8000
# 浏览器访问 http://localhost:8000
```

无需 `npm install`，无需构建步骤。

## 操作说明

| 操作 | 键盘 | 移动端 |
| --- | --- | --- |
| 移动 | 方向键 / WASD | 在游戏区域滑动，或点击屏幕方向键 |
| 开始 / 暂停 / 继续 | 空格键 | 点击「开始 / 暂停 / 继续」按钮 |
| 重新开始 | 点击「重新开始」按钮 | 同左 |

规则：吃到食物身体增长并得分（每个 10 分）；撞墙或撞到自身即结束；分数越高蛇移动越快（间隔最低 70ms）；最高分保存在浏览器 localStorage 中。蛇不能直接 180° 掉头。

## 给 QA 的测试接口

`game.js` 使用 UMD 风格导出纯逻辑层 `SnakeLogic`：

- 浏览器：`window.SnakeLogic`
- Node.js：`const L = require('./game.js');`

暴露的函数 / 常量：

```text
DIRECTIONS                 四个方向 { UP, DOWN, LEFT, RIGHT }
DEFAULT_GRID_SIZE          默认网格边长 20
DEFAULT_POINTS_PER_FOOD    每个食物分值 10
DEFAULT_INITIAL_INTERVAL   初始移动间隔 180ms
DEFAULT_MIN_INTERVAL       最快移动间隔 70ms
DEFAULT_SPEED_STEP         每 50 分提升一级速度
DEFAULT_SPEED_DECREMENT    每级减少 12ms

normalizeGridSize(gridSize)
isValidDirection(direction)
createInitialSnake(gridSize)
isSamePosition(a, b)
isOppositeDirection(a, b)
getNextHead(head, direction)
isOutOfBounds(position, gridSize)
isOnSnake(position, snake)
isCollision(position, snake, gridSize)
generateFood(snake, gridSize, randomFn)
calculateScore(foodCount, pointsPerFood)
calculateSpeed(initialInterval, score, options)
getSpeedLevel(score, scoreStep)
createGameState(options)
advanceGame(state, requestedDirection, randomFn)
```

`generateFood`、`advanceGame`、`createGameState` 均支持注入 `randomFn`，便于确定性单元测试。

示例（Node.js）：

```js
const assert = require('assert');
const L = require('./game.js');

assert.strictEqual(L.isOppositeDirection(L.DIRECTIONS.LEFT, L.DIRECTIONS.RIGHT), true);
assert.deepStrictEqual(L.getNextHead({ x: 5, y: 5 }, L.DIRECTIONS.UP), { x: 5, y: 4 });
assert.strictEqual(L.isCollision({ x: -1, y: 3 }, [], 20), true);
assert.strictEqual(L.calculateScore(3), 30);
assert.strictEqual(L.calculateSpeed(180, 500), 70); // 速度达到上限

const state = L.createGameState({ gridSize: 6, randomFn: () => 0 });
assert.strictEqual(state.snake.length, 3);
assert.strictEqual(state.food.x >= 0 && state.food.x < 6, true);
```

## 文件说明

- `index.html`：页面结构（分数面板、画布、控制按钮、方向键）
- `style.css`：浅色主题样式与响应式布局
- `game.js`：纯逻辑层 + 浏览器 UI 层
- `README.md`：本说明
