P.views = P.views || {};

P.views.stats = function (el) {
  const { esc, today, addDays, weekStart, dayBounds, fmtMin, fmtDate, fmtTime } = P.util;
  const ui = P.ui, st = P.store;
  const now = today();
  const mon = weekStart(now);
  const [wa] = dayBounds(mon);
  const [, wb] = dayBounds(addDays(mon, 6));
  const week = st.sessionsBetween(wa, wb);
  const weekTotal = week.reduce((n, x) => n + x.minutes, 0);

  /* hours per project this week: one bar per project, coloured and named */
  const per = {};
  week.forEach(x => { per[x.projectId || ''] = (per[x.projectId || ''] || 0) + x.minutes; });
  const ranked = Object.entries(per).sort((a, b) => b[1] - a[1]);
  const pmax = ranked.length ? ranked[0][1] : 1;
  const projectBars = ranked.length ? `<div class="hbars big">${ranked.map(([pid, m]) => {
    const p = st.project(pid);
    const share = weekTotal ? Math.round(m / weekTotal * 100) : 0;
    return `<div class="hbar-row" data-tip="<b>${esc(p ? p.name : 'General study')}</b><br>${fmtMin(m)} this week · ${share}% of your time">
      <span class="hbar-label">${esc(p ? (p.code || p.name) : 'General')}</span>
      <span class="hbar-track"><span style="width:${Math.max(2, m / pmax * 100)}%;--c:${p ? p.color : 'var(--muted)'}"></span></span>
      <span class="hbar-val">${fmtMin(m)}</span></div>`;
  }).join('')}</div>` : '<p class="muted small">Nothing logged this week yet.</p>';

  /* last 14 days, one series: daily total */
  const days = [...Array(14)].map((_, i) => addDays(now, i - 13));
  const totals = days.map(d => st.minutesOnDay(d));
  const dmax = Math.max(60, ...totals);
  const W = 640, H = 200, padL = 34, padB = 26, padT = 10;
  const bw = (W - padL) / 14;
  const yTicks = niceTicks(dmax);
  const top = yTicks[yTicks.length - 1];
  const y = m => H - padB - (m / top) * (H - padB - padT);
  const bestIdx = totals.indexOf(Math.max(...totals));
  const chart = `<svg class="col-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Minutes studied per day for the last 14 days">
    ${yTicks.map(t => `<line class="grid" x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${padL - 6}" y="${y(t)}" text-anchor="end" dominant-baseline="central">${t ? Math.round(t / 60 * 10) / 10 + 'h' : '0'}</text>`).join('')}
    ${days.map((d, i) => {
      const x = padL + i * bw + 3, w = bw - 6, m = totals[i];
      const h = Math.max(0, H - padB - y(m));
      const r = Math.min(4, h / 2, w / 2);
      const path = h > 0 ? `M${x},${H - padB} V${H - padB - h + r} Q${x},${H - padB - h} ${x + r},${H - padB - h} H${x + w - r} Q${x + w},${H - padB - h} ${x + w},${H - padB - h + r} V${H - padB} Z` : '';
      const lbl = fmtDate(d, { weekday: 'short', day: 'numeric' });
      return `<g class="col ${d === now ? 'today' : ''}" data-tip="<b>${esc(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'short' }))}</b><br>${fmtMin(m)} studied">
        <rect class="hit" x="${padL + i * bw}" y="${padT}" width="${bw}" height="${H - padT}"/>
        ${path ? `<path class="mark" d="${path}"/>` : ''}
        ${i === bestIdx && m > 0 ? `<text class="val" x="${x + w / 2}" y="${H - padB - h - 6}" text-anchor="middle">${fmtMin(m)}</text>` : ''}
        <text class="axis" x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${esc(i % 2 === 1 || d === now ? lbl : '')}</text>
      </g>`;
    }).join('')}
    <line class="baseline" x1="${padL}" x2="${W}" y1="${H - padB}" y2="${H - padB}"/>
  </svg>`;

  /* streak: consecutive days with study, counting today only if studied */
  let streak = 0;
  for (let d = st.minutesOnDay(now) > 0 ? now : addDays(now, -1); st.minutesOnDay(d) > 0; d = addDays(d, -1)) streak++;
  const allMin = st.s().sessions.filter(x => st.isVisible(x.projectId)).reduce((n, x) => n + x.minutes, 0);

  /* session log */
  const log = st.s().sessions.filter(x => st.isVisible(x.projectId)).sort((a, b) => b.start - a.start);
  const limit = P.views._logLimit || 30;
  const rows = log.slice(0, limit).map(x => {
    const t = st.task(x.taskId), p = st.project(x.projectId);
    return `<tr data-act="edit-session" data-id="${x.id}" title="Click to edit">
      <td>${esc(fmtDate(P.util.dayOfMs(x.start), { weekday: 'short', day: 'numeric', month: 'short' }))}<small>${fmtTime(x.start)}</small></td>
      <td>${ui.chip(p)}</td>
      <td>${esc(t ? st.taskLabel(t) : (x.taskId ? 'Deleted task' : 'General study'))}${x.note ? `<small>${esc(x.note)}</small>` : ''}</td>
      <td class="num">${fmtMin(x.minutes)}</td>
      <td><span class="badge">${esc(x.mode)}</span></td></tr>`;
  }).join('');

  el.innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">Your study time</div><h1>Stats</h1></div>
      <div class="stat-row">
        <div class="stat"><b>${fmtMin(weekTotal)}</b><span>this week</span></div>
        <div class="stat"><b>${streak} day${streak === 1 ? '' : 's'}</b><span>streak</span></div>
        <div class="stat"><b>${fmtMin(allMin)}</b><span>all time</span></div>
      </div>
    </div>
    <div class="cols">
      <section class="panel grow">
        <div class="panel-head"><h2>Last 14 days</h2><span class="muted small">hover a day for its total</span></div>
        ${chart}
      </section>
      <section class="panel side-col">
        <div class="panel-head"><h2>This week by project</h2></div>
        ${projectBars}
      </section>
    </div>
    <section class="panel">
      <div class="panel-head"><h2>Session log</h2>
        <button class="btn ghost small" data-act="add-session">${ui.icon('plus')}Add a session by hand</button></div>
      ${log.length ? `<table class="log"><thead><tr><th>When</th><th>Project</th><th>Task</th><th class="num">Time</th><th>How</th></tr></thead><tbody>${rows}</tbody></table>
        ${log.length > limit ? `<button class="btn ghost small" data-act="log-more">Show more (${log.length - limit} older)</button>` : ''}`
        : '<p class="muted small">Sessions appear here when you use the timer. Click one to fix it.</p>'}
    </section>`;
  ui.bindTips(el);

  function niceTicks(max) {
    const steps = [30, 60, 120, 180, 240, 360, 480, 600];
    const step = steps.find(s => max / s <= 4) || 120;
    const out = [];
    for (let v = 0; v < max + step; v += step) { out.push(v); if (v >= max) break; }
    return out;
  }
};
