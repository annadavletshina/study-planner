/* Small helpers shared by every file. Dates are local 'YYYY-MM-DD' strings. */
window.P = window.P || {};

P.util = (function () {
  const pad = n => String(n).padStart(2, '0');

  function iso(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function parse(s) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const today = () => iso(new Date());
  function addDays(s, n) {
    const d = parse(s);
    d.setDate(d.getDate() + n);
    return iso(d);
  }
  /** Monday of the week containing s. */
  function weekStart(s) {
    const d = parse(s || today());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return iso(d);
  }
  function daysUntil(s) {
    return Math.round((parse(s) - parse(today())) / 86400000);
  }
  function fmtDate(s, opts) {
    return parse(s).toLocaleDateString('en-GB', opts || { weekday: 'short', day: 'numeric', month: 'short' });
  }
  function fmtMin(m) {
    m = Math.round(m || 0);
    if (m < 60) return m + 'm';
    const h = Math.floor(m / 60), r = m % 60;
    return r ? h + 'h ' + r + 'm' : h + 'h';
  }
  function fmtClock(ms) {
    const t = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s);
  }
  function fmtTime(ms) {
    return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }
  function dayOfMs(ms) { return iso(new Date(ms)); }
  function dayBounds(s) {
    const a = parse(s).getTime();
    return [a, parse(addDays(s, 1)).getTime()];
  }
  function dueLabel(s) {
    const n = daysUntil(s);
    if (n < -1) return (-n) + ' days overdue';
    if (n === -1) return '1 day overdue';
    if (n === 0) return 'due today';
    if (n === 1) return 'tomorrow';
    return 'in ' + n + ' days';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function safeUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    return u;
  }
  function lines(text) {
    return String(text || '').split(/\r?\n/).map(l => l.replace(/^\s*(?:[-*•–]|\d{1,2}[.)])\s+/, '').trim()).filter(Boolean);
  }

  return { iso, parse, today, addDays, weekStart, daysUntil, fmtDate, fmtMin, fmtClock, fmtTime,
           dayOfMs, dayBounds, dueLabel, esc, uid, safeUrl, lines, pad };
})();
