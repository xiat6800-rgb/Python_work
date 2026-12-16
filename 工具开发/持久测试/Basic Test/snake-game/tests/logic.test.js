/**
 * SnakeLogic 纯逻辑层单元测试
 *
 * 运行方式：node --test tests/
 * 零依赖：仅使用 Node 内置 node:test 与 node:assert。
 *
 * 测试设计原则：
 * - 所有随机性通过注入 randomFn 消除，保证结果确定可复现；
 * - 断言基于 PRD / README 约定的规则，而非实现细节；
 * - 每个用例遵循 Arrange-Act-Assert 结构。
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const L = require('../game.js');

/** 构造一个可控的游戏状态，测试中不复用同一对象。 */
function makeState(overrides) {
  return Object.assign(
    {
      gridSize: 20,
      pointsPerFood: 10,
      snake: [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 }
      ],
      direction: L.DIRECTIONS.RIGHT,
      food: { x: 15, y: 15 },
      score: 0,
      foodCount: 0,
      status: 'running'
    },
    overrides
  );
}

/** 始终返回固定值的随机函数，便于精确控制 generateFood 的取值。 */
function fixedRandom(value) {
  return function () {
    return value;
  };
}

/* ============================================================
   常量与导出接口
   ============================================================ */
test('导出接口齐全且为函数/对象', () => {
  const functions = [
    'normalizeGridSize', 'isValidDirection', 'createInitialSnake', 'isSamePosition',
    'isOppositeDirection', 'getNextHead', 'isOutOfBounds', 'isOnSnake',
    'isCollision', 'generateFood', 'calculateScore', 'calculateSpeed',
    'getSpeedLevel', 'createGameState', 'advanceGame'
  ];
  functions.forEach((name) => {
    assert.equal(typeof L[name], 'function', `缺少函数导出: ${name}`);
  });
  assert.deepEqual(L.DIRECTIONS, {
    UP: { x: 0, y: -1 },
    DOWN: { x: 0, y: 1 },
    LEFT: { x: -1, y: 0 },
    RIGHT: { x: 1, y: 0 }
  });
  assert.ok(Object.isFrozen(L.DIRECTIONS), 'DIRECTIONS 应被冻结');
  assert.equal(L.DEFAULT_GRID_SIZE, 20);
  assert.equal(L.DEFAULT_POINTS_PER_FOOD, 10);
  assert.equal(L.DEFAULT_INITIAL_INTERVAL, 180);
  assert.equal(L.DEFAULT_MIN_INTERVAL, 70);
  assert.equal(L.DEFAULT_SPEED_STEP, 50);
  assert.equal(L.DEFAULT_SPEED_DECREMENT, 12);
});

/* ============================================================
   normalizeGridSize
   ============================================================ */
test('normalizeGridSize: 合法值保留，非法值回退默认值 20', () => {
  assert.equal(L.normalizeGridSize(20), 20);
  assert.equal(L.normalizeGridSize(6), 6);
  assert.equal(L.normalizeGridSize(4), 4);
  assert.equal(L.normalizeGridSize('10'), 10, '数字字符串应被转换');
  assert.equal(L.normalizeGridSize(4.9), 4, '小数应向下取整');
  [3, 0, -5, 'abc', '', null, undefined, NaN, Infinity, -Infinity].forEach((value) => {
    assert.equal(L.normalizeGridSize(value), 20, `非法输入 ${String(value)} 应回退到 20`);
  });
});

/* ============================================================
   isValidDirection
   ============================================================ */
test('isValidDirection: 仅接受四个单位向量', () => {
  Object.values(L.DIRECTIONS).forEach((dir) => {
    assert.equal(L.isValidDirection(dir), true, `${JSON.stringify(dir)} 应为合法方向`);
  });
  [
    { x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }, { x: -1, y: -1 },
    null, undefined, 'up', 1, [], {}, { x: 0 }, { y: 0 }
  ].forEach((dir) => {
    assert.equal(L.isValidDirection(dir), false, `${JSON.stringify(dir)} 应为非法方向`);
  });
});

/* ============================================================
   createInitialSnake
   ============================================================ */
test('createInitialSnake: 居中、朝右、长度 3、头在索引 0', () => {
  const snake = L.createInitialSnake(20);
  assert.equal(snake.length, 3);
  assert.deepEqual(snake, [
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 }
  ]);
  assert.deepEqual(L.createInitialSnake(6), [
    { x: 3, y: 3 },
    { x: 2, y: 3 },
    { x: 1, y: 3 }
  ]);
  // 非法网格尺寸应使用默认值，仍生成合法蛇身
  const fallback = L.createInitialSnake(-1);
  assert.equal(fallback.length, 3);
  assert.equal(fallback[0].x, 10);
});

/* ============================================================
   位置/方向辅助函数
   ============================================================ */
test('isSamePosition: 正确比较坐标且安全处理空值', () => {
  assert.equal(L.isSamePosition({ x: 1, y: 2 }, { x: 1, y: 2 }), true);
  assert.equal(L.isSamePosition({ x: 1, y: 2 }, { x: 2, y: 1 }), false);
  assert.equal(L.isSamePosition(null, { x: 1, y: 2 }), false);
  assert.equal(L.isSamePosition({ x: 1, y: 2 }, undefined), false);
});

test('isOppositeDirection: 正确识别 180 度反向', () => {
  assert.equal(L.isOppositeDirection(L.DIRECTIONS.LEFT, L.DIRECTIONS.RIGHT), true);
  assert.equal(L.isOppositeDirection(L.DIRECTIONS.UP, L.DIRECTIONS.DOWN), true);
  assert.equal(L.isOppositeDirection(L.DIRECTIONS.RIGHT, L.DIRECTIONS.LEFT), true);
  assert.equal(L.isOppositeDirection(L.DIRECTIONS.DOWN, L.DIRECTIONS.UP), true);
  assert.equal(L.isOppositeDirection(L.DIRECTIONS.RIGHT, L.DIRECTIONS.DOWN), false);
  assert.equal(L.isOppositeDirection(L.DIRECTIONS.UP, L.DIRECTIONS.LEFT), false);
  assert.equal(L.isOppositeDirection(null, L.DIRECTIONS.UP), false);
});

test('getNextHead: 按方向正确位移', () => {
  assert.deepEqual(L.getNextHead({ x: 5, y: 5 }, L.DIRECTIONS.UP), { x: 5, y: 4 });
  assert.deepEqual(L.getNextHead({ x: 5, y: 5 }, L.DIRECTIONS.DOWN), { x: 5, y: 6 });
  assert.deepEqual(L.getNextHead({ x: 5, y: 5 }, L.DIRECTIONS.LEFT), { x: 4, y: 5 });
  assert.deepEqual(L.getNextHead({ x: 5, y: 5 }, L.DIRECTIONS.RIGHT), { x: 6, y: 5 });
});

test('isOutOfBounds: 边界内外的坐标判定', () => {
  assert.equal(L.isOutOfBounds({ x: 0, y: 0 }, 20), false);
  assert.equal(L.isOutOfBounds({ x: 19, y: 19 }, 20), false);
  assert.equal(L.isOutOfBounds({ x: -1, y: 3 }, 20), true);
  assert.equal(L.isOutOfBounds({ x: 20, y: 3 }, 20), true);
  assert.equal(L.isOutOfBounds({ x: 3, y: -1 }, 20), true);
  assert.equal(L.isOutOfBounds({ x: 3, y: 20 }, 20), true);
  assert.equal(L.isOutOfBounds(null, 20), true, '空位置视为越界');
  assert.equal(L.isOutOfBounds({ x: 5, y: 5 }, 4), true, '应使用传入的自定义网格尺寸');
});

test('isOnSnake: 判断位置是否落在蛇身上', () => {
  const snake = [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }];
  assert.equal(L.isOnSnake({ x: 2, y: 1 }, snake), true);
  assert.equal(L.isOnSnake({ x: 9, y: 9 }, snake), false);
  assert.equal(L.isOnSnake(null, snake), false);
  assert.equal(L.isOnSnake({ x: 1, y: 1 }, null), false, '非数组应安全返回 false');
});

test('isCollision: 越界或撞蛇身均判定为碰撞', () => {
  const snake = [{ x: 5, y: 5 }, { x: 4, y: 5 }];
  assert.equal(L.isCollision({ x: -1, y: 0 }, snake, 20), true);
  assert.equal(L.isCollision({ x: 4, y: 5 }, snake, 20), true);
  assert.equal(L.isCollision({ x: 10, y: 10 }, snake, 20), false);
});

/* ============================================================
   generateFood
   ============================================================ */
test('generateFood: 注入 randomFn=0 时取第一个空格', () => {
  const snake = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }];
  assert.deepEqual(L.generateFood(snake, 4, fixedRandom(0)), { x: 0, y: 1 });
});

test('generateFood: 注入 randomFn 接近 1 时取最后一个空格', () => {
  const snake = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }];
  assert.deepEqual(L.generateFood(snake, 4, fixedRandom(0.9999)), { x: 3, y: 3 });
});

test('generateFood: 随机值越界时被夹紧到合法索引', () => {
  const snake = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }];
  assert.deepEqual(L.generateFood(snake, 4, fixedRandom(1)), { x: 3, y: 3 }, '大于 1 应夹到末尾');
  assert.deepEqual(L.generateFood(snake, 4, fixedRandom(-0.5)), { x: 0, y: 1 }, '负数应夹到开头');
  assert.deepEqual(L.generateFood(snake, 4, fixedRandom(NaN)), { x: 0, y: 1 }, 'NaN 应回退到开头');
});

test('generateFood: 任何随机值都不会让食物落在蛇身上', () => {
  const snake = [
    { x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }, { x: 2, y: 5 }
  ];
  for (let i = 0; i <= 100; i += 1) {
    const food = L.generateFood(snake, 10, fixedRandom(i / 100));
    assert.ok(food, '10x10 网格尚有空格时必须生成食物');
    assert.equal(L.isOnSnake(food, snake), false, `随机值 ${i / 100} 导致食物落在蛇身`);
    assert.equal(L.isOutOfBounds(food, 10), false, '食物必须在网格内');
  }
});

test('generateFood: 网格被填满时返回 null（通关条件）', () => {
  const fullSnake = [];
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      fullSnake.push({ x, y });
    }
  }
  assert.equal(L.generateFood(fullSnake, 4, fixedRandom(0.5)), null);
});

/* ============================================================
   calculateScore / calculateSpeed / getSpeedLevel
   ============================================================ */
test('calculateScore: 每食物 10 分并支持自定义分值', () => {
  assert.equal(L.calculateScore(0), 0);
  assert.equal(L.calculateScore(1), 10);
  assert.equal(L.calculateScore(3), 30);
  assert.equal(L.calculateScore(3, 20), 60);
  assert.equal(L.calculateScore(2.9), 20, '食物数向下取整');
  assert.equal(L.calculateScore(-5), 0, '负数回退为 0');
  assert.equal(L.calculateScore(3, 0), 30, '非法分值回退为默认 10');
});

test('calculateSpeed: 随分数递减且不低于 70ms 下限', () => {
  assert.equal(L.calculateSpeed(180, 0), 180);
  assert.equal(L.calculateSpeed(180, 49), 180);
  assert.equal(L.calculateSpeed(180, 50), 168);
  assert.equal(L.calculateSpeed(180, 100), 156);
  assert.equal(L.calculateSpeed(180, 450), 72);
  assert.equal(L.calculateSpeed(180, 500), 70, '首次触及下限');
  assert.equal(L.calculateSpeed(180, 100000), 70, '高分仍被 70ms 封顶');
  assert.equal(L.calculateSpeed(180, -10), 180, '负分回退为 0 分');
});

test('calculateSpeed: 自定义 options 生效且非法值安全回退', () => {
  assert.equal(L.calculateSpeed(200, 100, { scoreStep: 50, decrement: 10, minInterval: 80 }), 180);
  assert.equal(L.calculateSpeed(200, 1000, { minInterval: 100 }), 100, '自定义下限生效');
  assert.equal(L.calculateSpeed('abc', 'xyz'), 180, '非法入参回退到默认初始间隔');
  assert.equal(L.calculateSpeed(180, 100, { scoreStep: 0, decrement: -1, minInterval: 0 }), 156,
    '非法 options 回退到默认值');
});

test('getSpeedLevel: 从 1 开始，每 50 分升一级', () => {
  assert.equal(L.getSpeedLevel(0), 1);
  assert.equal(L.getSpeedLevel(1), 1);
  assert.equal(L.getSpeedLevel(49), 1);
  assert.equal(L.getSpeedLevel(50), 2);
  assert.equal(L.getSpeedLevel(100), 3);
  assert.equal(L.getSpeedLevel(500), 11);
  assert.equal(L.getSpeedLevel(20, 10), 3, '自定义步长生效');
  assert.equal(L.getSpeedLevel(-5), 1, '负分回退为 1 级');
});

/* ============================================================
   createGameState
   ============================================================ */
test('createGameState: 默认值与字段完整性', () => {
  const state = L.createGameState();
  assert.equal(state.gridSize, 20);
  assert.equal(state.pointsPerFood, 10);
  assert.equal(state.snake.length, 3);
  assert.deepEqual(state.direction, L.DIRECTIONS.RIGHT);
  assert.equal(state.score, 0);
  assert.equal(state.foodCount, 0);
  assert.equal(state.status, 'ready');
  assert.ok(state.food, '初始食物应存在');
  assert.equal(L.isOnSnake(state.food, state.snake), false, '食物不应落在蛇身上');
});

test('createGameState: 自定义参数与随机注入生效', () => {
  const state = L.createGameState({
    gridSize: 6,
    pointsPerFood: 20,
    randomFn: fixedRandom(0)
  });
  assert.equal(state.gridSize, 6);
  assert.equal(state.pointsPerFood, 20);
  assert.deepEqual(state.snake, [{ x: 3, y: 3 }, { x: 2, y: 3 }, { x: 1, y: 3 }]);
  // 蛇占据 (1..3,3)，第一个空格是 (0,0)
  assert.deepEqual(state.food, { x: 0, y: 0 });
});

test('createGameState: 非法 pointsPerFood 回退为 10', () => {
  assert.equal(L.createGameState({ pointsPerFood: -3 }).pointsPerFood, 10);
  assert.equal(L.createGameState({ pointsPerFood: 'abc' }).pointsPerFood, 10);
});

/* ============================================================
   advanceGame —— 核心规则
   ============================================================ */
test('advanceGame: 正常前进一步，蛇长/食物/分数不变', () => {
  const state = makeState({});
  const result = L.advanceGame(state, L.DIRECTIONS.RIGHT, fixedRandom(0));

  assert.deepEqual(result.state.snake, [
    { x: 11, y: 10 }, { x: 10, y: 10 }, { x: 9, y: 10 }
  ]);
  assert.equal(result.state.snake.length, 3);
  assert.deepEqual(result.state.food, { x: 15, y: 15 });
  assert.equal(result.state.score, 0);
  assert.equal(result.state.foodCount, 0);
  assert.equal(result.state.status, 'running');
  assert.equal(result.ate, false);
  assert.equal(result.gameOver, false);
  assert.equal(result.won, false);
});

test('advanceGame: 吃到食物后增长、计分并生成新食物', () => {
  const state = makeState({ food: { x: 11, y: 10 }, score: 30, foodCount: 3 });
  const result = L.advanceGame(state, L.DIRECTIONS.RIGHT, fixedRandom(0));

  assert.equal(result.ate, true);
  assert.equal(result.gameOver, false);
  assert.equal(result.won, false);
  assert.equal(result.state.snake.length, 4, '吃食物后长度 +1');
  assert.deepEqual(result.state.snake[0], { x: 11, y: 10 });
  assert.equal(result.state.foodCount, 4);
  assert.equal(result.state.score, 40);
  assert.deepEqual(result.state.food, { x: 0, y: 0 }, '新食物由注入的 randomFn 决定');
  assert.equal(result.state.status, 'running');
});

test('advanceGame: 180 度反向请求被忽略', () => {
  const state = makeState({});
  const result = L.advanceGame(state, L.DIRECTIONS.LEFT, fixedRandom(0));

  assert.deepEqual(result.state.direction, L.DIRECTIONS.RIGHT, '方向应保持 RIGHT');
  assert.deepEqual(result.state.snake[0], { x: 11, y: 10 }, '蛇头继续向右');
  assert.equal(result.gameOver, false);
});

test('advanceGame: 非法方向请求回退为当前方向', () => {
  const state = makeState({});
  const result = L.advanceGame(state, { x: 9, y: 9 }, fixedRandom(0));
  assert.deepEqual(result.state.direction, L.DIRECTIONS.RIGHT);
  assert.deepEqual(result.state.snake[0], { x: 11, y: 10 });
});

test('advanceGame: 撞墙判定 gameOver', () => {
  const state = makeState({
    gridSize: 6,
    snake: [{ x: 5, y: 2 }, { x: 4, y: 2 }, { x: 3, y: 2 }],
    food: { x: 0, y: 0 }
  });
  const result = L.advanceGame(state, L.DIRECTIONS.RIGHT, fixedRandom(0));

  assert.equal(result.gameOver, true);
  assert.equal(result.won, false);
  assert.equal(result.ate, false);
  assert.equal(result.state.status, 'gameover');
  assert.deepEqual(result.state.snake, state.snake, '结束时蛇身保持不变');
});

test('advanceGame: 撞到自身（非尾部）判定 gameOver', () => {
  // 蛇头 (5,5) 当前向上移动，身体呈回环；向左会撞到索引 3 的身体节 (4,5)。
  const state = makeState({
    snake: [
      { x: 5, y: 5 }, { x: 5, y: 6 }, { x: 4, y: 6 }, { x: 4, y: 5 }, { x: 3, y: 5 }
    ],
    direction: L.DIRECTIONS.UP,
    food: { x: 15, y: 15 }
  });

  // Arrange 校验：目标格在界内、不是食物，且是「非尾部」的身体节，排除误判为撞墙
  const target = L.getNextHead(state.snake[0], L.DIRECTIONS.LEFT);
  assert.deepEqual(target, { x: 4, y: 5 });
  assert.equal(L.isOutOfBounds(target, state.gridSize), false);
  assert.equal(L.isSamePosition(target, state.food), false);
  assert.equal(L.isOnSnake(target, state.snake.slice(0, -1)), true,
    '目标格必须是非尾部的身体节');

  // Act
  const result = L.advanceGame(state, L.DIRECTIONS.LEFT, fixedRandom(0));

  // Assert：发生碰撞时蛇身停留在碰撞前的位置，状态置为 gameover
  assert.equal(result.gameOver, true);
  assert.equal(result.won, false);
  assert.equal(result.ate, false);
  assert.equal(result.state.status, 'gameover');
  assert.deepEqual(result.state.snake, state.snake, '碰撞帧蛇身不应前进');
});

test('advanceGame: 未吃食物时进入即将空出的尾格不应判定碰撞', () => {
  // 蛇头 (5,5) 向上移动，尾巴为 (4,5)，向左正好进入尾巴原位置。
  const state = makeState({
    snake: [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 4, y: 6 }, { x: 4, y: 5 }],
    direction: L.DIRECTIONS.UP,
    food: { x: 15, y: 15 }
  });
  const result = L.advanceGame(state, L.DIRECTIONS.LEFT, fixedRandom(0));

  assert.equal(result.gameOver, false, '进入即将空出的尾格应被允许');
  assert.equal(result.state.status, 'running');
  assert.deepEqual(result.state.snake[0], { x: 4, y: 5 });
  assert.equal(result.state.snake.length, 4);
  assert.equal(L.isOnSnake(result.state.snake[0], result.state.snake.slice(1)), false,
    '移动后蛇头不应与剩余身体重叠');
});

test('advanceGame: 填满网格时判定通关（won）', () => {
  // 4x4 网格共 16 格，蛇占据 15 格，唯一空格 (0,0) 放食物，蛇头 (1,0) 向左。
  const snake = [
    { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 },
    { x: 3, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 1 },
    { x: 0, y: 2 }, { x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 },
    { x: 3, y: 3 }, { x: 2, y: 3 }, { x: 1, y: 3 }, { x: 0, y: 3 }
  ];
  const state = makeState({
    gridSize: 4,
    snake,
    direction: L.DIRECTIONS.LEFT,
    food: { x: 0, y: 0 },
    score: 140,
    foodCount: 14
  });
  const result = L.advanceGame(state, L.DIRECTIONS.LEFT, fixedRandom(0));

  assert.equal(result.won, true);
  assert.equal(result.gameOver, true);
  assert.equal(result.ate, true);
  assert.equal(result.state.status, 'won');
  assert.equal(result.state.food, null, '通关后不应再有食物');
  assert.equal(result.state.snake.length, 16, '蛇应填满整个网格');
  assert.equal(result.state.score, 150);
  assert.equal(result.state.foodCount, 15);
});

test('advanceGame: 是纯函数，调用后不修改传入的 state', () => {
  const state = makeState({ food: { x: 11, y: 10 }, score: 20, foodCount: 2 });
  const snapshot = structuredClone(state);

  const result = L.advanceGame(state, L.DIRECTIONS.RIGHT, fixedRandom(0));

  assert.deepEqual(state, snapshot, '传入的 state 未被修改');
  assert.notEqual(result.state, state, '应返回新的状态对象');
  assert.notEqual(result.state.snake, state.snake, '应返回新的蛇身数组');
  assert.equal(state.snake.length, 3, '原蛇身长度保持不变');
});

test('advanceGame: 连续的吃食物推进可正确累计分数', () => {
  let state = makeState({ food: { x: 11, y: 10 } });
  for (let i = 0; i < 3; i += 1) {
    const result = L.advanceGame(state, L.DIRECTIONS.RIGHT, fixedRandom(0));
    assert.equal(result.ate, true, `第 ${i + 1} 次应吃到食物`);
    state = result.state;
    // 吃完后把下一份食物放到「新蛇头」正前方，保证下一帧仍能吃到
    const head = state.snake[0];
    state = Object.assign({}, state, { food: { x: head.x + 1, y: head.y } });
  }
  assert.equal(state.foodCount, 3);
  assert.equal(state.score, 30);
  assert.equal(state.snake.length, 6, '初始 3 节 + 3 次进食');
});
