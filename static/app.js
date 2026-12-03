(() => {
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const shift = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
const fmtDate = s => new Date(s + 'T12:00').toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtDur = m => m >= 60 ? `${Math.floor(m/60)} h ${m%60} min` : `${m} min`;
const addMin = (t, n) => { const x = (toMin(t) + n) % 1440; return `${pad(Math.floor(x/60))}:${pad(x%60)}`; };
const hhmm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const say = t => { $('msg').textContent = t; setTimeout(() => $('msg').textContent = '', 3500); };

let data = [], editId = null;
let weights = [], wEditId = null, wManual = false;
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const BK = 'teti-baby-v1';   // bebé de este dispositivo: { name, code }
let baby = null;
try { baby = JSON.parse(localStorage.getItem(BK)); } catch {}
const setBaby = b => { baby = b; try { b ? localStorage.setItem(BK, JSON.stringify(b)) : localStorage.removeItem(BK); } catch {} };
const api = async (path, method = 'GET', body) => {
  const headers = { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(baby ? { 'X-Baby-Code': baby.code } : {}) };
  const r = await fetch('api/' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(r.status);
  return r.status === 204 ? null : r.json();
};
async function load() {
  if (!baby) return;
  try { data = await api('feedings'); $('offline').hidden = true; }
  catch (e) {
    if (e.message === '401') { leaveBaby('El código de este bebé ya no es válido.'); return; }
    $('offline').hidden = false;
  }
  try { weights = await api('weights'); } catch (e) { /* backend viejo sin pesos: se ignora */ }
  renderHero();
}
async function refresh() {
  if (document.hidden || !baby) return;
  await load();
  if ($('stats').classList.contains('active') && !$('fullDlg').open && !$('wFullDlg').open) renderStats();
}
const sorted = () => [...data].sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
const span = r => { let d = toMin(r.end) - toMin(r.start); if (d < 0) d += 1440; return d; };
const secs = r => r.type !== 'teti' ? 0 : r.laps && r.laps.length ? r.laps.reduce((a, b) => a + b, 0) : span(r) * 60;
const dur = r => Math.round(secs(r) / 60);
const startDT = r => new Date(`${r.date}T${r.start}:00`);
const endDT = r => r.type === 'teti' ? new Date(startDT(r).getTime() + span(r) * 60000) : startDT(r);

/* Tabs */
document.querySelectorAll('.tab').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === b));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === b.dataset.tab));
  if (b.dataset.tab === 'stats') renderStats();
});

/* Formulario */
const typeVal = () => document.querySelector('input[name=type]:checked').value;
let manual = false, extract = false;   // extract: en la pestaña de teti, cargar ml de leche extraída
const kind = () => { const v = typeVal(); return v === 'teti' && extract ? 'extraida' : v; };
function syncType() {
  const k = kind(), t = k === 'teti', ed = !!editId;
  $('stopwatch').hidden = !t || ed;
  $('extractBtn').hidden = typeVal() !== 'teti' || ed;
  $('extractBtn').textContent = extract ? 'Volver al cronómetro' : 'Cargar leche extraída (ml)';
  $('manualBtn').hidden = ed;
  $('manualBtn').textContent = t ? (manual ? 'Ocultar carga manual' : 'Cargar a mano') : (manual ? 'Usar fecha de hoy' : 'Fue en otro momento');
  $('form').hidden = t && !manual && !ed;
  $('when').hidden = !(manual || ed);
  if (!ed) $('formTitle').textContent = t ? 'Toma de teti: carga manual' : k === 'formula' ? 'Toma de leche de fórmula' : 'Leche de pecho extraída';
  $('saveBtn').textContent = ed ? 'Guardar cambios' : (t || manual) ? 'Guardar toma' : 'Registrar ahora';
  $('fTeti').hidden = !t; $('fFormula').hidden = t;
  $('m1').required = t; $('ml').required = !t;
  $('date').required = $('start').required = !$('when').hidden;
}
$('manualBtn').onclick = () => { manual = !manual; syncType(); };
$('extractBtn').onclick = () => { extract = !extract; manual = false; syncType(); };
document.querySelectorAll('input[name=type]').forEach(r => r.onchange = () => { manual = false; extract = false; syncType(); });

function resetForm() {
  editId = null; manual = false; extract = false; $('form').reset();
  $('date').value = todayStr();
  $('start').value = nowTime();
  $('cancelBtn').hidden = true; syncType();
}
$('cancelBtn').onclick = resetForm;

$('form').onsubmit = async e => {
  e.preventDefault();
  const type = kind();
  const rec = { id: editId || newId(), date: $('date').value, type };
  if (type === 'teti') {
    const m1 = +$('m1').value, m2 = +$('m2').value || 0;
    rec.start = $('start').value; rec.end = addMin(rec.start, m1 + m2);
    rec.laps = m2 ? [m1 * 60, m2 * 60] : [m1 * 60];
  } else { if (!manual && !editId) { rec.date = todayStr(); rec.start = nowTime(); }   // marca de tiempo del toque
    else rec.start = $('start').value;
    rec.ml = +$('ml').value; }
  // Una toma no puede ser del futuro: si es "de hoy" pero la hora todavía no pasó
  // (por ejemplo, a las 00:30 se carga una de las 23:30), en realidad fue ayer.
  let note = '';
  if (new Date(`${rec.date}T${rec.start}:00`).getTime() > Date.now() + 60000) {
    if (rec.date !== todayStr()) { $('msg').textContent = 'La fecha no puede ser futura.'; return; }
    rec.date = shift(rec.date, -1);
    note = ` Se guardó como de ayer: las ${rec.start} todavía no pasaron hoy.`;
  }
  const wasEdit = !!editId;
  try { await (wasEdit ? api('feedings/' + rec.id, 'PUT', rec) : api('feedings', 'POST', rec)); }
  catch { $('msg').textContent = 'No se pudo guardar. Revisá la conexión e intentá de nuevo.'; return; }
  await load();
  resetForm();
  $('msg').textContent = (wasEdit ? 'Toma actualizada ✓' : 'Toma guardada ✓') + note;
  setTimeout(() => $('msg').textContent = '', note ? 6000 : 2500);
};

function edit(id) {
  const r = data.find(x => x.id === id); if (!r) return;
  editId = id;
  document.querySelector('.tab[data-tab=entry]').click();
  $('date').value = r.date;
  $(r.type === 'formula' ? 't-formula' : 't-teti').checked = true; extract = r.type === 'extraida';
  if (r.type === 'teti') {
    $('start').value = r.start;
    const l = r.laps && r.laps.length ? r.laps : [span(r) * 60];
    const rest = l.slice(1).reduce((a, b) => a + b, 0);
    $('m1').value = Math.max(1, Math.round(l[0] / 60));
    $('m2').value = rest ? Math.max(1, Math.round(rest / 60)) : '';
  }
  else { $('start').value = r.start; $('ml').value = r.ml; }
  $('formTitle').textContent = 'Editar toma';
  $('saveBtn').textContent = 'Guardar cambios';
  $('cancelBtn').hidden = false; syncType();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
async function del(id) {
  if (!confirm('¿Borrar esta toma?')) return;
  try { await api('feedings/' + id, 'DELETE'); } catch { alert('No se pudo borrar. Revisá la conexión.'); return; }
  await load(); renderStats(); renderFull();
}

/* Listas */
const KIND = { teti: { name: 'Teti', letter: 'T' }, formula: { name: 'Fórmula', letter: 'F' }, extraida: { name: 'Leche extraída', letter: 'E' } };
function itemHTML(r) {
  const t = r.type === 'teti';
  const main = t ? `Teti · ${fmtDur(dur(r))}` : `${KIND[r.type].name} · ${r.ml} ml`;
  const sub = t ? `${r.start} a ${r.end}${r.laps && r.laps.length > 1 ? ' · ' + r.laps.map(l => Math.round(l / 60)).join(' + ') + ' min' : ''}` : `desde ${r.start}`;
  return `<li class="item"><div class="dot ${r.type}">${KIND[r.type].letter}</div>
    <div class="main"><b>${main}</b><span>${fmtDate(r.date)} · ${sub}</span></div>
    <button data-edit="${r.id}">Editar</button><button class="del" data-del="${r.id}">Borrar</button></li>`;
}
function bindList(el) {
  el.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { $('fullDlg').close(); edit(b.dataset.edit); });
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => del(b.dataset.del));
}
function renderRecent() {
  const date = $('statDate').value || todayStr();
  const l = sorted().filter(r => r.date === date).slice(0, 4);
  $('recent').innerHTML = l.length ? l.map(itemHTML).join('') : `<p class="empty">${data.length ? 'No hay tomas este día.' : 'Todavía no hay tomas. Cargá la primera en la pestaña “Cargar toma”.'}</p>`;
  bindList($('recent'));
}
function renderFull() {
  const l = sorted(); let day = '', h = '';
  l.forEach(r => { if (r.date !== day) { day = r.date; h += `${h ? '</ul>' : ''}<div class="dayh">${fmtDate(day)}</div><ul class="list">`; } h += itemHTML(r); });
  $('fullList').innerHTML = h ? h + '</ul>' : '<p class="empty">Sin registros.</p>';
  bindList($('fullList'));
}
$('fullBtn').onclick = () => { renderFull(); $('fullDlg').showModal(); };
$('closeDlg').onclick = () => $('fullDlg').close();

/* Métricas */
function dayStats(date) {
  const rs = data.filter(r => r.date === date).sort((a, b) => a.start.localeCompare(b.start));
  const te = rs.filter(r => r.type === 'teti'), fo = rs.filter(r => r.type === 'formula'), ex = rs.filter(r => r.type === 'extraida');
  const min = Math.round(te.reduce((s, r) => s + secs(r), 0) / 60), ml = fo.reduce((s, r) => s + r.ml, 0), mlEx = ex.reduce((s, r) => s + r.ml, 0);
  let gap = null;
  if (rs.length > 1) { let t = 0; for (let i = 1; i < rs.length; i++) t += toMin(rs[i].start) - toMin(rs[i-1].start); gap = Math.round(t / (rs.length - 1)); }
  return { rs, te, fo, ex, min, ml, mlEx, gap };
}
function renderMetrics() {
  const date = $('statDate').value || todayStr(), s = dayStats(date);
  $('metricsTitle').textContent = date === todayStr() ? 'Métricas de hoy' : 'Métricas del ' + fmtDate(date);
  const m = (v, l, c = '') => `<div class="m ${c}"><b>${v}</b><span>${l}</span></div>`;
  const h = m(s.te.length, 'Tomas de teti', 'p') + m(s.fo.length, 'Tomas de fórmula', 'b') +
    m(fmtDur(s.min), 'Tiempo de teti', 'p') + m(s.ml + ' ml', 'Fórmula total', 'b') +
    m(s.ex.length, 'Tomas de leche extraída', 'l') +
    m(s.gap !== null ? fmtDur(s.gap) : '—', 'Entre tomas (promedio)');
  $('metrics').innerHTML = h;
}
const setStatDate = v => { $('statDate').value = v; $('statDate2').value = v; renderStats(); };
for (const k of ['', '2']) {
  $('statDate' + k).onchange = e => setStatDate(e.target.value || todayStr());
  $('prevDay' + k).onclick = () => setStatDate(shift($('statDate').value || todayStr(), -1));
  $('nextDay' + k).onclick = () => setStatDate(shift($('statDate').value || todayStr(), 1));
  $('todayBtn' + k).onclick = () => setStatDate(todayStr());
}

/* Gráficos (SVG) */
function bars(el, labels, series, colors, unit = '') {
  const W = 320, H = 150, pb = 22, pt = 16, n = labels.length, bw = W / n;
  const totals = labels.map((_, i) => series.reduce((s, a) => s + a[i], 0));
  const max = Math.max(...totals, 1);
  let g = '';
  labels.forEach((l, i) => {
    let y = H - pb;
    series.forEach((a, k) => {
      const h = a[i] / max * (H - pb - pt);
      if (h > 0) g += `<rect x="${i*bw + bw*.2}" y="${y - h}" width="${bw*.6}" height="${h}" rx="4" fill="${colors[k]}"/>`;
      y -= h;
    });
    g += `<text x="${i*bw + bw/2}" y="${y - 4}" text-anchor="middle">${totals[i] ? totals[i] + unit : ''}</text>`;
    g += `<text x="${i*bw + bw/2}" y="${H - 6}" text-anchor="middle">${l}</text>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img">${g}</svg>`;
}
function renderCharts() {
  const end = $('statDate').value || todayStr();
  $('chartsTitle').textContent = end === todayStr() ? 'Últimos 7 días' : '7 días hasta el ' + fmtDate(end);
  const days = Array.from({ length: 7 }, (_, i) => shift(end, i - 6));
  const st = days.map(dayStats);
  const lab = days.map(d => new Date(d + 'T12:00').toLocaleDateString('es-AR', { weekday: 'short' }).slice(0, 3));
  bars($('chTomas'), lab, [st.map(s => s.te.length), st.map(s => s.fo.length), st.map(s => s.ex.length)], ['#f4a9bd', '#8cc7ea', '#b9a5ea']);
  bars($('chMin'), lab, [st.map(s => s.min)], ['#f4a9bd']);
  bars($('chMl'), lab, [st.map(s => s.ml), st.map(s => s.mlEx)], ['#8cc7ea', '#b9a5ea']);
}
function renderStats() { renderRecent(); renderMetrics(); renderCharts(); renderWeights(); }

/* Última toma (teti, fórmula o leche extraída, cruzando días) */
const ALERT_MIN = 180;   // a partir de acá el indicador queda en rojo
// Colores por tramo: [desde el minuto, color 1, color 2, texto, borde]
const TINTS = [
  [0,   '#bfe8c8', '#8fd4a0', '#1d3b27', '#5cb872'],   // 1.ª hora: verde
  [60,  '#fbd7a6', '#f7b267', '#4a2a0a', '#e8913a'],   // 2.ª hora: naranja
  [120, '#f59a9a', '#ef7b7b', '#2b1212', '#e05a5a'],   // 3.ª hora en adelante: rojo
];
function heroTint(m) {
  const h = $('hero');
  if (m < 0) { h.removeAttribute('style'); h.classList.remove('late'); return; }
  const [, a, b, ink, line] = [...TINTS].reverse().find(t => m >= t[0]);
  h.style.background = `linear-gradient(135deg, ${a}, ${b})`;
  h.style.color = ink;
  h.style.borderColor = line;
  h.classList.toggle('late', m >= ALERT_MIN);   // el latido empieza a las 3 h
}

function renderHero() {
  const now = Date.now();
  let last = null, t = 0;
  data.forEach(r => { const e = startDT(r).getTime(); if (e <= now + 60000 && e > t) { t = e; last = r; } });
  if (!last) { heroTint(-1); $('heroNext').textContent = ''; $('heroTime').textContent = '—'; $('heroSub').textContent = 'Todavía no hay tomas cargadas'; return; }
  const m = Math.floor((now - t) / 60000);
  heroTint(Math.max(0, m));
  $('heroTime').textContent = m < 1 ? 'recién' : 'hace ' + fmtDur(m);
  const nt = new Date(t + ALERT_MIN * 60000), future = nt.getTime() > now;
  const day = ymd(nt) === todayStr() ? '' : future ? ' (mañana)' : ' (ayer)';
  $('heroNext').textContent = (future ? 'Próxima toma: ' : 'Toca desde las ') + hhmm(nt) + day;
  $('heroSub').textContent = last.type === 'teti'
    ? `Teti · ${fmtDur(dur(last))} · ${last.start} a ${last.end}`
    : `${KIND[last.type].name} · ${last.ml} ml · ${last.start}`;
}

/* Cronómetro: se guarda con marcas de tiempo, así sobrevive a bloquear el celular */
const TK = 'teti-timer-v1';
const blank = () => ({ startTs: 0, endTs: 0, acc: 0, seg: 0, marks: [] });
let sw = blank();
try { sw = { ...sw, ...JSON.parse(localStorage.getItem(TK)) }; } catch {}
const swSave = () => { try { localStorage.setItem(TK, JSON.stringify(sw)); } catch {} };
const elapsed = () => sw.acc + (sw.seg ? Date.now() - sw.seg : 0);
const clock = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600); return `${h ? h + ':' : ''}${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`; };
function swRender() {
  const el = elapsed(), running = !!sw.seg;
  $('swTime').textContent = clock(el);
  $('swMain').textContent = running ? 'Pausar' : el ? 'Reanudar' : 'Iniciar';
  $('swMain').classList.toggle('on', running);
  const lastMark = sw.marks.length ? sw.marks[sw.marks.length - 1] : 0;
  $('swLap').disabled = !el || sw.marks.length >= 5 || (!running && el <= lastMark);
  $('swSave').disabled = $('swReset').disabled = !el;
  const cuts = [...sw.marks, el];
  $('swLaps').innerHTML = el ? cuts.map((c, i) => `<li><span>Vuelta ${i + 1}${i === cuts.length - 1 && running ? ' · en curso' : ''}</span><b>${clock(c - (cuts[i - 1] || 0))}</b></li>`).join('') : '';
}
$('swMain').onclick = () => {
  if (sw.seg) { sw.acc += Date.now() - sw.seg; sw.seg = 0; sw.endTs = Date.now(); }
  else { if (!sw.startTs) sw.startTs = Date.now(); sw.seg = Date.now(); }
  swSave(); swRender();
};
$('swLap').onclick = () => { sw.marks.push(elapsed()); swSave(); swRender(); };
$('swReset').onclick = () => { if (confirm('¿Reiniciar el cronómetro sin guardar?')) { sw = blank(); swSave(); swRender(); } };
$('swSave').onclick = async () => {
  const total = elapsed(), cuts = [...sw.marks, total];
  const laps = cuts.map((c, i) => Math.round((c - (cuts[i - 1] || 0)) / 1000)).filter(s => s > 0);
  if (total < 5000 || !laps.length) { say('Muy corto para guardar. Podés reiniciarlo.'); return; }
  const st = new Date(sw.startTs), en = new Date(sw.seg ? Date.now() : sw.endTs);
  const rec = { id: newId(), date: ymd(st), type: 'teti', start: hhmm(st), end: hhmm(en), laps };
  try { await api('feedings', 'POST', rec); }
  catch { say('No se pudo guardar. El cronómetro sigue acá: probá de nuevo.'); return; }
  sw = blank(); swSave(); swRender();
  await load();
  say(`Toma guardada ✓ ${fmtDur(Math.max(1, Math.round(laps.reduce((a, b) => a + b) / 60)))}`);
};
setInterval(() => { if (sw.seg && !document.hidden) swRender(); }, 250);
setInterval(renderHero, 20000);
document.addEventListener('visibilitychange', () => { swRender(); renderHero(); });

/* Tema claro / oscuro (el tema inicial lo pone el script del <head>) */
const THK = 'teti-theme', THEME_COLOR = { light: '#fdf6ec', dark: '#0f0e13' };
function paintTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  const b = $('themeBtn'), dark = t === 'dark', label = dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  b.setAttribute('aria-pressed', String(dark)); b.setAttribute('aria-label', label); b.title = label;
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = THEME_COLOR[t];
}
paintTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
$('themeBtn').onclick = () => {
  const t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  paintTheme(t); try { localStorage.setItem(THK, t); } catch {}
};

/* Diálogos de ayuda e información (se abren desde la configuración) */
$('helpBtn').onclick = () => $('helpDlg').showModal();
$('infoBtn').onclick = () => $('infoDlg').showModal();
$('settingsBtn').onclick = () => $('settingsDlg').showModal();
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
[$('helpDlg'), $('infoDlg'), $('settingsDlg')].forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

/* Bebé: crear, unirse con código, compartir, renombrar y salir */
const wmsg = t => { $('welcomeMsg').textContent = t; };
function showWelcome(msg = '') {
  $('welcome').hidden = false; $('appMain').hidden = true; $('tabs').hidden = true; $('babyName').hidden = true; $('babySection').hidden = true;
  wmsg(msg);
}
function showBaby() {
  $('babyName').textContent = $('settingsName').textContent = baby.name; $('babyName').hidden = false;
  $('babyCode').textContent = baby.code; $('babySection').hidden = false;
}
function enter(b) {
  setBaby({ name: b.name, code: b.code }); data = []; weights = [];
  $('welcome').hidden = true; $('appMain').hidden = false; $('tabs').hidden = false; showBaby();
  document.querySelector('.tab[data-tab=entry]').click();
  resetForm(); load().then(renderStats);
}
function leaveBaby(msg = '') { if ($('settingsDlg').open) $('settingsDlg').close(); setBaby(null); data = []; weights = []; sw = blank(); swSave(); swRender(); showWelcome(msg); }
$('createBtn').onclick = async () => {
  try { enter(await api('babies', 'POST', { name: $('newName').value.trim() })); }
  catch { wmsg('No se pudo crear el bebé. Revisá la conexión.'); }
};
$('joinBtn').onclick = async () => {
  const code = $('joinCode').value.trim();
  if (!code) { wmsg('Escribí el código.'); return; }
  const prev = baby; baby = { code };
  try { enter(await api('baby')); }
  catch (e) { baby = prev; wmsg(e.message === '401' ? 'Ese código no existe. Revisalo e intentá de nuevo.' : e.message === '429' ? 'Demasiados intentos. Esperá unos minutos.' : 'No se pudo conectar con el servidor.'); }
};
$('renameBtn').onclick = async () => {
  const n = (prompt('Nombre del bebé', baby.name) || '').trim();
  if (!n) return;
  try { const b = await api('baby', 'PUT', { name: n }); setBaby({ name: b.name, code: b.code }); showBaby(); }
  catch { alert('No se pudo cambiar el nombre. Revisá la conexión.'); }
};
$('leaveBtn').onclick = () => { if (confirm('Vas a cerrar sesión en este celular. Para volver a entrar vas a necesitar su código. ¿Seguro?')) leaveBaby(); };
// Devuelve true si se copió. Por HTTP plano no existe navigator.clipboard, así que se usa
// un <textarea> temporal; tiene que vivir DENTRO del diálogo abierto, porque el resto de la
// página queda inerte mientras hay un diálogo modal y ahí no se puede seleccionar nada.
async function copyText(t, host) {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(t); return true; }
  } catch {}
  const a = document.createElement('textarea');
  a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
  (host || document.body).appendChild(a);
  a.focus(); a.select(); a.setSelectionRange(0, t.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  a.remove();
  return ok;
}
const TICK = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
$('copyLink').onclick = async e => {
  const b = e.currentTarget, old = b.innerHTML, msg = $('copyMsg');
  const ok = await copyText(baby.code, b.closest('dialog'));
  if (ok) { b.innerHTML = TICK; b.title = '¡Copiado!'; msg.textContent = ''; }
  else {
    // Último recurso: dejar el código seleccionado para copiarlo a mano (mantener presionado → Copiar)
    const r = document.createRange(); r.selectNodeContents($('babyCode'));
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    msg.textContent = 'No se pudo copiar solo. El código quedó seleccionado: mantené presionado y elegí “Copiar”.';
  }
  setTimeout(() => { b.innerHTML = old; b.title = 'Copiar código'; }, 1800);
};

/* Copia de seguridad en CSV: separador ";" y UTF-8 con BOM, para que Excel en español lo abra bien */
const TIPO = { teti: 'Teti', formula: 'Fórmula', extraida: 'Leche extraída' };
const csvCell = v => { v = v == null ? '' : String(v); return /[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
const slug = t => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const keyOf = r => [r.date, r.type, r.start, r.type === 'teti' ? r.end : '', r.type === 'teti' ? '' : r.ml].join('|');
const hash = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

function toCSV(rows, ws = []) {
  const list = [...rows].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const nl = Math.max(2, ...list.map(r => (r.laps ? r.laps.length : 0)));
  const head = ['Fecha', 'Tipo', 'Hora de inicio', 'Hora de fin', 'Duración (min)',
    ...Array.from({ length: nl }, (_, i) => `Vuelta ${i + 1} (min)`), 'Mililitros', 'Peso (kg)'];
  const lines = list.map(r => {
    const t = r.type === 'teti', laps = (t && r.laps) || [];
    return [r.date, TIPO[r.type] || r.type, r.start, t ? r.end : '', t ? dur(r) : '',
      ...Array.from({ length: nl }, (_, i) => laps[i] ? Math.max(1, Math.round(laps[i] / 60)) : ''), t ? '' : r.ml, ''];
  });
  const wl = [...ws].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .map(w => [w.date, 'Peso', '', '', '', ...Array.from({ length: nl }, () => ''), '', kg3(w.grams)]);
  lines.push(...wl);
  return '﻿' + [head, ...lines].map(l => l.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
$('exportBtn').onclick = () => {
  if (!data.length && !weights.length) { alert('Todavía no hay datos para descargar.'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([toCSV(data, weights)], { type: 'text/csv;charset=utf-8' }));
  a.download = `teti-${slug(baby && baby.name) || 'app'}-${todayStr()}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};

function parseCSV(text) {
  const first = text.split(/\r?\n/, 1)[0];
  const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}
function fromCSV(rows) {
  const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const head = (rows[0] || []).map(norm), col = n => head.indexOf(n);
  const [cF, cT, cI, cE, cM, cP] = ['fecha', 'tipo', 'hora de inicio', 'hora de fin', 'mililitros', 'peso (kg)'].map(col);
  const cL = head.map((h, i) => /^vuelta \d+/.test(h) ? i : -1).filter(i => i >= 0);
  if (cF < 0 || cT < 0 || cI < 0) throw new Error('columnas');
  const fixT = t => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '').trim()); return m && +m[1] < 24 && +m[2] < 60 ? `${pad(+m[1])}:${m[2]}` : null; };
  const fixD = t => { t = String(t || '').trim(); let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t); if (m) return t;
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t); return m ? `${m[3]}-${pad(+m[2])}-${pad(+m[1])}` : null; };
  const num = t => { const n = parseInt(String(t || '').trim().replace(',', '.'), 10); return Number.isFinite(n) ? n : 0; };
  const recs = [], wrecs = []; let skipped = 0;
  rows.slice(1).forEach(r => {
    const date = fixD(r[cF]), start = fixT(r[cI]), k = norm(r[cT]);
    if (k.startsWith('peso')) {
      const kg = parseFloat(String(cP >= 0 ? r[cP] : '').trim().replace(',', '.')), grams = Math.round(kg * 1000);
      if (!date || !(grams >= 300 && grams <= 30000)) { skipped++; return; }
      wrecs.push({ id: 'csv-w-' + hash(date + '|' + grams), date, time: '12:00', grams }); return;
    }
    const type = k.startsWith('teti') ? 'teti' : k.startsWith('formula') ? 'formula' : k.includes('extra') ? 'extraida' : null;
    if (!date || !start || !type) { skipped++; return; }
    let rec;
    if (type === 'teti') {
      const laps = cL.map(i => num(r[i]) * 60).filter(s => s > 0 && s <= 43200).slice(0, 6);
      let end = cE >= 0 ? fixT(r[cE]) : null;
      if (!end && laps.length) end = addMin(start, Math.round(laps.reduce((x, y) => x + y, 0) / 60));
      if (!end) { skipped++; return; }
      rec = { date, type, start, end, ml: null, laps: laps.length ? laps : null };
    } else {
      const ml = cM >= 0 ? num(r[cM]) : 0;
      if (ml < 1 || ml > 1000) { skipped++; return; }
      rec = { date, type, start, end: null, ml, laps: null };
    }
    rec.id = 'csv-' + hash(keyOf(rec));
    recs.push(rec);
  });
  return { recs, wrecs, skipped };
}
$('importFile').onchange = async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try {
    const text = (await file.text()).replace(/^﻿/, '');
    let recs, wrecs = [], skipped = 0, dups = 0;
    if (text.trimStart().startsWith('[')) { recs = JSON.parse(text); if (!Array.isArray(recs)) throw 0; }   // copias viejas en JSON
    else {
      ({ recs, wrecs, skipped } = fromCSV(parseCSV(text)));
      const have = new Set(data.map(keyOf));
      const nuevas = recs.filter(r => !have.has(keyOf(r))); dups = recs.length - nuevas.length; recs = nuevas;
      const haveW = new Set(weights.map(w => w.date + '|' + w.grams));
      const nw = wrecs.filter(w => !haveW.has(w.date + '|' + w.grams));
      dups += wrecs.length - nw.length; wrecs = nw;
    }
    const yaEst = dups ? ` ${dups} ya ${dups === 1 ? 'estaba cargado' : 'estaban cargados'}.` : '';
    const omit = skipped ? ` Se ${skipped === 1 ? 'omitió 1 fila' : `omitieron ${skipped} filas`} con datos incompletos.` : '';
    if (!recs.length && !wrecs.length) { alert('No hay datos nuevos para importar.' + yaEst + omit); return; }
    for (let i = 0; i < recs.length; i += 1000) await api('feedings/bulk', 'POST', recs.slice(i, i + 1000));   // en tandas: el servidor acepta hasta 2000 por envío
    for (const w of wrecs) { try { await api('weights', 'POST', w); } catch (err) { if (err.message !== '409') throw err; } }
    await load(); renderStats();
    const partes = [];
    if (recs.length) partes.push(recs.length === 1 ? '1 toma' : `${recs.length} tomas`);
    if (wrecs.length) partes.push(wrecs.length === 1 ? '1 peso' : `${wrecs.length} pesos`);
    alert('Se importó ' + partes.join(' y ') + '.' + yaEst + omit);
  } catch { alert('El archivo no es una copia válida'); }
};

/* Peso */
const kg3 = g => (g / 1000).toFixed(3).replace('.', ',');
const wSay = t => { $('wmsg').textContent = t; setTimeout(() => $('wmsg').textContent = '', 3500); };
const wSorted = () => [...weights].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
function wSync() {
  const open = wManual || wEditId;
  $('wWhen').hidden = !open;
  $('wSave').textContent = wEditId ? 'Guardar cambios' : wManual ? 'Guardar peso' : 'Registrar ahora';
  $('wManual').textContent = wManual ? 'Usar fecha actual' : 'Fue en otro momento';
  $('wManual').hidden = !!wEditId;
  $('wCancel').hidden = !wEditId;
  $('wTitle').textContent = wEditId ? 'Editar peso' : 'Registrar peso';
}
function wReset() {
  wEditId = null; wManual = false; $('wkg').value = '';
  $('wdate').value = todayStr(); wSync();
}
$('wManual').onclick = () => {
  wManual = !wManual;
  if (wManual) $('wdate').value = todayStr();
  wSync();
};
$('wCancel').onclick = wReset;
$('wForm').onsubmit = async e => {
  e.preventDefault();
  const kg = parseFloat($('wkg').value.replace(',', '.')), grams = Math.round(kg * 1000);
  if (!isFinite(kg) || grams < 300 || grams > 30000) { wSay('Ingresá un peso entre 0,300 y 30 kg.'); return; }
  if (Math.abs(kg * 1000 - grams) > 1e-6) { wSay('Usá hasta 3 decimales (por ejemplo 3,456).'); return; }
  const open = wManual || wEditId;
  const date = open ? $('wdate').value : todayStr();
  if (!date) { wSay('Completá la fecha.'); return; }
  if (date > todayStr()) { wSay('La fecha no puede ser futura.'); return; }
  // La hora no se muestra: sirve solo para ordenar varios pesos del mismo día.
  const old = wEditId && weights.find(x => x.id === wEditId);
  const time = old ? old.time : date === todayStr() ? nowTime() : '12:00';
  const rec = { id: wEditId || newId(), date, time, grams };
  try { await api(wEditId ? 'weights/' + wEditId : 'weights', wEditId ? 'PUT' : 'POST', rec); }
  catch { wSay('No se pudo guardar. Revisá la conexión.'); return; }
  wReset(); await load(); renderWeights(); wSay('Peso guardado ✓');
};
function wEdit(id) {
  const w = weights.find(x => x.id === id); if (!w) return;
  wEditId = id; wManual = false;
  $('wkg').value = kg3(w.grams); $('wdate').value = w.date; wSync();
  document.querySelector('.tab[data-tab=weight]').click();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
async function wDel(id) {
  if (!confirm('¿Borrar este peso?')) return;
  try { await api('weights/' + id, 'DELETE'); } catch { alert('No se pudo borrar. Revisá la conexión.'); return; }
  await load(); renderWeights(); wRenderFull();
}
function wItemHTML(w, prev) {
  let delta = '';
  if (prev) { const d = w.grams - prev.grams; delta = ` · ${d >= 0 ? '+' : '−'}${Math.abs(d)} g`; }
  return `<li class="item"><span class="dot peso">kg</span><div class="main"><b>${kg3(w.grams)} kg</b><span>${fmtDate(w.date)}${delta}</span></div>` +
    `<button data-wedit="${w.id}">Editar</button><button class="del" data-wdel="${w.id}">Borrar</button></li>`;
}
function wRows(list, n) {
  const all = wSorted();
  return all.slice(0, n || all.length).map(w => wItemHTML(w, all[all.indexOf(w) + 1])).join('');
}
function wBind(el) {
  el.querySelectorAll('[data-wedit]').forEach(b => b.onclick = () => { $('wFullDlg').close(); wEdit(b.dataset.wedit); });
  el.querySelectorAll('[data-wdel]').forEach(b => b.onclick = () => wDel(b.dataset.wdel));
}
function wRenderFull() {
  $('wFullList').innerHTML = weights.length ? `<ul class="list">${wRows(weights)}</ul>` : '<p class="empty">Todavía no hay pesos cargados.</p>';
  wBind($('wFullList'));
}
$('wFullBtn').onclick = () => { wRenderFull(); $('wFullDlg').showModal(); };
$('wCloseDlg').onclick = () => $('wFullDlg').close();
function lineChart(el, pts) {
  if (!pts.length) { el.innerHTML = ''; return; }
  const W = 320, H = 190, L = 38, R = 20, T = 18, B = 26;
  const xs = pts.map(p => p.t), ys = pts.map(p => p.kg);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (y1 - y0 < 0.02) { y0 -= 0.05; y1 += 0.05; }
  const steps = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5];
  const step = steps.find(s => Math.ceil(y1 / s) - Math.floor(y0 / s) <= 4) || 5;
  const a = Math.floor(y0 / step), n = Math.ceil(y1 / step) - a;
  const lo = a * step, hi = (a + n) * step;
  const X = t => x1 === x0 ? (L + W - R) / 2 : L + (t - x0) / (x1 - x0) * (W - L - R);
  const Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const dec = step < 0.1 ? 2 : step < 1 ? 1 : 0;
  let g = '';
  for (let i = 0; i <= n; i++) {
    const v = lo + i * step, y = Y(v);
    g += `<line class="wgrid" x1="${L}" x2="${W - R}" y1="${y}" y2="${y}"/><text x="${L - 5}" y="${y + 3}" text-anchor="end">${v.toFixed(dec).replace('.', ',')}</text>`;
  }
  const dm = t => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1}`; };
  let xl = `<text x="${X(x0)}" y="${H - 8}" text-anchor="${x1 === x0 ? 'middle' : 'start'}">${dm(x0)}</text>`;
  if (x1 - x0 >= 3 * 864e5) xl += `<text x="${X((x0 + x1) / 2)}" y="${H - 8}" text-anchor="middle">${dm((x0 + x1) / 2)}</text>`;
  if (x1 > x0) xl += `<text x="${X(x1)}" y="${H - 8}" text-anchor="end">${dm(x1)}</text>`;
  const line = pts.map(p => `${X(p.t)},${Y(p.kg)}`).join(' ');
  const dots = pts.map(p => `<circle class="wdot" cx="${X(p.t)}" cy="${Y(p.kg)}" r="3.5"><title>${kg3(p.kg * 1000)} kg · ${dm(p.t)}</title></circle>`).join('');
  const lab = (p, anchor) => `<text class="wval" x="${X(p.t) + (anchor === 'start' ? 6 : 0)}" y="${Y(p.kg) - 8}" text-anchor="${anchor}">${kg3(p.kg * 1000)}</text>`;
  let vals = lab(pts[pts.length - 1], pts.length > 1 ? 'end' : 'middle');
  if (pts.length > 1) vals = lab(pts[0], 'start') + vals;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución del peso en kilos">${g}${xl}<polyline class="wline" points="${line}"/>${dots}${vals}</svg>`;
}
function renderWeights() {
  const all = wSorted();
  $('wRecent').innerHTML = all.length ? wRows(weights, 4) : '<li class="empty">Todavía no hay pesos cargados.</li>';
  wBind($('wRecent'));
  const pts = [...all].reverse().map(w => ({ t: new Date(`${w.date}T${w.time}:00`).getTime(), kg: w.grams / 1000 }));
  lineChart($('wChart'), pts);
}

$('statDate').value = $('statDate2').value = todayStr();
resetForm(); wReset(); swRender();
const hashCode = (location.hash.match(/codigo=([\w-]+)/i) || [])[1];
if (hashCode) { $('joinCode').value = hashCode; history.replaceState(null, '', location.pathname + location.search); }
if (baby) enter(baby); else showWelcome(hashCode ? 'Tenés una invitación: tocá “Unirme” para entrar.' : '');
setInterval(refresh, 10000);
document.addEventListener('visibilitychange', refresh);
})();
