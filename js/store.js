/* All data lives here and is saved to localStorage on every change. */
P.store = (function () {
  const { uid, today, dayBounds } = P.util;
  const KEY = 'studyPlanner';
  const CALENDAR = 'https://claude.ai/artifact/S5qf3ULY89NwTanLyWEmBb';

  /* Module colours: a colour-blind-checked categorical set for dark
     backgrounds, handed out in this fixed order. */
  const PALETTE = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

  const listeners = [];
  let s;

  function blank() {
    return {
      version: 1,
      created: Date.now(),
      projects: [],
      tasks: [],
      sessions: [],
      settings: { focus: 25, short: 5, long: 15, longEvery: 4, notify: false, sound: true, space: 'all', calendarUrl: CALENDAR },
      lastExport: null,
      backupSnooze: 0,
      timer: null
    };
  }
  function normalise(d) {
    const out = Object.assign(blank(), d || {});
    out.settings = Object.assign(blank().settings, (d && d.settings) || {});
    ['projects', 'tasks', 'sessions'].forEach(k => { if (!Array.isArray(out[k])) out[k] = []; });
    out.projects.forEach(p => {
      if (!Array.isArray(p.resources)) p.resources = [];
      if (!Array.isArray(p.stages)) p.stages = [];
    });
    out.version = 1;
    return out;
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      s = raw ? normalise(JSON.parse(raw)) : blank();
    } catch (e) {
      console.error('Could not read saved data', e);
      s = blank();
    }
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(s)); }
    catch (e) { console.error(e); if (P.ui) P.ui.toast('Could not save: ' + e.message); }
  }
  /** Save and redraw. */
  function commit() { persist(); listeners.forEach(f => f()); }
  function onChange(f) { listeners.push(f); }

  /* ---------- projects ---------- */
  const project = id => s.projects.find(p => p.id === id) || null;
  function nextColor() {
    const used = s.projects.map(p => p.color);
    return PALETTE.find(c => !used.includes(c)) || PALETTE[s.projects.length % PALETTE.length];
  }
  function addProject(p) {
    const proj = Object.assign({
      id: uid(), name: 'Untitled', code: '', space: 'study', type: 'module', color: nextColor(),
      deadline: null, done: false, resources: [], notes: '', stages: [], created: Date.now(),
      order: s.projects.length
    }, p);
    s.projects.push(proj);
    return proj;
  }
  function updateProject(id, patch) { Object.assign(project(id), patch); commit(); }
  function deleteProject(id) {
    s.projects = s.projects.filter(p => p.id !== id);
    s.tasks = s.tasks.filter(t => t.projectId !== id);
    commit();
  }
  function visibleProjects() {
    const sp = s.settings.space;
    return s.projects.filter(p => sp === 'all' || p.space === sp).sort((a, b) => a.order - b.order);
  }
  function isVisible(projectId) {
    const sp = s.settings.space;
    if (sp === 'all') return true;
    const p = project(projectId);
    return !!p && p.space === sp;
  }

  /* ---------- tasks ---------- */
  const task = id => s.tasks.find(t => t.id === id) || null;
  const byOrder = (a, b) => (a.order - b.order) || (a.created - b.created);
  const children = id => s.tasks.filter(t => t.parentId === id).sort(byOrder);
  function addTask(t) {
    const tk = Object.assign({
      id: uid(), projectId: null, parentId: null, title: '', stage: null, done: false, doneAt: null,
      due: null, planned: null, estimate: null, notes: '', order: Date.now(), dayOrder: null, created: Date.now()
    }, t);
    if (tk.parentId) {
      const parent = task(tk.parentId);
      tk.projectId = parent.projectId;
      tk.stage = parent.stage;
      if (parent.done) { parent.done = false; parent.doneAt = null; }
    }
    s.tasks.push(tk);
    return tk;
  }
  function updateTask(id, patch) {
    const t = task(id);
    Object.assign(t, patch);
    if ('stage' in patch || 'projectId' in patch) {
      children(id).forEach(c => { c.stage = t.stage; c.projectId = t.projectId; });
    }
    commit();
  }
  /** Ticking a parent ticks its subtasks. Ticking the last subtask ticks the parent. */
  function setDone(id, done) {
    const t = task(id);
    if (!t) return;
    const stamp = Date.now();
    t.done = done; t.doneAt = done ? stamp : null;
    if (!t.parentId) {
      if (done) children(id).forEach(c => { if (!c.done) { c.done = true; c.doneAt = stamp; } });
    } else {
      const p = task(t.parentId);
      const all = children(p.id).every(k => k.done);
      if (all && !p.done) { p.done = true; p.doneAt = stamp; }
      if (!all && p.done) { p.done = false; p.doneAt = null; }
    }
    commit();
  }
  function deleteTask(id) {
    const kill = new Set([id, ...children(id).map(c => c.id)]);
    s.tasks = s.tasks.filter(t => !kill.has(t.id));
    if (s.timer && kill.has(s.timer.taskId)) s.timer.taskId = null;
    commit();
  }
  function projectTasks(projectId) { return s.tasks.filter(t => t.projectId === projectId); }
  /** Tasks with no subtasks: these are what progress is counted on. */
  function leaves(projectId) {
    const ts = projectTasks(projectId);
    const parents = new Set(ts.map(t => t.parentId).filter(Boolean));
    return ts.filter(t => !parents.has(t.id));
  }
  function progress(projectId, stage) {
    let l = leaves(projectId);
    if (stage !== undefined) l = l.filter(t => (t.stage || null) === stage);
    const done = l.filter(t => t.done).length;
    return { done, total: l.length, pct: l.length ? done / l.length : 0 };
  }
  /** Tasks planned for a day, sorted for display. */
  function dayTasks(day) {
    return s.tasks.filter(t => t.planned === day && isVisible(t.projectId)).sort((a, b) =>
      (a.done - b.done) || ((a.dayOrder ?? 1e9) - (b.dayOrder ?? 1e9)) || (a.created - b.created));
  }
  /** Move a task to a day (or '' for unplanned), inserting before another task. */
  function planTask(id, day, beforeId) {
    const t = task(id);
    if (!t) return;
    t.planned = day || null;
    if (day) {
      const list = s.tasks.filter(x => x.planned === day && x.id !== id)
        .sort((a, b) => ((a.dayOrder ?? 1e9) - (b.dayOrder ?? 1e9)) || (a.created - b.created));
      const at = beforeId ? list.findIndex(x => x.id === beforeId) : -1;
      list.splice(at < 0 ? list.length : at, 0, t);
      list.forEach((x, i) => { x.dayOrder = i; });
    } else {
      t.dayOrder = null;
    }
    commit();
  }
  /** One label for a task, with its parent in front for subtasks. */
  function taskLabel(t) {
    if (!t) return 'General study';
    const parent = t.parentId ? task(t.parentId) : null;
    return parent ? parent.title + ' › ' + t.title : t.title;
  }

  /* ---------- sessions ---------- */
  function addSession(x) {
    const ses = Object.assign({ id: uid(), taskId: null, projectId: null, start: Date.now(), end: Date.now(), minutes: 0, mode: 'manual', note: '' }, x);
    if (ses.taskId && !ses.projectId) { const t = task(ses.taskId); if (t) ses.projectId = t.projectId; }
    s.sessions.push(ses);
    commit();
    return ses;
  }
  function updateSession(id, patch) { Object.assign(s.sessions.find(x => x.id === id), patch); commit(); }
  function deleteSession(id) { s.sessions = s.sessions.filter(x => x.id !== id); commit(); }
  function sessionsBetween(a, b) {
    return s.sessions.filter(x => x.start >= a && x.start < b && isVisible(x.projectId));
  }
  function minutesOnDay(day) {
    const [a, b] = dayBounds(day);
    return sessionsBetween(a, b).reduce((n, x) => n + x.minutes, 0);
  }
  function minutesForProject(projectId) {
    return s.sessions.filter(x => x.projectId === projectId).reduce((n, x) => n + x.minutes, 0);
  }

  /* ---------- backup ---------- */
  function exportJSON() {
    s.lastExport = Date.now();
    persist();
    listeners.forEach(f => f());
    return JSON.stringify(s, null, 2);
  }
  function importJSON(text) {
    const d = JSON.parse(text);
    if (!d || !Array.isArray(d.projects) || !Array.isArray(d.tasks)) {
      throw new Error('That file does not look like a planner backup.');
    }
    s = normalise(d);
    commit();
  }
  function reset() { s = blank(); commit(); }

  function setSetting(k, v) { s.settings[k] = v; commit(); }

  load();

  return {
    PALETTE, s: () => s, commit, persist, onChange, setSetting,
    project, addProject, updateProject, deleteProject, visibleProjects, isVisible,
    task, children, addTask, updateTask, setDone, deleteTask, projectTasks, leaves, progress,
    dayTasks, planTask, taskLabel,
    addSession, updateSession, deleteSession, sessionsBetween, minutesOnDay, minutesForProject,
    exportJSON, importJSON, reset, today
  };
})();
