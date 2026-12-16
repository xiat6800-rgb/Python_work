/* 案头 · 本地工作台 — 全部逻辑在浏览器本地运行，无外部依赖 */

(function () {
  'use strict';

  /* ---------- icons ---------- */

  const PATHS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 13V9m0 4 3 2M9 2h6"/>',
    braces: '<path d="M9 3H7a2 2 0 0 0-2 2v4a2 2 0 0 1-2 2 2 2 0 0 1 2 2v4a2 2 0 0 0 2 2h2M15 3h2a2 2 0 0 1 2 2v4a2 2 0 0 0 2 2 2 2 0 0 0-2 2v4a2 2 0 0 1-2 2h-2"/>',
    text: '<path d="M4 6h16M4 12h12M4 18h9"/>',
    hash: '<path d="M9 3 7 21M17 3l-2 18M3 9h18M2 15h18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    regex: '<path d="M4 17 17 4M8 20l9-9"/><path d="M3 5h5M5.5 2.5v5"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18h2v-3a2 2 0 0 1 2-2h3a2 2 0 0 0 2-2A9 9 0 0 0 12 3Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
    markdown: '<path d="M3 6h4l3 5 3-5h4M3 18h4l3-5 3 5h4"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9 2 2-2 2 1.5 1.5-2.5 2.5-1.5-1.5-3 3"/>',
    command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>'
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[name] || PATHS.command}</svg>`;

  /* ---------- state ---------- */

  const STORAGE_KEY = 'andou.workbench.v1';
  const freshState = () => ({
    theme: 'light',
    tasks: [
      { id: 's1', text: '按 Ctrl K 打开命令面板', done: false, createdAt: Date.now() },
      { id: 's2', text: '挑一个工具试用一下', done: false, createdAt: Date.now() },
      { id: 's3', text: '开一轮 25 分钟专注', done: false, createdAt: Date.now() }
    ],
    usage: [],
    pomodoroSessions: 0
  });

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return freshState();
      const parsed = JSON.parse(raw);
      return Object.assign(freshState(), parsed);
    } catch (e) {
      return freshState();
    }
  }
  let state = loadState();
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 存储不可用时静默运行 */ }
  }

  /* ---------- helpers ---------- */

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const pad = (n) => String(n).padStart(2, '0');

  let toastTimer = null;
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-on'), 2400);
  }

  async function copyText(text, label) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      toast((label || '内容') + '已复制');
    } catch (e) {
      toast('复制失败，请手动选中文本');
    }
  }

  function pageHead(id, page) {
    return `<div class="page-head">
      <div class="crumb"><a href="#/">工作台</a> / ${esc(page.name)}</div>
      <h1>${esc(page.name)}</h1>
      <p>${esc(page.desc)}</p>
    </div>`;
  }

  /* ---------- pages & tools ---------- */

  const homePage = {
    id: 'home', name: '总览', desc: '常用工具的入口', icon: 'home', render: renderHome
  };
  const taskPage = {
    id: 'tasks', name: '任务清单', desc: '把要做的事写下来，做完就划掉。数据保存在本机浏览器。', icon: 'list', render: renderTaskPage, mount: mountTaskPage
  };
  const focusPage = {
    id: 'focus', name: '专注计时', desc: '25 分钟一段的专注节奏，配一段短休息。关掉页面前别停，回来还在走。', icon: 'timer', render: renderFocusPage, mount: mountFocusPage
  };

  const jsonTool = {
    id: 'json', name: 'JSON 工具', desc: '格式化、压缩、校验', icon: 'braces', render: renderJson, mount: mountJson
  };
  const textTool = {
    id: 'text', name: '文本工具', desc: 'Base64、URL 编码、字数统计', icon: 'text', render: renderText, mount: mountText
  };
  const markdownTool = {
    id: 'markdown', name: 'Markdown 预览', desc: '边写边看，即时渲染', icon: 'markdown', render: renderMarkdown, mount: mountMarkdown
  };
  const hashTool = {
    id: 'hash', name: '哈希计算', desc: 'SHA-1 / 256 / 384 / 512', icon: 'hash', render: renderHash, mount: mountHash
  };
  const timeTool = {
    id: 'time', name: '时间戳转换', desc: '秒 / 毫秒与日期互转', icon: 'clock', render: renderTime, mount: mountTime
  };
  const regexTool = {
    id: 'regex', name: '正则测试', desc: '匹配、捕获与高亮', icon: 'regex', render: renderRegex, mount: mountRegex
  };
  const colorTool = {
    id: 'color', name: '颜色转换', desc: 'HEX / RGB / HSL 与色阶', icon: 'palette', render: renderColor, mount: mountColor
  };
  const passwordTool = {
    id: 'password', name: '密码生成', desc: '本地随机，不经过网络', icon: 'key', render: renderPassword, mount: mountPassword
  };

  const ALL_PAGES = [homePage, taskPage, focusPage, jsonTool, textTool, markdownTool, hashTool, timeTool, regexTool, colorTool, passwordTool];
  const NAV_GROUPS = [
    { label: '工作台', items: [homePage, taskPage, focusPage] },
    { label: '文本与数据', items: [jsonTool, textTool, markdownTool] },
    { label: '编码与计算', items: [hashTool, timeTool, regexTool, colorTool, passwordTool] }
  ];
  const byId = Object.fromEntries(ALL_PAGES.map(p => [p.id, p]));

  function renderRail() {
    const hash = location.hash.replace(/^#\/?/, '') || 'home';
    $('#rail').innerHTML = NAV_GROUPS.map(g => `<div class="rail-group">
      <p class="rail-label">${esc(g.label)}</p>
      ${g.items.map(p => `<a class="rail-item ${p.id === hash ? 'is-active' : ''}" href="#/${p.id}" aria-current="${p.id === hash ? 'page' : 'false'}">
        ${icon(p.icon)}<span>${esc(p.name)}</span></a>`).join('')}
    </div>`).join('');
  }

  function route() {
    const id = location.hash.replace(/^#\/?/, '') || 'home';
    const page = byId[id] || homePage;
    if (id !== 'home' && page === byId[id]) {
      state.usage.unshift(id);
      state.usage = state.usage.slice(0, 12);
      saveState();
    }
    renderRail();
    renderSide();
    $('#view').innerHTML = page.render();
    if (page.mount) page.mount();
    if (page.id === 'focus') renderTimer();
    window.scrollTo(0, 0);
  }

  /* ---------- home ---------- */

  function renderHome() {
    const now = new Date();
    const hour = now.getHours();
    const greet = hour < 5 ? '夜深了' : hour < 9 ? '清晨好' : hour < 11 ? '早上好' : hour < 13 ? '中午好'
      : hour < 18 ? '下午好' : hour < 22 ? '晚上好' : '夜深了';
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const dateLabel = `${now.getMonth() + 1} 月 ${now.getDate()} 日 · ${weekdays[now.getDay()]}`;

    const total = state.tasks.length;
    const done = state.tasks.filter(t => t.done).length;
    const left = total - done;
    const sessions = state.pomodoroSessions;

    const titleLine = total === 0 ? '先写下一件想做的事。'
      : left === 0 ? '今天的事都做完了，好好歇一会儿。'
      : left === 1 ? '还有最后一件事，收个尾吧。'
      : `还有 ${left} 件事等你处理。`;
    const nudge = sessions === 0 ? '挑一件，开一轮专注就够了。'
      : sessions < 4 ? `已经完成 ${sessions} 轮专注，保持这个节奏。`
      : `已经完成 ${sessions} 轮专注，今天相当扎实。`;

    const cards = [jsonTool, textTool, hashTool, timeTool, regexTool, colorTool, markdownTool, passwordTool];
    return `<div class="hero">
      <div class="hero-copy">
        <p class="hero-label">${esc(dateLabel)} · 离线运行</p>
        <h1>${esc(greet)}，<br>${esc(titleLine)}</h1>
        <p class="hero-desc">${esc(nudge)} 常用工具、待办和专注计时都放在这一页，刷新或关机都不会丢。</p>
        <button class="hero-search" id="heroSearch" type="button">
          ${icon('command')}<span>输入工具名或命令，例如「JSON」「哈希」</span><kbd>Ctrl K</kbd>
        </button>
      </div>
      <div class="hero-card">
        <p class="hero-card-label">此刻</p>
        <div class="hero-clock" id="heroClock">--:--:--</div>
        <p class="hero-date" id="heroDate"></p>
        <div class="hero-card-rule"></div>
        <div class="hero-card-foot"><span>任务进度</span><b>${done}/${state.tasks.length}</b></div>
        <div class="hero-card-foot"><span>完成专注</span><b>${state.pomodoroSessions} 轮</b></div>
      </div>
    </div>
    <div class="section-head"><h2>工具目录</h2><span>${cards.length + 3} 个本地工具</span></div>
    <div class="catalog">
      ${[taskPage, focusPage].concat(cards).map(p => `<a class="catalog-row" href="#/${p.id}">
        <span class="catalog-icon">${icon(p.icon)}</span>
        <span class="catalog-text"><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></span>
        <span class="catalog-arrow" aria-hidden="true">↗</span>
      </a>`).join('')}
    </div>
    <p class="inline-note">所有数据存于这台机器的浏览器。换浏览器或清理站点数据会一并清除。</p>`;
  }

  /* ---------- JSON ---------- */

  function renderJson() {
    return `${pageHead('json', jsonTool)}
    <div class="tool-card">
      <p class="tool-card-title">输入 JSON <span>UTF-8</span></p>
      <textarea class="field" id="jsonInput" spellcheck="false" placeholder='{ "project": "案头", "tools": 11 }'></textarea>
      <div class="toolbar">
        <button class="btn btn-solid" type="button" data-json="format">格式化</button>
        <button class="btn" type="button" data-json="minify">压缩</button>
        <button class="btn btn-ghost" type="button" data-json="validate">校验</button>
        <span class="toolbar-spacer"></span>
        <label class="field-label" for="jsonIndent" style="margin:0">缩进</label>
        <select class="field" id="jsonIndent" style="width:74px;height:32px;padding:0 8px">
          <option value="2">2 空格</option><option value="4">4 空格</option><option value="0">不缩进</option>
        </select>
        <button class="btn btn-ghost" type="button" data-json="clear">清空</button>
      </div>
    </div>
    <div class="tool-card">
      <p class="tool-card-title">结果 <button class="btn btn-ghost btn-sm" type="button" data-copy="jsonOutput">复制</button></p>
      <pre class="output" id="jsonOutput"><span class="output-empty">结果会显示在这里。</span></pre>
    </div>`;
  }

  function mountJson() {
    const input = $('#jsonInput');
    const output = $('#jsonOutput');
    const setOut = (text, isError) => {
      output.classList.toggle('is-error', !!isError);
      output.textContent = text;
    };
    $$('[data-json]').forEach(btn => btn.addEventListener('click', () => {
      const action = btn.dataset.json;
      if (action === 'clear') { input.value = ''; setOut('结果会显示在这里。'); output.classList.add('output-empty'); return; }
      const raw = input.value.trim();
      if (!raw) { setOut('请先粘贴一段 JSON。', true); return; }
      try {
        const parsed = JSON.parse(raw);
        const n = Number($('#jsonIndent').value);
        const result = action === 'minify' ? JSON.stringify(parsed) : JSON.stringify(parsed, null, n);
        setOut(result);
        output.classList.remove('output-empty');
        toast(action === 'validate' ? 'JSON 合法' : action === 'minify' ? '已压缩' : '已格式化');
      } catch (e) {
        setOut('解析失败：' + e.message, true);
        output.classList.remove('output-empty');
      }
    }));
    $('[data-copy="jsonOutput"]').addEventListener('click', () => copyText(output.textContent, '结果'));
  }

  /* ---------- text tools ---------- */

  let textTab = 'base64';
  function renderText() {
    return `${pageHead('text', textTool)}
    <div class="tool-card">
      <div class="tabs" id="textTabs">
        <button class="tab ${textTab === 'base64' ? 'is-active' : ''}" type="button" data-tab="base64">Base64</button>
        <button class="tab ${textTab === 'url' ? 'is-active' : ''}" type="button" data-tab="url">URL 编码</button>
        <button class="tab ${textTab === 'stats' ? 'is-active' : ''}" type="button" data-tab="stats">文本统计</button>
      </div>
      <div id="textBody"></div>
    </div>`;
  }

  function renderTextBody() {
    const area = `<textarea class="field" id="textInput" spellcheck="false" placeholder="在这里输入或粘贴文本…"></textarea>`;
    let controls = '';
    if (textTab === 'base64') controls = `<button class="btn btn-solid" type="button" data-act="encode">编码</button><button class="btn" type="button" data-act="decode">解码</button>`;
    if (textTab === 'url') controls = `<button class="btn btn-solid" type="button" data-act="encode">encodeURIComponent</button><button class="btn" type="button" data-act="decode">decodeURIComponent</button>`;
    if (textTab === 'stats') controls = `<button class="btn btn-solid" type="button" data-act="stats">统计</button>`;
    $('#textBody').innerHTML = `${area}
      <div class="toolbar">${controls}<span class="toolbar-spacer"></span>
        <button class="btn btn-ghost btn-sm" type="button" data-act="swap">交换输入与结果</button>
        <button class="btn btn-ghost btn-sm" type="button" data-act="clear">清空</button>
      </div>
      <div class="tool-card" style="margin-top:16px;border-style:dashed">
        <p class="tool-card-title">结果 <button class="btn btn-ghost btn-sm" type="button" data-copy="textOutput">复制</button></p>
        <pre class="output" id="textOutput"><span class="output-empty">结果会显示在这里。</span></pre>
      </div>`;
  }

  function b64encode(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }
  function b64decode(str) {
    const bin = atob(str.trim());
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  function mountText() {
    renderTextBody();
    $$('#textTabs .tab').forEach(tab => tab.addEventListener('click', () => {
      textTab = tab.dataset.tab;
      $$('#textTabs .tab').forEach(t => t.classList.toggle('is-active', t === tab));
      renderTextBody();
    }));
    $('#textBody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      const input = $('#textInput');
      const output = $('#textOutput');
      if (act === 'clear') { input.value = ''; output.innerHTML = '<span class="output-empty">结果会显示在这里。</span>'; return; }
      if (act === 'swap') {
        const tmp = input.value;
        input.value = output.textContent;
        output.textContent = tmp;
        return;
      }
      const value = input.value;
      if (!value) { output.textContent = '请先输入文本。'; output.classList.add('is-error'); return; }
      output.classList.remove('is-error');
      try {
        if (act === 'encode') output.textContent = textTab === 'base64' ? b64encode(value) : encodeURIComponent(value);
        else if (act === 'decode') output.textContent = textTab === 'base64' ? b64decode(value) : decodeURIComponent(value);
        else {
          const chars = Array.from(value).length;
          const charsNoSpace = Array.from(value.replace(/\s/g, '')).length;
          const words = (value.match(/[\u4e00-\u9fa5]|[A-Za-z0-9_]+/g) || []).length;
          const lines = value.split(/\r\n|\r|\n/).length;
          const paras = value.split(/\n\s*\n/).filter(p => p.trim()).length;
          output.innerHTML = `<div class="stat-grid">
            <div class="stat-cell"><b>${chars}</b><span>字符数</span></div>
            <div class="stat-cell"><b>${charsNoSpace}</b><span>不含空白</span></div>
            <div class="stat-cell"><b>${words}</b><span>词 / 汉字</span></div>
            <div class="stat-cell"><b>${lines}</b><span>行数</span></div>
            <div class="stat-cell"><b>${paras}</b><span>段落</span></div>
          </div>`;
        }
      } catch (err) {
        output.classList.add('is-error');
        output.textContent = '无法解码：' + err.message;
      }
    });
    $('[data-copy="textOutput"]').addEventListener('click', () => copyText($('#textOutput').innerText, '结果'));
  }

  /* ---------- markdown ---------- */

  function mdToHtml(src) {
    const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const inline = (t) => escHtml(t)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    const lines = src.replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (/^```/.test(line)) {
        const buf = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
        i++;
        out.push('<pre class="output">' + escHtml(buf.join('\n')) + '</pre>');
        continue;
      }
      if (/^---+\s*$/.test(line)) { out.push('<hr style="border:0;border-top:1px solid var(--line);margin:18px 0">'); i++; continue; }
      const h = line.match(/^(#{1,3})\s+(.*)$/);
      if (h) { const lv = h[1].length; out.push(`<h${lv} style="font-family:var(--font-display);margin:18px 0 8px;font-size:${lv === 1 ? 28 : lv === 2 ? 22 : 18}px">${inline(h[2])}</h${lv}>`); i++; continue; }
      if (/^>\s?/.test(line)) {
        const buf = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
        out.push('<blockquote style="border-left:3px solid var(--accent);padding:4px 14px;margin:12px 0;color:var(--ink-2)">' + inline(buf.join(' ')) + '</blockquote>');
        continue;
      }
      const ul = line.match(/^\s*[-*]\s+(.*)$/);
      if (ul) {
        const buf = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) buf.push(lines[i++].replace(/^\s*[-*]\s+/, ''));
        out.push('<ul style="padding-left:22px;margin:10px 0">' + buf.map(x => `<li>${inline(x)}</li>`).join('') + '</ul>');
        continue;
      }
      const ol = line.match(/^\s*\d+\.\s+(.*)$/);
      if (ol) {
        const buf = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) buf.push(lines[i++].replace(/^\s*\d+\.\s+/, ''));
        out.push('<ol style="padding-left:22px;margin:10px 0">' + buf.map(x => `<li>${inline(x)}</li>`).join('') + '</ol>');
        continue;
      }
      if (!line.trim()) { i++; continue; }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|```|>|\s*[-*]\s|\s*\d+\.\s|---+\s*$)/.test(lines[i])) para.push(lines[i++]);
      out.push(`<p style="margin:10px 0">${inline(para.join(' '))}</p>`);
    }
    return out.join('\n');
  }

  function renderMarkdown() {
    const sample = '# 一页随手记\n\n支持 **加粗**、*斜体*、`行内代码` 和 [链接](https://example.com)。\n\n- 列表项一\n- 列表项二\n\n> 这是引用块。\n\n```js\nconsole.log("案头");\n```';
    return `${pageHead('markdown', markdownTool)}
    <div class="grid-2">
      <div class="tool-card"><p class="tool-card-title">Markdown 原文</p>
        <textarea class="field" id="mdInput" spellcheck="false" style="min-height:460px">${esc(sample)}</textarea></div>
      <div class="tool-card"><p class="tool-card-title">预览</p>
        <div id="mdPreview" style="min-height:460px;font-size:13px;line-height:1.75"></div></div>
    </div>`;
  }
  function mountMarkdown() {
    const input = $('#mdInput');
    const preview = $('#mdPreview');
    const draw = () => { preview.innerHTML = mdToHtml(input.value); };
    input.addEventListener('input', draw);
    draw();
  }

  /* ---------- hash ---------- */

  function renderHash() {
    return `${pageHead('hash', hashTool)}
    <div class="tool-card">
      <p class="tool-card-title">待计算文本</p>
      <textarea class="field" id="hashInput" spellcheck="false" placeholder="输入任意文本…"></textarea>
      <div class="toolbar">
        <label class="field-label" for="hashAlgo" style="margin:0">算法</label>
        <select class="field" id="hashAlgo" style="width:130px;height:34px;padding:0 8px">
          <option>SHA-256</option><option>SHA-1</option><option>SHA-384</option><option>SHA-512</option>
        </select>
        <button class="btn btn-solid" type="button" id="hashRun">计算</button>
      </div>
    </div>
    <div class="tool-card">
      <p class="tool-card-title">摘要 <button class="btn btn-ghost btn-sm" type="button" id="hashCopy">复制</button></p>
      <pre class="output" id="hashOutput"><span class="output-empty">结果会显示在这里。</span></pre>
      <p class="inline-note">使用浏览器的 Web Crypto 在本地计算，文本不会离开这台机器。</p>
    </div>`;
  }
  function mountHash() {
    const run = async () => {
      const out = $('#hashOutput');
      const value = $('#hashInput').value;
      if (!value && !$('#hashInput').placeholder) { out.textContent = '请先输入文本。'; out.classList.add('is-error'); return; }
      if (typeof crypto === 'undefined' || !crypto.subtle) { out.textContent = '当前环境不支持 Web Crypto，请用本地服务器或 HTTPS 打开。'; out.classList.add('is-error'); return; }
      try {
        const buf = await crypto.subtle.digest($('#hashAlgo').value, new TextEncoder().encode(value));
        out.textContent = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
        out.classList.remove('is-error');
      } catch (e) { out.textContent = '计算失败：' + e.message; out.classList.add('is-error'); }
    };
    $('#hashRun').addEventListener('click', run);
    $('#hashCopy').addEventListener('click', () => copyText($('#hashOutput').textContent, '摘要'));
  }

  /* ---------- timestamp ---------- */

  function fmtDate(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
  function renderTime() {
    return `${pageHead('time', timeTool)}
    <div class="tool-card">
      <p class="tool-card-title">输入 <button class="btn btn-ghost btn-sm" type="button" id="timeNow">填入当前时间</button></p>
      <input class="field" id="timeInput" spellcheck="false" placeholder="例如 1765036800 或 2026-12-06 22:00:00">
      <div class="toolbar">
        <button class="btn btn-solid" type="button" data-time="toDate">时间戳 → 日期</button>
        <button class="btn" type="button" data-time="toStamp">日期 → 时间戳</button>
      </div>
    </div>
    <div class="tool-card">
      <p class="tool-card-title">结果</p>
      <pre class="output" id="timeOutput"><span class="output-empty">结果会显示在这里。</span></pre>
    </div>`;
  }
  function mountTime() {
    const now = () => {
      $('#timeInput').value = String(Math.floor(Date.now() / 1000));
    };
    $('#timeNow').addEventListener('click', now);
    $$('[data-time]').forEach(btn => btn.addEventListener('click', () => {
      const value = $('#timeInput').value.trim();
      const out = $('#timeOutput');
      if (!value) { out.textContent = '请先输入时间戳或日期。'; out.classList.add('is-error'); return; }
      try {
        if (btn.dataset.time === 'toDate') {
          let n;
          if (/^\d+$/.test(value)) n = value.length <= 10 ? Number(value) * 1000 : Number(value);
          else n = new Date(value.replace(/-/g, '/')).getTime();
          if (!Number.isFinite(n)) throw new Error('无法识别的时间');
          const d = new Date(n);
          out.textContent = `本地时间  ${fmtDate(d)}\nUTC       ${d.toISOString().replace('T', ' ').slice(0, 19)}\n毫秒      ${d.getTime()}`;
        } else {
          const d = /^\d+$/.test(value) ? new Date(Number(value.length <= 10 ? value * 1000 : value)) : new Date(value.replace(/-/g, '/'));
          if (Number.isNaN(d.getTime())) throw new Error('无法识别的日期');
          out.textContent = `秒级  ${Math.floor(d.getTime() / 1000)}\n毫秒  ${d.getTime()}\nISO   ${d.toISOString()}`;
        }
        out.classList.remove('is-error');
      } catch (e) { out.textContent = '转换失败：' + e.message; out.classList.add('is-error'); }
    }));
    now();
  }

  /* ---------- regex ---------- */

  const FLAGS = [['g', '全局'], ['i', '忽略大小写'], ['m', '多行'], ['s', '点匹配换行'], ['u', 'Unicode']];
  function renderRegex() {
    return `${pageHead('regex', regexTool)}
    <div class="tool-card">
      <p class="tool-card-title">正则表达式</p>
      <input class="field" id="regexPattern" spellcheck="false" placeholder="例如 \\b\\w+@\\w+\\.com\\b">
      <div class="check-row" style="margin-top:12px">${FLAGS.map((f, i) => `<label><input type="checkbox" data-flag="${f[0]}" ${i === 0 ? 'checked' : ''}>${f[1]}</label>`).join('')}</div>
      <p class="tool-card-title" style="margin-top:8px">测试文本</p>
      <textarea class="field" id="regexText" spellcheck="false" style="min-height:160px" placeholder="粘贴一段文本…"></textarea>
      <div class="toolbar"><button class="btn btn-solid" type="button" id="regexRun">运行匹配</button></div>
    </div>
    <div class="tool-card">
      <p class="tool-card-title">匹配结果 <span id="regexCount">0 处</span></p>
      <div id="regexHighlight" class="output" style="min-height:80px"><span class="output-empty">高亮结果会显示在这里。</span></div>
      <ul class="match-list" id="regexList"></ul>
    </div>`;
  }
  function mountRegex() {
    const run = () => {
      const pattern = $('#regexPattern').value;
      const text = $('#regexText').value;
      const flags = $$('[data-flag]:checked').map(el => el.dataset.flag).join('');
      const global = flags.includes('g');
      const count = $('#regexCount');
      const list = $('#regexList');
      const hl = $('#regexHighlight');
      list.innerHTML = '';
      try {
        // matchAll 要求 g 标志：未勾选时内部补 g，但只保留第一处结果
        const re = new RegExp(pattern, global ? flags : flags + 'g');
        const matches = [];
        let guard = 0;
        for (const m of text.matchAll(re)) {
          matches.push(m);
          if (!global || ++guard >= 200) break;
        }
        count.textContent = matches.length + ' 处';
        let last = 0;
        const parts = [];
        for (const m of matches) {
          parts.push(esc(text.slice(last, m.index)));
          parts.push('<mark>' + esc(m[0]) + '</mark>');
          last = m.index + m[0].length;
        }
        parts.push(esc(text.slice(last)));
        hl.innerHTML = parts.join('') || '<span class="output-empty">没有匹配的文本。</span>';
        hl.classList.remove('is-error');
        list.innerHTML = matches.slice(0, 60).map((m, i) => `<li><span class="idx">#${i + 1}</span><span class="val">${esc(m[0] || '(空匹配)')}</span>${m.length > 1 ? `<span class="grp">${m.slice(1).map(g => esc(g === undefined ? '-' : g)).join(' | ')}</span>` : ''}</li>`).join('');
      } catch (e) {
        count.textContent = '表达式错误';
        hl.textContent = e.message;
        hl.classList.add('is-error');
      }
    };
    $('#regexRun').addEventListener('click', run);
    $('#regexPattern').addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
  }

  /* ---------- color ---------- */

  function hexToRgb(hex) {
    let h = hex.replace('#', '').trim();
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }
  function rgbToHsl({ r, g, b }) {
    const R = r / 255, G = g / 255, B = b / 255;
    const max = Math.max(R, G, B), min = Math.min(R, G, B);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    const d = max - min;
    if (d) {
      s = l > .5 ? d / (2 - max - min) : d / (max + min);
      if (max === R) h = ((G - B) / d + (G < B ? 6 : 0));
      else if (max === G) h = (B - R) / d + 2;
      else h = (R - G) / d + 4;
      h /= 6;
    }
    return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
  }
  const toHex = (n) => Math.round(n).toString(16).padStart(2, '0');
  function renderColor() {
    return `${pageHead('color', colorTool)}
    <div class="tool-card">
      <div class="grid-2">
        <div><label class="field-label" for="colorHex">HEX</label><input class="field" id="colorHex" value="#3059DF" spellcheck="false"></div>
        <div><label class="field-label" for="colorPicker">取色器</label><input class="field" id="colorPicker" type="color" value="#3059df" style="padding:4px;height:40px;cursor:pointer"></div>
      </div>
      <div class="color-preview" id="colorPreview" style="background:#3059DF"></div>
      <div class="grid-2" id="colorValues"></div>
      <p class="tool-card-title" style="margin-top:20px">明暗色阶</p>
      <div class="swatch-row" id="swatches"></div>
    </div>`;
  }
  function mountColor() {
    const draw = () => {
      const hex = $('#colorHex').value;
      const rgb = hexToRgb(hex);
      const preview = $('#colorPreview');
      const values = $('#colorValues');
      const swatches = $('#swatches');
      if (!rgb) {
        preview.style.background = 'transparent';
        values.innerHTML = '<p class="hint" style="color:var(--signal)">HEX 格式不对，试试 #3059DF 或 3059df。</p>';
        swatches.innerHTML = '';
        return;
      }
      const normalized = '#' + toHex(rgb.r) + toHex(rgb.g) + toHex(rgb.b);
      preview.style.background = normalized;
      $('#colorPicker').value = normalized;
      const hsl = rgbToHsl(rgb);
      const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
      const luminance = 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
      const rows = [
        ['HEX', normalized.toUpperCase()],
        ['RGB', `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`],
        ['HSL', `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`],
        ['WCAG 相对亮度', luminance.toFixed(3)]
      ];
      values.innerHTML = rows.map(r => `<div class="stat-cell"><b style="font-size:13px;word-break:break-all">${esc(r[1])}</b><span>${r[0]}</span></div>`).join('');
      const levels = [.9, .7, .5, .3, .1, 0, -.15, -.3];
      swatches.innerHTML = levels.map(p => {
        const f = (v) => p >= 0 ? v + (255 - v) * p : v * (1 + p);
        const c = '#' + toHex(f(rgb.r)) + toHex(f(rgb.g)) + toHex(f(rgb.b));
        return `<div class="swatch" style="background:${c}"><span>${c}</span></div>`;
      }).join('');
    };
    $('#colorHex').addEventListener('input', draw);
    $('#colorPicker').addEventListener('input', e => { $('#colorHex').value = e.target.value; draw(); });
    draw();
  }

  /* ---------- password ---------- */

  function randomIndex(max) {
    const limit = Math.floor(256 / max) * max;
    const buf = new Uint8Array(1);
    let v;
    do { crypto.getRandomValues(buf); v = buf[0]; } while (v >= limit);
    return v % max;
  }
  function renderPassword() {
    return `${pageHead('password', passwordTool)}
    <div class="tool-card">
      <div class="grid-2">
        <div><label class="field-label" for="pwdLen">长度：<b id="pwdLenLabel">20</b></label>
          <input id="pwdLen" type="range" min="8" max="64" value="20" style="width:100%;accent-color:var(--accent)"></div>
        <div><label class="field-label" for="pwdCount">一次生成几条</label>
          <select class="field" id="pwdCount"><option>1</option><option>3</option><option>5</option></select></div>
      </div>
      <div class="check-row" style="margin-top:18px">
        <label><input type="checkbox" data-charset="upper" checked>大写字母</label>
        <label><input type="checkbox" data-charset="lower" checked>小写字母</label>
        <label><input type="checkbox" data-charset="digit" checked>数字</label>
        <label><input type="checkbox" data-charset="symbol" checked>符号</label>
        <label><input type="checkbox" id="pwdAmbiguous">包含易混字符 0/O/1/l</label>
      </div>
      <div class="toolbar"><button class="btn btn-solid" type="button" id="pwdRun">生成密码</button></div>
    </div>
    <div class="tool-card">
      <p class="tool-card-title">结果 <button class="btn btn-ghost btn-sm" type="button" id="pwdCopy">复制全部</button></p>
      <pre class="output" id="pwdOutput"><span class="output-empty">点「生成密码」开始。</span></pre>
      <p class="inline-note">使用 crypto.getRandomValues 在浏览器本地生成，不保存、不上传。</p>
    </div>`;
  }
  function mountPassword() {
    $('#pwdLen').addEventListener('input', e => { $('#pwdLenLabel').textContent = e.target.value; });
    const build = () => {
      const sets = {
        upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
        lower: 'abcdefghijklmnopqrstuvwxyz',
        digit: '0123456789',
        symbol: '!@#$%^&*()-_=+[]{};:,.<>?'
      };
      let chars = '';
      const groups = [];
      $$('[data-charset]:checked').forEach(el => { groups.push(sets[el.dataset.charset]); chars += sets[el.dataset.charset]; });
      if (!chars) return null;
      if (!$('#pwdAmbiguous').checked) chars = chars.replace(/[0O1lI|]/g, '');
      const len = Number($('#pwdLen').value);
      const results = [];
      for (let k = 0; k < Number($('#pwdCount').value); k++) {
        const pool = groups.map(g => $('#pwdAmbiguous').checked ? g : g.replace(/[0O1lI|]/g, '')).filter(Boolean);
        const picked = pool.map(g => g[randomIndex(g.length)]);
        while (picked.length < len) picked.push(chars[randomIndex(chars.length)]);
        for (let i = picked.length - 1; i > 0; i--) {
          const j = randomIndex(i + 1);
          [picked[i], picked[j]] = [picked[j], picked[i]];
        }
        results.push(picked.join(''));
      }
      return results;
    };
    $('#pwdRun').addEventListener('click', () => {
      const out = $('#pwdOutput');
      const result = build();
      if (!result) { out.textContent = '至少选一类字符。'; out.classList.add('is-error'); return; }
      out.textContent = result.join('\n');
      out.classList.remove('is-error');
    });
    $('#pwdCopy').addEventListener('click', () => copyText($('#pwdOutput').textContent, '密码'));
  }

  /* ---------- tasks ---------- */

  let taskFilter = 'all';
  function fmtCreated(ts) {
    const d = new Date(ts);
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function addTask(text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    state.tasks.unshift({ id: 't' + Date.now() + Math.random().toString(36).slice(2, 6), text: clean, done: false, createdAt: Date.now() });
    saveState();
    renderTasks();
    renderSide();
    toast('已添加任务');
  }
  function renderTaskPage() {
    return `${pageHead('tasks', taskPage)}
    <div class="tool-card">
      <form class="quick-add" id="taskForm" style="height:42px">
        <input id="taskInput" type="text" maxlength="120" placeholder="添加一项任务，回车确认" aria-label="新任务">
        <button type="submit" aria-label="添加">+</button>
      </form>
      <div class="toolbar" style="margin-top:18px">
        <div class="tabs" style="margin:0;border:0;gap:6px">
          ${[['all', '全部'], ['open', '未完成'], ['done', '已完成']].map(f => `<button class="tab ${taskFilter === f[0] ? 'is-active' : ''}" type="button" data-filter="${f[0]}">${f[1]}</button>`).join('')}
        </div>
        <span class="toolbar-spacer"></span>
        <button class="btn btn-ghost btn-sm" type="button" id="clearDone">清除已完成</button>
      </div>
      <div style="margin-top:16px"><ul class="entry-list" id="fullTasks"></ul></div>
      <div class="progress-track"><span id="fullProgress"></span></div>
      <p class="hint" id="fullCount"></p>
    </div>`;
  }
  function mountTaskPage() {
    $('#taskForm').addEventListener('submit', e => {
      e.preventDefault();
      addTask($('#taskInput').value);
      $('#taskInput').value = '';
      $('#taskInput').focus();
    });
    $$('[data-filter]').forEach(btn => btn.addEventListener('click', () => {
      taskFilter = btn.dataset.filter;
      $$('[data-filter]').forEach(b => b.classList.toggle('is-active', b === btn));
      renderTasks();
    }));
    $('#clearDone').addEventListener('click', () => {
      const n = state.tasks.filter(t => t.done).length;
      if (!n) { toast('没有已完成的任务'); return; }
      state.tasks = state.tasks.filter(t => !t.done);
      saveState(); renderTasks(); renderSide();
      toast(`已清除 ${n} 项`);
    });
    renderTasks();
  }
  function renderTasks() {
    const done = state.tasks.filter(t => t.done).length;
    const pct = state.tasks.length ? Math.round(done / state.tasks.length * 100) : 0;
    const side = $('#sideTasks');
    if (side) {
      side.innerHTML = state.tasks.length ? state.tasks.slice(0, 6).map(t => `<li class="${t.done ? 'is-done' : ''}">
        <input type="checkbox" data-toggle="${t.id}" ${t.done ? 'checked' : ''} aria-label="完成 ${esc(t.text)}">
        <span data-toggle="${t.id}" title="点击标记完成">${esc(t.text)}</span>
        <button class="del" data-del="${t.id}" type="button" aria-label="删除任务">×</button>
      </li>`).join('') : '<li class="empty-state"><div><b>还没有任务</b>在上面写下一件事吧</div></li>';
      $('#sideTaskCount').textContent = `${done} / ${state.tasks.length}`;
    }
    const full = $('#fullTasks');
    if (full) {
      const list = state.tasks.filter(t => taskFilter === 'all' || (taskFilter === 'done' ? t.done : !t.done));
      full.innerHTML = list.length ? list.map(t => `<li class="entry-item ${t.done ? 'is-done' : ''}">
        <input class="entry-check" type="checkbox" data-toggle="${t.id}" ${t.done ? 'checked' : ''} aria-label="完成 ${esc(t.text)}">
        <span class="entry-text" data-toggle="${t.id}">${esc(t.text)}</span>
        <span class="entry-meta">${fmtCreated(t.createdAt)}</span>
        <button class="btn btn-danger btn-sm" type="button" data-del="${t.id}" aria-label="删除任务">删除</button>
      </li>`).join('') : '<li class="empty-state"><div><b>这里空着</b>写下第一件事，或者切换筛选条件</div></li>';
      const bar = $('#fullProgress');
      if (bar) bar.style.width = pct + '%';
      const count = $('#fullCount');
      if (count) count.textContent = `共 ${state.tasks.length} 项，已完成 ${done} 项（${pct}%）`;
    }
  }

  /* ---------- focus timer ---------- */

  const DURATIONS = { focus: 25 * 60, short: 5 * 60, long: 15 * 60 };
  const MODE_LABELS = { focus: '专注', short: '短休息', long: '长休息' };
  const timer = { mode: 'focus', remaining: DURATIONS.focus, running: false, handle: null, ctx: null };

  function fmtTime(sec) { return `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`; }
  function beep() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      timer.ctx = timer.ctx || new Ctx();
      const ctx = timer.ctx;
      [0, .18, .36].forEach(offset => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 660;
        gain.gain.setValueAtTime(.0001, ctx.currentTime + offset);
        gain.gain.exponentialRampToValueAtTime(.18, ctx.currentTime + offset + .02);
        gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + offset + .16);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(ctx.currentTime + offset);
        osc.stop(ctx.currentTime + offset + .17);
      });
    } catch (e) { /* 声音不可用不影响计时 */ }
  }
  function tick() {
    timer.remaining--;
    if (timer.remaining <= 0) {
      pauseTimer();
      const finished = timer.mode;
      if (finished === 'focus') state.pomodoroSessions++;
      saveState();
      beep();
      toast(finished === 'focus' ? '一轮专注完成，休息一下' : '休息结束，继续吧');
      setMode(finished === 'focus' ? 'short' : 'focus');
      return;
    }
    renderTimer();
  }
  function renderTimer() {
    const total = DURATIONS[timer.mode];
    const left = Math.max(0, timer.remaining);
    const text = fmtTime(left);
    $$('[data-timer-display]').forEach(el => { el.textContent = text; });
    $$('[data-timer-bar]').forEach(el => { el.style.width = (left / total * 100) + '%'; });
    $$('[data-timer-toggle]').forEach(el => { el.textContent = timer.running ? '暂停' : '开始'; });
    $$('[data-timer-mode]').forEach(el => {
      const on = el.dataset.timerMode === timer.mode;
      el.classList.toggle('is-active', on);
      el.classList.toggle('btn-solid', on);
      el.classList.toggle('btn-ghost', !on);
    });
    const label = $('#sideModeLabel');
    if (label) label.textContent = MODE_LABELS[timer.mode];
    const sessions = $('#sideSessions');
    if (sessions) sessions.textContent = state.pomodoroSessions;
    const ring = $('.ring-fg');
    if (ring) {
      const circumference = 2 * Math.PI * 118;
      ring.style.strokeDasharray = circumference;
      ring.style.strokeDashoffset = circumference * (1 - left / total);
    }
    const faceLabel = $('#focusModeLabel');
    if (faceLabel) faceLabel.textContent = MODE_LABELS[timer.mode];
    const focusCount = $('#focusSessions');
    if (focusCount) focusCount.textContent = state.pomodoroSessions;
  }
  function startTimer() {
    if (timer.running) return;
    timer.running = true;
    if (timer.ctx && timer.ctx.state === 'suspended') timer.ctx.resume();
    timer.handle = setInterval(tick, 1000);
    renderTimer();
  }
  function pauseTimer() {
    timer.running = false;
    clearInterval(timer.handle);
    timer.handle = null;
    renderTimer();
  }
  function setMode(mode) {
    pauseTimer();
    timer.mode = mode;
    timer.remaining = DURATIONS[mode];
    renderTimer();
  }
  function resetTimer() { pauseTimer(); timer.remaining = DURATIONS[timer.mode]; renderTimer(); }

  function renderFocusPage() {
    return `${pageHead('focus', focusPage)}
    <div class="focus-layout">
      <div class="focus-stage">
        <div class="timer-ring">
          <svg viewBox="0 0 260 260" aria-hidden="true">
            <circle class="ring-bg" cx="130" cy="130" r="118"></circle>
            <circle class="ring-fg" cx="130" cy="130" r="118"></circle>
          </svg>
          <div class="timer-face"><b data-timer-display>25:00</b><span id="focusModeLabel">专注</span></div>
        </div>
        <div class="focus-actions">
          <button class="btn btn-solid" type="button" data-timer-toggle id="focusToggle">开始</button>
          <button class="btn" type="button" data-timer-reset>重置</button>
        </div>
        <p class="focus-note">结束时会响三声。切换页面不会打断计时，仍在运行时请留意时间。</p>
      </div>
      <div class="focus-side tool-card">
        <h3>节奏</h3>
        <div class="toolbar" style="margin-bottom:20px">
          ${Object.keys(DURATIONS).map(m => `<button class="btn btn-sm ${m === 'focus' ? 'btn-solid' : 'btn-ghost'}" type="button" data-timer-mode="${m}">${MODE_LABELS[m]}</button>`).join('')}
        </div>
        <h3>建议</h3>
        <ol>
          <li>开始前写清这一轮要做什么</li>
          <li>25 分钟内只处理这一件事</li>
          <li>四轮专注后，休息时间长一点</li>
        </ol>
        <p class="hint">累计完成 <b id="focusSessions">0</b> 轮</p>
      </div>
    </div>`;
  }
  function mountFocusPage() {
    $$('[data-timer-mode]').forEach(btn => btn.addEventListener('click', () => setMode(btn.dataset.timerMode)));
    renderTimer();
  }

  /* ---------- side widgets ---------- */

  function renderSide() {
    renderTasks();
    const recent = $('#recentList');
    if (!recent) return;
    recent.innerHTML = state.usage.length ? state.usage.slice(0, 5).map(id => {
      const p = byId[id];
      return p ? `<li><span>${esc(p.name)}</span><span>${icon(p.icon).replace('<svg', '<svg style="width:12px;height:12px;vertical-align:-2px"')}</span></li>` : '';
    }).join('') : '<li class="empty">还没有记录，打开一个工具试试</li>';
  }

  /* ---------- command palette ---------- */

  const palette = $('#palette');
  const paletteInput = $('#paletteInput');
  const paletteResults = $('#paletteResults');
  let paletteCommands = [];
  let paletteSelected = 0;

  function buildCommands() {
    const nav = ALL_PAGES.map(p => ({
      name: p.name, desc: p.desc, icon: p.icon, group: '前往',
      run: () => { location.hash = '#/' + p.id; }
    }));
    const actions = [
      {
        name: '切换明暗主题', desc: '在浅色与深色之间切换', icon: 'sun', group: '操作',
        run: toggleTheme
      },
      {
        name: '开始或暂停专注', desc: '控制 25 分钟计时', icon: 'timer', group: '操作',
        run: () => { timer.running ? pauseTimer() : startTimer(); if (location.hash !== '#/focus') location.hash = '#/focus'; }
      },
      {
        name: '新增任务', desc: '跳到任务清单并聚焦输入框', icon: 'list', group: '操作',
        run: () => { location.hash = '#/tasks'; setTimeout(() => $('#taskInput') && $('#taskInput').focus(), 60); }
      },
      {
        name: '复制当前时间戳', desc: '把秒级时间戳复制到剪贴板', icon: 'clock', group: '操作',
        run: () => copyText(String(Math.floor(Date.now() / 1000)), '时间戳')
      },
      {
        name: '回到总览', desc: '查看工具目录', icon: 'home', group: '操作',
        run: () => { location.hash = '#/'; }
      }
    ];
    return nav.concat(actions);
  }

  function renderPaletteResults(query) {
    const q = query.trim().toLowerCase();
    paletteCommands = buildCommands().filter(c => !q || (c.name + c.desc + c.group).toLowerCase().includes(q));
    paletteSelected = 0;
    if (!paletteCommands.length) {
      paletteResults.innerHTML = '<div class="palette-empty">没有匹配的命令，换个关键词试试</div>';
      return;
    }
    let lastGroup = '';
    paletteResults.innerHTML = paletteCommands.map((c, i) => {
      const head = c.group !== lastGroup ? `<div class="palette-group">${esc(c.group)}</div>` : '';
      lastGroup = c.group;
      return head + `<button class="palette-item ${i === 0 ? 'is-selected' : ''}" type="button" role="option" data-index="${i}">
        ${icon(c.icon)}<span>${esc(c.name)}</span><small>${esc(c.desc)}</small></button>`;
    }).join('');
    $$('.palette-item', paletteResults).forEach(el => el.addEventListener('mouseenter', () => {
      paletteSelected = Number(el.dataset.index);
      updatePaletteSelection();
    }));
  }
  function updatePaletteSelection() {
    $$('.palette-item', paletteResults).forEach((el, i) => el.classList.toggle('is-selected', i === paletteSelected));
    const selected = $('.palette-item.is-selected', paletteResults);
    if (selected) selected.scrollIntoView({ block: 'nearest' });
  }
  function openPalette() {
    palette.hidden = false;
    paletteInput.value = '';
    renderPaletteResults('');
    paletteInput.focus();
  }
  function closePalette() { palette.hidden = true; }
  function runPalette(index) {
    const cmd = paletteCommands[index];
    closePalette();
    if (cmd) cmd.run();
  }

  /* ---------- theme & clock ---------- */

  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
    const btn = $('#themeBtn');
    btn.innerHTML = icon(state.theme === 'dark' ? 'sun' : 'moon');
    btn.setAttribute('aria-label', state.theme === 'dark' ? '切换到浅色主题' : '切换到深色主题');
  }
  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveState();
    applyTheme();
    toast(state.theme === 'dark' ? '已切换到深色主题' : '已切换到浅色主题');
  }
  function updateClock() {
    const now = new Date();
    const t = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const hero = $('#heroClock');
    if (hero) {
      hero.textContent = t;
      $('#heroDate').textContent = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日 · 星期${'日一二三四五六'[now.getDay()]}`;
    }
    $('#clockSmall').textContent = t.slice(0, 5);
  }

  /* ---------- global events ---------- */

  document.addEventListener('click', (e) => {
    const toggle = e.target.closest('[data-toggle]');
    if (toggle) {
      const id = toggle.dataset.toggle;
      const task = state.tasks.find(t => t.id === id);
      if (task) { task.done = !task.done; saveState(); renderTasks(); renderSide(); }
      return;
    }
    const del = e.target.closest('[data-del]');
    if (del) {
      state.tasks = state.tasks.filter(t => t.id !== del.dataset.del);
      saveState(); renderTasks(); renderSide();
      return;
    }
    const reset = e.target.closest('[data-timer-reset]');
    if (reset) { resetTimer(); return; }
    const timerToggle = e.target.closest('[data-timer-toggle]:not(#focusToggle)');
    if (timerToggle) { timer.running ? pauseTimer() : startTimer(); return; }
    if (e.target.closest('#focusToggle')) { timer.running ? pauseTimer() : startTimer(); return; }
    if (e.target.closest('#heroSearch')) { openPalette(); return; }
  });

  $('#quickAddForm').addEventListener('submit', e => {
    e.preventDefault();
    addTask($('#quickAddInput').value);
    $('#quickAddInput').value = '';
  });

  $('#paletteBtn').addEventListener('click', openPalette);
  $('#themeBtn').addEventListener('click', toggleTheme);
  palette.addEventListener('mousedown', e => { if (e.target === palette) closePalette(); });
  paletteInput.addEventListener('input', () => renderPaletteResults(paletteInput.value));
  paletteInput.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (paletteCommands.length) { paletteSelected = (paletteSelected + 1) % paletteCommands.length; updatePaletteSelection(); } }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (paletteCommands.length) { paletteSelected = (paletteSelected - 1 + paletteCommands.length) % paletteCommands.length; updatePaletteSelection(); } }
    else if (e.key === 'Enter') { e.preventDefault(); runPalette(paletteSelected); }
    else if (e.key === 'Escape') { closePalette(); }
  });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette.hidden ? openPalette() : closePalette(); }
    else if (e.key === 'Escape' && !palette.hidden) closePalette();
  });

  window.addEventListener('hashchange', () => {
    if (window.__ANDOU_SUPPRESS_ROUTE__) return;
    route();
  });

  /* ---------- 测试钩子：供 tests.js 调用，不影响正常使用 ---------- */

  window.__ANDOU__ = {
    state: () => state,
    setState: (s) => { state = s; saveState(); },
    freshState, loadState, saveState,
    b64encode, b64decode, mdToHtml, hexToRgb, rgbToHsl, fmtTime, fmtDate,
    timer, tick, setMode, startTimer, pauseTimer, resetTimer,
    renderRoute: route, renderTimer, renderTasks, toast
  };

  /* ---------- boot ---------- */

  applyTheme();
  route();
  updateClock();
  setInterval(updateClock, 1000);
})();
