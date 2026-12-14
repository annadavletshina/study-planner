P.views = P.views || {};

P.views.deadlines = function (el) {
  const { esc, fmtDate, today, addDays, weekStart } = P.util;
  const ui = P.ui;
  const items = P.views.deadlineItems();
  const now = today();
  const overdue = items.filter(d => !d.done && d.due < now);
  const open = items.filter(d => !d.done && d.due >= now);
  const done = items.filter(d => d.done).reverse();
  const open1 = P.views._openNotes || {};

  const row = d => {
    const key = d.kind + ':' + d.id;
    const expanded = !!open1[key];
    return `<div class="dl-row ${d.done ? 'done' : ''}" style="--c:${d.color}">
      <button class="check" data-act="dl-toggle" data-kind="${d.kind}" data-id="${d.id}" aria-label="${d.done ? 'Untick' : 'Tick'}">${ui.icon('check')}</button>
      <div class="dl-main">
        <div class="dl-title">${esc(d.title)}</div>
        <div class="task-meta">${ui.chip(d.project)}${d.kind === 'project' ? '<span class="badge">whole project</span>' : ''}${ui.dueBadge(d.due, d.done)}</div>
        ${expanded ? `<textarea class="notes" rows="3" data-change="dl-notes" data-kind="${d.kind}" data-id="${d.id}" data-keep="dln-${key}" placeholder="Notes">${esc(d.notes)}</textarea>`
          : d.notes ? `<div class="dl-notes-preview">${esc(d.notes)}</div>` : ''}
      </div>
      <div class="task-tools show">
        <button class="icon-btn ${d.notes ? 'on' : ''}" data-act="dl-notes" data-key="${key}" title="${expanded ? 'Hide notes' : 'Notes'}">${ui.icon('note')}</button>
        ${d.kind === 'task' ? `<button class="icon-btn" data-act="edit-task" data-id="${d.id}" title="Edit">${ui.icon('edit')}</button>`
          : `<a class="icon-btn" href="#/project/${d.id}" title="Open project">${ui.icon('right')}</a>`}
      </div>
    </div>`;
  };

  // group upcoming by week
  const thisMon = weekStart(now);
  const groups = [];
  open.forEach(d => {
    const w = weekStart(d.due);
    const label = w === thisMon ? 'This week' : w === addDays(thisMon, 7) ? 'Next week' : 'Week of ' + fmtDate(w, { day: 'numeric', month: 'short' });
    if (!groups.length || groups[groups.length - 1].label !== label) groups.push({ label, items: [] });
    groups[groups.length - 1].items.push(d);
  });

  el.innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">${open.length + overdue.length} open</div><h1>Deadlines</h1></div>
      <div class="head-tools">
        <a class="btn ghost" href="${esc(P.store.s().settings.calendarUrl)}" target="_blank" rel="noopener">${ui.icon('link')}Moodle calendar</a>
        <button class="btn primary" data-act="add-deadline">${ui.icon('plus')}New deadline</button>
      </div>
    </div>
    ${overdue.length ? `<section class="panel danger-panel"><div class="panel-head"><h2>Overdue</h2><span class="muted">${overdue.length}</span></div>${overdue.map(row).join('')}</section>` : ''}
    ${groups.length ? groups.map(g => `<section class="panel"><div class="panel-head"><h2>${esc(g.label)}</h2><span class="muted">${g.items.length}</span></div>${g.items.map(row).join('')}</section>`).join('')
      : (overdue.length ? '' : ui.empty('No deadlines', 'Add one here, or give a task a due date. Project deadlines and exam dates show up too.',
          `<button class="btn primary" data-act="add-deadline">${ui.icon('plus')}New deadline</button>`))}
    ${done.length ? `<details class="panel done-panel"><summary><h2>Done</h2><span class="muted">${done.length}</span></summary>${done.map(row).join('')}</details>` : ''}`;
};
