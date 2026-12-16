(() => {
  "use strict";

  const STORAGE_KEY = "gemini_workspace_state_v1";
  const RING_CIRCUMFERENCE = 2 * Math.PI * 96; // r = 96 -> ~603.19

  const MODE_DURATIONS = {
    focus: 25 * 60,
    short: 5 * 60,
    long: 15 * 60,
  };

  const VIEW_META = {
    dashboard: {
      title: "概览总览",
      subtitle: "高效管理你的任务、灵感笔记与深度专注时间",
    },
    board: {
      title: "任务看板",
      subtitle: "支持拖拽流转、优先级筛选与实时搜索",
    },
    notes: {
      title: "灵感笔记",
      subtitle: "双栏 Markdown 实时预览与一键导出",
    },
    focus: {
      title: "专注计时",
      subtitle: "番茄钟节律搭配纯本地 Web Audio 环境声景",
    },
  };

  const DEFAULT_STATE = {
    theme: "dark",
    scratchpad: "欢迎来到 Gemini Workspace！\n\n在这里你可以随手记录灵感，或点击右下角按钮直接转为正式 Markdown 笔记。",
    focusSessions: 2,
    focusMinutes: 50,
    tasks: [
      {
        id: "t-1",
        title: "梳理本周核心开发目标",
        desc: "确认关键里程碑与优先级划分",
        priority: "high",
        status: "doing",
        tag: "规划",
        createdAt: Date.now() - 3600 * 1000 * 5,
      },
      {
        id: "t-2",
        title: "整理前端组件与交互细节",
        desc: "检查深浅主题对比度与键盘快捷键",
        priority: "medium",
        status: "todo",
        tag: "设计",
        createdAt: Date.now() - 3600 * 1000 * 3,
      },
      {
        id: "t-3",
        title: "搭建本地工作区原型",
        desc: "完成任务看板、笔记与番茄钟模块",
        priority: "low",
        status: "done",
        tag: "开发",
        createdAt: Date.now() - 3600 * 1000 * 24,
      },
    ],
    notes: [
      {
        id: "n-1",
        title: "Gemini Workspace 使用指南",
        content:
          "# 欢迎使用 Gemini Workspace\n\n这是一个纯本地运行的现代化轻量工作台。\n\n## 核心功能\n- **任务看板**：支持拖拽或按钮切换状态（待处理 / 进行中 / 已完成）\n- **灵感笔记**：支持标准 Markdown 语法并实时预览\n- **专注计时**：内置番茄钟与 Web Audio 合成白噪音\n- **快捷指令**：随时按 `Ctrl + K` 快速跳转或新建\n\n> 所有数据均保存在浏览器 `localStorage` 中，并支持 JSON 导出备份。",
        updatedAt: Date.now(),
      },
    ],
    activeNoteId: "n-1",
  };

  let state = loadState();
  let currentView = "dashboard";
  let priorityFilter = "all";
  let searchQuery = "";
  let editingTaskId = null;

  // Timer runtime state
  let timerMode = "focus";
  let remainingSeconds = MODE_DURATIONS.focus;
  let timerRunning = false;
  let timerInterval = null;

  // Audio runtime state
  let audioCtx = null;
  let activeSound = null;
  let activeSoundStopper = null;
  let masterGain = null;

  // Elements
  const sidebar = document.querySelector(".sidebar");
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const navItems = document.querySelectorAll(".nav-item");
  const views = document.querySelectorAll(".view");
  const pageTitle = document.getElementById("pageTitle");
  const pageSubtitle = document.getElementById("pageSubtitle");
  const liveClock = document.getElementById("liveClock");
  const themeToggle = document.getElementById("themeToggle");
  const todoCountBadge = document.getElementById("todoCountBadge");

  // Dashboard elements
  const statPending = document.getElementById("statPending");
  const statDone = document.getElementById("statDone");
  const statCompletionRate = document.getElementById("statCompletionRate");
  const statNotes = document.getElementById("statNotes");
  const statWords = document.getElementById("statWords");
  const statSessions = document.getElementById("statSessions");
  const statFocusMinutes = document.getElementById("statFocusMinutes");
  const quickScratchpad = document.getElementById("quickScratchpad");
  const scratchStatus = document.getElementById("scratchStatus");
  const convertScratchToNote = document.getElementById("convertScratchToNote");
  const dashboardTaskList = document.getElementById("dashboardTaskList");

  // Kanban elements
  const taskSearchInput = document.getElementById("taskSearchInput");
  const priorityFilterEl = document.getElementById("priorityFilter");
  const kanbanCols = document.querySelectorAll(".kanban-col");

  // Task modal elements
  const taskModal = document.getElementById("taskModal");
  const taskForm = document.getElementById("taskForm");
  const taskModalTitle = document.getElementById("taskModalTitle");
  const taskTitleInput = document.getElementById("taskTitleInput");
  const taskPriorityInput = document.getElementById("taskPriorityInput");
  const taskStatusInput = document.getElementById("taskStatusInput");
  const taskTagInput = document.getElementById("taskTagInput");
  const taskDescInput = document.getElementById("taskDescInput");

  // Notes elements
  const notesList = document.getElementById("notesList");
  const createNoteBtn = document.getElementById("createNoteBtn");
  const noteTitleInput = document.getElementById("noteTitleInput");
  const noteContentInput = document.getElementById("noteContentInput");
  const notePreview = document.getElementById("notePreview");
  const noteWordCount = document.getElementById("noteWordCount");
  const downloadNoteBtn = document.getElementById("downloadNoteBtn");
  const deleteNoteBtn = document.getElementById("deleteNoteBtn");

  // Focus elements
  const timerModeTabs = document.getElementById("timerModeTabs");
  const timerDisplay = document.getElementById("timerDisplay");
  const timerStateLabel = document.getElementById("timerStateLabel");
  const timerProgressCircle = document.getElementById("timerProgressCircle");
  const timerToggleBtn = document.getElementById("timerToggleBtn");
  const timerResetBtn = document.getElementById("timerResetBtn");
  const miniTimerBar = document.getElementById("miniTimerBar");
  const miniTimerText = document.getElementById("miniTimerText");
  const soundCards = document.getElementById("soundCards");
  const soundVolume = document.getElementById("soundVolume");
  const soundVolumeVal = document.getElementById("soundVolumeVal");

  // Command palette elements
  const cmdModal = document.getElementById("cmdModal");
  const cmdSearchInput = document.getElementById("cmdSearchInput");
  const cmdResults = document.getElementById("cmdResults");

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_STATE),
        ...parsed,
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : structuredClone(DEFAULT_STATE.tasks),
        notes:
          Array.isArray(parsed.notes) && parsed.notes.length > 0
            ? parsed.notes
            : structuredClone(DEFAULT_STATE.notes),
      };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted modes
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function showToast(message) {
    const container = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 2600);
  }

  function applyTheme(theme) {
    state.theme = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", state.theme);
    saveState();
  }

  function switchView(viewName) {
    if (!VIEW_META[viewName]) return;
    currentView = viewName;
    navItems.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });
    views.forEach((v) => {
      v.classList.toggle("active", v.id === `view-${viewName}`);
    });
    pageTitle.textContent = VIEW_META[viewName].title;
    pageSubtitle.textContent = VIEW_META[viewName].subtitle;
    sidebar.classList.remove("open");
  }

  function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    liveClock.textContent = `${hh}:${mm}:${ss}`;
  }

  // Dashboard rendering
  function renderDashboard() {
    const pendingTasks = state.tasks.filter((t) => t.status !== "done");
    const doneTasks = state.tasks.filter((t) => t.status === "done");
    const total = state.tasks.length;
    const rate = total > 0 ? Math.round((doneTasks.length / total) * 100) : 0;

    const totalWords = state.notes.reduce(
      (sum, n) => sum + (n.content || "").replace(/\s+/g, "").length,
      0
    );

    statPending.textContent = String(pendingTasks.length);
    statDone.textContent = String(doneTasks.length);
    statCompletionRate.textContent = `完成率 ${rate}%`;
    statNotes.textContent = String(state.notes.length);
    statWords.textContent = `共 ${totalWords} 字`;
    statSessions.textContent = String(state.focusSessions);
    statFocusMinutes.textContent = `累计 ${state.focusMinutes} 分钟`;
    todoCountBadge.textContent = String(pendingTasks.length);

    dashboardTaskList.innerHTML = "";
    const topTasks = pendingTasks
      .slice()
      .sort((a, b) => {
        const order = { high: 0, medium: 1, low: 2 };
        return (order[a.priority] ?? 1) - (order[b.priority] ?? 1);
      })
      .slice(0, 5);

    if (topTasks.length === 0) {
      const empty = document.createElement("li");
      empty.className = "muted-text";
      empty.textContent = "暂无待处理任务，点击右上角「+ 新建任务」开始规划。";
      dashboardTaskList.appendChild(empty);
      return;
    }

    const prioLabel = { high: "高", medium: "中", low: "低" };
    topTasks.forEach((task) => {
      const li = document.createElement("li");
      li.className = "priority-item";
      li.innerHTML = `
        <div class="priority-item-left">
          <span class="priority-badge prio-${escapeHtml(task.priority)}">${prioLabel[task.priority] || "中"}</span>
          <span class="priority-item-title">${escapeHtml(task.title)}</span>
        </div>
        <button class="mini-action" type="button" data-quick-done="${escapeHtml(task.id)}">完成</button>
      `;
      li.querySelector("[data-quick-done]").addEventListener("click", () => {
        moveTask(task.id, "done");
        showToast("已完成任务");
      });
      dashboardTaskList.appendChild(li);
    });
  }

  // Kanban rendering & actions
  function renderKanban() {
    const cols = {
      todo: document.getElementById("col-todo"),
      doing: document.getElementById("col-doing"),
      done: document.getElementById("col-done"),
    };
    Object.values(cols).forEach((el) => (el.innerHTML = ""));

    const q = searchQuery.trim().toLowerCase();
    const filtered = state.tasks.filter((t) => {
      const matchesPriority = priorityFilter === "all" || t.priority === priorityFilter;
      const matchesQuery =
        !q ||
        t.title.toLowerCase().includes(q) ||
        (t.tag || "").toLowerCase().includes(q) ||
        (t.desc || "").toLowerCase().includes(q);
      return matchesPriority && matchesQuery;
    });

    const counts = { todo: 0, doing: 0, done: 0 };
    const prioText = { high: "高优先级", medium: "中优先级", low: "低优先级" };

    filtered.forEach((task) => {
      const status = cols[task.status] ? task.status : "todo";
      counts[status] += 1;

      const card = document.createElement("article");
      card.className = "task-card";
      card.draggable = true;
      card.dataset.id = task.id;

      card.innerHTML = `
        <div class="task-card-top">
          <span class="priority-badge prio-${escapeHtml(task.priority)}">${prioText[task.priority] || "中优先级"}</span>
          ${task.tag ? `<span class="task-tag">${escapeHtml(task.tag)}</span>` : ""}
        </div>
        <h4 class="task-title">${escapeHtml(task.title)}</h4>
        ${task.desc ? `<p class="task-desc">${escapeHtml(task.desc)}</p>` : ""}
        <div class="task-actions">
          <div class="task-move-group">
            ${status !== "todo" ? `<button class="mini-action" data-move="todo" type="button">待处理</button>` : ""}
            ${status !== "doing" ? `<button class="mini-action" data-move="doing" type="button">进行中</button>` : ""}
            ${status !== "done" ? `<button class="mini-action" data-move="done" type="button">完成</button>` : ""}
          </div>
          <div class="task-move-group">
            <button class="mini-action" data-edit type="button">编辑</button>
            <button class="mini-action del" data-del type="button">删除</button>
          </div>
        </div>
      `;

      card.addEventListener("dragstart", (e) => {
        card.classList.add("dragging");
        e.dataTransfer.setData("text/plain", task.id);
      });
      card.addEventListener("dragend", () => {
        card.classList.remove("dragging");
      });

      card.querySelectorAll("[data-move]").forEach((btn) => {
        btn.addEventListener("click", () => moveTask(task.id, btn.dataset.move));
      });
      card.querySelector("[data-edit]").addEventListener("click", () => openTaskModal(task));
      card.querySelector("[data-del]").addEventListener("click", () => deleteTask(task.id));

      cols[status].appendChild(card);
    });

    document.getElementById("count-todo").textContent = String(counts.todo);
    document.getElementById("count-doing").textContent = String(counts.doing);
    document.getElementById("count-done").textContent = String(counts.done);
  }

  function moveTask(id, status) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    task.status = status;
    saveState();
    renderAll();
  }

  function deleteTask(id) {
    state.tasks = state.tasks.filter((t) => t.id !== id);
    saveState();
    renderAll();
    showToast("任务已删除");
  }

  function openTaskModal(task = null) {
    editingTaskId = task ? task.id : null;
    taskModalTitle.textContent = task ? "编辑任务" : "新建任务";
    taskTitleInput.value = task ? task.title : "";
    taskPriorityInput.value = task ? task.priority : "medium";
    taskStatusInput.value = task ? task.status : "todo";
    taskTagInput.value = task ? task.tag || "" : "";
    taskDescInput.value = task ? task.desc || "" : "";
    taskModal.showModal();
    taskTitleInput.focus();
  }

  // Safe lightweight Markdown renderer
  function renderMarkdown(mdText) {
    const escaped = escapeHtml(mdText || "");
    const lines = escaped.split(/\r?\n/);
    let html = "";
    let inCodeBlock = false;
    let inList = false;

    const formatInline = (text) =>
      text
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>");

    for (const line of lines) {
      if (line.startsWith("```")) {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        if (!inCodeBlock) {
          html += "<pre><code>";
          inCodeBlock = true;
        } else {
          html += "</code></pre>";
          inCodeBlock = false;
        }
        continue;
      }

      if (inCodeBlock) {
        html += line + "\n";
        continue;
      }

      if (/^[-*]\s+/.test(line)) {
        if (!inList) {
          html += "<ul>";
          inList = true;
        }
        html += `<li>${formatInline(line.replace(/^[-*]\s+/, ""))}</li>`;
        continue;
      } else if (inList) {
        html += "</ul>";
        inList = false;
      }

      if (line.startsWith("### ")) {
        html += `<h3>${formatInline(line.slice(4))}</h3>`;
      } else if (line.startsWith("## ")) {
        html += `<h2>${formatInline(line.slice(3))}</h2>`;
      } else if (line.startsWith("# ")) {
        html += `<h1>${formatInline(line.slice(2))}</h1>`;
      } else if (line.startsWith("&gt; ")) {
        html += `<blockquote>${formatInline(line.slice(5))}</blockquote>`;
      } else if (line.trim() === "") {
        html += "<br/>";
      } else {
        html += `<p>${formatInline(line)}</p>`;
      }
    }

    if (inList) html += "</ul>";
    if (inCodeBlock) html += "</code></pre>";
    return html;
  }

  // Notes rendering & editing
  function getActiveNote() {
    let note = state.notes.find((n) => n.id === state.activeNoteId);
    if (!note && state.notes.length > 0) {
      note = state.notes[0];
      state.activeNoteId = note.id;
    }
    return note || null;
  }

  function renderNotesList() {
    notesList.innerHTML = "";
    state.notes.forEach((note) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `note-list-item ${note.id === state.activeNoteId ? "active" : ""}`;
      const d = new Date(note.updatedAt || Date.now());
      const dateStr = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(
        d.getMinutes()
      ).padStart(2, "0")}`;
      btn.innerHTML = `
        <span class="note-list-title">${escapeHtml(note.title || "无标题笔记")}</span>
        <span class="note-list-date">${dateStr}</span>
      `;
      btn.addEventListener("click", () => {
        state.activeNoteId = note.id;
        saveState();
        renderNotes();
      });
      notesList.appendChild(btn);
    });
  }

  function renderNotes() {
    renderNotesList();

    const active = getActiveNote();
    if (active) {
      noteTitleInput.value = active.title;
      noteContentInput.value = active.content;
      notePreview.innerHTML = renderMarkdown(active.content);
      const count = active.content.replace(/\s+/g, "").length;
      noteWordCount.textContent = `${count} 字`;
    } else {
      noteTitleInput.value = "";
      noteContentInput.value = "";
      notePreview.innerHTML = "";
      noteWordCount.textContent = "0 字";
    }
  }

  function createNewNote(title = "未命名灵感笔记", content = "# 新笔记\n\n在这里记录你的思考…") {
    const newNote = {
      id: `n-${Date.now()}`,
      title,
      content,
      updatedAt: Date.now(),
    };
    state.notes.unshift(newNote);
    state.activeNoteId = newNote.id;
    saveState();
    renderAll();
    return newNote;
  }

  // Focus Timer
  function updateTimerUI() {
    const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
    const secs = String(remainingSeconds % 60).padStart(2, "0");
    const text = `${mins}:${secs}`;
    timerDisplay.textContent = text;
    miniTimerText.textContent = text;

    const total = MODE_DURATIONS[timerMode];
    const progress = 1 - remainingSeconds / total;
    timerProgressCircle.style.strokeDasharray = String(RING_CIRCUMFERENCE);
    timerProgressCircle.style.strokeDashoffset = String(RING_CIRCUMFERENCE * progress);

    timerToggleBtn.textContent = timerRunning ? "暂停计时" : "开始专注";
    miniTimerBar.hidden = !timerRunning;
    if (timerRunning) {
      document.title = `${text} · Gemini Workspace`;
    } else {
      document.title = "Gemini Workspace · 双子星灵感工作台";
    }
  }

  function setTimerMode(mode) {
    stopTimer();
    timerMode = mode;
    remainingSeconds = MODE_DURATIONS[mode];
    timerStateLabel.textContent =
      mode === "focus" ? "准备专注" : mode === "short" ? "短休息时间" : "长休息时间";
    timerModeTabs.querySelectorAll(".mode-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });
    updateTimerUI();
  }

  function startTimer() {
    if (timerRunning) return;
    timerRunning = true;
    timerStateLabel.textContent = timerMode === "focus" ? "深度专注中..." : "放松休息中...";
    updateTimerUI();
    timerInterval = setInterval(() => {
      remainingSeconds -= 1;
      if (remainingSeconds <= 0) {
        stopTimer();
        remainingSeconds = 0;
        if (timerMode === "focus") {
          state.focusSessions += 1;
          state.focusMinutes += 25;
          saveState();
          renderDashboard();
          showToast("恭喜完成一轮 25 分钟专注！");
        } else {
          showToast("休息结束，准备开始下一轮专注");
        }
        playBellChime();
        remainingSeconds = MODE_DURATIONS[timerMode];
        timerStateLabel.textContent = "已完成一轮";
      }
      updateTimerUI();
    }, 1000);
  }

  function stopTimer() {
    timerRunning = false;
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    updateTimerUI();
  }

  // Web Audio Synth (zero external files)
  function ensureAudioCtx() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioContextClass();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = Number(soundVolume.value) / 100 * 0.45;
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playBellChime() {
    try {
      ensureAudioCtx();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(528, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(792, audioCtx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.2);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 1.25);
    } catch {
      // Ignore if audio blocked by browser policy
    }
  }

  function stopAmbientSound() {
    if (activeSoundStopper) {
      activeSoundStopper();
      activeSoundStopper = null;
    }
    activeSound = null;
    soundCards.querySelectorAll(".sound-card").forEach((c) => c.classList.remove("active"));
  }

  function createNoiseBuffer(ctx) {
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.5;
    }
    return buffer;
  }

  function toggleAmbientSound(type) {
    if (activeSound === type) {
      stopAmbientSound();
      return;
    }
    stopAmbientSound();
    ensureAudioCtx();

    if (type === "rain" || type === "ocean") {
      const source = audioCtx.createBufferSource();
      source.buffer = createNoiseBuffer(audioCtx);
      source.loop = true;

      const filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = type === "rain" ? 1100 : 380;

      let lfo = null;
      let lfoGain = null;
      if (type === "ocean") {
        lfo = audioCtx.createOscillator();
        lfo.frequency.value = 0.12;
        lfoGain = audioCtx.createGain();
        lfoGain.gain.value = 220;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
      }

      source.connect(filter);
      filter.connect(masterGain);
      source.start();

      activeSoundStopper = () => {
        try { source.stop(); } catch {}
        if (lfo) { try { lfo.stop(); } catch {} }
        source.disconnect();
        filter.disconnect();
      };
    } else if (type === "drone") {
      const freqs = [110, 164.81, 220];
      const oscs = freqs.map((f) => {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = f;
        g.gain.value = 0.18;
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        return { osc, g };
      });
      activeSoundStopper = () => {
        oscs.forEach(({ osc, g }) => {
          try { osc.stop(); } catch {}
          osc.disconnect();
          g.disconnect();
        });
      };
    }

    activeSound = type;
    soundCards.querySelectorAll(".sound-card").forEach((c) => {
      c.classList.toggle("active", c.dataset.sound === type);
    });
  }

  // Command Palette
  const COMMANDS = [
    { label: "切换到：概览总览", hint: "视图", action: () => switchView("dashboard") },
    { label: "切换到：任务看板", hint: "视图", action: () => switchView("board") },
    { label: "切换到：灵感笔记", hint: "视图", action: () => switchView("notes") },
    { label: "切换到：专注计时", hint: "视图", action: () => switchView("focus") },
    { label: "新建任务", hint: "操作", action: () => openTaskModal() },
    {
      label: "新建 Markdown 笔记",
      hint: "操作",
      action: () => {
        createNewNote();
        switchView("notes");
      },
    },
    {
      label: "开始 / 暂停番茄钟",
      hint: "计时",
      action: () => {
        switchView("focus");
        timerRunning ? stopTimer() : startTimer();
      },
    },
    {
      label: "切换深浅主题",
      hint: "外观",
      action: () => applyTheme(state.theme === "dark" ? "light" : "dark"),
    },
  ];

  function renderCmdResults(query = "") {
    const q = query.trim().toLowerCase();
    const list = COMMANDS.filter((c) => c.label.toLowerCase().includes(q));
    cmdResults.innerHTML = "";
    list.forEach((cmd, idx) => {
      const li = document.createElement("li");
      li.className = `cmd-item ${idx === 0 ? "selected" : ""}`;
      li.innerHTML = `<span>${escapeHtml(cmd.label)}</span><span class="muted-text">${escapeHtml(cmd.hint)}</span>`;
      li.addEventListener("click", () => {
        cmdModal.close();
        cmd.action();
      });
      cmdResults.appendChild(li);
    });
  }

  function renderAll() {
    renderDashboard();
    renderKanban();
    renderNotes();
  }

  // Event bindings
  navItems.forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  document.querySelectorAll("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.goto));
  });

  document.querySelector("[data-jump-focus]").addEventListener("click", () => switchView("focus"));
  mobileMenuBtn.addEventListener("click", () => sidebar.classList.toggle("open"));

  themeToggle.addEventListener("click", () => {
    applyTheme(state.theme === "dark" ? "light" : "dark");
    showToast(`已切换为${state.theme === "dark" ? "深色" : "浅色"}主题`);
  });

  // Scratchpad
  quickScratchpad.value = state.scratchpad || "";
  quickScratchpad.addEventListener("input", () => {
    state.scratchpad = quickScratchpad.value;
    saveState();
    scratchStatus.textContent = "已实时保存";
  });

  convertScratchToNote.addEventListener("click", () => {
    const text = quickScratchpad.value.trim();
    if (!text) {
      showToast("速记栏暂无内容");
      return;
    }
    const firstLine = text.split(/\r?\n/)[0].slice(0, 30) || "快速灵感";
    createNewNote(firstLine, text);
    switchView("notes");
    showToast("已转为正式笔记");
  });

  // Task Modal & Form
  document.getElementById("quickAddTaskTop").addEventListener("click", () => openTaskModal());
  document.getElementById("closeTaskModal").addEventListener("click", () => taskModal.close());
  document.getElementById("cancelTaskModal").addEventListener("click", () => taskModal.close());

  taskForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = taskTitleInput.value.trim();
    if (!title) return;

    const payload = {
      title,
      priority: taskPriorityInput.value,
      status: taskStatusInput.value,
      tag: taskTagInput.value.trim(),
      desc: taskDescInput.value.trim(),
    };

    if (editingTaskId) {
      const target = state.tasks.find((t) => t.id === editingTaskId);
      if (target) Object.assign(target, payload);
      showToast("任务已更新");
    } else {
      state.tasks.unshift({
        id: `t-${Date.now()}`,
        createdAt: Date.now(),
        ...payload,
      });
      showToast("已创建新任务");
    }

    saveState();
    renderAll();
    taskModal.close();
  });

  // Kanban filters & drag-drop
  taskSearchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderKanban();
  });

  priorityFilterEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".pill");
    if (!btn) return;
    priorityFilter = btn.dataset.filter;
    priorityFilterEl.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    renderKanban();
  });

  kanbanCols.forEach((col) => {
    col.addEventListener("dragover", (e) => {
      e.preventDefault();
      col.classList.add("drag-over");
    });
    col.addEventListener("dragleave", () => col.classList.remove("drag-over"));
    col.addEventListener("drop", (e) => {
      e.preventDefault();
      col.classList.remove("drag-over");
      const id = e.dataTransfer.getData("text/plain");
      if (id) {
        moveTask(id, col.dataset.status);
      }
    });
  });

  // Notes events
  createNoteBtn.addEventListener("click", () => {
    createNewNote();
    noteTitleInput.focus();
  });

  noteTitleInput.addEventListener("input", () => {
    const active = getActiveNote();
    if (!active) return;
    active.title = noteTitleInput.value;
    active.updatedAt = Date.now();
    saveState();
    renderNotesList();
  });

  noteContentInput.addEventListener("input", () => {
    const active = getActiveNote();
    if (!active) return;
    active.content = noteContentInput.value;
    active.updatedAt = Date.now();
    saveState();
    notePreview.innerHTML = renderMarkdown(active.content);
    noteWordCount.textContent = `${active.content.replace(/\s+/g, "").length} 字`;
    renderDashboard();
  });

  downloadNoteBtn.addEventListener("click", () => {
    const active = getActiveNote();
    if (!active) return;
    const blob = new Blob([active.content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(active.title || "note").replace(/[\\/:*?"<>|]/g, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("已导出 Markdown 文件");
  });

  deleteNoteBtn.addEventListener("click", () => {
    if (state.notes.length <= 1) {
      showToast("至少保留一篇笔记");
      return;
    }
    state.notes = state.notes.filter((n) => n.id !== state.activeNoteId);
    state.activeNoteId = state.notes[0].id;
    saveState();
    renderAll();
    showToast("笔记已删除");
  });

  // Timer events
  timerModeTabs.addEventListener("click", (e) => {
    const tab = e.target.closest(".mode-tab");
    if (tab) setTimerMode(tab.dataset.mode);
  });

  timerToggleBtn.addEventListener("click", () => {
    timerRunning ? stopTimer() : startTimer();
  });

  timerResetBtn.addEventListener("click", () => {
    stopTimer();
    remainingSeconds = MODE_DURATIONS[timerMode];
    timerStateLabel.textContent = "已重置";
    updateTimerUI();
  });

  soundCards.addEventListener("click", (e) => {
    const card = e.target.closest(".sound-card");
    if (card) toggleAmbientSound(card.dataset.sound);
  });

  soundVolume.addEventListener("input", () => {
    soundVolumeVal.textContent = `${soundVolume.value}%`;
    if (masterGain) {
      masterGain.gain.value = (Number(soundVolume.value) / 100) * 0.45;
    }
  });

  // Export / Import JSON backup
  document.getElementById("exportDataBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gemini-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("工作区数据已导出");
  });

  document.getElementById("importDataInput").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result));
        if (!Array.isArray(imported.tasks) || !Array.isArray(imported.notes)) {
          throw new Error("Invalid backup format");
        }
        state = { ...structuredClone(DEFAULT_STATE), ...imported };
        saveState();
        applyTheme(state.theme);
        quickScratchpad.value = state.scratchpad || "";
        renderAll();
        showToast("已成功导入备份数据");
      } catch {
        showToast("导入失败：JSON 格式无效");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  // Command Palette events
  document.getElementById("openCmdPalette").addEventListener("click", () => {
    cmdSearchInput.value = "";
    renderCmdResults("");
    cmdModal.showModal();
    cmdSearchInput.focus();
  });

  cmdSearchInput.addEventListener("input", () => {
    renderCmdResults(cmdSearchInput.value);
  });

  cmdSearchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const first = cmdResults.querySelector(".cmd-item");
      if (first) first.click();
    }
  });

  cmdModal.addEventListener("click", (e) => {
    if (e.target === cmdModal) cmdModal.close();
  });

  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (cmdModal.open) {
        cmdModal.close();
      } else {
        cmdSearchInput.value = "";
        renderCmdResults("");
        cmdModal.showModal();
        cmdSearchInput.focus();
      }
    }
  });

  // Init
  applyTheme(state.theme);
  updateClock();
  setInterval(updateClock, 1000);
  updateTimerUI();
  renderAll();
})();
