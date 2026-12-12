/* Civis Lab: halaman Proyeksi data (TimesFM atau metode statistik). */
(() => {
  'use strict';
  const R = window.RASI;
  if (!R) return;
  const { el, svgEl, button, icon, api, toast, clean, fmt, short, formatDate, renderMarkdown } = R;
  const $ = (s, r = document) => r.querySelector(s);
  const page = $('#page-forecast');
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'];
  const MONTH_ALIAS = { may: 5, aug: 8, agt: 8, agus: 8, oct: 10, dec: 12, dess: 12 };
  const MONTH_LABEL = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const FREQ = {
    daily: { label: 'Harian', unit: 'hari', period: 7, h: 30 },
    weekly: { label: 'Mingguan', unit: 'minggu', period: 52, h: 12 },
    monthly: { label: 'Bulanan', unit: 'bulan', period: 12, h: 12 },
    quarterly: { label: 'Triwulanan', unit: 'triwulan', period: 4, h: 8 },
    yearly: { label: 'Tahunan', unit: 'tahun', period: 0, h: 5 },
    index: { label: 'Berurutan', unit: 'periode', period: 0, h: 6 }
  };
  const ENGINES = [['auto', 'Otomatis'], ['timesfm', 'TimesFM 2.5'], ['timesfm3', 'TimesFM 3.0'], ['baseline', 'Statistik']];
  const F = { list: [], cur: null, mode: 'list', draft: null, engine: null, busy: false, series: 0, explaining: false, poll: 0, loaded: false };

  /* ------------------------------------------------------------------ */
  /* Parsing                                                             */
  /* ------------------------------------------------------------------ */
  const roman = { i: 1, ii: 2, iii: 3, iv: 4 };
  function monthOf(word) {
    const w = word.toLowerCase().replace(/\./g, '');
    if (MONTH_ALIAS[w]) return MONTH_ALIAS[w];
    const i = MONTHS.findIndex((m) => w.startsWith(m)); if (i >= 0) return i + 1;
    const en = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].findIndex((m) => w.startsWith(m));
    return en >= 0 ? en + 1 : 0;
  }
  function parseDate(raw) {
    const s = String(raw || '').trim(); if (!s) return null;
    let m;
    const ok = (y, mo, d, kind) => (y >= 1800 && y <= 2300 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? { y, m: mo, d, kind } : null);
    if ((m = s.match(/^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?(?:[ T].*)?$/))) return ok(+m[1], +m[2], m[3] ? +m[3] : 1, m[3] ? 'day' : 'month');
    if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) return ok(+m[3], +m[2], +m[1], 'day');
    if ((m = s.match(/^(\d{1,2})[-/.](\d{4})$/))) return ok(+m[2], +m[1], 1, 'month');
    if ((m = s.match(/^(\d{4})\s*[-/ ]?\s*(?:q|t|tw|triwulan|kuartal|kw)\s*[-.]?\s*([1-4]|iv|i{1,3})$/i))) return ok(+m[1], ((+m[2] || roman[m[2].toLowerCase()]) - 1) * 3 + 1, 1, 'quarter');
    if ((m = s.match(/^(?:q|t|tw|triwulan|kuartal|kw)\s*[-.]?\s*([1-4]|iv|i{1,3})\s*[-/ ]?\s*(\d{4})$/i))) return ok(+m[2], ((+m[1] || roman[m[1].toLowerCase()]) - 1) * 3 + 1, 1, 'quarter');
    if ((m = s.match(/^(\d{1,2})\s+([a-z.]+)\s+(\d{4})$/i)) && monthOf(m[2])) return ok(+m[3], monthOf(m[2]), +m[1], 'day');
    if ((m = s.match(/^([a-z.]+)[\s-]+(\d{4}|\d{2})$/i)) && monthOf(m[1])) { const y = +m[2] < 100 ? 2000 + +m[2] : +m[2]; return ok(y, monthOf(m[1]), 1, 'month'); }
    if ((m = s.match(/^(\d{4})[\s-]+([a-z.]+)$/i)) && monthOf(m[2])) return ok(+m[1], monthOf(m[2]), 1, 'month');
    if ((m = s.match(/^(\d{4})$/))) return ok(+m[1], 1, 1, 'year');
    return null;
  }
  const dayNo = (p) => Date.UTC(p.y, p.m - 1, p.d) / 864e5;
  function sepInfo(t) {
    const dots = (t.match(/\./g) || []).length, commas = (t.match(/,/g) || []).length;
    const after = (c) => t.length - t.lastIndexOf(c) - 1;
    return { dots, commas, dotAfter: dots ? after('.') : -1, commaAfter: commas ? after(',') : -1 };
  }
  function guessDecimal(values) {
    let dotVotes = 0, commaVotes = 0, dot3 = 0, comma3 = 0;
    for (const v of values) {
      const t = String(v).replace(/[^\d.,-]/g, ''); if (!t) continue;
      const k = sepInfo(t);
      if (k.dots && k.commas) { if (t.lastIndexOf(',') > t.lastIndexOf('.')) commaVotes += 2; else dotVotes += 2; }
      else if (k.dots > 1) commaVotes++;
      else if (k.commas > 1) dotVotes++;
      else if (k.dots === 1) { if (k.dotAfter === 3) dot3++; else dotVotes++; }
      else if (k.commas === 1) { if (k.commaAfter === 3) comma3++; else commaVotes++; }
    }
    if (dotVotes || commaVotes) return commaVotes > dotVotes ? ',' : '.';
    if (dot3 >= 3) return ',';
    if (comma3 >= 3) return '.';
    return dot3 ? '.' : ',';
  }
  function parseNum(raw, dec) {
    let t = String(raw ?? '').trim(); if (!t || /^[-–]$/.test(t)) return NaN;
    const neg = /^\(.*\)$/.test(t) || /^-/.test(t.replace(/^[^\d-]+/, ''));
    t = t.replace(/[^\d.,]/g, '');
    if (!t) return NaN;
    if (dec === ',') t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
    const n = parseFloat(t); return isNaN(n) ? NaN : neg ? -n : n;
  }

  function detectHeader(rows) {
    for (let i = 0; i < Math.min(12, rows.length - 1); i++) {
      const filled = rows[i].filter((c) => String(c).trim()).length;
      const next = rows[i + 1] || [];
      if (filled >= 2 && next.some((c) => !isNaN(parseNum(c, '.')) && String(c).trim())) return i;
    }
    return 0;
  }
  function columns(d) {
    const rows = d.rows, hi = d.headerRow;
    const width = Math.max(...rows.map((r) => r.length));
    const body = rows.slice(hi + 1);
    const cols = [];
    for (let c = 0; c < width; c++) {
      const name = clean(String((rows[hi] || [])[c] || '').trim()) || `Kolom ${c + 1}`;
      const vals = body.map((r) => String(r[c] ?? '').trim());
      const filled = vals.filter(Boolean);
      const dates = filled.filter((v) => parseDate(v)).length;
      const dec = guessDecimal(filled);
      const nums = filled.filter((v) => !isNaN(parseNum(v, dec))).length;
      cols.push({ i: c, name, vals, dec, dateShare: filled.length ? dates / filled.length : 0, numShare: filled.length ? nums / filled.length : 0, filled: filled.length });
    }
    return cols;
  }
  function transpose(rows) {
    const w = Math.max(...rows.map((r) => r.length));
    return Array.from({ length: w }, (_, c) => rows.map((r) => r[c] ?? ''));
  }
  function autoPick(d) {
    d.cols = columns(d);
    const dc = d.cols.find((c) => c.dateShare >= 0.7 && c.filled >= 3);
    d.dateCol = dc ? dc.i : -1;
    d.valueCols = new Set(d.cols.filter((c) => c.i !== d.dateCol && c.numShare >= 0.7 && c.filled >= 6 && !(c.dateShare >= 0.9 && /tahun|year|periode/i.test(c.name))).slice(0, 3).map((c) => c.i));
  }

  /* Builds aligned series, frequency and future periods from the draft. */
  function build(d) {
    const body = d.rows.slice(d.headerRow + 1);
    let points = body.map((r, k) => ({ k, raw: String(r[d.dateCol] ?? '').trim(), p: d.dateCol >= 0 ? parseDate(r[d.dateCol]) : null, r }));
    let freq = 'index', step = 1;
    if (d.dateCol >= 0) {
      points = points.filter((x) => x.p);
      if (points.length >= 2 && dayNo(points[0].p) > dayNo(points[points.length - 1].p)) points.reverse();
      const kinds = {}; points.forEach((x) => { kinds[x.p.kind] = (kinds[x.p.kind] || 0) + 1; });
      const kind = Object.keys(kinds).sort((a, b) => kinds[b] - kinds[a])[0];
      if (kind === 'year') freq = 'yearly'; else if (kind === 'quarter') freq = 'quarterly'; else if (kind === 'month') freq = 'monthly';
      else {
        const diffs = points.slice(1).map((x, i) => dayNo(x.p) - dayNo(points[i].p)).filter((v) => v > 0).sort((a, b) => a - b);
        const med = diffs.length ? diffs[diffs.length >> 1] : 1;
        if (med <= 1.5) freq = 'daily'; else if (med <= 8) freq = 'weekly'; else if (med <= 32) freq = 'monthly'; else if (med <= 95) freq = 'quarterly'; else if (med <= 370) freq = 'yearly'; else { freq = 'daily'; step = med; }
        if (freq === 'daily' && med > 1.5) step = med; else if (freq === 'weekly') step = 7;
      }
    }
    const key = (p) => (freq === 'yearly' ? `${p.y}` : freq === 'quarterly' ? `${p.y}-Q${Math.ceil(p.m / 3)}` : freq === 'monthly' ? `${p.y}-${String(p.m).padStart(2, '0')}` : `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`);
    const labels = points.map((x, i) => (x.p ? key(x.p) : String(i + 1)));
    const series = [...d.valueCols].map((c) => {
      const col = d.cols.find((x) => x.i === c);
      const dates = [], values = []; let skipped = 0;
      points.forEach((x, i) => { const v = parseNum(x.r[c], col.dec); if (isNaN(v)) { skipped++; return; } dates.push(labels[i]); values.push(v); });
      return { name: col.name, dates, values, skipped };
    });
    const last = points.length ? points[points.length - 1].p : null;
    const future = (h) => {
      const out = [];
      for (let k = 1; k <= h; k++) {
        if (!last) { out.push(String(points.length + k)); continue; }
        if (freq === 'yearly') out.push(`${last.y + k}`);
        else if (freq === 'quarterly' || freq === 'monthly') {
          const add = freq === 'quarterly' ? 3 * k : k; const t = (last.m - 1) + add; const y = last.y + Math.floor(t / 12), m = (t % 12) + 1;
          out.push(freq === 'quarterly' ? `${y}-Q${Math.ceil(m / 3)}` : `${y}-${String(m).padStart(2, '0')}`);
        } else { const dt = new Date(Date.UTC(last.y, last.m - 1, last.d) + k * step * 864e5); out.push(dt.toISOString().slice(0, 10)); }
      }
      return out;
    };
    return { freq, series, future, n: points.length, first: labels[0], last: labels[labels.length - 1] };
  }
  function nice(label) {
    const s = String(label);
    let m;
    if ((m = s.match(/^(\d{4})-(\d{2})$/))) return `${MONTH_LABEL[+m[2] - 1]} ${m[1]}`;
    if ((m = s.match(/^(\d{4})-Q([1-4])$/))) return `T${m[2]} ${m[1]}`;
    if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return `${+m[3]} ${MONTH_LABEL[+m[2] - 1]} ${m[1]}`;
    return s;
  }
  const num = (v, unit) => {
    if (v == null || !isFinite(v)) return '-';
    const a = Math.abs(v); const d = a >= 1000 ? 0 : a >= 100 ? 1 : 2;
    return `${v.toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: 0 })}${unit ? ` ${unit}` : ''}`;
  };
  const pct = (v) => (v == null || !isFinite(v) ? '-' : `${v > 0 ? '+' : ''}${v.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`);

  /* ------------------------------------------------------------------ */
  /* Data loading                                                        */
  /* ------------------------------------------------------------------ */
  async function load() {
    try { const d = await api('/api/forecasts'); F.list = d.forecasts || []; } catch (e) { F.list = []; }
    F.loaded = true; R.setForecasts(F.list);
  }
  async function loadEngine() {
    try { F.engine = await api('/api/forecast/engine'); } catch (e) { F.engine = null; }
    return F.engine;
  }
  async function openForecast(id) {
    try { F.cur = await api(`/api/forecasts/${id}`); F.mode = 'view'; F.series = 0; } catch (e) { toast(e.message, 'bad'); F.mode = 'list'; }
    render(); R.refreshRecent();
    const pg = document.getElementById('page-forecast'); if (pg) pg.scrollTop = 0;
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */
  function head(title, text, tools) {
    const h = el('header', 'page-head'); const t = el('div');
    t.append(el('h1', '', title)); if (text) t.append(el('p', '', text));
    h.append(t); if (tools) h.append(tools); return h;
  }
  function render() {
    const inner = el('div', 'page-inner');
    if (F.mode === 'edit') inner.append(...viewEdit());
    else if (F.mode === 'view' && F.cur) inner.append(...viewResult(F.cur));
    else inner.append(...viewList());
    page.replaceChildren(inner);
  }
  function engineText() {
    const e = F.engine; if (!e) return 'Memeriksa mesin proyeksi...';
    if (e.ready) return 'TimesFM 2.5 siap dipakai.';
    return 'TimesFM belum terpasang. Proyeksi memakai metode statistik sampai TimesFM dipasang di Pengaturan.';
  }
  function viewList() {
    const tools = el('div', 'head-tools'); tools.append(button('btn btn-primary', [icon('plus'), el('span', '', 'Proyeksi baru')], startNew));
    const out = [head('Proyeksi data', 'Perkirakan angka beberapa periode ke depan dari data runtut waktu, misalnya inflasi bulanan, produksi padi per triwulan, atau jumlah wisatawan.', tools)];
    const st = el('div', 'engine-note'); st.append(icon('info'), el('span', '', engineText()));
    if (F.engine && !F.engine.ready) st.append(button('link-btn', 'Pasang TimesFM', () => R.go('settings')));
    out.push(st);
    if (!F.list.length) {
      const e = el('div', 'group glass how');
      [['1', 'Siapkan tabel', 'Satu kolom tanggal atau periode, dan satu atau beberapa kolom angka. Format Excel atau CSV.'],
        ['2', 'Pilih kolom', 'Civis Lab mengenali tanggal, angka berformat Indonesia, dan frekuensi data secara otomatis.'],
        ['3', 'Baca hasilnya', 'Grafik, tabel, rentang ketidakpastian, uji akurasi, dan penjelasan sederhana dari AI.']].forEach(([n, t, x]) => {
        const r = el('div', 'how-row'); r.append(el('span', 'how-no', n)); const tx = el('div'); tx.append(el('b', '', t), el('p', '', x)); r.append(tx); e.append(r);
      });
      const go = el('div', 'how-go'); go.append(button('btn btn-primary', 'Mulai dengan data saya', startNew), button('btn btn-secondary', 'Coba data contoh', () => { startNew(); setTimeout(useSample, 0); }));
      e.append(go); out.push(e);
    } else out.push(table(true));
    return out;
  }
  function table(full) {
    const sec = el('section', 'home-sec');
    const h = el('div', 'sec-head'); h.append(el('h2', '', 'Proyeksi data'));
    if (!full) h.append(button('link-btn', 'Buat proyeksi', () => R.go('forecast', { create: true })));
    sec.append(h);
    const wrap = el('div', 'table-wrap glass');
    if (!F.list.length) { wrap.append(el('p', 'table-empty', 'Belum ada proyeksi. Unggah tabel Excel untuk membuat yang pertama.')); sec.append(wrap); return sec; }
    const t = el('table', 'table'); const th = el('thead'); const tr = el('tr');
    [['Judul', ''], ['Metode', ''], ['Seri', 'hide-sm'], ['Ke depan', 'hide-sm'], ['Dibuat', ''], ['', '']].forEach(([x, c]) => tr.append(el('th', c, x))); th.append(tr);
    const tb = el('tbody');
    F.list.forEach((f) => {
      const row = el('tr', 'row-link'); row.tabIndex = 0;
      const open = () => R.go('forecast', { id: f.id });
      row.addEventListener('click', open); row.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
      const tdT = el('td', 'td-title'); tdT.append(el('b', '', f.title)); if (f.unit) tdT.append(el('span', '', f.unit));
      const tdM = el('td'); tdM.append(el('span', `badge ${/TimesFM/.test(f.engine_label) ? 's-model' : 's-stat'}`, f.engine_label));
      const tdA = el('td', 'td-act'); tdA.append(button('icon-btn small', icon('trash'), (e) => { e.stopPropagation(); remove(f); }, 'Hapus proyeksi'));
      row.append(tdT, tdM, el('td', 'num hide-sm', String(f.series)), el('td', 'num hide-sm', `${f.horizon} periode`), el('td', 'num', formatDate(f.created_at)), tdA);
      tb.append(row);
    });
    t.append(th, tb); wrap.append(t); sec.append(wrap); return sec;
  }
  async function remove(f) {
    if (!(await R.askConfirm({ title: 'Hapus proyeksi ini?', text: `"${clean(f.title)}" beserta grafik, tabel, dan penjelasannya akan dihapus permanen.` }))) return;
    try { await api(`/api/forecasts/${f.id}`, { method: 'DELETE' }); if (F.cur && F.cur.id === f.id) { F.cur = null; F.mode = 'list'; } await load(); if (R.page() === 'forecast') render(); R.renderHome(); toast('Proyeksi dihapus.', 'ok'); }
    catch (e) { toast(e.message, 'bad'); }
  }

  /* Editor */
  function startNew() {
    F.mode = 'edit'; F.cur = null;
    F.draft = { name: '', rows: null, sheets: [], sheet: '', file: null, headerRow: 0, cols: [], dateCol: -1, valueCols: new Set(), title: '', unit: '', source: '', horizon: 0, engine: 'auto', backtest: true, transposed: false, paste: '', error: '' };
    render(); R.refreshRecent();
    if (!F.engine) loadEngine().then(() => { if (F.mode === 'edit') render(); });
  }
  async function readTable(body, name, sheet, paste) {
    const d = F.draft; d.error = ''; F.busy = true; render();
    try {
      const headers = { 'x-file-name': encodeURIComponent(name) };
      if (sheet) headers['x-sheet'] = encodeURIComponent(sheet);
      if (paste) headers['x-paste'] = '1';
      const r = await api('/api/table/extract', { method: 'POST', headers, body });
      d.rows = r.rows; d.sheets = r.sheets || []; d.sheet = r.sheet || ''; d.name = r.name; d.transposed = false;
      if (!d.title) d.title = name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
      d.headerRow = detectHeader(d.rows); autoPick(d);
      if (d.dateCol < 0 && d.rows.length && d.rows[d.headerRow].filter((c) => parseDate(c)).length >= 6) { d.rows = transpose(d.rows); d.transposed = true; d.headerRow = detectHeader(d.rows); autoPick(d); }
      d.horizon = 0;
    } catch (e) { d.error = e.message; }
    F.busy = false; render();
  }
  function useSample() {
    const rows = [['Bulan', 'Nilai (data ilustrasi)']];
    for (let i = 0; i < 48; i++) { const y = 2022 + Math.floor(i / 12), m = (i % 12) + 1; const v = 100 + i * 0.9 + 6 * Math.sin((i % 12) / 12 * 2 * Math.PI) + ((i * 7) % 5) - 2; rows.push([`${y}-${String(m).padStart(2, '0')}`, v.toFixed(1).replace('.', ',')]); }
    const d = F.draft; d.rows = rows; d.name = 'contoh'; d.sheets = []; d.title = 'Contoh data bulanan (ilustrasi)'; d.unit = 'indeks'; d.source = 'Data ilustrasi buatan Civis Lab, bukan data resmi';
    d.headerRow = 0; autoPick(d); d.horizon = 0; render();
  }
  function viewEdit() {
    const d = F.draft;
    const tools = el('div', 'head-tools'); tools.append(button('btn btn-secondary', 'Batal', () => { F.mode = F.list.length ? 'list' : 'list'; render(); }));
    const out = [head('Proyeksi baru', 'Tiga langkah: data, kolom, lalu pengaturan. Hasil tersimpan otomatis.', tools)];

    out.push(el('div', 'group-caption', '1. Data'));
    const g1 = el('div', 'group glass');
    const dz = el('label', 'dropzone'); dz.tabIndex = 0;
    const inp = el('input'); inp.type = 'file'; inp.accept = '.xlsx,.xls,.xlsm,.ods,.csv,.tsv,.txt';
    dz.append(inp, icon('table'), el('strong', '', d.rows ? `${d.name}${d.sheet ? `, lembar ${d.sheet}` : ''}` : 'Unggah tabel Excel atau CSV'), el('span', '', d.rows ? 'Klik untuk mengganti berkas' : 'Seret ke sini atau klik. Maksimal 30 MB.'));
    const take = (f) => { if (!f) return; if (f.size > 30 * 1024 * 1024) { toast('Berkas lebih dari 30 MB.', 'bad'); return; } d.file = f; readTable(f, f.name); };
    inp.addEventListener('change', () => take(inp.files[0]));
    dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } });
    ['dragenter', 'dragover'].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.remove('is-over'); }));
    dz.addEventListener('drop', (e) => take(e.dataTransfer.files[0]));
    g1.append(dz);
    const pasteRow = el('details', 'paste'); if (!d.rows) pasteRow.open = false;
    pasteRow.append(el('summary', '', 'Atau tempel langsung dari Excel'));
    const ta = el('textarea'); ta.rows = 5; ta.placeholder = 'Salin sel dari Excel (termasuk baris judul kolom), lalu tempel di sini.'; ta.value = d.paste;
    ta.addEventListener('input', () => { d.paste = ta.value; });
    const pb = button('btn btn-secondary btn-sm', 'Pakai data tempelan', () => { if (!ta.value.trim()) { ta.focus(); return; } readTable(ta.value, 'data tempelan.txt', null, true); });
    pasteRow.append(ta, pb); g1.append(pasteRow);
    const sampleRow = el('div', 'row-actions'); sampleRow.append(el('span', 'hint', 'Belum punya data? Coba data ilustrasi untuk melihat cara kerjanya.'), button('btn btn-plain btn-sm', 'Pakai data contoh', useSample));
    g1.append(sampleRow);
    if (F.busy) { const b = el('div', 'busy-row'); const tr = el('span', 'mini-track'); tr.append(el('span')); b.append(tr, el('span', '', 'Membaca tabel...')); g1.append(b); }
    if (d.error) g1.append(el('div', 'form-error', d.error));
    out.push(g1);
    if (!d.rows) return out;

    if (d.sheets.length > 1) {
      const sh = el('div', 'row-field'); sh.append(el('span', '', 'Lembar kerja'));
      const sel = el('select'); d.sheets.forEach((s) => { const o = el('option', '', s); o.value = s; o.selected = s === d.sheet; sel.append(o); });
      sel.addEventListener('change', () => readTable(d.file, d.file.name, sel.value)); sh.append(sel); g1.append(sh);
    }
    const hr = el('div', 'row-field'); hr.append(el('span', '', 'Baris judul kolom'));
    const hsel = el('select'); d.rows.slice(0, 15).forEach((r, i) => { const o = el('option', '', `Baris ${i + 1}: ${short(r.filter(Boolean).join(', '), 60)}`); o.value = i; o.selected = i === d.headerRow; hsel.append(o); });
    hsel.addEventListener('change', () => { d.headerRow = +hsel.value; autoPick(d); render(); }); hr.append(hsel);
    hr.append(button('btn btn-plain btn-sm', 'Tukar baris dan kolom', () => { d.rows = transpose(d.rows); d.transposed = !d.transposed; d.headerRow = detectHeader(d.rows); autoPick(d); render(); }, 'Pakai bila tanggal tersusun mendatar'));
    g1.append(hr);
    g1.append(preview(d));

    out.push(el('div', 'group-caption', '2. Kolom'));
    const g2 = el('div', 'group glass');
    const dr = el('div', 'row-field'); dr.append(el('span', '', 'Kolom tanggal atau periode'));
    const dsel = el('select'); const none = el('option', '', 'Tidak ada, data sudah berurutan'); none.value = -1; dsel.append(none);
    d.cols.forEach((c) => { const o = el('option', '', c.name); o.value = c.i; o.selected = c.i === d.dateCol; dsel.append(o); });
    dsel.addEventListener('change', () => { d.dateCol = +dsel.value; d.valueCols.delete(d.dateCol); render(); }); dr.append(dsel); g2.append(dr);
    const vr = el('div', 'row-field top'); vr.append(el('span', '', 'Kolom angka yang diproyeksikan'));
    const chips = el('div', 'chips');
    d.cols.filter((c) => c.i !== d.dateCol && c.numShare >= 0.5).forEach((c) => {
      const on = d.valueCols.has(c.i);
      const b = button(`chip attach${on ? ' is-on' : ''}`, [icon(on ? 'check' : 'plus'), el('span', '', short(c.name, 36))], () => {
        if (on) d.valueCols.delete(c.i); else if (d.valueCols.size >= 8) { toast('Maksimal 8 kolom sekaligus.', 'bad'); return; } else d.valueCols.add(c.i);
        render();
      });
      b.setAttribute('aria-pressed', String(on)); chips.append(b);
    });
    if (!chips.children.length) chips.append(el('span', 'hint warn', 'Tidak ditemukan kolom angka. Periksa baris judul kolom atau coba Tukar baris dan kolom.'));
    vr.append(chips); g2.append(vr);
    const info = build(d);
    const fq = FREQ[info.freq];
    const summary = el('p', 'detect');
    summary.append(el('b', '', `${fq.label}, ${info.n} titik data`), document.createTextNode(info.n ? ` dari ${nice(info.first)} sampai ${nice(info.last)}.` : '.'));
    const skipped = info.series.reduce((a, s) => a + s.skipped, 0);
    if (skipped) summary.append(document.createTextNode(` ${skipped} sel kosong atau bukan angka dilewati.`));
    if (d.dateCol < 0) summary.append(document.createTextNode(' Tanpa kolom tanggal, hasil diberi nomor urut.'));
    g2.append(summary);
    out.push(g2);

    out.push(el('div', 'group-caption', '3. Pengaturan'));
    const g3 = el('div', 'group glass form-group');
    const field = (label, value, ph, on) => { const r = el('label', 'row-field'); r.append(el('span', '', label)); const i = el('input'); i.value = value; i.placeholder = ph; i.addEventListener('input', () => on(i.value)); r.append(i); return r; };
    g3.append(field('Judul', d.title, 'Misalnya: Inflasi bulanan Kota Bengkulu', (v) => { d.title = v; }));
    g3.append(field('Satuan', d.unit, 'Misalnya: persen, ton, orang', (v) => { d.unit = v; }));
    g3.append(field('Sumber data', d.source, 'Misalnya: BPS Provinsi Bengkulu', (v) => { d.source = v; }));
    const maxH = Math.max(3, Math.min(120, info.n || 12));
    if (!d.horizon) d.horizon = Math.min(fq.h, maxH);
    d.horizon = Math.min(d.horizon, maxH);
    const hz = el('label', 'row-field'); hz.append(el('span', '', 'Berapa jauh ke depan'));
    const range = el('input'); range.type = 'range'; range.min = 1; range.max = maxH; range.value = d.horizon;
    const hv = el('b', 'range-val', `${d.horizon} ${fq.unit}`);
    const paint = () => range.style.setProperty('--p', `${(range.value - 1) / Math.max(1, maxH - 1) * 100}%`);
    range.addEventListener('input', () => { d.horizon = +range.value; hv.textContent = `${d.horizon} ${fq.unit}`; paint(); }); paint();
    hz.append(range, hv); g3.append(hz);
    const en = el('div', 'row-field'); en.append(el('span', '', 'Metode'));
    const seg = el('div', 'segmented small');
    const e = F.engine || {};
    ENGINES.forEach(([k, l]) => {
      const off = (k === 'timesfm' && !e.ready) || (k === 'timesfm3' && !e.ready3);
      const b = button('', l, () => { d.engine = k; render(); }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(d.engine === k)); b.disabled = off;
      b.title = off ? 'Belum terpasang. Pasang dari Pengaturan.' : k === 'auto' ? 'TimesFM 2.5 bila terpasang, selain itu metode statistik' : k === 'timesfm3' ? 'Khusus riset, lisensi non-komersial' : k === 'baseline' ? 'Holt-Winters, cepat dan tanpa unduhan' : 'Model fondasi deret waktu dari Google Research';
      seg.append(b);
    });
    en.append(seg); g3.append(en);
    const bt = el('label', 'switch-row');
    const bti = el('span', 'switch-text'); bti.append(el('b', '', 'Uji akurasi'), el('span', '', 'Sembunyikan beberapa periode terakhir, proyeksikan, lalu bandingkan dengan angka sebenarnya.'));
    const tg = el('span', 'toggle'); const ti = el('input'); ti.type = 'checkbox'; ti.checked = d.backtest; ti.addEventListener('change', () => { d.backtest = ti.checked; });
    const tt = el('span', 'toggle-track'); tt.append(el('span')); tg.append(ti, tt); bt.append(bti, tg); g3.append(bt);
    out.push(g3);
    const act = el('div', 'page-actions');
    const go = button('btn btn-primary btn-lg', F.busy ? 'Menghitung...' : 'Buat proyeksi', () => submit(info));
    go.disabled = F.busy || !info.series.length;
    act.append(el('span', 'hint', d.engine === 'timesfm3' ? 'TimesFM 3.0 hanya untuk riset, bukan penggunaan komersial.' : 'Proyeksi pertama dengan TimesFM butuh waktu lebih lama karena model dimuat.'), go);
    out.push(act);
    return out;
  }
  function preview(d) {
    const wrap = el('div', 'preview');
    const t = el('table', 'table mini');
    const rows = d.rows.slice(d.headerRow, d.headerRow + 7);
    const w = Math.min(10, Math.max(...rows.map((r) => r.length)));
    rows.forEach((r, i) => {
      const tr = el('tr');
      for (let c = 0; c < w; c++) {
        const cell = el(i === 0 ? 'th' : 'td', `${c === d.dateCol ? 'is-date' : ''}${d.valueCols.has(c) ? ' is-val' : ''}`, short(String(r[c] ?? ''), 22));
        tr.append(cell);
      }
      t.append(tr);
    });
    wrap.append(t);
    const n = d.rows.length - d.headerRow - 1;
    wrap.append(el('p', 'fine', `Pratinjau ${Math.min(6, n)} dari ${fmt(n)} baris. Kolom tanggal dan kolom angka terpilih ditandai.`));
    return wrap;
  }
  async function submit(info) {
    const d = F.draft;
    if (!d.title.trim()) { toast('Beri judul proyeksi.', 'bad'); return; }
    const short6 = info.series.find((s) => s.values.length < 6);
    if (short6) { toast(`Kolom "${short6.name}" punya kurang dari 6 angka.`, 'bad'); return; }
    F.busy = true; render();
    try {
      const f = await api('/api/forecasts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        title: d.title.trim(), unit: d.unit.trim(), source: d.source.trim(), series: info.series.map(({ name, dates, values }) => ({ name, dates, values })),
        future_dates: info.future(d.horizon), horizon: d.horizon, period: FREQ[info.freq].period, freq: info.freq, engine: d.engine, backtest: d.backtest
      }) });
      F.busy = false; F.cur = f; F.mode = 'view'; F.series = 0; await load(); render(); R.refreshRecent(); const pg = document.getElementById('page-forecast'); if (pg) pg.scrollTop = 0;
      toast('Proyeksi selesai dan tersimpan.', 'ok');
    } catch (e) { F.busy = false; d.error = e.message; render(); toast(e.message, 'bad'); }
  }

  /* Result */
  function viewResult(f) {
    const s = f.series[Math.min(F.series, f.series.length - 1)];
    const tools = el('div', 'head-tools');
    tools.append(button('btn btn-secondary btn-sm', [icon('download'), el('span', '', 'Unduh CSV')], () => downloadCsv(f)));
    tools.append(button('icon-btn', icon('trash'), () => remove(f), 'Hapus proyeksi'));
    const metaBits = [f.engine_label, f.unit && `satuan ${f.unit}`, f.source && `sumber ${f.source}`, formatDate(f.created_at, true)].filter(Boolean).join(', ');
    const out = [head(f.title, metaBits, tools)];
    if (f.series.length > 1) {
      const seg = el('div', 'segmented series-tabs');
      f.series.forEach((x, i) => { const b = button('', short(x.name, 28), () => { F.series = i; render(); }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(i === F.series)); seg.append(b); });
      out.push(seg);
    }
    const last = s.values[s.values.length - 1], end = s.forecast[s.forecast.length - 1];
    const change = Math.abs(last) > 1e-9 ? (end - last) / Math.abs(last) * 100 : null;
    const stats = el('div', 'stat-row glass');
    const stat = (label, value, sub) => { const d = el('div', 'stat'); d.append(el('span', 'stat-label', label), el('b', '', value)); if (sub) d.append(el('span', 'stat-sub', sub)); return d; };
    stats.append(stat('Nilai terakhir', num(last), nice(s.dates[s.dates.length - 1])));
    stats.append(stat('Proyeksi akhir', num(end), nice(f.future_dates[f.future_dates.length - 1] || '')));
    stats.append(stat('Perubahan', pct(change), `dalam ${f.horizon} periode`));
    stats.append(stat('Rentang 80% akhir', `${num(s.lower[s.lower.length - 1])} sampai ${num(s.upper[s.upper.length - 1])}`, 'kemungkinan besar di sini'));
    out.push(stats);
    const card = el('section', 'chart-card glass');
    const ch = el('div', 'chart-head'); ch.append(el('h3', '', `${s.name}${f.unit ? ` (${f.unit})` : ''}: data dan proyeksi ${f.horizon} periode`));
    const key = el('div', 'chart-key'); key.append(el('span', 'k-hist', 'Data'), el('span', 'k-fc', 'Proyeksi'), el('span', 'k-band', 'Rentang 80%'));
    if (s.backtest && s.backtest.predicted && s.backtest.predicted.length) { const kt = el('span', 'k-test', 'Uji akurasi'); kt.title = 'Tebakan model untuk periode terakhir yang disembunyikan, dibandingkan dengan data asli'; key.append(kt); }
    ch.append(key); card.append(ch, chart(f, s));
    card.append(el('p', 'fine', 'Proyeksi adalah perkiraan dari pola masa lalu dan tidak mengetahui kejadian baru seperti bencana atau perubahan kebijakan.'));
    out.push(card);
    const grid = el('div', 'result-grid');
    grid.append(backtestCard(s));
    grid.append(actionsCard(f));
    out.push(grid);
    out.push(explainCard(f));
    out.push(el('div', 'group-caption', 'Tabel proyeksi'));
    const tw = el('div', 'table-wrap glass');
    const t = el('table', 'table'); const th = el('thead'); const hr = el('tr');
    ['Periode', 'Proyeksi', 'Batas bawah', 'Batas atas'].forEach((x, i) => hr.append(el('th', i ? 'num' : '', x))); th.append(hr);
    const tb = el('tbody');
    f.future_dates.forEach((dd, i) => { const r = el('tr'); r.append(el('td', '', nice(dd)), el('td', 'num strong', num(s.forecast[i])), el('td', 'num', num(s.lower[i])), el('td', 'num', num(s.upper[i]))); tb.append(r); });
    t.append(th, tb); tw.append(t); out.push(tw);
    out.push(el('p', 'fine center', f.note));
    return out;
  }
  function backtestCard(s) {
    const c = el('section', 'card glass');
    c.append(el('h3', 'card-title', 'Uji akurasi'));
    const b = s.backtest;
    if (!b) { c.append(el('p', 'muted', 'Tidak diuji. Uji akurasi butuh minimal 12 titik data dan opsi Uji akurasi aktif.')); return c; }
    const same = Math.abs(b.mae - b.baseline_mae) < 1e-12;
    const mape = b.mape != null ? b.mape : null;
    const verdict = mape == null ? '' : mape < 5 ? 'sangat baik' : mape < 10 ? 'baik' : mape < 20 ? 'cukup' : 'lemah, gunakan dengan hati-hati';
    const p = el('p', 'bt-text');
    p.append(document.createTextNode(`Pada ${b.holdout} periode terakhir yang disembunyikan, proyeksi rata-rata meleset `), el('b', '', mape != null ? `${mape.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%` : num(b.mae)), document.createTextNode(verdict ? `, tergolong ${verdict}.` : '.'));
    c.append(p);
    if (!same) {
      const bars = el('div', 'bt-bars');
      const mx = Math.max(b.mape ?? b.mae, b.baseline_mape ?? b.baseline_mae) || 1;
      const row = (label, v, cls) => { const r = el('div', 'bt-row'); const tr = el('span', 'bt-track'); const fill = el('span', `bt-fill ${cls}`); fill.style.width = `${Math.max(2, (v / mx) * 100)}%`; tr.append(fill); r.append(el('span', 'bt-label', label), tr, el('b', '', b.mape != null ? `${v.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%` : num(v))); return r; };
      bars.append(row('Metode ini', b.mape ?? b.mae, 'main'), row('Statistik sederhana', b.baseline_mape ?? b.baseline_mae, 'base'));
      c.append(bars);
      const better = (b.mape ?? b.mae) <= (b.baseline_mape ?? b.baseline_mae);
      c.append(el('p', 'fine', better ? 'Metode ini lebih akurat daripada metode statistik pembanding pada data Anda.' : 'Pada data ini, metode statistik pembanding justru lebih akurat. Pertimbangkan memilih metode Statistik.'));
    } else c.append(el('p', 'fine', 'MAPE adalah rata-rata selisih dalam persen. Semakin kecil, semakin baik.'));
    return c;
  }
  function actionsCard(f) {
    const c = el('section', 'card glass');
    c.append(el('h3', 'card-title', 'Langkah berikutnya'));
    const a = el('div', 'next-list');
    const item = (title, text, fn, primary) => { const b = button(`next${primary ? ' primary' : ''}`, [], fn); const t = el('span'); t.append(el('b', '', title), el('span', '', text)); b.append(t, icon('chevron')); return b; };
    a.append(item('Simulasikan dampaknya', 'Agen AI membahas apa arti angka ini bagi warga dan kebijakan.', () => simulate(f), true));
    a.append(item('Jelaskan dengan bahasa sederhana', 'Ringkasan untuk pimpinan yang bukan ahli statistik.', () => explain(f)));
    a.append(item('Proyeksi data lain', 'Unggah tabel baru.', startNew));
    c.append(a); return c;
  }
  function explainCard(f) {
    const c = el('section', 'card glass explain');
    const h = el('div', 'card-head'); h.append(el('h3', 'card-title', 'Penjelasan untuk pimpinan'));
    if (f.explanation && !F.explaining) h.append(button('link-btn', 'Tulis ulang', () => explain(f)));
    c.append(h);
    if (F.explaining) { const w = el('div', 'busy-row'); const tr = el('span', 'mini-track'); tr.append(el('span')); w.append(tr, el('span', 'shimmer-text', 'AI sedang membaca angka dan menulis penjelasan')); c.append(w); }
    else if (f.explanation) c.append(renderMarkdown(f.explanation));
    else { c.append(el('p', 'muted', 'Belum ada penjelasan. AI dapat merangkum arti proyeksi ini dalam bahasa sehari-hari.')); c.append(button('btn btn-secondary btn-sm', 'Jelaskan dengan AI', () => explain(f))); }
    return c;
  }
  async function explain(f) {
    const provider = R.pickProvider();
    if (!provider) { toast('Belum ada mesin AI yang siap. Atur di Pengaturan.', 'bad'); return; }
    F.explaining = true; render();
    setTimeout(() => { const x = $('.explain'); if (x) x.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50);
    try { const r = await api(`/api/forecasts/${f.id}/explain`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider }) }); if (F.cur && F.cur.id === f.id) F.cur = r; }
    catch (e) { toast(e.message, 'bad'); }
    F.explaining = false; if (R.page() === 'forecast' && F.mode === 'view') render();
  }
  function simulate(f) {
    R.openSetup({ title: `Dampak ${f.title}`.slice(0, 150), question: `Proyeksi menunjukkan perkembangan "${f.title}" sampai ${nice(f.future_dates[f.future_dates.length - 1] || '')}. Bagaimana dampaknya bagi masyarakat, pelaku usaha, dan pemerintah daerah di Bengkulu, dan apa yang perlu disiapkan?`, forecasts: [f.id], web: false });
  }
  function downloadCsv(f) {
    const rows = [['seri', 'periode', 'jenis', 'nilai', 'batas_bawah', 'batas_atas']];
    f.series.forEach((s) => {
      s.dates.forEach((d, i) => rows.push([s.name, d, 'data', s.values[i], '', '']));
      f.future_dates.forEach((d, i) => rows.push([s.name, d, 'proyeksi', s.forecast[i], s.lower[i], s.upper[i]]));
    });
    R.saveFile(`${R.fileBase(f.title)} proyeksi.csv`, '﻿' + rows.map((r) => r.map(R.csvCell).join(',')).join('\n'), 'text/csv');
  }

  /* Chart: history line, forecast line, 80% band, hover crosshair. */
  function chart(f, s) {
    const wrap = el('div', 'fc-chart');
    const W = 860, H = 320, m = { l: 56, r: 16, t: 14, b: 34 };
    const histN = Math.min(s.values.length, Math.max(24, f.horizon * 4));
    const hv = s.values.slice(-histN), hd = s.dates.slice(-histN);
    const labels = [...hd, ...f.future_dates];
    const n = labels.length;
    const all = [...hv, ...s.forecast, ...s.lower, ...s.upper].filter(isFinite);
    let lo = Math.min(...all), hi = Math.max(...all);
    if (lo >= 0 && lo < (hi - lo) * 0.6) lo = 0;
    const pad = (hi - lo) * 0.06 || 1; hi += pad; if (lo !== 0) lo -= pad;
    // Round the axis to a tidy step (1, 2, 2.5 or 5 times a power of ten).
    const raw = (hi - lo) / 5, pow = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((f) => f * pow).find((v) => v >= raw);
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    const x = (i) => m.l + (i / Math.max(1, n - 1)) * (W - m.l - m.r);
    const y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'fc-svg', role: 'img', 'aria-label': `Grafik ${clean(s.name)}` });
    const ticks = Math.round((hi - lo) / step);
    for (let k = 0; k <= ticks; k++) {
      const v = lo + step * k, yy = y(v);
      svg.append(svgEl('line', { x1: m.l, x2: W - m.r, y1: yy, y2: yy, class: 'fc-grid' }));
      const t = svgEl('text', { x: m.l - 8, y: yy + 4, class: 'fc-axis', 'text-anchor': 'end' }); t.textContent = num(v); svg.append(t);
    }
    // Spread about seven labels, always keep the last one and drop any label that would touch it.
    const every = Math.max(1, Math.ceil(n / 7));
    const shown = labels.map((_, i) => i).filter((i) => i % every === 0 && n - 1 - i >= every * 0.75);
    shown.push(n - 1);
    shown.forEach((i) => { const anchor = i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'; const t = svgEl('text', { x: i === n - 1 ? W - m.r : x(i), y: H - 10, class: 'fc-axis', 'text-anchor': anchor }); t.textContent = nice(labels[i]); svg.append(t); });
    const k0 = hv.length - 1;
    svg.append(svgEl('rect', { x: x(k0), y: m.t, width: W - m.r - x(k0), height: H - m.t - m.b, class: 'fc-future' }));
    const band = [`M${x(k0)},${y(hv[k0])}`, ...s.upper.map((v, i) => `L${x(k0 + 1 + i)},${y(v)}`), ...s.lower.map((v, i) => [x(k0 + 1 + i), y(v)]).reverse().map(([a, b]) => `L${a},${b}`), 'Z'].join(' ');
    svg.append(svgEl('path', { d: band, class: 'fc-band' }));
    svg.append(svgEl('polyline', { points: hv.map((v, i) => `${x(i)},${y(v)}`).join(' '), class: 'fc-hist' }));
    svg.append(svgEl('polyline', { points: [[k0, hv[k0]], ...s.forecast.map((v, i) => [k0 + 1 + i, v])].map(([i, v]) => `${x(i)},${y(v)}`).join(' '), class: 'fc-line' }));
    if (s.backtest && s.backtest.predicted.length) {
      const b = s.backtest, start = hv.length - b.holdout;
      if (start > 0) svg.append(svgEl('polyline', { points: b.predicted.map((v, i) => `${x(start + i)},${y(v)}`).join(' '), class: 'fc-test' }));
    }
    const nowT = svgEl('text', { x: x(k0) + 6, y: m.t + 12, class: 'fc-now' }); nowT.textContent = 'Proyeksi'; svg.append(nowT);
    svg.append(svgEl('line', { x1: x(k0), x2: x(k0), y1: m.t, y2: H - m.b, class: 'fc-divider' }));
    const cross = svgEl('line', { y1: m.t, y2: H - m.b, class: 'fc-cross' }); cross.style.opacity = 0;
    const mark = svgEl('rect', { width: 9, height: 9, rx: 2.5, class: 'fc-mark' }); mark.style.opacity = 0;
    svg.append(cross, mark);
    const tip = el('div', 'fc-tip'); tip.hidden = true;
    wrap.append(svg, tip);
    const valueAt = (i) => (i <= k0 ? { v: hv[i], label: 'Data' } : { v: s.forecast[i - k0 - 1], lo: s.lower[i - k0 - 1], hi: s.upper[i - k0 - 1], label: 'Proyeksi' });
    svg.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width * W;
      const i = Math.max(0, Math.min(n - 1, Math.round((px - m.l) / (W - m.l - m.r) * (n - 1))));
      const p = valueAt(i); if (p.v == null) return;
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.style.opacity = 1;
      mark.setAttribute('x', x(i) - 4.5); mark.setAttribute('y', y(p.v) - 4.5); mark.style.opacity = 1; mark.classList.toggle('is-fc', i > k0);
      tip.replaceChildren(el('span', '', nice(labels[i])), el('b', '', num(p.v, f.unit)), el('span', '', p.lo != null ? `${p.label}, rentang ${num(p.lo)} sampai ${num(p.hi)}` : p.label));
      tip.hidden = false;
      const left = (x(i) / W) * r.width; tip.style.left = `${Math.min(r.width - 190, Math.max(0, left + 12))}px`; tip.style.top = `${(y(p.v) / H) * r.height - 20}px`;
    });
    svg.addEventListener('pointerleave', () => { cross.style.opacity = 0; mark.style.opacity = 0; tip.hidden = true; });
    return wrap;
  }

  /* ------------------------------------------------------------------ */
  /* TimesFM engine card (Pengaturan)                                    */
  /* ------------------------------------------------------------------ */
  const STEPS = ['Mencari Python', 'Membuat lingkungan terpisah', 'Memasang TimesFM dan PyTorch', 'Mengunduh model', 'Siap'];
  async function engineCard() {
    const box = $('#engine-card'); if (!box) return;
    if (!F.engine) { box.replaceChildren(el('div', 'set-row muted', 'Memeriksa Python dan TimesFM...')); }
    await loadEngine();
    drawEngine();
  }
  function drawEngine() {
    const box = $('#engine-card'); if (!box) return;
    const e = F.engine; box.replaceChildren();
    if (!e) { box.append(el('div', 'set-row', 'Status mesin tidak dapat dibaca.')); return; }
    const job = e.job || {};
    const row = (label, value, ok) => { const r = el('div', 'set-row'); r.append(el('span', 'set-label', label), el('span', `prov-badge${ok ? ' ok' : ''}`, value)); return r; };
    box.append(row('Python', e.python ? `Python ${e.python.version}` : 'Tidak ditemukan', !!e.python));
    box.append(row('TimesFM 2.5', e.ready ? 'Siap' : 'Belum terpasang', e.ready));
    box.append(row('TimesFM 3.0 (khusus riset)', e.ready3 ? 'Siap' : 'Belum terpasang', e.ready3));
    if (job.state === 'running' || job.state === 'failed' || (job.state === 'done' && job.log && job.log.length)) {
      const prog = el('div', 'install');
      const idx = job.step_index || 0;
      const bar = el('div', 'progress'); const fill = el('span'); fill.style.width = `${job.state === 'done' ? 100 : Math.max(4, (idx - 1) / 4 * 100 + 6)}%`; bar.append(fill);
      prog.append(el('b', '', job.state === 'failed' ? 'Pemasangan gagal' : job.step || 'Memasang'), bar);
      const list = el('ol', 'install-steps');
      STEPS.forEach((s, i) => { const n = i + 1; const st = job.state === 'done' || n < idx ? 'done' : n === idx ? (job.state === 'failed' ? 'fail' : 'active') : 'wait'; const li = el('li', `is-${st}`); li.append(el('span', '', s), el('em', '', { done: 'Selesai', active: 'Berjalan', fail: 'Gagal', wait: 'Menunggu' }[st])); list.append(li); });
      prog.append(list);
      if (job.error) prog.append(el('div', 'form-error', job.error));
      if (job.log && job.log.length) { const d = el('details', 'log'); d.append(el('summary', '', 'Catatan teknis')); d.append(el('pre', '', job.log.slice(-25).join('\n'))); prog.append(d); }
      box.append(prog);
    }
    const act = el('div', 'row-actions');
    if (!e.python) act.append(el('span', 'hint warn', 'Pasang Python 3.10 atau lebih baru dari python.org. Saat memasang, centang "Add python.exe to PATH", lalu buka ulang Civis Lab.'));
    else act.append(el('span', 'hint', `Lokasi: ${e.location}. Butuh sekitar 1 GB ruang dan koneksi internet saat memasang.`));
    const running = job.state === 'running';
    const b25 = button('btn btn-primary btn-sm', e.ready ? 'Pasang ulang 2.5' : 'Pasang TimesFM 2.5', () => install('2.5')); b25.disabled = running || !e.python;
    const b30 = button('btn btn-secondary btn-sm', e.ready3 ? 'Pasang ulang 3.0' : 'Pasang 3.0 (riset)', () => { if (confirm('Bobot TimesFM 3.0 berlisensi non-komersial dan hanya boleh dipakai untuk riset. Lanjutkan?')) install('3.0'); }); b30.disabled = running || !e.python;
    act.append(b30, b25); box.append(act);
    clearTimeout(F.poll);
    if (running) F.poll = setTimeout(async () => { await loadEngine(); if (R.page() === 'settings') drawEngine(); }, 2000);
  }
  async function install(model) {
    try { await api('/api/forecast/engine/install', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model }) }); toast('Pemasangan dimulai. Anda boleh membuka halaman lain.', 'ok'); }
    catch (e) { toast(e.message, 'bad'); }
    await loadEngine(); drawEngine();
  }

  /* Public */
  R.forecast = {
    load,
    remove,
    current: () => (F.mode === 'view' && F.cur ? F.cur.id : null),
    table: () => table(false),
    engineCard,
    show(opts = {}) {
      if (opts.id) { openForecast(opts.id); }
      else if (opts.create) startNew();
      else { if (F.mode === 'edit' && !F.draft) F.mode = 'list'; render(); }
      if (!F.engine) loadEngine().then(() => { if (R.page() === 'forecast' && F.mode !== 'view') render(); });
    }
  };
})();
