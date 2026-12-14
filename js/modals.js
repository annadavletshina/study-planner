/* The forms: tasks, projects, resources, sessions, settings. */
P.modals = (function () {
  const { esc, today, uid, safeUrl, iso } = P.util;
  const ui = P.ui;
  const st = P.store;

  function stageOptions(projectId, current) {
    const p = st.project(projectId);
    const stages = p ? p.stages : [];
    if (!stages.length) return '';
    return `<option value="">No stage</option>` +
      stages.map(s => `<option ${s === current ? 'selected' : ''}>${esc(s)}</option>`).join('');
  }
  function colourPicker(current) {
    return `<div class="swatches">${st.PALETTE.map(c =>
      `<label class="swatch" style="--c:${c}"><input type="radio" name="color" value="${c}" ${c === current ? 'checked' : ''}><span></span></label>`).join('')}</div>`;
  }
  function wireStageSelect(box) {
    const ps = box.querySelector('[name=projectId]');
    const ss = box.querySelector('[name=stage]');
    const row = box.querySelector('.stage-row');
    if (!ps || !ss) return;
    const sync = () => {
      ss.innerHTML = stageOptions(ps.value, ss.value);
      row.hidden = !ss.innerHTML;
    };
    ps.addEventListener('change', sync);
    row.hidden = !ss.innerHTML;
  }

  function taskFields(t, opts) {
    const isSub = !!t.parentId;
    return `
      <label class="field"><span>Task</span><input name="title" value="${esc(t.title)}" placeholder="e.g. Revise lecture 4: Fourier series" autofocus></label>
      ${isSub ? '' : `<div class="row2">
        <label class="field"><span>Project</span><select name="projectId">${ui.projectOptions(t.projectId, true)}</select></label>
        <label class="field stage-row"><span>Stage</span><select name="stage">${stageOptions(t.projectId, t.stage)}</select></label>
      </div>`}
      <div class="row3">
        <label class="field"><span>Planned for</span><input type="date" name="planned" value="${t.planned || ''}"></label>
        <label class="field"><span>Due</span><input type="date" name="due" value="${t.due || ''}"></label>
        <label class="field"><span>Estimate (min)</span><input type="number" min="0" step="5" name="estimate" value="${t.estimate || ''}" placeholder="45"></label>
      </div>
      <label class="field"><span>Notes</span><textarea name="notes" rows="4" placeholder="Anything useful: page numbers, questions to ask, where you got stuck">${esc(t.notes)}</textarea></label>
      ${opts && opts.extra ? opts.extra : ''}`;
  }
  function readTask(d, isSub) {
    const patch = {
      title: d.title.trim(),
      planned: d.planned || null,
      due: d.due || null,
      estimate: d.estimate ? Math.max(0, Math.round(+d.estimate)) : null,
      notes: d.notes
    };
    if (!isSub) { patch.projectId = d.projectId || null; patch.stage = d.stage || null; }
    return patch;
  }
  const needTitle = d => (d.title || '').trim() ? '' : 'Give the task a name.';

  async function editTask(id) {
    const t = st.task(id);
    if (!t) return;
    const r = await ui.modal({
      title: t.parentId ? 'Edit subtask' : 'Edit task',
      body: taskFields(t),
      onOpen: wireStageSelect,
      validate: (d, a) => a === 'del' ? '' : needTitle(d),
      actions: [
        { label: 'Delete', value: 'del', danger: true, left: true },
        { label: 'Cancel', value: null },
        { label: 'Save', value: 'ok', primary: true }
      ]
    });
    if (!r) return;
    if (r.action === 'del') { if (await ui.confirm(`Delete “${t.title}”${st.children(id).length ? ' and its subtasks' : ''}?`, 'Delete')) st.deleteTask(id); return; }
    const patch = readTask(r.data, !!t.parentId);
    if (patch.planned !== t.planned) { st.updateTask(id, patch); st.planTask(id, patch.planned || ''); }
    else st.updateTask(id, patch);
  }

  /** New task. defaults may carry projectId, stage, planned, due. */
  async function newTask(defaults) {
    defaults = defaults || {};
    const t = Object.assign({ title: '', projectId: lastProject(), stage: null, planned: null, due: null, estimate: null, notes: '' }, defaults);
    const r = await ui.modal({ title: 'New task', body: taskFields(t), onOpen: wireStageSelect, validate: needTitle,
      actions: [{ label: 'Cancel', value: null }, { label: 'Add task', value: 'ok', primary: true }] });
    if (!r) return null;
    const patch = readTask(r.data, false);
    rememberProject(patch.projectId);
    const created = st.addTask(patch);
    if (created.planned) st.planTask(created.id, created.planned); else st.commit();
    ui.toast('Task added');
    return created;
  }
  let _lastProject = null;
  function lastProject() {
    if (_lastProject && st.project(_lastProject)) return _lastProject;
    const ps = st.visibleProjects();
    return ps.length ? ps[0].id : null;
  }
  function rememberProject(id) { _lastProject = id || null; }

  async function newProject(preset) {
    const tpls = P.templates.T;
    const start = preset || (st.s().settings.space === 'work' ? 'work' : 'revision');
    const body = `
      <div class="tpl-pick">${Object.keys(tpls).map(k => `
        <label class="tpl"><input type="radio" name="tpl" value="${k}" ${k === start ? 'checked' : ''}>
          <span><b>${esc(tpls[k].label)}</b><small>${esc(tpls[k].hint)}</small></span></label>`).join('')}
      </div>
      <div class="row2">
        <label class="field"><span>Name</span><input name="name" placeholder="e.g. Quantum Mechanics" autofocus></label>
        <label class="field"><span>Short code (optional)</span><input name="code" placeholder="e.g. PX262" maxlength="12"></label>
      </div>
      <div class="row2">
        <label class="field"><span>Deadline or exam date (optional)</span><input type="date" name="deadline"></label>
        <label class="field" data-f="moodle"><span>Moodle link (optional)</span><input name="moodle" placeholder="https://moodle.warwick.ac.uk/course/view.php?id=…"></label>
      </div>
      <label class="field" data-f="topics"><span>Topics to revise, one per line (each becomes a Content task)</span>
        <textarea name="topics" rows="5" placeholder="Paste the module's topic list or lecture titles here"></textarea></label>
      <label class="field" data-f="papers"><span>Past papers, one per line</span>
        <textarea name="papers" rows="3">2024 paper\n2023 paper\n2022 paper</textarea></label>
      <div class="field"><span>Colour</span>${colourPicker(nextFree())}</div>`;
    const r = await ui.modal({
      title: 'New project', body, wide: true,
      validate: d => (d.name || '').trim() ? '' : 'Give the project a name.',
      actions: [{ label: 'Cancel', value: null }, { label: 'Create', value: 'ok', primary: true }],
      onOpen(box) {
        const sync = () => {
          const k = box.querySelector('[name=tpl]:checked').value;
          const f = tpls[k].fields;
          box.querySelectorAll('[data-f]').forEach(el => { el.hidden = !f.includes(el.dataset.f); });
        };
        box.querySelectorAll('[name=tpl]').forEach(x => x.addEventListener('change', sync));
        sync();
      }
    });
    if (!r) return null;
    const proj = P.templates.create(r.data.tpl, r.data);
    ui.toast(`Created ${proj.name}`);
    location.hash = '#/project/' + proj.id;
    return proj;
  }
  function nextFree() {
    const used = st.s().projects.map(p => p.color);
    return st.PALETTE.find(c => !used.includes(c)) || st.PALETTE[0];
  }

  async function editProject(id) {
    const p = st.project(id);
    const body = `
      <div class="row2">
        <label class="field"><span>Name</span><input name="name" value="${esc(p.name)}"></label>
        <label class="field"><span>Short code</span><input name="code" value="${esc(p.code)}" maxlength="12"></label>
      </div>
      <div class="row2">
        <label class="field"><span>Deadline or exam date</span><input type="date" name="deadline" value="${p.deadline || ''}"></label>
        <label class="field"><span>Space</span><select name="space">
          <option value="study" ${p.space === 'study' ? 'selected' : ''}>Study</option>
          <option value="work" ${p.space === 'work' ? 'selected' : ''}>Work</option></select></label>
      </div>
      <label class="field"><span>Stages, one per line (leave empty for a plain checklist)</span>
        <textarea name="stages" rows="3">${esc(p.stages.join('\n'))}</textarea></label>
      <div class="field"><span>Colour</span>${colourPicker(p.color)}</div>`;
    const r = await ui.modal({
      title: 'Edit project', body,
      validate: (d, a) => a === 'del' || (d.name || '').trim() ? '' : 'Give the project a name.',
      actions: [
        { label: 'Delete project', value: 'del', danger: true, left: true },
        { label: 'Cancel', value: null },
        { label: 'Save', value: 'ok', primary: true }
      ]
    });
    if (!r) return;
    if (r.action === 'del') {
      const n = st.projectTasks(id).length;
      if (await ui.confirm(`Delete ${p.name} and its ${n} task${n === 1 ? '' : 's'}? Logged study time is kept in Stats.`, 'Delete')) {
        st.deleteProject(id);
        location.hash = '#/projects';
      }
      return;
    }
    const stages = P.util.lines(r.data.stages);
    // tasks in a removed stage drop to "no stage" so nothing disappears
    st.projectTasks(id).forEach(t => { if (t.stage && !stages.includes(t.stage)) t.stage = null; });
    st.updateProject(id, {
      name: r.data.name.trim(), code: r.data.code.trim(), deadline: r.data.deadline || null,
      space: r.data.space, stages, color: r.data.color || p.color
    });
  }

  async function addResource(projectId) {
    const r = await ui.modal({
      title: 'Add a resource',
      body: `<label class="field"><span>Name</span><input name="label" placeholder="e.g. Lecture notes, Past papers folder, Problem sheet 3" autofocus></label>
             <label class="field"><span>Link</span><input name="url" placeholder="https://…"></label>`,
      validate: d => !(d.url || '').trim() ? 'Paste a link.' : '',
      actions: [{ label: 'Cancel', value: null }, { label: 'Add', value: 'ok', primary: true }]
    });
    if (!r) return;
    const url = safeUrl(r.data.url);
    let label = r.data.label.trim();
    if (!label) { try { label = new URL(url).hostname.replace(/^www\./, ''); } catch (e) { label = url; } }
    st.project(projectId).resources.push({ id: uid(), label, url });
    st.commit();
  }

  /** Asked when a timed session ends. Returns the note, or null to discard. */
  async function sessionNote(minutes, label) {
    const r = await ui.modal({
      title: `Nice, ${P.util.fmtMin(minutes)} logged`,
      body: `<p class="muted">${esc(label)}</p>
        <label class="field"><span>What did you get done? (optional)</span><input name="note" placeholder="e.g. Finished Q1 to Q4 of problem sheet 2"></label>`,
      actions: [{ label: 'Discard session', value: 'discard', danger: true, left: true }, { label: 'Save', value: 'ok', primary: true }]
    });
    if (!r) return '';               // closing the box still keeps the session
    if (r.action === 'discard') return null;
    return r.data.note.trim();
  }

  function sessionBody(x) {
    const d = new Date(x.start);
    return `
      <label class="field"><span>Task</span><select name="taskId">${ui.taskOptions(x.taskId, true)}</select></label>
      <div class="row3">
        <label class="field"><span>Date</span><input type="date" name="date" value="${iso(d)}"></label>
        <label class="field"><span>Start time</span><input type="time" name="time" value="${P.util.pad(d.getHours())}:${P.util.pad(d.getMinutes())}"></label>
        <label class="field"><span>Minutes</span><input type="number" min="1" name="minutes" value="${x.minutes || 30}"></label>
      </div>
      <label class="field"><span>Note</span><input name="note" value="${esc(x.note || '')}"></label>`;
  }
  function readSession(d) {
    const [y, m, dd] = d.date.split('-').map(Number);
    const [hh, mm] = (d.time || '09:00').split(':').map(Number);
    const start = new Date(y, m - 1, dd, hh, mm).getTime();
    const minutes = Math.max(1, Math.round(+d.minutes));
    const t = st.task(d.taskId);
    return { taskId: d.taskId || null, projectId: t ? t.projectId : null, start, end: start + minutes * 60000, minutes, note: d.note.trim() };
  }
  const sessionValid = (d, a) => a === 'del' ? '' : !d.date ? 'Pick a date.' : !(+d.minutes > 0) ? 'Minutes must be more than 0.' : '';

  async function addSession() {
    const r = await ui.modal({ title: 'Add a study session', body: sessionBody({ start: Date.now() - 30 * 60000, minutes: 30 }), validate: sessionValid,
      actions: [{ label: 'Cancel', value: null }, { label: 'Add', value: 'ok', primary: true }] });
    if (r) { st.addSession(Object.assign({ mode: 'manual' }, readSession(r.data))); ui.toast('Session added'); }
  }
  async function editSession(id) {
    const x = st.s().sessions.find(s => s.id === id);
    const r = await ui.modal({ title: 'Edit session', body: sessionBody(x), validate: sessionValid,
      actions: [{ label: 'Delete', value: 'del', danger: true, left: true }, { label: 'Cancel', value: null }, { label: 'Save', value: 'ok', primary: true }] });
    if (!r) return;
    if (r.action === 'del') st.deleteSession(id);
    else st.updateSession(id, readSession(r.data));
  }

  async function addDeadline() {
    const t = { title: '', projectId: lastProject(), due: today(), notes: '' };
    const r = await ui.modal({
      title: 'New deadline',
      body: `<label class="field"><span>What is due?</span><input name="title" placeholder="e.g. Send invoice, Lab report draft" autofocus></label>
        <div class="row2">
          <label class="field"><span>Due</span><input type="date" name="due" value="${t.due}"></label>
          <label class="field"><span>Project</span><select name="projectId">${ui.projectOptions(t.projectId, true)}</select></label>
        </div>
        <label class="field"><span>Notes</span><textarea name="notes" rows="3"></textarea></label>`,
      validate: d => !(d.title || '').trim() ? 'Say what is due.' : !d.due ? 'Pick a due date.' : '',
      actions: [{ label: 'Cancel', value: null }, { label: 'Add', value: 'ok', primary: true }]
    });
    if (!r) return;
    rememberProject(r.data.projectId);
    st.addTask({ title: r.data.title.trim(), due: r.data.due, projectId: r.data.projectId || null, notes: r.data.notes });
    st.commit();
    ui.toast('Deadline added');
  }

  async function settings() {
    const s = st.s().settings;
    const body = `
      <div class="row2">
        <label class="field"><span>Focus (min)</span><input type="number" min="1" max="180" name="focus" value="${s.focus}"></label>
        <label class="field"><span>Short break (min)</span><input type="number" min="1" max="60" name="short" value="${s.short}"></label>
      </div>
      <div class="row2">
        <label class="field"><span>Long break (min)</span><input type="number" min="1" max="90" name="long" value="${s.long}"></label>
        <label class="field"><span>Long break after every</span><input type="number" min="2" max="10" name="longEvery" value="${s.longEvery}"></label>
      </div>
      <label class="check-field"><input type="checkbox" name="sound" ${s.sound ? 'checked' : ''}> Chime at the end of each focus and break</label>
      <label class="check-field"><input type="checkbox" name="notify" ${s.notify ? 'checked' : ''}> Desktop notification when the tab is in the background</label>
      <label class="field"><span>Deadline calendar link</span><input name="calendarUrl" value="${esc(s.calendarUrl)}"></label>
      <p class="muted small">Your data is saved in this browser only. Export a backup now and then (sidebar), and before clearing browser data.</p>`;
    const r = await ui.modal({ title: 'Settings', body,
      actions: [{ label: 'Erase everything', value: 'reset', danger: true, left: true }, { label: 'Cancel', value: null }, { label: 'Save', value: 'ok', primary: true }] });
    if (!r) return;
    if (r.action === 'reset') {
      if (await ui.confirm('Erase all projects, tasks and study history from this browser? Export a backup first if you might want it.', 'Erase everything')) {
        st.reset(); ui.toast('Everything erased');
      }
      return;
    }
    const num = (v, d, lo, hi) => { v = Math.round(+v); return v >= lo && v <= hi ? v : d; };
    s.focus = num(r.data.focus, 25, 1, 180);
    s.short = num(r.data.short, 5, 1, 60);
    s.long = num(r.data.long, 15, 1, 90);
    s.longEvery = num(r.data.longEvery, 4, 2, 10);
    s.sound = r.data.sound;
    s.calendarUrl = safeUrl(r.data.calendarUrl) || s.calendarUrl;
    if (r.data.notify && !s.notify && 'Notification' in window) {
      const perm = await Notification.requestPermission();
      s.notify = perm === 'granted';
      if (!s.notify) ui.toast('Notifications were blocked by the browser');
    } else s.notify = r.data.notify;
    st.commit();
    ui.toast('Settings saved');
  }

  return { editTask, newTask, newProject, editProject, addResource, sessionNote, addSession, editSession, addDeadline, settings, rememberProject };
})();
