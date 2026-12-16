/**
 * 静态结构审查：HTML / CSS / JS 之间的引用一致性
 *
 * 运行方式：node --test tests/
 * 目的：在不启动真实浏览器的情况下，用自动断言替代人工核对
 *       「id/class 引用是否匹配」「资源路径是否存在」「CSS 变量是否定义」等易错点。
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(ROOT, name), 'utf8');

const html = read('index.html');
const js = read('game.js');
const css = read('style.css');
const readme = read('README.md');

/** 提取 HTML 中定义的全部 id。 */
function htmlIds(source) {
  const ids = new Set();
  const re = /\bid=["']([^"']+)["']/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    ids.add(match[1]);
  }
  return ids;
}

/** 提取 HTML 中定义的全部 class 名。 */
function htmlClasses(source) {
  const classes = new Set();
  const re = /\bclass=["']([^"']+)["']/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    match[1].trim().split(/\s+/).forEach((name) => classes.add(name));
  }
  return classes;
}

/** 提取 JS 中 document.getElementById('...') 引用的 id。 */
function referencedIds(source) {
  const ids = new Set();
  const re = /getElementById\(\s*["']([^"']+)["']\s*\)/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    ids.add(match[1]);
  }
  return ids;
}

/** 提取 JS 中 querySelector / querySelectorAll 使用的选择器。 */
function referencedSelectors(source) {
  const selectors = new Set();
  const re = /querySelectorAll?\(\s*["']([^"']+)["']\s*\)/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    selectors.add(match[1]);
  }
  return selectors;
}

test('game.js 引用的所有 getElementById 都能在 index.html 中找到', () => {
  const ids = htmlIds(html);
  const refs = referencedIds(js);
  assert.ok(refs.size >= 10, `应至少引用 10 个 id，实际 ${refs.size}`);
  refs.forEach((id) => {
    assert.ok(ids.has(id), `game.js 引用了不存在的 id: ${id}`);
  });
});

test('index.html 包含游戏运行所需的关键 id', () => {
  const ids = htmlIds(html);
  [
    'score', 'best-score', 'speed-level', 'game-canvas', 'overlay',
    'overlay-title', 'overlay-desc', 'overlay-button',
    'toggle-button', 'restart-button', 'status-hint'
  ].forEach((id) => assert.ok(ids.has(id), `缺少关键 id: ${id}`));
});

test('querySelector 引用的 class 在 index.html 中存在', () => {
  const classes = htmlClasses(html);
  const selectors = referencedSelectors(js);
  selectors.forEach((selector) => {
    selector.split(',').forEach((part) => {
      const name = part.trim().replace(/^\./, '').split(/[\[:]/)[0];
      if (!name) return;
      // 支持复合选择器，逐个 class 校验
      name.split('.').filter(Boolean).forEach((cls) => {
        assert.ok(classes.has(cls), `选择器 ${selector} 引用了 HTML 中不存在的 class: ${cls}`);
      });
    });
  });
});

test('index.html 引用的本地静态资源文件真实存在', () => {
  const re = /<(?:link|script)\b[^>]*?(?:href|src)=["']([^"']+)["']/g;
  let match;
  let count = 0;
  while ((match = re.exec(html)) !== null) {
    const asset = match[1];
    if (/^(https?:)?\/\//.test(asset) || asset.startsWith('data:')) continue;
    const full = path.resolve(ROOT, asset);
    assert.ok(fs.existsSync(full), `index.html 引用了不存在的资源: ${asset}`);
    count += 1;
  }
  assert.ok(count >= 2, '应至少引用 style.css 与 game.js');
});

test('CSS 中所有 var(--x) 引用的自定义属性都已定义', () => {
  const defined = new Set();
  const defRe = /(--[a-zA-Z0-9-]+)\s*:/g;
  let match;
  while ((match = defRe.exec(css)) !== null) defined.add(match[1]);

  const used = new Set();
  const useRe = /var\(\s*(--[a-zA-Z0-9-]+)/g;
  while ((match = useRe.exec(css)) !== null) used.add(match[1]);

  assert.ok(defined.size > 0, '应定义若干 CSS 自定义属性');
  used.forEach((name) => {
    assert.ok(defined.has(name), `CSS 引用了未定义的变量: ${name}`);
  });
});

test('CSS 花括号成对且关键样式类均已定义', () => {
  const open = (css.match(/\{/g) || []).length;
  const close = (css.match(/\}/g) || []).length;
  assert.equal(open, close, 'CSS 花括号数量不匹配，可能存在笔误');

  ['overlay', 'is-hidden', 'dpad', 'dpad-btn', 'canvas-wrap', 'score-card', 'btn']
    .forEach((cls) => {
      assert.ok(css.includes(`.${cls}`), `CSS 中缺少关键类 .${cls}`);
    });
});

test('README 声明的测试接口与 game.js 实际导出一致', () => {
  const apiNames = [
    'DIRECTIONS', 'DEFAULT_GRID_SIZE', 'DEFAULT_POINTS_PER_FOOD',
    'DEFAULT_INITIAL_INTERVAL', 'DEFAULT_MIN_INTERVAL', 'DEFAULT_SPEED_STEP',
    'DEFAULT_SPEED_DECREMENT', 'normalizeGridSize', 'isValidDirection',
    'createInitialSnake', 'isSamePosition', 'isOppositeDirection', 'getNextHead',
    'isOutOfBounds', 'isOnSnake', 'isCollision', 'generateFood', 'calculateScore',
    'calculateSpeed', 'getSpeedLevel', 'createGameState', 'advanceGame'
  ];
  apiNames.forEach((name) => {
    assert.ok(readme.includes(name), `README 未声明接口: ${name}`);
    assert.ok(js.includes(name), `game.js 未实现接口: ${name}`);
  });
});
