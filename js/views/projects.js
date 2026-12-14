P.views = P.views || {};

P.views.projects = function (el) {
  const { esc, fmtMin } = P.util;
  const ui = P.ui, st = P.store;
  const ps = st.visibleProjects();

  const card = p => {
    const pr = st.progress(p.id);
    const stages = p.stages.map(s => {
      const sp = st.progress(p.id, s);
      return `<div class="stage-line"><span>${esc(s)}</span>${ui.bar(sp.pct, p.color)}<small>${sp.done}/${sp.total}</small></div>`;
    }).join('');
    const nextUp = st.projectTasks(p.id).filter(t => !t.done && !t.parentId).sort((a, b) => a.order - b.order)[0];
    return `<a class="card pcard ${p.done ? 'is-done' : ''}" href="#/project/${p.id}" style="--c:${p.color}">
      <div class="pcard-top">
        <div>
          ${p.code ? `<div class="eyebrow">${esc(p.code)}</div>` : ''}
          <h3>${esc(p.name)}</h3>
          <div class="pcard-meta">
            <span class="badge">${esc(p.type === 'module' ? 'Module' : p.type === 'work' ? 'Work' : 'Assignment')}</span>
            ${p.deadline ? ui.dueBadge(p.deadline, p.done) : ''}
          </div>
        </div>
        ${ui.ring(pr.pct, 66, p.color)}
      </div>
      ${stages ? `<div class="stages">${stages}</div>` : ''}
      <div class="pcard-foot">
        <span>${ui.icon('check')}${pr.done}/${pr.total} done</span>
        <span>${ui.icon('clock')}${fmtMin(st.minutesForProject(p.id))} studied</span>
      </div>
      ${nextUp ? `<div class="next-up"><small>Next</small>${esc(nextUp.title)}</div>` : ''}
    </a>`;
  };

  el.innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">${ps.length} project${ps.length === 1 ? '' : 's'}</div><h1>Projects</h1></div>
      <div class="head-tools"><button class="btn primary" data-act="new-project">${ui.icon('plus')}New project</button></div>
    </div>
    ${ps.length ? `<div class="cards">${ps.map(card).join('')}</div>` :
      ui.empty('No projects yet', 'Start with a module to revise, the lab report or the coding assignment. Templates fill in the steps for you.',
        `<button class="btn primary" data-act="new-project">${ui.icon('plus')}New project</button>`)}`;
};

P.views.project = function (el, id) {
  const { esc, fmtMin, fmtDate } = P.util;
  const ui = P.ui, st = P.store;
  const p = st.project(id);
  if (!p) { el.innerHTML = ui.empty('Project not found', 'It may have been deleted.', '<a class="btn" href="#/projects">Back to projects</a>'); return; }
  const pr = st.progress(p.id);
  const all = st.projectTasks(p.id).filter(t => !t.parentId).sort((a, b) => a.order - b.order);
  const showDone = P.views._showDone !== false;

  const section = (stage, label) => {
    const ts = all.filter(t => (t.stage || null) === stage);
    const visible = showDone ? ts : ts.filter(t => !t.done);
    const sp = st.progress(p.id, stage);
    if (stage === null && p.stages.length && !ts.length) return '';
    return `<section class="panel stage" style="--c:${p.color}">
      <div class="panel-head">
        <h2>${esc(label)}</h2>
        <div class="head-tools">${sp.total ? `<span class="muted">${sp.done}/${sp.total}</span>${ui.bar(sp.pct, p.color)}` : ''}
          <button class="btn ghost small" data-act="bulk-add" data-id="${p.id}" data-stage="${esc(stage || '')}" title="Paste several tasks at once">Paste list</button></div>
      </div>
      <div class="task-list">${visible.map(t => ui.taskRow(t, { subtasks: true, showPlanned: true })).join('')}</div>
      <input class="add-line" data-enter="add-task" data-project="${p.id}" data-stage="${esc(stage || '')}" data-keep="add-${p.id}-${esc(stage || '')}" placeholder="+ Add a task${stage ? ' to ' + esc(stage) : ''} and press Enter">
    </section>`;
  };

  const sections = p.stages.length
    ? p.stages.map(s => section(s, s)).join('') + section(null, 'Other')
    : section(null, 'Tasks');

  el.innerHTML = `
    <div class="page-head project-head" style="--c:${p.color}">
      <div class="ph-left">
        ${ui.ring(pr.pct, 84, p.color)}
        <div>
          <div class="eyebrow"><a href="#/projects">Projects</a> ${p.code ? '· ' + esc(p.code) : ''}</div>
          <h1>${esc(p.name)}</h1>
          <div class="pcard-meta">
            ${p.deadline ? ui.dueBadge(p.deadline, p.done) : ''}
            <span class="badge">${ui.icon('check')}${pr.done}/${pr.total} done</span>
            <span class="badge">${ui.icon('clock')}${fmtMin(st.minutesForProject(p.id))} studied</span>
          </div>
        </div>
      </div>
      <div class="head-tools">
        <label class="toggle"><input type="checkbox" data-change="show-done" ${showDone ? 'checked' : ''}> Show done</label>
        <button class="btn" data-act="edit-project" data-id="${p.id}">${ui.icon('edit')}Edit</button>
      </div>
    </div>
    <div class="cols">
      <div class="grow">${sections}</div>
      <div class="side-col">
        <section class="panel">
          <div class="panel-head"><h2>Resources</h2><button class="btn ghost small" data-act="add-resource" data-id="${p.id}">${ui.icon('plus')}Add</button></div>
          ${p.resources.length ? `<div class="res-list">${p.resources.map(r => `
            <div class="res"><a href="${esc(r.url)}" target="_blank" rel="noopener" title="${esc(r.url)}">${ui.icon('link')}<span>${esc(r.label)}</span></a>
              <button class="icon-btn" data-act="del-resource" data-id="${p.id}" data-res="${r.id}" title="Remove">${ui.icon('x')}</button></div>`).join('')}</div>`
            : '<p class="muted small">Links to Moodle pages, lecture notes, past paper folders, the assignment brief.</p>'}
        </section>
        <section class="panel">
          <div class="panel-head"><h2>Notes</h2><span class="muted small" id="notes-saved"></span></div>
          <textarea class="notes" data-change="project-notes" data-id="${p.id}" rows="10" placeholder="Anything about this ${p.type === 'module' ? 'module' : 'project'}: exam format, weak topics, questions for the lecturer">${esc(p.notes)}</textarea>
        </section>
        ${p.deadline ? `<section class="panel">
          <label class="toggle"><input type="checkbox" data-change="project-done" data-id="${p.id}" ${p.done ? 'checked' : ''}>
            ${p.type === 'module' ? 'Exam done' : 'Submitted'} (${esc(fmtDate(p.deadline))})</label></section>` : ''}
      </div>
    </div>`;
};
