/* Pomodoro and stopwatch. The state stores timestamps, not ticks,
   so the timer carries on through a refresh or a closed tab. */
P.timer = (function () {
  const { fmtClock, fmtMin, esc } = P.util;
  const st = P.store;
  let audio = null;

  function T() {
    const s = st.s();
    if (!s.timer) s.timer = { mode: 'pomodoro', taskId: null, phase: 'focus', running: false, phaseStart: null, banked: 0, cycle: 0, sessionStart: null };
    return s.timer;
  }
  const settings = () => st.s().settings;
  function phaseLen() {
    const t = T(), s = settings();
    if (t.mode !== 'pomodoro') return null;
    return (t.phase === 'focus' ? s.focus : t.phase === 'short' ? s.short : s.long) * 60000;
  }
  const elapsed = () => { const t = T(); return t.banked + (t.running ? Date.now() - t.phaseStart : 0); };
  const remaining = () => phaseLen() - elapsed();
  /** True once a session has begun, until it is stopped. */
  const active = () => { const t = T(); return t.running || t.banked > 0 || t.phase !== 'focus'; };

  /* ---------- sound and notifications ---------- */
  function ensureAudio() {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch (e) { audio = null; }
  }
  function chime(kind) {
    if (!settings().sound || !audio) return;
    const notes = kind === 'focus-end' ? [659.25, 783.99, 1046.5] : [783.99, 523.25];
    notes.forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      const t0 = audio.currentTime + i * 0.2;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
      o.connect(g).connect(audio.destination);
      o.start(t0); o.stop(t0 + 1.2);
    });
  }
  function notify(title, body) {
    if (!settings().notify || !('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
    try { new Notification(title, { body, silent: false }); } catch (e) { /* some browsers need a service worker */ }
  }

  /* ---------- logging ---------- */
  function log(taskId, start, end, ms, mode, note) {
    const minutes = Math.round(ms / 60000);
    if (minutes < 1) return null;
    return st.addSession({ taskId, start: start || end - ms, end, minutes, mode, note: note || '' });
  }

  /* ---------- controls ---------- */
  function start() {
    ensureAudio();
    const t = T();
    if (t.running) return;
    t.running = true;
    t.phaseStart = Date.now();
    if (t.phase === 'focus' && !t.sessionStart) t.sessionStart = Date.now();
    st.commit();
  }
  function pause() {
    const t = T();
    if (!t.running) return;
    t.banked = elapsed();
    t.running = false;
    t.phaseStart = null;
    st.commit();
  }
  function toggle() { T().running ? pause() : start(); }

  function resetState() {
    const t = T();
    Object.assign(t, { phase: 'focus', running: false, phaseStart: null, banked: 0, cycle: 0, sessionStart: null });
  }

  /** Stop: logs focus time so far (asks for a note), then resets. */
  async function stop() {
    const t = T();
    const ms = t.phase === 'focus' ? elapsed() : 0;
    const info = { taskId: t.taskId, start: t.sessionStart, mode: t.mode };
    resetState();
    st.commit();
    if (ms < 60000) { if (ms > 0) P.ui.toast('Under a minute, so nothing was logged'); return; }
    const minutes = Math.round(ms / 60000);
    const note = await P.modals.sessionNote(minutes, st.taskLabel(st.task(info.taskId)));
    if (note === null) { P.ui.toast('Session discarded'); return; }
    log(info.taskId, info.start, Date.now(), ms, info.mode, note);
  }

  /** Pomodoro only: end the current phase now. */
  function skip() {
    const t = T();
    if (t.mode !== 'pomodoro' || !active()) return;
    ensureAudio();
    if (t.phase === 'focus') {
      const ms = elapsed();
      log(t.taskId, t.sessionStart, Date.now(), ms, 'pomodoro', '');
      if (ms < 60000) P.ui.toast('Under a minute, so nothing was logged');
      t.cycle++;
      t.phase = t.cycle % settings().longEvery === 0 ? 'long' : 'short';
      Object.assign(t, { banked: 0, running: true, phaseStart: Date.now(), sessionStart: null });
    } else {
      Object.assign(t, { phase: 'focus', banked: 0, running: false, phaseStart: null });
    }
    st.commit();
  }

  /** Move to the next phase when one runs out (several, if the tab was closed a while). */
  function advance() {
    const t = T(), L = phaseLen();
    const endAt = t.phaseStart + (L - t.banked);
    if (t.phase === 'focus') {
      log(t.taskId, t.sessionStart, endAt, L, 'pomodoro', '');
      t.cycle++;
      t.phase = t.cycle % settings().longEvery === 0 ? 'long' : 'short';
      Object.assign(t, { banked: 0, phaseStart: endAt, sessionStart: null });
      chime('focus-end');
      notify('Focus done: ' + fmtMin(L / 60000) + ' logged', 'Time for a break.');
      P.ui.toast('Focus block done and logged. Break time!', 4000);
    } else {
      Object.assign(t, { phase: 'focus', banked: 0, running: false, phaseStart: null });
      chime('break-end');
      notify('Break over', 'Ready for the next focus block?');
      P.ui.toast('Break over. Press Start when you are ready.', 4000);
    }
  }

  function setMode(mode) {
    if (active()) { P.ui.toast('Stop the current session before switching mode'); return; }
    T().mode = mode;
    st.commit();
  }
  function setTask(id) {
    const t = T();
    if (active() && t.taskId !== id) {
      // switching mid-session: bank what has been done so far on the old task
      if (t.phase === 'focus' && elapsed() >= 60000) {
        log(t.taskId, t.sessionStart, Date.now(), elapsed(), t.mode, '');
        P.ui.toast('Logged the time so far on the previous task');
        t.banked = 0; t.sessionStart = Date.now();
        if (t.running) t.phaseStart = Date.now();
      }
    }
    t.taskId = id || null;
    st.commit();
  }
  /** The play button on a task row. */
  function startTask(id) {
    if (T().taskId !== id) setTask(id);
    if (!T().running) {
      if (T().phase !== 'focus') { const t = T(); Object.assign(t, { phase: 'focus', banked: 0, phaseStart: null }); }
      start();
    }
    P.ui.toast('Timer started: ' + st.taskLabel(st.task(id)));
  }

  /* ---------- drawing ---------- */
  function currentColor() {
    const task = st.task(T().taskId);
    const p = task && st.project(task.projectId);
    return T().phase === 'focus' ? (p ? p.color : 'var(--accent)') : 'var(--break)';
  }
  function phaseText() {
    const t = T();
    if (t.mode === 'stopwatch') return t.running ? 'Stopwatch running' : t.banked ? 'Paused' : 'Stopwatch';
    const n = settings().longEvery;
    if (t.phase === 'focus') return `${t.running ? 'Focus' : t.banked ? 'Paused' : 'Ready'} · ${(t.cycle % n) + 1} of ${n}`;
    return t.phase === 'long' ? 'Long break' : 'Short break';
  }
  function clockText() {
    return T().mode === 'pomodoro' ? fmtClock(remaining()) : fmtClock(elapsed());
  }

  /** Rebuild the bar (task list, mode buttons). Called after every data change. */
  function renderBar() {
    const t = T();
    if (t.taskId && !st.task(t.taskId)) t.taskId = null;
    const sel = document.getElementById('tb-task');
    sel.innerHTML = P.ui.taskOptions(t.taskId, false);
    sel.value = t.taskId || '';
    document.querySelectorAll('#tb-mode button').forEach(b => {
      b.classList.toggle('on', b.dataset.mode === t.mode);
      b.disabled = active() && b.dataset.mode !== t.mode;
    });
    document.getElementById('tb-skip').hidden = t.mode !== 'pomodoro';
    document.getElementById('tb-stop').disabled = !active();
    if (!document.getElementById('focus').classList.contains('hidden')) renderFocus();
    update();
  }

  /** Every tick: numbers only. */
  function update() {
    const t = T();
    const clock = clockText();
    const el = document.getElementById('tb-time');
    el.textContent = clock;
    const bar = document.getElementById('timerbar');
    bar.style.setProperty('--tc', currentColor());
    bar.classList.toggle('running', t.running);
    bar.classList.toggle('on-break', t.phase !== 'focus');
    document.getElementById('tb-phase').textContent = phaseText();
    document.getElementById('tb-go').textContent = t.running ? 'Pause' : (t.banked ? 'Resume' : 'Start');
    document.getElementById('tb-stop').disabled = !active();
    document.title = active() ? `${clock} · ${t.phase === 'focus' ? st.taskLabel(st.task(t.taskId)) : 'Break'}` : 'Study Planner';
    updateFocus(clock);
  }

  /* ---------- focus mode ---------- */
  function openFocus() {
    const f = document.getElementById('focus');
    f.classList.remove('hidden');
    f.setAttribute('aria-hidden', 'false');
    renderFocus();
  }
  function closeFocus() {
    const f = document.getElementById('focus');
    f.classList.add('hidden');
    f.setAttribute('aria-hidden', 'true');
  }
  const focusOpen = () => !document.getElementById('focus').classList.contains('hidden');
  function renderFocus() {
    const t = T();
    const task = st.task(t.taskId);
    const p = task && st.project(task.projectId);
    const parent = task && task.parentId ? st.task(task.parentId) : null;
    const listOwner = parent || task;
    const kids = listOwner ? st.children(listOwner.id) : [];
    const f = document.getElementById('focus');
    f.innerHTML = `
      <button class="icon-btn focus-close" data-act="focus-close" title="Close (Esc)">${P.ui.icon('x')}</button>
      <div class="focus-inner">
        <div class="focus-project">${p ? P.ui.chip(p) : ''}</div>
        <h1 class="focus-task">${esc(task ? st.taskLabel(task) : 'General study')}</h1>
        <div class="focus-ring">
          <svg viewBox="0 0 300 300"><circle class="track" cx="150" cy="150" r="136"/><circle class="prog" id="focus-prog" cx="150" cy="150" r="136"/></svg>
          <div class="focus-clock"><span id="focus-time"></span><small id="focus-phase"></small></div>
        </div>
        <div class="focus-btns">
          <button class="btn primary big" data-act="timer-toggle" id="focus-go"></button>
          <button class="btn big" data-act="timer-stop">Stop</button>
          ${t.mode === 'pomodoro' ? '<button class="btn ghost big" data-act="timer-skip">Skip</button>' : ''}
        </div>
        ${kids.length ? `<div class="focus-subs"><div class="side-label">${esc(listOwner.title)}</div>${kids.map(k => P.ui.taskRow(k, {})).join('')}</div>` : ''}
        ${task && task.notes ? `<div class="focus-notes">${esc(task.notes)}</div>` : ''}
      </div>`;
    updateFocus(clockText());
  }
  function updateFocus(clock) {
    if (!focusOpen()) return;
    const t = T();
    const tEl = document.getElementById('focus-time');
    if (!tEl) return;
    tEl.textContent = clock;
    document.getElementById('focus-phase').textContent = phaseText();
    document.getElementById('focus-go').textContent = t.running ? 'Pause' : (t.banked ? 'Resume' : 'Start');
    const prog = document.getElementById('focus-prog');
    const C = 2 * Math.PI * 136;
    let frac;
    if (t.mode === 'pomodoro') frac = 1 - Math.max(0, remaining()) / phaseLen();
    else frac = (elapsed() % 3600000) / 3600000; // one lap per hour
    prog.style.strokeDasharray = C;
    prog.style.strokeDashoffset = C * (1 - frac);
    document.getElementById('focus').style.setProperty('--tc', currentColor());
  }

  function tick() {
    const t = T();
    if (t.mode === 'pomodoro' && t.running) {
      let guard = 0, changed = false;
      while (t.running && remaining() <= 0 && guard++ < 50) { advance(); changed = true; }
      if (changed) { st.commit(); return; }
    }
    update();
  }

  function init() {
    // browsers only allow sound after a click, so unlock audio on the first one
    document.addEventListener('pointerdown', ensureAudio, { once: true });
    setInterval(tick, 250);
    tick();
  }

  return { init, start, pause, toggle, stop, skip, setMode, setTask, startTask, renderBar, update,
           openFocus, closeFocus, focusOpen, active, state: T };
})();
