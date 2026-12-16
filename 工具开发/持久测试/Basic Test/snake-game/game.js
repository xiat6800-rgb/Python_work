/**
 * 贪吃蛇游戏核心文件
 *
 * 结构说明：
 * 1. SnakeLogic —— 纯逻辑层（IIFE），不依赖 DOM，可被 Node.js require 做单元测试；
 *    同时在浏览器中挂载到 window.SnakeLogic。
 * 2. UI 层 —— 仅在存在 document 的浏览器环境中初始化，负责渲染、输入与定时器控制。
 *
 * 采用 UMD 风格导出，保证「双击 index.html 即可运行」与「Node 单元测试」两者兼容：
 * 浏览器直接以普通 <script> 加载时不会触发 ES module 的 file:// CORS 限制。
 */

/* ============================================================
   第一部分：纯逻辑层（可独立测试）
   ============================================================ */
var SnakeLogic = (function () {
  'use strict';

  /** 四个合法方向，坐标原点在网格左上角，y 轴向下。 */
  var DIRECTIONS = Object.freeze({
    UP: Object.freeze({ x: 0, y: -1 }),
    DOWN: Object.freeze({ x: 0, y: 1 }),
    LEFT: Object.freeze({ x: -1, y: 0 }),
    RIGHT: Object.freeze({ x: 1, y: 0 })
  });

  /* 默认参数常量 */
  var DEFAULT_GRID_SIZE = 20;
  var DEFAULT_POINTS_PER_FOOD = 10;
  var DEFAULT_INITIAL_INTERVAL = 180; // ms，初始每步间隔
  var DEFAULT_MIN_INTERVAL = 70;      // ms，速度上限（间隔下限）
  var DEFAULT_SPEED_STEP = 50;        // 每增加 50 分提升一级速度
  var DEFAULT_SPEED_DECREMENT = 12;   // 每级减少 12ms 间隔

  /**
   * 规范化网格边长，非法值回退到默认值。
   * @param {*} gridSize 期望的网格边长
   * @returns {number} 不小于 4 的整数
   */
  function normalizeGridSize(gridSize) {
    var value = Number(gridSize);
    return Number.isFinite(value) && value >= 4 ? Math.floor(value) : DEFAULT_GRID_SIZE;
  }

  /**
   * 判断给定对象是否为合法方向（四个单位向量之一）。
   * @param {*} direction
   * @returns {boolean}
   */
  function isValidDirection(direction) {
    if (!direction || typeof direction !== 'object') {
      return false;
    }
    var x = Number(direction.x);
    var y = Number(direction.y);
    return (x === 0 && y === -1) || (x === 0 && y === 1) ||
      (x === -1 && y === 0) || (x === 1 && y === 0);
  }

  /**
   * 创建初始蛇：位于网格中央、朝右、长度为 3，头在数组索引 0。
   * @param {number} [gridSize=20]
   * @returns {Array<{x: number, y: number}>}
   */
  function createInitialSnake(gridSize) {
    var size = normalizeGridSize(gridSize);
    var center = Math.floor(size / 2);
    return [
      { x: center, y: center },
      { x: center - 1, y: center },
      { x: center - 2, y: center }
    ];
  }

  /**
   * 判断两个位置是否相同。
   * @param {{x: number, y: number}} a
   * @param {{x: number, y: number}} b
   * @returns {boolean}
   */
  function isSamePosition(a, b) {
    return !!a && !!b && a.x === b.x && a.y === b.y;
  }

  /**
   * 判断新方向是否为当前方向的 180° 反向（防止直接掉头自杀）。
   * @param {{x: number, y: number}} a
   * @param {{x: number, y: number}} b
   * @returns {boolean}
   */
  function isOppositeDirection(a, b) {
    if (!a || !b) {
      return false;
    }
    return a.x === -b.x && a.y === -b.y;
  }

  /**
   * 根据当前头部与方向计算下一格头部坐标。
   * @param {{x: number, y: number}} head
   * @param {{x: number, y: number}} direction
   * @returns {{x: number, y: number}}
   */
  function getNextHead(head, direction) {
    return { x: head.x + direction.x, y: head.y + direction.y };
  }

  /**
   * 判断是否越出网格边界。
   * @param {{x: number, y: number}} position
   * @param {number} [gridSize=20]
   * @returns {boolean}
   */
  function isOutOfBounds(position, gridSize) {
    var size = normalizeGridSize(gridSize);
    if (!position) {
      return true;
    }
    return position.x < 0 || position.x >= size || position.y < 0 || position.y >= size;
  }

  /**
   * 判断某位置是否落在蛇身上。
   * @param {{x: number, y: number}} position
   * @param {Array<{x: number, y: number}>} snake
   * @returns {boolean}
   */
  function isOnSnake(position, snake) {
    if (!position || !Array.isArray(snake)) {
      return false;
    }
    return snake.some(function (segment) {
      return !!segment && segment.x === position.x && segment.y === position.y;
    });
  }

  /**
   * 综合碰撞检测：越界或撞到蛇身。
   * @param {{x: number, y: number}} position
   * @param {Array<{x: number, y: number}>} snake
   * @param {number} [gridSize=20]
   * @returns {boolean}
   */
  function isCollision(position, snake, gridSize) {
    return isOutOfBounds(position, gridSize) || isOnSnake(position, snake);
  }

  /**
   * 在未被蛇占据的格子中随机生成食物。
   * 注入 randomFn 便于确定性地单元测试；网格被填满时返回 null（通关）。
   * @param {Array<{x: number, y: number}>} snake
   * @param {number} [gridSize=20]
   * @param {function(): number} [randomFn=Math.random]
   * @returns {{x: number, y: number} | null}
   */
  function generateFood(snake, gridSize, randomFn) {
    var size = normalizeGridSize(gridSize);
    var occupied = Object.create(null);
    var body = Array.isArray(snake) ? snake : [];

    body.forEach(function (segment) {
      if (segment) {
        occupied[segment.x + ',' + segment.y] = true;
      }
    });

    var emptyCells = [];
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        if (!occupied[x + ',' + y]) {
          emptyCells.push({ x: x, y: y });
        }
      }
    }

    if (emptyCells.length === 0) {
      return null;
    }

    var random = typeof randomFn === 'function' ? randomFn : Math.random;
    var raw = random();
    var index = Math.floor(raw * emptyCells.length);
    if (!Number.isFinite(index) || index < 0) {
      index = 0;
    }
    if (index >= emptyCells.length) {
      index = emptyCells.length - 1;
    }
    return emptyCells[index];
  }

  /**
   * 计算分数：每个食物固定分值。
   * @param {number} foodCount 已吃食物数量
   * @param {number} [pointsPerFood=10]
   * @returns {number}
   */
  function calculateScore(foodCount, pointsPerFood) {
    var points = Number(pointsPerFood);
    if (!Number.isFinite(points) || points <= 0) {
      points = DEFAULT_POINTS_PER_FOOD;
    }
    var count = Number(foodCount);
    if (!Number.isFinite(count) || count < 0) {
      count = 0;
    }
    return Math.floor(count) * points;
  }

  /**
   * 根据分数计算移动间隔（越小越快），带合理下限，实现难度递增。
   * @param {number} initialInterval 初始间隔（ms）
   * @param {number} score 当前分数
   * @param {object} [options]
   * @param {number} [options.minInterval] 间隔下限
   * @param {number} [options.scoreStep] 每多少分升一级
   * @param {number} [options.decrement] 每级减少的毫秒数
   * @returns {number} 实际移动间隔（ms）
   */
  function calculateSpeed(initialInterval, score, options) {
    var opts = options || {};
    var minInterval = opts.minInterval != null ? Number(opts.minInterval) : DEFAULT_MIN_INTERVAL;
    var scoreStep = opts.scoreStep != null ? Number(opts.scoreStep) : DEFAULT_SPEED_STEP;
    var decrement = opts.decrement != null ? Number(opts.decrement) : DEFAULT_SPEED_DECREMENT;
    var base = Number(initialInterval);
    var currentScore = Number(score);

    if (!Number.isFinite(base) || base <= 0) {
      base = DEFAULT_INITIAL_INTERVAL;
    }
    if (!Number.isFinite(currentScore) || currentScore < 0) {
      currentScore = 0;
    }
    if (!Number.isFinite(scoreStep) || scoreStep <= 0) {
      scoreStep = DEFAULT_SPEED_STEP;
    }
    if (!Number.isFinite(decrement) || decrement < 0) {
      decrement = DEFAULT_SPEED_DECREMENT;
    }
    if (!Number.isFinite(minInterval) || minInterval <= 0) {
      minInterval = DEFAULT_MIN_INTERVAL;
    }

    var level = Math.floor(currentScore / scoreStep);
    return Math.max(minInterval, base - level * decrement);
  }

  /**
   * 根据分数计算速度等级（从 1 开始），用于 UI 展示。
   * @param {number} score
   * @param {number} [scoreStep=50]
   * @returns {number}
   */
  function getSpeedLevel(score, scoreStep) {
    var step = Number(scoreStep);
    if (!Number.isFinite(step) || step <= 0) {
      step = DEFAULT_SPEED_STEP;
    }
    var currentScore = Number(score);
    if (!Number.isFinite(currentScore) || currentScore < 0) {
      currentScore = 0;
    }
    return Math.max(1, Math.floor(currentScore / step) + 1);
  }

  /**
   * 创建一个完整的新游戏状态。
   * @param {object} [options]
   * @param {number} [options.gridSize=20]
   * @param {number} [options.pointsPerFood=10]
   * @param {function(): number} [options.randomFn]
   * @returns {object} 游戏状态
   */
  function createGameState(options) {
    var opts = options || {};
    var size = normalizeGridSize(opts.gridSize);
    var snake = createInitialSnake(size);
    var points = Number(opts.pointsPerFood);
    if (!Number.isFinite(points) || points <= 0) {
      points = DEFAULT_POINTS_PER_FOOD;
    }
    var random = typeof opts.randomFn === 'function' ? opts.randomFn : Math.random;

    return {
      gridSize: size,
      pointsPerFood: points,
      snake: snake,
      direction: DIRECTIONS.RIGHT,
      food: generateFood(snake, size, random),
      score: 0,
      foodCount: 0,
      status: 'ready' // ready | running | paused | gameover | won
    };
  }

  /**
   * 推进一帧游戏逻辑（纯函数，不修改入参）。
   * 关键规则：
   *  - 请求方向与当前方向相反时忽略，防止 180° 掉头；
   *  - 未吃到食物时允许头部进入「即将空出」的尾巴格；
   *  - 吃到食物则身体增长、分数增加并生成新食物；
   *  - 网格被完全填满时判定通关。
   *
   * @param {object} state 当前状态
   * @param {{x: number, y: number}} requestedDirection 玩家请求方向
   * @param {function(): number} [randomFn] 注入的随机函数
   * @returns {{state: object, ate: boolean, gameOver: boolean, won: boolean}}
   */
  function advanceGame(state, requestedDirection, randomFn) {
    var current = state || createGameState();
    var size = normalizeGridSize(current.gridSize);
    var direction = isValidDirection(requestedDirection) ? requestedDirection : current.direction;
    var effectiveDirection = isOppositeDirection(direction, current.direction)
      ? current.direction
      : direction;
    var nextHead = getNextHead(current.snake[0], effectiveDirection);
    var willEat = !!current.food && isSamePosition(nextHead, current.food);
    // 未吃食物时，尾节点会在本帧移开，因此允许头部进入原尾巴位置。
    var bodyToCheck = willEat ? current.snake : current.snake.slice(0, -1);
    var random = typeof randomFn === 'function' ? randomFn : Math.random;

    if (isCollision(nextHead, bodyToCheck, size)) {
      return {
        state: Object.assign({}, current, {
          direction: effectiveDirection,
          status: 'gameover'
        }),
        ate: false,
        gameOver: true,
        won: false
      };
    }

    var newSnake = [nextHead].concat(current.snake);
    var newFoodCount = current.foodCount;
    var newScore = current.score;
    var newFood = current.food;

    if (willEat) {
      newFoodCount += 1;
      newScore = calculateScore(newFoodCount, current.pointsPerFood);
      newFood = generateFood(newSnake, size, random);
    } else {
      newSnake.pop();
    }

    var won = willEat && newFood === null;
    var nextState = Object.assign({}, current, {
      snake: newSnake,
      direction: effectiveDirection,
      food: newFood,
      score: newScore,
      foodCount: newFoodCount,
      status: won ? 'won' : 'running'
    });

    return {
      state: nextState,
      ate: willEat,
      gameOver: won,
      won: won
    };
  }

  return {
    DIRECTIONS: DIRECTIONS,
    DEFAULT_GRID_SIZE: DEFAULT_GRID_SIZE,
    DEFAULT_POINTS_PER_FOOD: DEFAULT_POINTS_PER_FOOD,
    DEFAULT_INITIAL_INTERVAL: DEFAULT_INITIAL_INTERVAL,
    DEFAULT_MIN_INTERVAL: DEFAULT_MIN_INTERVAL,
    DEFAULT_SPEED_STEP: DEFAULT_SPEED_STEP,
    DEFAULT_SPEED_DECREMENT: DEFAULT_SPEED_DECREMENT,
    normalizeGridSize: normalizeGridSize,
    isValidDirection: isValidDirection,
    createInitialSnake: createInitialSnake,
    isSamePosition: isSamePosition,
    isOppositeDirection: isOppositeDirection,
    getNextHead: getNextHead,
    isOutOfBounds: isOutOfBounds,
    isOnSnake: isOnSnake,
    isCollision: isCollision,
    generateFood: generateFood,
    calculateScore: calculateScore,
    calculateSpeed: calculateSpeed,
    getSpeedLevel: getSpeedLevel,
    createGameState: createGameState,
    advanceGame: advanceGame
  };
})();

/* UMD 风格导出：Node 可 require，浏览器可 window.SnakeLogic 访问 */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SnakeLogic;
}
if (typeof window !== 'undefined') {
  window.SnakeLogic = SnakeLogic;
}

/* ============================================================
   第二部分：UI 层（仅浏览器环境）
   ============================================================ */
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    var L = SnakeLogic;
    var HIGH_SCORE_KEY = 'snake-game-high-score';

    /* DOM 引用 */
    var el = {
      canvas: document.getElementById('game-canvas'),
      score: document.getElementById('score'),
      bestScore: document.getElementById('best-score'),
      speedLevel: document.getElementById('speed-level'),
      overlay: document.getElementById('overlay'),
      overlayTitle: document.getElementById('overlay-title'),
      overlayDesc: document.getElementById('overlay-desc'),
      overlayButton: document.getElementById('overlay-button'),
      toggleButton: document.getElementById('toggle-button'),
      restartButton: document.getElementById('restart-button'),
      statusHint: document.getElementById('status-hint')
    };

    var ctx = el.canvas.getContext('2d');
    var gridSize = L.DEFAULT_GRID_SIZE;
    var cellSize = el.canvas.width / gridSize; // 480 / 20 = 24

    /* 运行时状态 */
    var state = L.createGameState({ gridSize: gridSize });
    var highScore = loadHighScore();
    var nextDirection = state.direction;
    var timerId = null;

    /* ---------- 本地存储 ---------- */
    function loadHighScore() {
      try {
        var raw = window.localStorage.getItem(HIGH_SCORE_KEY);
        var value = parseInt(raw, 10);
        return Number.isFinite(value) && value > 0 ? value : 0;
      } catch (error) {
        return 0;
      }
    }

    function saveHighScore(score) {
      try {
        window.localStorage.setItem(HIGH_SCORE_KEY, String(score));
      } catch (error) {
        // 隐私模式或 file:// 限制下可能失败，静默降级即可。
      }
    }

    /* ---------- 绘制 ---------- */
    function drawRoundedRect(x, y, width, height, radius) {
      var r = Math.min(radius, width / 2, height / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + width - r, y);
      ctx.quadraticCurveTo(x + width, y, x + width, y + r);
      ctx.lineTo(x + width, y + height - r);
      ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
      ctx.lineTo(x + r, y + height);
      ctx.quadraticCurveTo(x, y + height, x, y + height - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    function drawGrid() {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, el.canvas.width, el.canvas.height);
      ctx.strokeStyle = '#eef2f7';
      ctx.lineWidth = 1;
      for (var i = 1; i < gridSize; i++) {
        var position = i * cellSize;
        ctx.beginPath();
        ctx.moveTo(position, 0);
        ctx.lineTo(position, el.canvas.height);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, position);
        ctx.lineTo(el.canvas.width, position);
        ctx.stroke();
      }
    }

    function drawFood(food) {
      if (!food) {
        return;
      }
      var cx = food.x * cellSize + cellSize / 2;
      var cy = food.y * cellSize + cellSize / 2;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cx, cy, cellSize * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(cx - cellSize * 0.11, cy - cellSize * 0.11, cellSize * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawSnake(snake, direction) {
      snake.forEach(function (segment, index) {
        var x = segment.x * cellSize + 2;
        var y = segment.y * cellSize + 2;
        var size = cellSize - 4;
        var isHead = index === 0;

        ctx.fillStyle = isHead
          ? '#047857'
          : (index % 2 === 0 ? '#10b981' : '#34d399');
        drawRoundedRect(x, y, size, size, 5);
        ctx.fill();

        if (isHead) {
          var cx = segment.x * cellSize + cellSize / 2;
          var cy = segment.y * cellSize + cellSize / 2;
          var forward = cellSize * 0.12;
          var side = cellSize * 0.22;
          var perpX = -direction.y;
          var perpY = direction.x;
          var eyes = [
            { x: cx + direction.x * forward + perpX * side, y: cy + direction.y * forward + perpY * side },
            { x: cx + direction.x * forward - perpX * side, y: cy + direction.y * forward - perpY * side }
          ];
          eyes.forEach(function (eye) {
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(eye.x, eye.y, cellSize * 0.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#065f46';
            ctx.beginPath();
            ctx.arc(eye.x + direction.x * cellSize * 0.035,
              eye.y + direction.y * cellSize * 0.035, cellSize * 0.045, 0, Math.PI * 2);
            ctx.fill();
          });
        }
      });
    }

    function draw(currentState) {
      drawGrid();
      drawFood(currentState.food);
      drawSnake(currentState.snake, currentState.direction);
    }

    /* ---------- HUD 与遮罩 ---------- */
    function updateHud() {
      el.score.textContent = String(state.score);
      el.bestScore.textContent = String(highScore);
      el.speedLevel.textContent = String(L.getSpeedLevel(state.score));
    }

    var BUTTON_LABELS = {
      ready: '开始游戏',
      running: '暂停',
      paused: '继续',
      gameover: '再玩一次',
      won: '再玩一次'
    };

    var HINTS = {
      ready: '方向键 / WASD 移动 · 空格暂停 · 移动端可滑动或使用方向键',
      running: '游戏进行中 · 方向键 / WASD 移动 · 空格暂停',
      paused: '游戏已暂停 · 按空格键继续',
      gameover: '游戏结束 · 点击「再玩一次」重新挑战',
      won: '恭喜通关 · 你填满了整个网格！'
    };

    function updateControls() {
      el.toggleButton.textContent = BUTTON_LABELS[state.status] || '开始游戏';
      el.statusHint.textContent = HINTS[state.status] || '';
    }

    function showOverlay(title, description, buttonText) {
      el.overlayTitle.textContent = title;
      el.overlayDesc.textContent = description;
      el.overlayButton.textContent = buttonText;
      el.overlay.classList.remove('is-hidden');
    }

    function hideOverlay() {
      el.overlay.classList.add('is-hidden');
    }

    /* ---------- 定时器控制：暂停时真正停止 ---------- */
    function stopTimer() {
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    }

    function restartTimer() {
      stopTimer();
      var interval = L.calculateSpeed(L.DEFAULT_INITIAL_INTERVAL, state.score);
      if (state.status === 'running') {
        timerId = setInterval(tick, interval);
      }
    }

    /* ---------- 游戏流程 ---------- */
    function tick() {
      var result = L.advanceGame(state, nextDirection);
      state = result.state;
      // 若请求方向因反向被忽略，同步回实际方向，避免输入队列残留。
      nextDirection = state.direction;

      if (result.ate) {
        if (state.score > highScore) {
          highScore = state.score;
          saveHighScore(highScore);
        }
        restartTimer(); // 分数变化可能提升速度
      }

      updateHud();
      draw(state);

      if (result.gameOver) {
        stopTimer();
        updateControls();
        if (result.won) {
          showOverlay('恭喜通关！', '你填满了整个网格，太强了！最终得分：' + state.score, '再玩一次');
        } else {
          showOverlay('游戏结束', '最终得分：' + state.score + ' 分，再来一局吧', '再玩一次');
        }
      }
    }

    function startGame() {
      if (state.status === 'running') {
        return;
      }
      if (state.status === 'gameover' || state.status === 'won') {
        resetGame(false);
      }
      var nextState = Object.assign({}, state, { status: 'running' });
      state = nextState;
      nextDirection = state.direction;
      hideOverlay();
      updateControls();
      restartTimer();
      draw(state);
    }

    function pauseGame() {
      if (state.status !== 'running') {
        return;
      }
      state = Object.assign({}, state, { status: 'paused' });
      stopTimer();
      updateControls();
      showOverlay('已暂停', '点击继续或按空格键恢复游戏', '继续游戏');
    }

    function resumeGame() {
      if (state.status !== 'paused') {
        return;
      }
      state = Object.assign({}, state, { status: 'running' });
      hideOverlay();
      updateControls();
      restartTimer();
    }

    function resetGame(showReadyOverlay) {
      stopTimer();
      state = L.createGameState({ gridSize: gridSize, pointsPerFood: L.DEFAULT_POINTS_PER_FOOD });
      nextDirection = state.direction;
      updateHud();
      updateControls();
      draw(state);
      if (showReadyOverlay) {
        showOverlay('重新开始', '准备好了就开始吧', '开始游戏');
      }
    }

    function handleToggle() {
      if (state.status === 'ready') {
        startGame();
      } else if (state.status === 'running') {
        pauseGame();
      } else if (state.status === 'paused') {
        resumeGame();
      } else {
        resetGame(false);
        startGame();
      }
    }

    /* ---------- 输入 ---------- */
    var KEY_TO_DIRECTION = {
      ArrowUp: L.DIRECTIONS.UP,
      ArrowDown: L.DIRECTIONS.DOWN,
      ArrowLeft: L.DIRECTIONS.LEFT,
      ArrowRight: L.DIRECTIONS.RIGHT,
      KeyW: L.DIRECTIONS.UP,
      KeyS: L.DIRECTIONS.DOWN,
      KeyA: L.DIRECTIONS.LEFT,
      KeyD: L.DIRECTIONS.RIGHT,
      w: L.DIRECTIONS.UP,
      s: L.DIRECTIONS.DOWN,
      a: L.DIRECTIONS.LEFT,
      d: L.DIRECTIONS.RIGHT
    };

    function setDirection(direction) {
      if (!L.isValidDirection(direction)) {
        return;
      }
      if (L.isOppositeDirection(direction, nextDirection)) {
        return;
      }
      if (L.isSamePosition(direction, nextDirection)) {
        return;
      }
      nextDirection = direction;
    }

    document.addEventListener('keydown', function (event) {
      var key = event.code || event.key;
      var direction = KEY_TO_DIRECTION[key];
      if (!direction && typeof event.key === 'string') {
        direction = KEY_TO_DIRECTION[event.key.toLowerCase()];
      }
      if (direction) {
        event.preventDefault(); // 阻止方向键滚动页面
        setDirection(direction);
        return;
      }
      if (key === 'Space' || event.key === ' ') {
        event.preventDefault(); // 阻止空格滚动页面
        handleToggle();
      }
    });

    /* 触摸滑动控制 */
    var touchStartPoint = null;
    el.canvas.addEventListener('touchstart', function (event) {
      if (event.touches.length !== 1) {
        return;
      }
      touchStartPoint = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }, { passive: true });

    el.canvas.addEventListener('touchend', function (event) {
      if (!touchStartPoint || event.changedTouches.length !== 1) {
        return;
      }
      var dx = event.changedTouches[0].clientX - touchStartPoint.x;
      var dy = event.changedTouches[0].clientY - touchStartPoint.y;
      touchStartPoint = null;
      var threshold = 24;
      if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) {
        return;
      }
      if (Math.abs(dx) > Math.abs(dy)) {
        setDirection(dx > 0 ? L.DIRECTIONS.RIGHT : L.DIRECTIONS.LEFT);
      } else {
        setDirection(dy > 0 ? L.DIRECTIONS.DOWN : L.DIRECTIONS.UP);
      }
      event.preventDefault();
    }, { passive: false });

    /* 屏幕方向键 */
    var DIPAD_MAP = {
      up: L.DIRECTIONS.UP,
      down: L.DIRECTIONS.DOWN,
      left: L.DIRECTIONS.LEFT,
      right: L.DIRECTIONS.RIGHT
    };

    var dpadButtons = document.querySelectorAll('.dpad-btn');
    Array.prototype.forEach.call(dpadButtons, function (button) {
      function onDirectionInput(event) {
        event.preventDefault();
        setDirection(DIPAD_MAP[button.getAttribute('data-direction')]);
      }
      button.addEventListener('click', onDirectionInput);
      button.addEventListener('touchstart', onDirectionInput, { passive: false });
    });

    /* 按钮事件 */
    el.toggleButton.addEventListener('click', handleToggle);
    el.restartButton.addEventListener('click', function () {
      resetGame(true);
    });
    el.overlayButton.addEventListener('click', function () {
      if (state.status === 'paused') {
        resumeGame();
      } else {
        resetGame(false);
        startGame();
      }
    });

    /* ---------- 初始渲染 ---------- */
    updateHud();
    updateControls();
    draw(state);
    showOverlay('准备好了吗？', '使用方向键或 WASD 控制移动，空格键暂停', '开始游戏');
  });
}
