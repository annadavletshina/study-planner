/* Router, sidebar, and every button's behaviour (one delegated listener). */
P.app = (function () {
  const { esc, today } = P.util;
  const ui = P.ui, st = P.store, tm = P.timer, md = P.modals;
  const main = document.getElementById('main');

  function route() {
    const h = (location.hash || '#/today').replace(/^#\/?/, '');
    const [name, arg] = h.split('/');
    const ok = typeof P.views[name] === 'function' && name !== 'deadlineItems';
    return { name: ok ? name : 'today', arg };
  }

  function render() {
    const r = route();
    // keep focus and scroll where they were
    const active = document.activeElement;
    const keep = active && active.dataset ? active.dataset.keep : null;
    const caret = keep && active.selectionStart != null ? [active.selectionStart, active.selectionEnd] : null;
    const scroll = main.scrollTop;

    P.views[r.name](main, r.arg);
    ui.hydrateIcons(main);
    main.scrollTop = scroll;
    if (keep) {
      const again = main.querySelector(`[data-keep="${CSS.escape(keep)}"]`);
      if (again) {
        if (again.closest('.subs')) again.closest('.subs').classList.remove('collapsed');
        again.focus();
        if (caret && again.setSelectionRange) try { again.setSelectionRange(caret[0], caret[1]); } catch (e) {}
      }
    }
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.route === r.name || (r.name === 'project' && a.dataset.route === 'projects')));
    renderSidebar(r);
    renderBanner();
    tm.renderBar();
  }

  function renderSidebar(r) {
    const s = st.s().settings;
    document.querySelectorAll('#space-seg button').forEach(b => b.classList.toggle('on', b.dataset.space === s.space));
    document.getElementById('calendar-link').href = s.calendarUrl;
    const ps = st.visibleProjects();
    document.getElementById('side-projects').innerHTML = `
      <div class="side-label">Projects <button class="icon-btn tiny" data-act="new-project" title="New project">${ui.icon('plus')}</button></div>
      ${ps.map(p => {
        const pr = st.progress(p.id);
        return `<a class="side-proj ${r.name === 'project' && r.arg === p.id ? 'on' : ''}" href="#/project/${p.id}" style="--c:${p.color}">
          <span class="dot"></span><span class="sp-name">${esc(p.code || p.name)}</span><span class="sp-pct">${Math.round(pr.pct * 100)}%</span></a>`;
      }).join('') || '<p class="muted small">None yet</p>'}`;
  }

  function renderBanner() {
    const s = st.s();
    const DAY = 86400000, now = Date.now();
    const has = s.projects.length > 0;
    const since = s.lastExport || s.created;
    const due = has && now - since > 7 * DAY && now > (s.backupSnooze || 0);
    document.getElementById('banner').innerHTML = due ? `<div class="banner">
      ${ui.icon('download')}<span>${s.lastExport ? 'Your last backup was over a week ago.' : 'You have not backed up your planner yet.'} It only lives in this browser.</span>
      <button class="btn primary small" data-act="export">Export backup</button>
      <button class="btn ghost small" data-act="snooze-backup">Later</button></div>` : '';
  }

  /* ---------- export / import ---------- */
  function exportFile() {
    const blob = new Blob([st.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `planner-backup-${today()}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    ui.toast('Backup downloaded');
  }
  const fileInput = document.getElementById('import-file');
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0];
    fileInput.value = '';
    if (!f) return;
    const text = await f.text();
    let d;
    try { d = JSON.parse(text); } catch (e) { ui.toast('That file is not valid JSON'); return; }
    const n = (d.projects || []).length, t = (d.tasks || []).length;
    if (!await ui.confirm(`Replace everything in this browser with the backup (${n} projects, ${t} tasks)?`, 'Replace', true)) return;
    try { st.importJSON(text); ui.toast('Backup restored'); } catch (e) { ui.toast(e.message, 4000); }
  });

  /* ---------- small task helpers ---------- */
  async function pickForToday() {
    const day = today();
    const open = st.s().tasks.filter(t => !t.done && t.planned !== day && st.isVisible(t.projectId));
    if (!open.length) { ui.toast('No open tasks to pick from. Add some in Projects.'); return; }
    const byProject = {};
    open.forEach(t => { (byProject[t.projectId || ''] = byProject[t.projectId || ''] || []).push(t); });
    const body = `<input class="pick-search" placeholder="Search tasks" autofocus>
      <div class="pick-list">${Object.entries(byProject).map(([pid, ts]) => {
        const p = st.project(pid);
        return `<div class="pick-group" style="--c:${p ? p.color : 'var(--muted)'}"><div class="tray-title"><span class="dot"></span>${esc(p ? p.name : 'No project')}</div>
          ${ts.sort((a, b) => a.order - b.order).map(t => `<label class="pick"><input type="checkbox" name="t_${t.id}"><span>${esc(st.taskLabel(t))}${t.stage ? `<small>${esc(t.stage)}</small>` : ''}</span></label>`).join('')}</div>`;
      }).join('')}</div>`;
    const r = await ui.modal({
      title: 'Add to today', body, wide: true,
      actions: [{ label: 'Cancel', value: null }, { label: 'Add to today', value: 'ok', primary: true }],
      onOpen(box) {
        const q = box.querySelector('.pick-search');
        q.addEventListener('input', () => {
          const v = q.value.toLowerCase();
          box.querySelectorAll('.pick').forEach(l => { l.hidden = !l.textContent.toLowerCase().includes(v); });
        });
      }
    });
    if (!r) return;
    const ids = Object.keys(r.data).filter(k => k.startsWith('t_') && r.data[k]).map(k => k.slice(2));
    ids.forEach(id => { st.task(id).planned = day; });
    if (ids.length) { st.dayTasks(day).forEach((t, i) => { t.dayOrder = i; }); st.commit(); ui.toast(`Added ${ids.length} to today`); }
  }

  async function bulkAdd(projectId, stage) {
    const r = await ui.modal({
      title: 'Paste a list of tasks',
      body: `<label class="field"><span>One task per line. Bullets and numbers are removed.</span><textarea name="list" rows="10" autofocus placeholder="Lecture 1: Vectors\nLecture 2: Matrices\n…"></textarea></label>`,
      actions: [{ label: 'Cancel', value: null }, { label: 'Add tasks', value: 'ok', primary: true }]
    });
    if (!r) return;
    const items = P.util.lines(r.data.list);
    const base = Date.now();
    items.forEach((title, i) => st.addTask({ projectId, stage: stage || null, title, order: base + i }));
    st.commit();
    ui.toast(`Added ${items.length} task${items.length === 1 ? '' : 's'}`);
  }

  /* ---------- actions ---------- */
  const actions = {
    'toggle': el => { const t = st.task(el.dataset.id); if (t) st.setDone(t.id, !t.done); },
    'edit-task': el => md.editTask(el.dataset.id),
    'del-task': async el => {
      const t = st.task(el.dataset.id);
      if (!t) return;
      const kids = st.children(t.id).length;
      if (kids || t.notes) { if (!await ui.confirm(`Delete “${t.title}”${kids ? ` and its ${kids} subtask${kids === 1 ? '' : 's'}` : ''}?`, 'Delete')) return; }
      st.deleteTask(t.id);
      ui.toast('Task deleted');
    },
    'plan-today': el => {
      const t = st.task(el.dataset.id);
      if (t.planned === today()) { st.planTask(t.id, ''); ui.toast('Removed from today'); }
      else { st.planTask(t.id, today()); ui.toast('Added to today'); }
    },
    'start-task': el => tm.startTask(el.dataset.id),
    'show-sub': el => {
      const box = main.querySelector(`[data-subs="${el.dataset.id}"]`) || document.querySelector(`[data-subs="${el.dataset.id}"]`);
      if (!box) return;
      box.classList.remove('collapsed');
      box.querySelector('.sub-add').focus();
    },
    'pick-today': pickForToday,
    'carry-all': () => {
      const day = today();
      st.s().tasks.filter(t => t.planned && t.planned < day && !t.done && st.isVisible(t.projectId)).forEach(t => { t.planned = day; t.dayOrder = null; });
      st.commit();
      ui.toast('Moved to today');
    },
    'new-project': () => md.newProject(),
    'edit-project': el => md.editProject(el.dataset.id),
    'add-resource': el => md.addResource(el.dataset.id),
    'del-resource': el => {
      const p = st.project(el.dataset.id);
      p.resources = p.resources.filter(r => r.id !== el.dataset.res);
      st.commit();
    },
    'bulk-add': el => bulkAdd(el.dataset.id, el.dataset.stage),
    'add-deadline': () => md.addDeadline(),
    'dl-toggle': el => {
      if (el.dataset.kind === 'task') { const t = st.task(el.dataset.id); st.setDone(t.id, !t.done); }
      else { const p = st.project(el.dataset.id); st.updateProject(p.id, { done: !p.done }); }
    },
    'dl-notes': el => {
      P.views._openNotes = P.views._openNotes || {};
      P.views._openNotes[el.dataset.key] = !P.views._openNotes[el.dataset.key];
      render();
      const ta = main.querySelector(`[data-keep="dln-${CSS.escape(el.dataset.key)}"]`);
      if (ta) ta.focus();
    },
    'week-prev': () => { P.views._weekOffset--; render(); },
    'week-next': () => { P.views._weekOffset++; render(); },
    'week-now': () => { P.views._weekOffset = 0; render(); },
    'space': el => st.setSetting('space', el.dataset.space),
    'export': exportFile,
    'import': () => fileInput.click(),
    'settings': () => md.settings(),
    'snooze-backup': () => { st.s().backupSnooze = Date.now() + 86400000; st.commit(); },
    'timer-toggle': () => tm.toggle(),
    'timer-stop': () => tm.stop(),
    'timer-skip': () => tm.skip(),
    'timer-mode': el => tm.setMode(el.dataset.mode),
    'focus-mode': () => tm.openFocus(),
    'focus-close': () => tm.closeFocus(),
    'add-session': () => md.addSession(),
    'edit-session': el => md.editSession(el.dataset.id),
    'log-more': () => { P.views._logLimit = (P.views._logLimit || 30) + 50; render(); }
  };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || !actions[el.dataset.act]) return;
    if (el.tagName === 'A' && !el.getAttribute('href')) e.preventDefault();
    if (el.tagName === 'BUTTON' || el.tagName === 'TR' || el.classList.contains('task-main')) e.preventDefault();
    actions[el.dataset.act](el, e);
  });

  /* Enter in quick-add boxes */
  document.addEventListener('keydown', e => {
    const el = e.target;
    if (e.key !== 'Enter' || !el.dataset || !el.dataset.enter || e.isComposing) return;
    e.preventDefault();
    const title = el.value.trim();
    if (!title) return;
    el.value = '';
    const kind = el.dataset.enter;
    if (kind === 'add-task') {
      st.addTask({ projectId: el.dataset.project, stage: el.dataset.stage || null, title });
      st.commit();
    } else if (kind === 'add-subtask') {
      st.addTask({ parentId: el.dataset.parent, title });
      st.commit();
    } else if (kind === 'add-today') {
      const pid = document.getElementById('today-proj').value || null;
      md.rememberProject(pid);
      const t = st.addTask({ projectId: pid, title, planned: today() });
      st.planTask(t.id, today());
    }
  });

  /* Saved-on-change fields */
  document.addEventListener('change', e => {
    const el = e.target;
    const k = el.dataset && el.dataset.change;
    if (!k) return;
    if (k === 'timer-task') tm.setTask(el.value);
    else if (k === 'project-notes') {
      st.project(el.dataset.id).notes = el.value; st.persist();
      const s = document.getElementById('notes-saved'); if (s) { s.textContent = 'Saved'; setTimeout(() => { s.textContent = ''; }, 1500); }
    }
    else if (k === 'project-done') st.updateProject(el.dataset.id, { done: el.checked });
    else if (k === 'show-done') { P.views._showDone = el.checked; render(); }
    else if (k === 'dl-notes') {
      if (el.dataset.kind === 'task') st.task(el.dataset.id).notes = el.value;
      else st.project(el.dataset.id).deadlineNotes = el.value;
      st.persist();
      ui.toast('Notes saved', 1200);
    }
  });

  /* Keyboard shortcuts: N new task, Space start/pause, F focus mode, Esc close focus */
  document.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (ui.isModalOpen() || ['input', 'textarea', 'select'].includes(tag) || e.target.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && tm.focusOpen()) { tm.closeFocus(); return; }
    if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      const r = route();
      md.newTask(r.name === 'project' ? { projectId: r.arg } : r.name === 'today' ? { planned: today() } : {});
    } else if (e.key === ' ' && tag !== 'button' && tag !== 'a') { e.preventDefault(); tm.toggle(); }
    else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); tm.focusOpen() ? tm.closeFocus() : tm.openFocus(); }
  });

  /* Another tab changed the data: reload it so both stay in step. */
  window.addEventListener('storage', e => { if (e.key === 'studyPlanner') location.reload(); });

  window.addEventListener('hashchange', () => { main.scrollTop = 0; render(); });
  st.onChange(render);
  ui.hydrateIcons(document);
  ui.initDnd();
  tm.init();
  render();

  return { render };
})();
