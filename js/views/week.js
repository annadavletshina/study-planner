P.views = P.views || {};

P.views._weekOffset = 0;
P.views._trayProject = '';

P.views.week = function (el) {
  const { esc, today, weekStart, addDays, fmtDate, fmtMin } = P.util;
  const ui = P.ui, st = P.store;
  const now = today();
  const mon = addDays(weekStart(now), 7 * P.views._weekOffset);
  const days = [...Array(7)].map((_, i) => addDays(mon, i));
  const sun = days[6];

  let weekMin = 0, weekEst = 0;
  const cols = days.map(d => {
    const ts = st.dayTasks(d);
    const est = ts.filter(t => !t.done).reduce((n, t) => n + (t.estimate || 0), 0);
    const done = st.minutesOnDay(d);
    weekMin += done; weekEst += est;
    return `<div class="day-col ${d === now ? 'is-today' : ''} ${d < now ? 'past' : ''}" data-drop="day" data-day="${d}">
      <div class="day-head">
        <div><b>${esc(fmtDate(d, { weekday: 'short' }))}</b> <span>${esc(fmtDate(d, { day: 'numeric', month: 'short' }))}</span></div>
        <div class="day-nums" title="Planned estimate / time logged">${est ? fmtMin(est) + ' planned · ' : ''}<b>${fmtMin(done)}</b> done</div>
      </div>
      ${ts.map(t => ui.taskRow(t, { showProject: true, showParent: true, drag: true })).join('') || '<div class="drop-hint">Drop tasks here</div>'}
    </div>`;
  }).join('');

  // tray: open top-level tasks with no day yet
  const filter = P.views._trayProject;
  const tray = st.s().tasks.filter(t => !t.planned && !t.done && !t.parentId && st.isVisible(t.projectId) && (!filter || t.projectId === filter));
  const groups = {};
  tray.forEach(t => { (groups[t.projectId || ''] = groups[t.projectId || ''] || []).push(t); });
  const trayHtml = Object.keys(groups).length ? Object.entries(groups).map(([pid, ts]) => {
    const p = st.project(pid);
    ts.sort((a, b) => a.order - b.order);
    return `<div class="tray-group"><div class="tray-title" style="--c:${p ? p.color : 'var(--muted)'}"><span class="dot"></span>${esc(p ? p.name : 'No project')}<span class="muted">${ts.length}</span></div>
      ${ts.map(t => ui.taskRow(t, { showStage: true, drag: true })).join('')}</div>`;
  }).join('') : '<p class="muted small">Everything open has a day. Nice.</p>';

  el.innerHTML = `
    <div class="page-head">
      <div>
        <div class="eyebrow">${P.views._weekOffset === 0 ? 'This week' : P.views._weekOffset === 1 ? 'Next week' : P.views._weekOffset === -1 ? 'Last week' : 'Week of'}</div>
        <h1>${esc(fmtDate(mon, { day: 'numeric', month: 'short' }))} to ${esc(fmtDate(sun, { day: 'numeric', month: 'short' }))}</h1>
      </div>
      <div class="head-tools">
        <div class="stat-row compact">
          <div class="stat"><b>${fmtMin(weekMin)}</b><span>studied</span></div>
          <div class="stat"><b>${fmtMin(weekEst)}</b><span>planned left</span></div>
        </div>
        <button class="icon-btn" data-act="week-prev" title="Previous week">${ui.icon('left')}</button>
        <button class="btn ghost small" data-act="week-now">This week</button>
        <button class="icon-btn" data-act="week-next" title="Next week">${ui.icon('right')}</button>
      </div>
    </div>
    <div class="week-wrap">
      <aside class="tray panel" data-drop="day" data-day="">
        <div class="panel-head"><h2>Unplanned</h2><span class="muted">${tray.length}</span></div>
        <select id="tray-filter" aria-label="Filter by project"><option value="">All projects</option>${st.visibleProjects().map(p =>
          `<option value="${p.id}" ${p.id === filter ? 'selected' : ''}>${esc(p.code || p.name)}</option>`).join('')}</select>
        <p class="muted small">Drag a task onto a day. Drag it back here to unplan it.</p>
        <div class="tray-list">${trayHtml}</div>
      </aside>
      <div class="week-grid">${cols}</div>
    </div>`;

  el.querySelector('#tray-filter').addEventListener('change', e => { P.views._trayProject = e.target.value; P.app.render(); });
};
