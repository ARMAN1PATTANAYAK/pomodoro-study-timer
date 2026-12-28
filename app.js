(function () {
  "use strict";

  const STORAGE_KEYS = {
    settings: "focusring_settings_v1",
    tasks: "focusring_tasks_v1",
    stats: "focusring_stats_v1",
    theme: "focusring_theme_v1",
  };

  const RING_RADIUS = 104;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

  const MODE_META = {
    focus: { label: "Focus time", color: "#e11d48" },
    short: { label: "Short break", color: "#0d9488" },
    long: { label: "Long break", color: "#2563eb" },
  };

  let durations = loadObject(STORAGE_KEYS.settings, { focus: 25, short: 5, long: 15 });
  let tasks = loadArray(STORAGE_KEYS.tasks);
  let stats = loadObject(STORAGE_KEYS.stats, { date: todayISO(), sessions: 0, minutes: 0 });
  if (stats.date !== todayISO()) {
    stats = { date: todayISO(), sessions: 0, minutes: 0 };
    saveObject(STORAGE_KEYS.stats, stats);
  }

  let mode = "focus";
  let totalSeconds = durations.focus * 60;
  let remainingSeconds = totalSeconds;
  let timerId = null;
  let focusCycleCount = 0;
  let soundEnabled = true;
  let selectedTaskId = null;

  const timeDisplay = document.getElementById("timeDisplay");
  const modeLabel = document.getElementById("modeLabel");
  const progressCircle = document.getElementById("progressCircle");
  const activeTaskName = document.getElementById("activeTaskName");
  const startPauseBtn = document.getElementById("startPauseBtn");
  const resetBtn = document.getElementById("resetBtn");
  const skipBtn = document.getElementById("skipBtn");
  const sessionsTodayEl = document.getElementById("sessionsToday");
  const minutesTodayEl = document.getElementById("minutesToday");
  const cycleCounterEl = document.getElementById("cycleCounter");
  const modeTabs = Array.from(document.querySelectorAll(".mode-tab"));

  const settingsForm = document.getElementById("settingsForm");
  const focusMinutesInput = document.getElementById("focusMinutes");
  const shortMinutesInput = document.getElementById("shortMinutes");
  const longMinutesInput = document.getElementById("longMinutes");

  const taskForm = document.getElementById("taskForm");
  const taskInput = document.getElementById("taskInput");
  const taskList = document.getElementById("taskList");
  const taskEmpty = document.getElementById("taskEmpty");
  const clearCompletedBtn = document.getElementById("clearCompletedBtn");

  const soundToggle = document.getElementById("soundToggle");
  const themeToggle = document.getElementById("themeToggle");

  function todayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function loadObject(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return { ...fallback };
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? { ...fallback, ...parsed } : { ...fallback };
    } catch {
      return { ...fallback };
    }
  }

  function loadArray(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveObject(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function formatTime(secs) {
    const clamped = Math.max(0, secs);
    const mm = String(Math.floor(clamped / 60)).padStart(2, "0");
    const ss = String(clamped % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  }

  function playChime() {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const start = ctx.currentTime + idx * 0.16;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.16, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.42);
      });
    } catch {
      // Audio playback may be blocked in some browsers; ignore gracefully.
    }
  }

  function setMode(nextMode, autoReset = true) {
    mode = nextMode;
    modeTabs.forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.mode === nextMode);
    });
    if (autoReset) {
      pauseTimer();
      totalSeconds = durations[mode] * 60;
      remainingSeconds = totalSeconds;
    }
    const accent = MODE_META[mode].color;
    document.documentElement.style.setProperty("--accent", accent);
    progressCircle.style.stroke = accent;
    renderTimer();
  }

  function renderTimer() {
    const formatted = formatTime(remainingSeconds);
    timeDisplay.textContent = formatted;
    modeLabel.textContent = timerId
      ? MODE_META[mode].label
      : remainingSeconds === totalSeconds
        ? `Ready for ${MODE_META[mode].label.toLowerCase()}`
        : "Paused";

    const progress = totalSeconds > 0 ? (totalSeconds - remainingSeconds) / totalSeconds : 0;
    progressCircle.style.strokeDasharray = `${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`;
    progressCircle.style.strokeDashoffset = String(progress * RING_CIRCUMFERENCE);

    startPauseBtn.textContent = timerId ? "Pause" : remainingSeconds < totalSeconds ? "Resume" : "Start";
    sessionsTodayEl.textContent = String(stats.sessions);
    minutesTodayEl.textContent = `${stats.minutes}m`;
    cycleCounterEl.textContent = `${(focusCycleCount % 4) + 1} / 4`;

    document.title = timerId
      ? `${formatted} — ${MODE_META[mode].label} | FocusRing`
      : "FocusRing — Pomodoro Study Timer";
  }

  function completeSession() {
    pauseTimer();
    playChime();

    if (mode === "focus") {
      stats.date = todayISO();
      stats.sessions += 1;
      stats.minutes += durations.focus;
      saveObject(STORAGE_KEYS.stats, stats);
      focusCycleCount += 1;

      if (focusCycleCount % 4 === 0) {
        setMode("long");
      } else {
        setMode("short");
      }
    } else {
      setMode("focus");
    }
  }

  function startTimer() {
    if (timerId) return;
    timerId = window.setInterval(() => {
      remainingSeconds -= 1;
      if (remainingSeconds <= 0) {
        remainingSeconds = 0;
        renderTimer();
        completeSession();
        return;
      }
      renderTimer();
    }, 1000);
    renderTimer();
  }

  function pauseTimer() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
    renderTimer();
  }

  function resetTimer() {
    pauseTimer();
    totalSeconds = durations[mode] * 60;
    remainingSeconds = totalSeconds;
    renderTimer();
  }

  function renderTasks() {
    taskList.textContent = "";
    const activeTask = tasks.find((t) => t.id === selectedTaskId);
    activeTaskName.textContent = activeTask ? activeTask.title : "No task selected";

    if (tasks.length === 0) {
      taskEmpty.classList.remove("hidden");
      return;
    }
    taskEmpty.classList.add("hidden");

    for (const task of tasks) {
      const li = document.createElement("li");
      li.className = "task-item";
      if (task.done) li.classList.add("done");
      if (task.id === selectedTaskId) li.classList.add("selected");

      const left = document.createElement("div");
      left.className = "task-left";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(task.done);
      checkbox.setAttribute("aria-label", `Mark ${task.title} complete`);
      checkbox.addEventListener("change", () => {
        task.done = checkbox.checked;
        saveObject(STORAGE_KEYS.tasks, tasks);
        renderTasks();
      });

      const span = document.createElement("span");
      span.className = "task-title";
      span.textContent = task.title;
      span.title = "Click to set as active task";
      span.addEventListener("click", () => {
        selectedTaskId = selectedTaskId === task.id ? null : task.id;
        renderTasks();
      });

      left.append(checkbox, span);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "task-delete";
      delBtn.textContent = "Remove";
      delBtn.addEventListener("click", () => {
        tasks = tasks.filter((t) => t.id !== task.id);
        if (selectedTaskId === task.id) selectedTaskId = null;
        saveObject(STORAGE_KEYS.tasks, tasks);
        renderTasks();
      });

      li.append(left, delBtn);
      taskList.appendChild(li);
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    themeToggle.textContent = theme === "dark" ? "Light mode" : "Dark mode";
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  }

  startPauseBtn.addEventListener("click", () => {
    if (timerId) pauseTimer();
    else startTimer();
  });

  resetBtn.addEventListener("click", resetTimer);
  skipBtn.addEventListener("click", completeSession);

  modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode));
  });

  settingsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const focusVal = Math.min(90, Math.max(1, Number(focusMinutesInput.value) || 25));
    const shortVal = Math.min(30, Math.max(1, Number(shortMinutesInput.value) || 5));
    const longVal = Math.min(60, Math.max(1, Number(longMinutesInput.value) || 15));
    durations = { focus: focusVal, short: shortVal, long: longVal };
    focusMinutesInput.value = focusVal;
    shortMinutesInput.value = shortVal;
    longMinutesInput.value = longVal;
    saveObject(STORAGE_KEYS.settings, durations);
    resetTimer();
  });

  taskForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const title = taskInput.value.trim();
    if (!title) return;
    const task = {
      id: "t-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
      title,
      done: false,
    };
    tasks.push(task);
    if (!selectedTaskId) selectedTaskId = task.id;
    taskInput.value = "";
    saveObject(STORAGE_KEYS.tasks, tasks);
    renderTasks();
  });

  clearCompletedBtn.addEventListener("click", () => {
    tasks = tasks.filter((t) => !t.done);
    if (!tasks.some((t) => t.id === selectedTaskId)) selectedTaskId = null;
    saveObject(STORAGE_KEYS.tasks, tasks);
    renderTasks();
  });

  soundToggle.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundToggle.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
  });

  themeToggle.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    applyTheme(current === "dark" ? "light" : "dark");
  });

  document.addEventListener("keydown", (event) => {
    const tag = event.target && event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (event.code === "Space") {
      event.preventDefault();
      if (timerId) pauseTimer();
      else startTimer();
    } else if (event.key.toLowerCase() === "r") {
      resetTimer();
    }
  });

  // Init
  focusMinutesInput.value = durations.focus;
  shortMinutesInput.value = durations.short;
  longMinutesInput.value = durations.long;
  applyTheme(localStorage.getItem(STORAGE_KEYS.theme) || "light");
  progressCircle.style.strokeDasharray = `${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`;
  setMode("focus");
  renderTasks();
})();
