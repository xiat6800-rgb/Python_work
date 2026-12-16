/* 案头 · 软件测试套件
 * 用法：打开 index.html?test=1，结果自动显示在页面右下角。
 * 不依赖任何第三方框架，不联网。
 */
(function () {
  'use strict';

  const A = window.__ANDOU__;
  if (!A) {
    document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;background:#fff;color:#c00;padding:40px;font:16px monospace;z-index:9999">测试钩子未加载：请确认 app.js 在 tests.js 之前加载。</div>');
    return;
  }

  // 测试期间屏蔽 hashchange 自动路由：nav() 会显式调用 renderRoute，
  // 否则异步用例等待时会被迟到的 hashchange 重新渲染，冲掉结果。
  window.__ANDOU_SUPPRESS_ROUTE__ = true;

  const results = [];
  const originalState = JSON.parse(JSON.stringify(A.state()));
  const originalHash = location.hash;

  function assert(cond, msg) {
    if (!cond) throw new Error(msg || '断言失败');
  }
  function eq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg ? msg + '：' : '') + '期望 ' + JSON.stringify(expected) + '，实际 ' + JSON.stringify(actual));
    }
  }
  function has(text, sub, msg) {
    const s = String(text == null ? '' : text);
    if (s.indexOf(sub) < 0) throw new Error((msg ? msg + '：' : '') + '未包含「' + sub + '」，实际为 ' + s.slice(0, 140));
  }
  function q(sel) {
    const el = document.querySelector(sel);
    if (!el) throw new Error('找不到元素 ' + sel);
    return el;
  }
  function fill(sel, value) {
    const el = q(sel);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return el;
  }
  function submit(sel) {
    q(sel).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }
  function key(el, k, opts) {
    el.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true }, opts || {})));
  }
  function nav(id) {
    location.hash = '#/' + id;
    A.renderRoute();
  }
  function snapshot() {
    return JSON.parse(JSON.stringify(A.state()));
  }
  async function t(name, fn) {
    try {
      await fn();
      results.push({ name, ok: true });
    } catch (e) {
      results.push({ name, ok: false, msg: (e && e.message) || String(e) });
    }
  }

  async function runAll() {
    /* ---------- 纯函数 ---------- */
    await t('Base64 编码中文', () => {
      eq(A.b64encode('你好 world'), '5L2g5aW9IHdvcmxk');
    });
    await t('Base64 解码中文', () => {
      eq(A.b64decode('5L2g5aW9IHdvcmxk'), '你好 world');
    });
    await t('Markdown 块级语法渲染', () => {
      const html = A.mdToHtml('# 标题\n\n**粗体**\n\n- 一\n- 二\n\n> 引用\n\n```js\nlet a=1;\n```');
      has(html, '<h1'); has(html, '<strong>'); has(html, '<ul'); has(html, '<blockquote'); has(html, '<pre');
    });
    await t('Markdown 转义原始 HTML', () => {
      const html = A.mdToHtml('<img src=x onerror=alert(1)>');
      assert(!/<img/.test(html), '原始 HTML 未被转义');
    });
    await t('HEX 解析与三位简写', () => {
      const c = A.hexToRgb('#ff8800');
      eq(c.r, 255); eq(c.g, 136); eq(c.b, 0);
      const c2 = A.hexToRgb('f80');
      eq(c2.r, 255); eq(c2.b, 0);
      eq(A.hexToRgb('zzz'), null);
    });
    await t('RGB 转 HSL', () => {
      const h = A.rgbToHsl({ r: 255, g: 136, b: 0 });
      eq(h.h, 32); eq(h.s, 100); eq(h.l, 50);
    });
    await t('计时格式化', () => {
      eq(A.fmtTime(1505), '25:05');
      eq(A.fmtTime(65), '01:05');
    });
    await t('损坏的本地数据可安全回退', () => {
      const raw = localStorage.getItem('andou.workbench.v1');
      localStorage.setItem('andou.workbench.v1', '{坏掉的 json');
      const s = A.loadState();
      eq(s.tasks.length, 3);
      if (raw === null) localStorage.removeItem('andou.workbench.v1');
      else localStorage.setItem('andou.workbench.v1', raw);
    });

    /* ---------- JSON 工具 ---------- */
    await t('JSON 格式化', () => {
      nav('json');
      fill('#jsonInput', '{"a":[1,2]}');
      q('[data-json="format"]').click();
      eq(q('#jsonOutput').textContent, '{\n  "a": [\n    1,\n    2\n  ]\n}');
    });
    await t('JSON 压缩', () => {
      q('[data-json="minify"]').click();
      eq(q('#jsonOutput').textContent, '{"a":[1,2]}');
    });
    await t('JSON 非法输入给出错误', () => {
      fill('#jsonInput', '{bad json');
      q('[data-json="format"]').click();
      assert(q('#jsonOutput').classList.contains('is-error'), '未标记错误状态');
      has(q('#jsonOutput').textContent, '解析失败');
    });

    /* ---------- 文本工具 ---------- */
    await t('文本 Base64 编码与往返解码', () => {
      nav('text');
      q('[data-tab="base64"]').click();
      fill('#textInput', '你好 world');
      q('[data-act="encode"]').click();
      const encoded = q('#textOutput').textContent;
      eq(encoded, '5L2g5aW9IHdvcmxk');
      q('[data-act="swap"]').click();
      eq(q('#textInput').value, encoded);
      q('[data-act="decode"]').click();
      eq(q('#textOutput').textContent, '你好 world');
    });
    await t('URL 编码解码', () => {
      q('[data-tab="url"]').click();
      fill('#textInput', '你好 a b');
      q('[data-act="encode"]').click();
      eq(q('#textOutput').textContent, '%E4%BD%A0%E5%A5%BD%20a%20b');
      q('[data-act="swap"]').click();
      q('[data-act="decode"]').click();
      eq(q('#textOutput').textContent, '你好 a b');
    });
    await t('文本统计', () => {
      q('[data-tab="stats"]').click();
      fill('#textInput', 'hello world\n第二行');
      q('[data-act="stats"]').click();
      const out = q('#textOutput').innerText;
      has(out, '15'); has(out, '2');
    });
    await t('非法 Base64 给出错误', () => {
      q('[data-tab="base64"]').click();
      fill('#textInput', '!!!不是base64');
      q('[data-act="decode"]').click();
      assert(q('#textOutput').classList.contains('is-error'), '未标记错误状态');
    });

    /* ---------- Markdown ---------- */
    await t('Markdown 预览初始渲染', () => {
      nav('markdown');
      assert(q('#mdPreview strong'), '没有粗体元素');
      assert(q('#mdPreview pre'), '没有代码块');
      assert(q('#mdPreview ul'), '没有列表');
    });
    await t('Markdown 输入即时更新', () => {
      fill('#mdInput', '## 新标题');
      has(q('#mdPreview').innerHTML, '新标题');
    });

    /* ---------- 哈希 ---------- */
    await t('SHA-256 摘要正确', async () => {
      nav('hash');
      fill('#hashInput', 'abc');
      q('#hashAlgo').value = 'SHA-256';
      q('#hashRun').click();
      await new Promise(r => setTimeout(r, 120));
      eq(q('#hashOutput').textContent, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    });
    await t('SHA-1 摘要正确', async () => {
      q('#hashAlgo').value = 'SHA-1';
      q('#hashRun').click();
      await new Promise(r => setTimeout(r, 120));
      eq(q('#hashOutput').textContent, 'a9993e364706816aba3e25717850c26c9cd0d89d');
    });

    /* ---------- 时间戳 ---------- */
    await t('时间戳转日期', () => {
      nav('time');
      fill('#timeInput', '0');
      q('[data-time="toDate"]').click();
      has(q('#timeOutput').textContent, '1970');
    });
    await t('日期转时间戳', () => {
      fill('#timeInput', '2026-12-06 22:00:00');
      q('[data-time="toStamp"]').click();
      const m = q('#timeOutput').textContent.match(/秒级\s+(\d+)/);
      assert(m, '未输出秒级时间戳');
      assert(Math.abs(Number(m[1]) - 1796562000) < 86400, '时间戳偏差超过一天');
    });
    await t('非法日期给出错误', () => {
      fill('#timeInput', '这不是日期');
      q('[data-time="toStamp"]').click();
      assert(q('#timeOutput').classList.contains('is-error'), '未标记错误状态');
    });

    /* ---------- 正则 ---------- */
    await t('正则匹配与高亮', () => {
      nav('regex');
      fill('#regexPattern', '\\d+');
      fill('#regexText', 'a12b34c5');
      q('#regexRun').click();
      eq(q('#regexCount').textContent, '3 处');
      eq(document.querySelectorAll('#regexHighlight mark').length, 3);
    });
    await t('正则非法表达式给出错误', () => {
      fill('#regexPattern', '[');
      q('#regexRun').click();
      eq(q('#regexCount').textContent, '表达式错误');
    });
    await t('关闭全局标志时仍匹配一次', () => {
      fill('#regexPattern', '\\d+');
      fill('#regexText', 'a12b34c5');
      const g = q('[data-flag="g"]');
      g.checked = false;
      q('#regexRun').click();
      eq(q('#regexCount').textContent, '1 处');
      g.checked = true;
    });

    /* ---------- 颜色 ---------- */
    await t('颜色转换与色阶', () => {
      nav('color');
      fill('#colorHex', '#ff8800');
      const out = q('#colorValues').innerText;
      has(out, 'rgb(255, 136, 0)');
      has(out, 'hsl(32, 100%, 50%)');
      has(out, '0.389');
      eq(document.querySelectorAll('.swatch').length, 8);
    });
    await t('颜色三位简写', () => {
      fill('#colorHex', '#f80');
      has(q('#colorValues').innerText, '#FF8800');
    });
    await t('非法颜色给出提示', () => {
      fill('#colorHex', 'zzz');
      has(q('#colorValues').innerText, '格式不对');
    });

    /* ---------- 密码 ---------- */
    await t('密码生成长度与字符集', () => {
      nav('password');
      const len = q('#pwdLen');
      len.value = '24';
      len.dispatchEvent(new Event('input', { bubbles: true }));
      q('#pwdRun').click();
      const pwd = q('#pwdOutput').textContent;
      eq(pwd.length, 24);
      assert(/[A-Z]/.test(pwd) && /[a-z]/.test(pwd) && /\d/.test(pwd), '未覆盖所选字符集');
    });
    await t('未选字符集时提示', () => {
      document.querySelectorAll('[data-charset]').forEach(el => { el.checked = false; });
      q('#pwdRun').click();
      has(q('#pwdOutput').textContent, '至少选一类');
      document.querySelectorAll('[data-charset]').forEach(el => { el.checked = true; });
    });

    /* ---------- 任务 ---------- */
    await t('任务添加、完成、筛选、删除', () => {
      nav('tasks');
      A.setState(Object.assign(snapshot(), { tasks: [] }));
      A.renderRoute();
      fill('#taskInput', '测试任务');
      submit('#taskForm');
      eq(snapshot().tasks.length, 1);
      has(q('#fullTasks').innerText, '测试任务');
      q('#fullTasks input[type=checkbox]').click();
      eq(snapshot().tasks[0].done, true);
      has(q('#fullCount').textContent, '已完成 1 项');
      q('[data-filter="done"]').click();
      has(q('#fullTasks').innerText, '测试任务');
      q('[data-filter="all"]').click();
      q('#fullTasks [data-del]').click();
      eq(snapshot().tasks.length, 0);
    });
    await t('任务文本转义，不执行 HTML', () => {
      fill('#taskInput', '<img src=x onerror=alert(1)>');
      submit('#taskForm');
      assert(!q('#fullTasks').querySelector('img'), '出现了真实 img 元素');
      has(q('#fullTasks').innerText, '<img src=x');
      A.setState(Object.assign(snapshot(), { tasks: [] }));
      A.renderRoute();
    });
    await t('空白任务不添加', () => {
      fill('#taskInput', '   ');
      const before = snapshot().tasks.length;
      submit('#taskForm');
      eq(snapshot().tasks.length, before);
    });

    /* ---------- 命令面板 ---------- */
    await t('命令面板筛选并执行', () => {
      nav('home');
      q('#paletteBtn').click();
      assert(!q('#palette').hidden, '面板未打开');
      fill('#paletteInput', '哈希');
      eq(document.querySelectorAll('.palette-item').length, 1);
      key(q('#paletteInput'), 'Enter');
      assert(q('#palette').hidden, '执行后面板未关闭');
      eq(location.hash, '#/hash');
    });
    await t('命令面板无匹配时给出提示', () => {
      q('#paletteBtn').click();
      fill('#paletteInput', '不存在的命令xyz');
      has(q('#paletteResults').innerText, '没有匹配');
      key(q('#paletteInput'), 'Escape');
      assert(q('#palette').hidden, 'Esc 未关闭面板');
    });
    await t('Ctrl+K 快捷键', () => {
      key(document, 'k', { ctrlKey: true });
      assert(!q('#palette').hidden, 'Ctrl+K 未打开面板');
      key(document, 'Escape');
    });

    /* ---------- 主题 ---------- */
    await t('主题切换与持久化', () => {
      const before = A.state().theme;
      q('#themeBtn').click();
      const expected = before === 'dark' ? 'light' : 'dark';
      eq(document.documentElement.dataset.theme, expected);
      eq(snapshot().theme, expected);
      q('#themeBtn').click();
    });

    /* ---------- 计时 ---------- */
    await t('计时启停与重置', () => {
      nav('focus');
      A.pauseTimer(); A.setMode('focus'); A.resetTimer();
      eq(q('[data-timer-display]').textContent, '25:00');
      q('#focusToggle').click();
      assert(A.timer.running, '点击开始后未运行');
      q('#focusToggle').click();
      assert(!A.timer.running, '点击暂停后仍在运行');
      q('[data-timer-reset]').click();
      eq(q('[data-timer-display]').textContent, '25:00');
    });
    await t('切换模式时停止计时', () => {
      A.setMode('focus');
      A.startTimer();
      A.setMode('short');
      assert(!A.timer.running, '切换模式后计时仍在运行');
      eq(q('[data-timer-display]').textContent, '05:00');
      eq(q('#sideModeLabel').textContent, '短休息');
      A.setMode('focus');
    });
    await t('休息结束不计入专注轮数', () => {
      const before = snapshot().pomodoroSessions;
      A.setMode('short');
      A.timer.remaining = 1;
      A.startTimer();
      A.tick();
      eq(snapshot().pomodoroSessions, before, '休息完成不应增加专注轮数');
      A.pauseTimer(); A.setMode('focus'); A.resetTimer();
    });

    /* ---------- 持久化与结构 ---------- */
    await t('状态写入与读回', () => {
      const s = snapshot();
      s.tasks = [{ id: 'persist', text: '持久化测试', done: false, createdAt: Date.now() }];
      A.setState(s);
      eq(A.loadState().tasks[0].text, '持久化测试');
    });
    await t('导航结构完整', () => {
      const items = document.querySelectorAll('.rail-item');
      eq(items.length, 11);
      items.forEach(el => assert(el.getAttribute('href'), '导航项缺少 href'));
    });

    finish();
  }

  function finish() {
    A.setState(originalState);
    location.hash = originalHash;
    A.renderRoute();
    window.__ANDOU_SUPPRESS_ROUTE__ = false;

    const passed = results.filter(r => r.ok).length;
    const failed = results.length - passed;
    window.__TEST_RESULTS__ = { total: results.length, passed, failed, results };

    const panel = document.createElement('div');
    panel.id = 'testReport';
    panel.style.cssText = 'position:fixed;left:18px;bottom:18px;width:min(560px,calc(100vw - 36px));max-height:70vh;overflow:auto;z-index:9999;background:#fbfaf6;color:#1b262c;border:1px solid #bdb8a9;box-shadow:0 18px 44px rgba(27,38,44,.28);font:13px/1.6 "Segoe UI","Microsoft YaHei",sans-serif';
    panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #d7d3c6;position:sticky;top:0;background:#fbfaf6">' +
      '<strong style="font-size:15px">软件测试结果</strong>' +
      '<span style="margin-left:auto;font-family:Consolas,monospace;color:' + (failed ? '#cf542b' : '#2e8b60') + '">' + passed + ' / ' + results.length + ' 通过</span>' +
      '<button id="testReportClose" style="border:1px solid #d7d3c6;background:transparent;cursor:pointer;width:24px;height:24px;line-height:1">×</button>' +
      '</div>' +
      '<div style="padding:8px 16px 14px">' +
      results.map((r, i) =>
        '<div style="display:flex;gap:8px;padding:5px 0;border-bottom:1px solid #ece9df;align-items:flex-start">' +
        '<span style="font-family:Consolas,monospace;color:#849097;min-width:24px">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span style="color:' + (r.ok ? '#2e8b60' : '#cf542b') + ';font-weight:600">' + (r.ok ? 'PASS' : 'FAIL') + '</span>' +
        '<span>' + r.name + (r.ok ? '' : '<br><small style="color:#cf542b">' + r.msg.replace(/</g, '&lt;') + '</small>') + '</span>' +
        '</div>'
      ).join('') +
      '</div>';
    document.body.appendChild(panel);
    q('#testReportClose').onclick = () => panel.remove();
    document.title = '测试结果 ' + passed + '/' + results.length + ' · 案头';
  }

  runAll().catch(e => {
    window.__TEST_RESULTS__ = { total: 0, passed: 0, failed: 1, results: [], error: String(e) };
    document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:20px;background:#fff;color:#c00;z-index:9999;font:14px monospace">测试运行失败：' + String(e).replace(/</g, '&lt;') + '</div>');
  });
})();
