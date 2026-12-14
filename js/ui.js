/* Shared pieces: icons, toasts, modals, task rows, progress rings, drag and drop. */
P.ui = (function () {
  const { esc, fmtMin, fmtDate, daysUntil, dueLabel, today } = P.util;

  /* ---------- icons (inline SVG, 24px grid, stroke) ---------- */
  const paths = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    note: '<path d="M5 4h14v12l-4 4H5zM15 20v-4h4M8 9h8M8 13h5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    grip: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>'
  };
  function icon(name, cls) {
    return `<svg class="i ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ''}</svg>`;
  }
  function hydrateIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(el => {
      if (!el.firstChild) el.innerHTML = icon(el.dataset.icon);
    });
  }

  /* ---------- toasts ---------- */
  function toast(msg, ms) {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    box.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 300); }, ms || 2600);
  }

  /* ---------- modal ---------- */
  let modalOpen = 0;
  /**
   * Opens a dialog. Resolves to null when cancelled, otherwise
   * { action, data } where data holds every [name] field.
   */
  function modal({ title, body, actions, wide, onOpen, validate }) {
    actions = actions || [{ label: 'Cancel', value: null }, { label: 'Save', value: 'ok', primary: true }];
    return new Promise(resolve => {
      const wrap = document.createElement('div');
      wrap.className = 'modal-wrap';
      wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <h3>${esc(title)}</h3>
        <div class="modal-body">${body}</div>
        <div class="modal-err" hidden></div>
        <div class="modal-actions">${actions.map((a, i) =>
          `<button type="button" class="btn ${a.primary ? 'primary' : ''} ${a.danger ? 'danger' : ''} ${a.left ? 'push-left' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div>
      </div>`;
      document.body.appendChild(wrap);
      modalOpen++;
      const box = wrap.querySelector('.modal');
      const err = wrap.querySelector('.modal-err');

      function collect() {
        const data = {};
        box.querySelectorAll('[name]').forEach(f => {
          if (f.type === 'checkbox') data[f.name] = f.checked;
          else if (f.type === 'radio') { if (f.checked) data[f.name] = f.value; }
          else data[f.name] = f.value;
        });
        return data;
      }
      function close(result) {
        wrap.remove();
        modalOpen--;
        document.removeEventListener('keydown', onKey, true);
        resolve(result);
      }
      function choose(a) {
        if (a.value == null) return close(null);
        const data = collect();
        if (validate && !a.skipValidate) {
          const msg = validate(data, a.value);
          if (msg) { err.textContent = msg; err.hidden = false; return; }
        }
        close({ action: a.value, data, box });
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.stopPropagation(); close(null); }
        if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON' && !e.isComposing) {
          e.preventDefault();
          const primary = actions.find(a => a.primary);
          if (primary) choose(primary);
        }
      }
      document.addEventListener('keydown', onKey, true);
      wrap.addEventListener('mousedown', e => { if (e.target === wrap) close(null); });
      box.querySelectorAll('.modal-actions button').forEach(b => b.addEventListener('click', () => choose(actions[+b.dataset.i])));
      if (onOpen) onOpen(box);
      const first = box.querySelector('[autofocus], input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select');
      if (first) first.focus();
    });
  }
  const isModalOpen = () => modalOpen > 0;

  async function confirm(message, okLabel, danger) {
    const r = await modal({
      title: 'Are you sure?',
      body: `<p class="muted">${esc(message)}</p>`,
      actions: [{ label: 'Cancel', value: null }, { label: okLabel || 'Yes', value: 'ok', primary: true, danger: danger !== false }]
    });
    return !!r;
  }

  /* ---------- small renderers ---------- */
  function chip(p) {
    if (!p) return '<span class="chip" style="--c:var(--muted)">General</span>';
    return `<span class="chip" style="--c:${p.color}">${esc(p.code || p.name)}</span>`;
  }
  function dueBadge(day, done) {
    const n = daysUntil(day);
    const cls = done ? '' : n < 0 ? 'overdue' : n < 3 ? 'soon' : '';
    return `<span class="badge due ${cls}" title="${esc(fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' }))}">${icon('flag')}${esc(fmtDate(day, { day: 'numeric', month: 'short' }))} · ${esc(dueLabel(day))}</span>`;
  }
  function ring(pct, size, color, label) {
    size = size || 64;
    const sw = Math.max(4, Math.round(size / 11)), r = (size - sw) / 2 - 2, c = 2 * Math.PI * r;
    const txt = label != null ? label : Math.round(pct * 100) + '%';
    return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${Math.round(pct * 100)}% done">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="${sw}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"
        stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - pct)).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"
        style="filter:drop-shadow(0 0 ${Math.round(size / 16)}px ${color})"/>
      <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" font-size="${Math.round(size / 4.4)}">${esc(txt)}</text>
    </svg>`;
  }
  function bar(pct, color) {
    return `<div class="bar"><span style="width:${Math.round(pct * 100)}%;--c:${color}"></span></div>`;
  }
  function empty(title, text, button) {
    return `<div class="empty"><div class="empty-title">${esc(title)}</div><p>${esc(text)}</p>${button || ''}</div>`;
  }

  /**
   * One task row.
   * o.showProject, o.showStage, o.showPlanned, o.subtasks (render children + add box), o.drag
   */
  function taskRow(t, o) {
    o = o || {};
    const st = P.store;
    const p = st.project(t.projectId);
    const kids = st.children(t.id);
    const nDone = kids.filter(k => k.done).length;
    const isToday = t.planned === today();
    const color = p ? p.color : 'var(--accent)';
    const b = [];
    if (o.showProject) b.push(chip(p));
    if (o.showParent && t.parentId) { const par = st.task(t.parentId); if (par) b.push(`<span class="badge">${esc(par.title)}</span>`); }
    if (o.showStage && t.stage) b.push(`<span class="badge">${esc(t.stage)}</span>`);
    if (kids.length) b.push(`<span class="badge">${icon('check')}${nDone}/${kids.length}</span>`);
    if (t.due) b.push(dueBadge(t.due, t.done));
    if (t.estimate) b.push(`<span class="badge">${icon('clock')}${fmtMin(t.estimate)}</span>`);
    if (o.showPlanned && t.planned && !isToday) b.push(`<span class="badge">${icon('calendar')}${esc(fmtDate(t.planned))}</span>`);
    if (t.notes) b.push(`<span class="badge" title="${esc(t.notes)}">${icon('note')}notes</span>`);

    const row = `<div class="task ${t.done ? 'done' : ''} ${t.parentId ? 'sub' : ''}" data-task="${t.id}" ${o.drag ? 'draggable="true"' : ''} style="--c:${color}">
      ${o.drag ? `<span class="grip">${icon('grip')}</span>` : ''}
      <button class="check" data-act="toggle" data-id="${t.id}" aria-label="${t.done ? 'Untick' : 'Tick'} ${esc(t.title)}">${icon('check')}</button>
      <div class="task-main" data-act="edit-task" data-id="${t.id}">
        <div class="task-title">${esc(t.title)}</div>
        ${b.length ? `<div class="task-meta">${b.join('')}</div>` : ''}
      </div>
      <div class="task-tools">
        ${t.done ? '' : `<button class="icon-btn" title="Study this now" data-act="start-task" data-id="${t.id}">${icon('play')}</button>`}
        ${t.done ? '' : `<button class="icon-btn ${isToday ? 'on' : ''}" title="${isToday ? 'Remove from today' : 'Plan for today'}" data-act="plan-today" data-id="${t.id}">${icon('sun')}</button>`}
        ${o.subtasks && !t.parentId ? `<button class="icon-btn" title="Add subtask" data-act="show-sub" data-id="${t.id}">${icon('plus')}</button>` : ''}
        <button class="icon-btn" title="Delete" data-act="del-task" data-id="${t.id}">${icon('x')}</button>
      </div>
    </div>`;
    if (!(o.subtasks && !t.parentId)) return row;
    const subs = kids.map(k => taskRow(k, Object.assign({}, o, { drag: false, showProject: false, showStage: false }))).join('');
    return `<div class="task-group">${row}<div class="subs ${kids.length ? '' : 'collapsed'}" data-subs="${t.id}">${subs}
      <input class="sub-add" data-enter="add-subtask" data-parent="${t.id}" data-keep="sub-${t.id}" placeholder="Add a subtask and press Enter"></div></div>`;
  }

  /** Options for every open task, grouped by project, for selects. */
  function taskOptions(selectedId, includeDone) {
    const st = P.store;
    let html = `<option value="">General study (no task)</option>`;
    st.visibleProjects().forEach(p => {
      const ts = st.projectTasks(p.id).filter(t => includeDone || !t.done || t.id === selectedId);
      if (!ts.length) return;
      const tops = ts.filter(t => !t.parentId).sort((a, b) => a.order - b.order);
      html += `<optgroup label="${esc(p.code ? p.code + ' · ' + p.name : p.name)}">`;
      tops.forEach(t => {
        html += `<option value="${t.id}" ${t.id === selectedId ? 'selected' : ''}>${esc((t.stage ? t.stage + ': ' : '') + t.title)}</option>`;
        st.children(t.id).filter(k => includeDone || !k.done || k.id === selectedId).forEach(k => {
          html += `<option value="${k.id}" ${k.id === selectedId ? 'selected' : ''}>    ↳ ${esc(k.title)}</option>`;
        });
      });
      html += `</optgroup>`;
    });
    // keep the chosen task listed even when the Study/Work filter hides its project
    const chosen = selectedId && st.task(selectedId);
    if (chosen && !html.includes(`value="${selectedId}"`)) {
      html = html.replace('</option>', `</option><option value="${selectedId}" selected>${esc(st.taskLabel(chosen))}</option>`);
    }
    return html;
  }
  function projectOptions(selectedId, allowNone) {
    const ps = P.store.s().projects.slice().sort((a, b) => a.order - b.order);
    return (allowNone ? `<option value="">None</option>` : '') +
      ps.map(p => `<option value="${p.id}" ${p.id === selectedId ? 'selected' : ''}>${esc(p.code ? p.code + ' · ' + p.name : p.name)}</option>`).join('');
  }

  /* ---------- hover tooltip for charts ---------- */
  function bindTips(root) {
    const tip = document.getElementById('tip');
    root.querySelectorAll('[data-tip]').forEach(el => {
      el.addEventListener('mouseenter', () => { tip.innerHTML = el.dataset.tip; tip.classList.remove('hidden'); });
      el.addEventListener('mousemove', e => {
        const w = tip.offsetWidth;
        tip.style.left = Math.min(window.innerWidth - w - 8, e.clientX + 14) + 'px';
        tip.style.top = (e.clientY + 14) + 'px';
      });
      el.addEventListener('mouseleave', () => tip.classList.add('hidden'));
    });
  }

  /* ---------- drag and drop (tasks onto days) ---------- */
  function initDnd() {
    let dragId = null;
    document.addEventListener('dragstart', e => {
      const row = e.target.closest && e.target.closest('.task[draggable="true"]');
      if (!row) return;
      dragId = row.dataset.task;
      e.dataTransfer.setData('text/plain', dragId);
      e.dataTransfer.effectAllowed = 'move';
      requestAnimationFrame(() => row.classList.add('dragging'));
    });
    document.addEventListener('dragend', () => {
      dragId = null;
      document.querySelectorAll('.dragging, .over, .drop-before').forEach(el => el.classList.remove('dragging', 'over', 'drop-before'));
    });
    document.addEventListener('dragover', e => {
      const zone = e.target.closest && e.target.closest('[data-drop]');
      if (!zone || !dragId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      document.querySelectorAll('.over').forEach(el => { if (el !== zone) el.classList.remove('over'); });
      zone.classList.add('over');
      document.querySelectorAll('.drop-before').forEach(el => el.classList.remove('drop-before'));
      const before = rowBefore(zone, e.clientY);
      if (before) before.classList.add('drop-before');
    });
    document.addEventListener('dragleave', e => {
      const zone = e.target.closest && e.target.closest('[data-drop]');
      if (zone && !zone.contains(e.relatedTarget)) zone.classList.remove('over');
    });
    document.addEventListener('drop', e => {
      const zone = e.target.closest && e.target.closest('[data-drop]');
      if (!zone) return;
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain') || dragId;
      const before = rowBefore(zone, e.clientY);
      P.store.planTask(id, zone.dataset.day || '', before && before.dataset.task !== id ? before.dataset.task : null);
    });
  }
  /** The first row in a drop zone whose middle is below the pointer. */
  function rowBefore(zone, y) {
    if (zone.dataset.day === '') return null;
    const rows = [...zone.querySelectorAll('.task[draggable="true"]:not(.dragging)')];
    return rows.find(r => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; }) || null;
  }

  return { icon, hydrateIcons, toast, modal, isModalOpen, confirm, chip, dueBadge, ring, bar, empty,
           taskRow, taskOptions, projectOptions, bindTips, initDnd };
})();
