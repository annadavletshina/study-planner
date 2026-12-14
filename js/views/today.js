P.views = P.views || {};

P.views.today = function (el) {
  const { esc, today, fmtDate, fmtMin, dayBounds, addDays } = P.util;
  const ui = P.ui, st = P.store;
  const day = today();
  const tasks = st.dayTasks(day);
  const open = tasks.filter(t => !t.done);
  const [a, b] = dayBounds(day);
  const sessions = st.sessionsBetween(a, b);
  const minutes = sessions.reduce((n, x) => n + x.minutes, 0);
  const estimate = open.reduce((n, t) => n + (t.estimate || 0), 0);

  // earlier days' unfinished plans
  const carried = st.s().tasks.filter(t => t.planned && t.planned < day && !t.done && st.isVisible(t.projectId))
    .sort((x, y) => x.planned.localeCompare(y.planned));

  // minutes per project today
  const perProject = {};
  sessions.forEach(x => { perProject[x.projectId || ''] = (perProject[x.projectId || ''] || 0) + x.minutes; });
  const ranked = Object.entries(perProject).sort((x, y) => y[1] - x[1]);
  const max = ranked.length ? ranked[0][1] : 1;

  // next deadlines (tasks and projects)
  const upcoming = P.views.deadlineItems().filter(d => !d.done).slice(0, 5);

  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  el.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">${esc(fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' }))}</div>
        <h1>${hello}</h1>
      </div>
      <div class="stat-row">
        <div class="stat"><b>${fmtMin(minutes)}</b><span>studied today</span></div>
        <div class="stat"><b>${tasks.length - open.length}/${tasks.length}</b><span>tasks done</span></div>
        <div class="stat"><b>${fmtMin(estimate)}</b><span>planned left</span></div>
      </div>
    </div>

    <div class="cols">
      <section class="panel grow">
        <div class="panel-head">
          <h2>Today's plan</h2>
          <div class="head-tools">
            <button class="btn ghost small" data-act="pick-today">${ui.icon('plus')}Add from projects</button>
          </div>
        </div>
        <div class="quick-add">
          <select data-keep="today-proj" id="today-proj" aria-label="Project">${ui.projectOptions(P.views._todayProject || (st.visibleProjects()[0] || {}).id, true)}</select>
          <input data-enter="add-today" data-keep="today-add" placeholder="Add a task for today and press Enter">
        </div>
        <div class="task-list" data-drop="day" data-day="${day}">
          ${tasks.length ? tasks.map(t => ui.taskRow(t, { showProject: true, showStage: true, showParent: true, drag: true })).join('')
            : ui.empty('Nothing planned yet', 'Add a task above, pick some from your projects, or drag tasks onto today in the Week view.')}
        </div>
        ${carried.length ? `
          <div class="panel-head sub-head"><h3>Carried over</h3>
            <button class="btn ghost small" data-act="carry-all">Move all to today</button></div>
          <div class="task-list">${carried.map(t => ui.taskRow(t, { showProject: true, showPlanned: true, showParent: true })).join('')}</div>` : ''}
      </section>

      <div class="side-col">
        <section class="panel">
          <div class="panel-head"><h2>Time today</h2><span class="muted">${fmtMin(minutes)}</span></div>
          ${ranked.length ? `<div class="hbars">${ranked.map(([pid, m]) => {
            const p = st.project(pid);
            return `<div class="hbar-row" data-tip="<b>${esc(p ? p.name : 'General study')}</b><br>${fmtMin(m)} today">
              <span class="hbar-label">${ui.chip(p)}</span>
              <span class="hbar-track"><span style="width:${Math.max(3, m / max * 100)}%;--c:${p ? p.color : 'var(--muted)'}"></span></span>
              <span class="hbar-val">${fmtMin(m)}</span></div>`;
          }).join('')}</div>` : `<p class="muted small">No study logged yet. Press ▶ on a task to start the timer.</p>`}
        </section>

        <section class="panel">
          <div class="panel-head"><h2>Coming up</h2><a class="btn ghost small" href="#/deadlines">All</a></div>
          ${upcoming.length ? `<div class="dl-mini">${upcoming.map(d => `
            <div class="dl-mini-row" style="--c:${d.color}">
              <span class="dot"></span>
              <span class="dl-mini-title">${esc(d.title)}<small>${esc(d.sub)}</small></span>
              ${ui.dueBadge(d.due, false)}
            </div>`).join('')}</div>` : `<p class="muted small">No deadlines yet. Add due dates to tasks or projects.</p>`}
        </section>
      </div>
    </div>`;

  const sel = el.querySelector('#today-proj');
  sel.addEventListener('change', () => { P.views._todayProject = sel.value; });
  ui.bindTips(el);
};

/** All dated things in one list: tasks with a due date and projects with a deadline. */
P.views.deadlineItems = function () {
  const st = P.store;
  const items = [];
  st.s().tasks.forEach(t => {
    if (!t.due || !st.isVisible(t.projectId)) return;
    const p = st.project(t.projectId);
    items.push({ kind: 'task', id: t.id, title: st.taskLabel(t), sub: p ? (p.code || p.name) : 'No project', due: t.due, done: t.done, notes: t.notes, color: p ? p.color : 'var(--muted)', project: p });
  });
  st.visibleProjects().forEach(p => {
    if (!p.deadline) return;
    items.push({ kind: 'project', id: p.id, title: p.name, sub: p.type === 'module' ? 'Exam or end of revision' : 'Project deadline', due: p.deadline, done: !!p.done, notes: p.deadlineNotes || '', color: p.color, project: p });
  });
  return items.sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
};
