(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';

  const STEPS = [['graf', 'Bahan'], ['lingkungan', 'Lingkungan'], ['simulasi', 'Simulasi'], ['laporan', 'Laporan'], ['interaksi', 'Interaksi']];
  const STAGES = ['graph', 'agents', 'simulating', 'report', 'done'];
  const STAGE_LABEL = { research: 'Mencari konteks terbaru di internet', graph: 'Membaca bahan dan menyusun graf pengetahuan', agents: 'Membangun lingkungan dan persona agen', simulating: 'Agen sedang beraktivitas di media sosial', report: 'Agen laporan sedang menulis', done: 'Simulasi selesai' };
  const STATUS = { running: 'Berjalan', completed: 'Selesai', failed: 'Gagal', cancelled: 'Dihentikan' };
  const PROVIDER_NAME = { claude: 'Claude', codex: 'ChatGPT', custom: 'API kustom', deepseek: 'DeepSeek' };
  const KINDS = [['Orang', 0], ['Lembaga', 3], ['Kelompok', 2], ['Tempat', 5], ['Kebijakan', 1], ['Peristiwa', 4], ['Isu', 6]];
  const STANCES = [['Mendukung', 1], ['Menolak', 4], ['Kritis', 2], ['Ragu', 6], ['Netral', 5]];
  const PRESETS = [
    { id: 'deepseek', label: 'DeepSeek', base: 'https://api.deepseek.com', model: 'deepseek-chat' },
    { id: 'openrouter', label: 'OpenRouter', base: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
    { id: 'groq', label: 'Groq', base: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
    { id: 'openai', label: 'OpenAI', base: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    { id: 'gemini', label: 'Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.0-flash' },
    { id: 'ollama', label: 'Ollama lokal', base: 'http://localhost:11434/v1', model: 'llama3.1' },
    { id: 'other', label: 'Lainnya', base: '', model: '' }
  ];
  const EXAMPLES = [
    { label: 'Relokasi bantaran sungai', title: 'Relokasi warga bantaran sungai', question: 'Bagaimana reaksi warga, pemerintah, dan pihak lain jika Pemerintah Kota Bengkulu merelokasi bertahap permukiman di bantaran sungai yang rawan banjir?', context: 'Skenario hipotetis untuk latihan. Pemerintah kota berencana memindahkan sekitar 300 keluarga dari bantaran sungai ke rumah susun di pinggir kota dalam dua tahun. Warga akan mendapat uang pindah dan sewa gratis enam bulan pertama. Sebagian warga bekerja sebagai nelayan dan pedagang di pusat kota. Banjir di kawasan itu terjadi hampir setiap musim hujan.' },
    { label: 'Tarif parkir naik', title: 'Kenaikan tarif parkir pusat kota', question: 'Apa yang terjadi jika tarif parkir di pusat kota dinaikkan dua kali lipat untuk mengurangi kemacetan?', context: 'Skenario hipotetis untuk latihan. Tarif parkir motor naik dari Rp2.000 menjadi Rp4.000 dan mobil dari Rp5.000 menjadi Rp10.000 di tiga ruas jalan utama. Pendapatan tambahan dijanjikan untuk perbaikan trotoar dan angkutan umum. Pedagang khawatir pembeli berkurang, juru parkir khawatir soal setoran.' },
    { label: 'Retribusi wisata pantai', title: 'Retribusi masuk kawasan wisata pantai', question: 'Bagaimana tanggapan pengunjung, pelaku usaha, dan warga sekitar terhadap rencana retribusi masuk kawasan wisata pantai?', context: 'Skenario hipotetis untuk latihan. Pemerintah daerah merencanakan retribusi Rp5.000 per orang untuk masuk kawasan wisata pantai pada akhir pekan. Dana akan dipakai untuk kebersihan, penerangan, dan penjaga pantai. Selama ini kawasan bebas biaya dan ramai dikunjungi warga lokal.' }
  ];

  const VIZ = ['knowledge', 'network', 'flow', 'dyn'];
  const savedViz = () => { const v = localStorage.getItem('rasi-viz'); return VIZ.includes(v) ? v : null; };
  const S = {
    providers: [], runs: [], runId: null, run: null, sig: '', step: 'graf', stepManual: false,
    viz: savedViz() || 'knowledge', vizManual: false, vizKey: '',
    round: 0, sort: 'new', agent: null, limit: 60, replay: null, replayTimer: 0, timer: 0, loaded: false,
    chatTarget: 'report', chatBusy: false, chatPending: null, docs: [], uploading: 0, settings: null, preset: '',
    page: 'home', q: '', forecasts: [], attach: new Set(), homeQuery: '', homeWeb: true, homeScale: '10,3', engine: null
  };

  /* ------------------------------------------------------------------ */
  /* Helpers                                                             */
  /* ------------------------------------------------------------------ */
  // Typography is normalised for display only.
  const clean = (v) => String(v ?? '').replace(/\s*\u2014\s*/g, ', ');
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = clean(text); return e; }
  function svgEl(tag, attrs = {}) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function button(cls, content, onClick, title) {
    const b = el('button', cls); b.type = 'button';
    if (Array.isArray(content)) b.append(...content); else if (content instanceof Node) b.append(content); else b.textContent = clean(content);
    if (title) { b.title = title; b.setAttribute('aria-label', title); }
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  const ICONS = {
    plus: 'M12 5v14M5 12h14', reply: 'M20 11.5a7.5 7.5 0 0 1-10.9 6.7L4.5 19.5l1.3-4.2A7.5 7.5 0 1 1 20 11.5z',
    repost: 'M17 3l3.5 3.5L17 10M4 11V9.5a3 3 0 0 1 3-3h13.5M7 21l-3.5-3.5L7 14M20 13v1.5a3 3 0 0 1-3 3H3.5',
    heart: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1', download: 'M12 3v12M7 10l5 5 5-5M5 21h14', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    send: 'M5 12h13M13 6l6 6-6 6', x: 'M6 6l12 12M18 6L6 18', bolt: 'M13 2.5L5 13.5h6l-1 8 8-11h-6z', retry: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
    users: 'M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 20v-1.5a3.5 3.5 0 0 0-2.5-3.4M15.5 4.2a3.5 3.5 0 0 1 0 6.6',
    doc: 'M14 3H6v18h12V7zM14 3v4h4', chat: 'M4 5h16v11H9l-5 4z', follow: 'M15 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19 8v6M16 11h6',
    print: 'M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z', globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.5 9h17M3.5 15h17M12 3c2.5 2.6 3.6 5.6 3.6 9s-1.1 6.4-3.6 9c-2.5-2.6-3.6-5.6-3.6-9S9.5 5.6 12 3z',
    external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', search: 'M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM16 16l5 5', table: 'M3 5h18v14H3zM3 10h18M3 15h18M9 5v14',
    chart: 'M4 19h16M5 15l4-4 3 3 6-7', arrow: 'M5 12h14M13 6l6 6-6 6', info: 'M12 8h.01M11 12h1v5h1',
    graph: 'M6 6.5a2 2 0 1 0 0-.01M18 6.5a2 2 0 1 0 0-.01M12 18a2 2 0 1 0 0-.01M7.5 7.5l3.5 9M16.5 7.5l-3.5 9M8 6.5h8', chevron: 'M9 6l6 6-6 6', check: 'M5 12.5l4.5 4.5L19 7.5'
  };
  function icon(name, cls = 'ic') { const s = svgEl('svg', { viewBox: '0 0 24 24', class: cls, 'aria-hidden': 'true' }); s.append(svgEl('path', { d: ICONS[name] })); return s; }
  const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) | 0; return Math.abs(h); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const short = (s, n) => { s = clean(s); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
  const initials = (name) => String(name || 'R').replace(/^@/, '').split(/[\s._-]+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'R';
  const fmt = (n) => Number(n || 0).toLocaleString('id-ID');
  function stanceTone(st) { const s = String(st || '').toLowerCase(); const hit = STANCES.find(([k]) => s.includes(k.toLowerCase())); return `tone-${hit ? hit[1] : 0}`; }
  function stanceName(st) { const s = String(st || '').toLowerCase(); const hit = STANCES.find(([k]) => s.includes(k.toLowerCase())); return hit ? hit[0] : (clean(st) || 'Belum jelas'); }
  function kindTone(k) { const s = String(k || '').toLowerCase(); const hit = KINDS.find(([n]) => s.includes(n.toLowerCase())); return `tone-${hit ? hit[1] : 7}`; }
  function kindName(k) { const s = String(k || '').toLowerCase(); const hit = KINDS.find(([n]) => s.includes(n.toLowerCase())); return hit ? hit[0] : (clean(k) || 'Lainnya'); }
  const formatDate = (v, long) => {
    const d = new Date(v); if (isNaN(d)) return '';
    return d.toLocaleString('id-ID', long ? { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };
  function toast(msg, kind = '', ms = 3200) {
    const t = $('#toast'); t.replaceChildren(); if (kind) t.append(icon(kind === 'ok' ? 'check' : 'x')); t.append(document.createTextNode(clean(msg))); t.className = `toast ${kind}`; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, ms);
  }
  async function api(url, opt = {}) {
    const res = await fetch(url, opt);
    let data = {}; try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error(data.error || `Permintaan gagal (${res.status}).`);
    return data;
  }
  const persona = (run, name) => (run.personas || []).find((p) => p.name === name);
  function avatar(run, name, size = '') {
    const p = run && persona(run, name);
    const a = el('span', `avatar ${size} ${p ? stanceTone(p.stance) : `tone-${hash(name) % 8}`}`, initials(name));
    a.setAttribute('aria-hidden', 'true');
    return a;
  }
  function badge(status) { return el('span', `badge s-${status}`, STATUS[status] || status); }
  function stanceChip(st) { const c = el('span', `chip-stance ${stanceTone(st)}`, stanceName(st)); return c; }
  function renderMarkdown(text) {
    const wrap = el('div', 'report-body');
    let list = null;
    const inline = (node, s) => {
      const parts = clean(s).split(/(\*\*[^*]+\*\*|#\d+|\[S\d+\])/g);
      for (const part of parts) {
        if (!part) continue;
        if (/^\*\*[^*]+\*\*$/.test(part)) node.append(el('strong', '', part.slice(2, -2)));
        else if (/^#\d+$/.test(part)) { const b = button('post-ref', part, () => openPost(Number(part.slice(1))), `Lihat unggahan ${part}`); node.append(b); }
        else if (/^\[S\d+\]$/.test(part)) {
          const src = S.run && (S.run.sources || [])[Number(part.slice(2, -1)) - 1];
          if (src) node.append(button('src-ref', part.slice(1, -1), () => openExternal(src.url), clean(`${src.title}${src.publisher ? `, ${src.publisher}` : ''}`)));
          else node.append(document.createTextNode(part));
        }
        else node.append(document.createTextNode(part));
      }
    };
    for (const raw of String(text || '').split('\n')) {
      const line = raw.trimEnd();
      const h = line.match(/^(#{1,4})\s+(.*)/);
      const li = line.match(/^\s*(?:[-*]|\d+[.)])\s+(.*)/);
      if (h) { list = null; const t = el(h[1].length <= 2 ? 'h3' : 'h4'); inline(t, h[2].replace(/\*\*/g, '')); t.id = `sec-${wrap.querySelectorAll('h3,h4').length}`; wrap.append(t); }
      else if (li) { if (!list) { list = el('ul'); wrap.append(list); } const x = el('li'); inline(x, li[1]); list.append(x); }
      else if (!line.trim()) list = null;
      else { list = null; const p = el('p'); inline(p, line); wrap.append(p); }
    }
    return wrap;
  }

  /* ------------------------------------------------------------------ */
  /* Derived data                                                        */
  /* ------------------------------------------------------------------ */
  const posts = (run) => (run && Array.isArray(run.posts) ? run.posts : []);
  const maxRound = (run) => Math.max(0, ...posts(run).map((p) => p.round));
  const visiblePosts = (run) => (S.replay ? posts(run).filter((p) => p.round <= S.replay) : posts(run));
  function stats(run, list = posts(run)) {
    const m = new Map();
    const get = (n) => { if (!m.has(n)) m.set(n, { posts: 0, replies: 0, reposts: 0, likesGot: 0, repliesGot: 0, repostsGot: 0, followers: 0, following: 0 }); return m.get(n); };
    (run.personas || []).forEach((p) => get(p.name));
    const byId = new Map(list.map((p) => [p.id, p]));
    for (const p of list) {
      const s = get(p.agent);
      if (p.kind === 'reply') s.replies++; else if (p.kind === 'repost') s.reposts++; else s.posts++;
      s.likesGot += (p.likes || []).length;
      const parent = byId.get(p.reply_to); if (parent) get(parent.agent).repliesGot++;
      const orig = byId.get(p.repost_of); if (orig) get(orig.agent).repostsGot++;
    }
    const lim = S.replay || Infinity;
    for (const f of run.follows || []) if (f.round <= lim) { get(f.to).followers++; get(f.from).following++; }
    for (const s of m.values()) s.influence = s.likesGot + 2 * s.repliesGot + 2 * s.repostsGot + 1.5 * s.followers;
    return m;
  }
  function counts(run) {
    const list = posts(run);
    return {
      posts: list.filter((p) => p.kind === 'post').length, replies: list.filter((p) => p.kind === 'reply').length,
      reposts: list.filter((p) => p.kind === 'repost').length, likes: list.reduce((a, p) => a + (p.likes || []).length, 0),
      follows: (run.follows || []).length, total: list.length
    };
  }
  const stageIndex = (run) => Math.max(0, STAGES.indexOf(run.stage === 'research' ? 'graph' : run.stage || 'graph'));
  function signature(run) {
    if (!run) return '';
    const c = counts(run);
    return [run.id, run.status, run.stage, run.progress, run.calls, c.total, c.likes, c.follows, (run.entities || []).length, (run.relations || []).length, (run.personas || []).length, (run.report || '').length, (run.pending || []).length, (run.injections || []).length, (run.sources || []).length, (run.research || '').length, JSON.stringify(Object.keys(run.chats || {}).map((k) => run.chats[k].length)), run.error || ''].join('|');
  }

  /* ------------------------------------------------------------------ */
  /* Force-directed graph engine                                         */
  /* ------------------------------------------------------------------ */
  const Graph = (() => {
    const stage = $('#graph-stage');
    const root = svgEl('svg', { class: 'graph-svg', 'aria-hidden': 'true' });
    const defs = svgEl('defs');
    const marker = svgEl('marker', { id: 'arrow', viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '6', markerHeight: '6', markerUnits: 'userSpaceOnUse', orient: 'auto' });
    const head = svgEl('path', { d: 'M0 1L9 5L0 9z', class: 'arrow-head' });
    marker.append(head); defs.append(marker);
    const vp = svgEl('g'), gO = svgEl('g', { class: 'orbits' }), gL = svgEl('g'), gT = svgEl('g', { class: 'labels' }), gN = svgEl('g');
    const orbits = [svgEl('circle', { r: 60 }), svgEl('circle', { r: 200 }), svgEl('circle', { r: 300 })];
    gO.append(...orbits); gO.style.display = 'none';
    vp.append(gO, gL, gT, gN); root.append(defs, vp); stage.prepend(root);

    const CHARGE = { topik: 700, entitas: 360, agen: 520, persona: 110 };
    const LK = { membahas: [190, .02], relasi: [130, .05], mewakili: [46, .5], interaksi: [190, .004], mengikuti: [190, .002] };
    const CURVE = { relasi: .1, interaksi: .2, mengikuti: -.14 };
    const R = [0, 200, 300];
    let nodes = [], links = [], byId = new Map();
    let view = { x: 0, y: 0, k: 1 }, W = stage.clientWidth || 1, H = stage.clientHeight || 1;
    let alpha = 0, alphaTarget = 0, raf = 0, userMoved = false, autoFit = false, fitRaf = 0;
    let hoverId = null, selectedId = null, pinned = null;
    const on = {};

    function nodeEl(n) {
      if (!n.el) {
        n.el = svgEl('g', { 'data-id': n.id });
        n.halo = svgEl('circle', { class: 'halo' }); n.body = svgEl('circle', { class: 'body' });
        n.el.append(n.halo, n.body);
        if (n.ini) { n.iniEl = svgEl('text', { class: 'initials' }); n.el.append(n.iniEl); }
        if (n.pill) { n.pillEl = svgEl('rect', { class: 'pill', rx: 9, height: 19 }); n.el.append(n.pillEl); }
        n.name = svgEl('text', { class: 'name' }); n.el.append(n.name);
        gN.append(n.el);
        if (n.delay) n.el.style.animationDelay = n.body.style.animationDelay = `${n.delay}ms`;
        if (n.isNew) setTimeout(() => n.el && n.el.classList.remove('is-new'), 900 + (n.delay || 0));
      }
      n.el.setAttribute('class', `gnode t-${n.type} ${n.tone || ''}${n.isNew ? ' is-new' : ''}${n.quiet ? ' is-quiet' : ''}${n.latest ? ' is-latest' : ''}`);
      n.isNew = false;
      n.body.setAttribute('r', n.r); n.halo.setAttribute('r', n.r + 4);
      if (n.iniEl) { n.iniEl.textContent = initials(n.label); n.iniEl.style.fontSize = `${clamp(n.r * .62, 8, 14)}px`; }
      if (n.name.textContent !== n.label) { n.name.textContent = n.label; n.pw = 0; }
      if (n.pillEl) { n.name.setAttribute('y', n.r + 18.5); n.pillEl.setAttribute('y', n.r + 5); n.name.setAttribute('x', 0); }
      else if (n.quiet) { n.name.setAttribute('x', n.r + 4); n.name.setAttribute('y', 3.5); }
      else { n.name.setAttribute('x', 0); n.name.setAttribute('y', n.r + 13); }
    }
    function linkEl(l) {
      if (!l.el) { l.el = svgEl('path'); l.lab = svgEl('text', { class: 'glabel' }); gL.append(l.el); gT.append(l.lab); }
      l.el.setAttribute('class', `glink k-${l.kind} ${l.tone || ''}`);
      l.el.style.strokeWidth = l.w ? `${l.w}px` : '';
      if (['relasi', 'interaksi', 'mengikuti'].includes(l.kind)) l.el.setAttribute('marker-end', 'url(#arrow)'); else l.el.removeAttribute('marker-end');
      l.lab.textContent = l.label || '';
    }
    function setData(defsN, defsL, opt = {}) {
      const next = new Map(); let added = 0;
      for (const d of defsN) {
        let n = byId.get(d.id);
        if (!n) {
          const a = d.anchor && (next.get(d.anchor) || byId.get(d.anchor));
          const h = hash(d.id), ang = (h % 360) * Math.PI / 180;
          const rad = a ? 20 + (h % 20) : (R[d.orbit] || 0) * (.85 + (h % 30) / 100);
          const bx = a ? a.x : 0, by = a ? a.y : 0;
          n = { id: d.id, x: bx + Math.cos(ang) * rad, y: by + Math.sin(ang) * rad, vx: 0, vy: 0, fx: null, fy: null, isNew: true, delay: opt.reset ? Math.min(900, next.size * 22) : 0 };
          added++;
        }
        Object.assign(n, d, { x: n.x, y: n.y, el: n.el });
        next.set(d.id, n);
      }
      for (const [id, n] of byId) if (!next.has(id) && n.el) n.el.remove();
      byId = next; nodes = [...next.values()];
      const old = new Map(links.map((l) => [l.id, l])); links = [];
      for (const d of defsL) {
        const s = byId.get(d.source), t = byId.get(d.target);
        if (!s || !t || s === t) continue;
        let l = old.get(d.id); if (l) old.delete(d.id); else l = { id: d.id };
        Object.assign(l, { s, t, kind: d.kind, label: d.label, tone: d.tone, w: d.w, data: d.data });
        links.push(l);
      }
      for (const l of old.values()) { l.el && l.el.remove(); l.lab && l.lab.remove(); }
      nodes.forEach(nodeEl); links.forEach(linkEl);
      gN.append(...nodes.filter((n) => n.type === 'persona').map((n) => n.el), ...nodes.filter((n) => n.type !== 'persona').map((n) => n.el));
      if (selectedId && !byId.has(selectedId)) select(null);
      if (pinned && !byId.has(pinned)) pinned = null;
      const cnt = [0, 0, 0]; nodes.forEach((n) => { cnt[n.orbit || 0]++; });
      R[1] = Math.max(140, cnt[1] * 19); R[2] = Math.max(R[1] + 90, cnt[2] * 15);
      orbits[1].setAttribute('r', R[1]); orbits[2].setAttribute('r', R[2]);
      orbits[0].style.display = cnt[0] ? '' : 'none'; orbits[2].style.display = cnt[2] ? '' : 'none';
      gO.style.display = nodes.length ? '' : 'none';
      if (opt.reset) { userMoved = false; alpha = 1; for (let i = 0; i < 280; i++) tick(); fit(false); }
      else if (added) { alpha = Math.max(alpha, .45); autoFit = !userMoved; }
      focus(); draw(); start();
    }
    function clear() {
      nodes.forEach((n) => n.el && n.el.remove()); links.forEach((l) => { l.el && l.el.remove(); l.lab && l.lab.remove(); });
      nodes = []; links = []; byId = new Map(); gO.style.display = 'none';
      selectedId = hoverId = pinned = null; view = { x: 0, y: 0, k: 1 }; alpha = 0; draw();
    }
    function tick() {
      const a = alpha;
      for (let i = 0; i < nodes.length; i++) {
        const p = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const q = nodes[j];
          let dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
          if (d2 < 1) { dx = (hash(p.id + q.id) % 7) - 3 || 1; dy = 1; d2 = dx * dx + 1; }
          const d = Math.sqrt(d2);
          if (d < 400) { const f = ((CHARGE[p.type] || 300) + (CHARGE[q.type] || 300)) * .5 * a / d2; p.vx -= dx * f; p.vy -= dy * f; q.vx += dx * f; q.vy += dy * f; }
          const min = p.r + q.r + (p.type === 'persona' || q.type === 'persona' ? 6 : 16);
          if (d < min) { const push = (min - d) / d * .25; p.x -= dx * push; p.y -= dy * push; q.x += dx * push; q.y += dy * push; }
        }
      }
      for (const l of links) {
        const [L, st] = LK[l.kind] || [100, .05];
        const dx = l.t.x + l.t.vx - l.s.x - l.s.vx, dy = l.t.y + l.t.vy - l.s.y - l.s.vy;
        const d = Math.hypot(dx, dy) || 1, f = (d - L) / d * a * st;
        l.t.vx -= dx * f * .5; l.t.vy -= dy * f * .5; l.s.vx += dx * f * .5; l.s.vy += dy * f * .5;
      }
      for (const n of nodes) {
        if (n.fx !== null) { n.x = n.fx; n.y = n.fy; n.vx = n.vy = 0; continue; }
        if (!n.orbit) { n.vx -= n.x * .2 * a; n.vy -= n.y * .2 * a; }
        else { const ring = R[n.orbit], st = n.orbit === 1 ? .16 : .1, d = Math.hypot(n.x, n.y) || 1, f = (ring - d) / d * st * a; n.vx += n.x * f; n.vy += n.y * f; }
        n.vx *= .6; n.vy *= .6; n.x += n.vx; n.y += n.vy;
      }
      alpha += (alphaTarget - alpha) * .022;
    }
    function draw() {
      vp.setAttribute('transform', `translate(${(W / 2 + view.x).toFixed(1)} ${(H / 2 + view.y).toFixed(1)}) scale(${view.k.toFixed(3)})`);
      root.classList.toggle('is-zoomed', view.k > 1.2);
      for (const n of nodes) {
        n.el.setAttribute('transform', `translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})`);
        if (n.pillEl && !n.pw) { const w = n.name.getComputedTextLength(); if (w) { n.pw = w; n.pillEl.setAttribute('x', (-w / 2 - 8).toFixed(1)); n.pillEl.setAttribute('width', (w + 16).toFixed(1)); } }
      }
      for (const l of links) {
        const { s, t } = l;
        const dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        const c = CURVE[l.kind];
        const sx = s.x + ux * s.r, sy = s.y + uy * s.r, ex = t.x - ux * (t.r + (c !== undefined ? 3 : 0)), ey = t.y - uy * (t.r + (c !== undefined ? 3 : 0));
        let lx, ly;
        if (c) {
          const mx = (sx + ex) / 2 - uy * d * c, my = (sy + ey) / 2 + ux * d * c;
          l.el.setAttribute('d', `M${sx.toFixed(1)} ${sy.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`);
          lx = .25 * sx + .5 * mx + .25 * ex; ly = .25 * sy + .5 * my + .25 * ey;
        } else {
          l.el.setAttribute('d', `M${sx.toFixed(1)} ${sy.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`);
          lx = (sx + ex) / 2; ly = (sy + ey) / 2;
        }
        l.lab.setAttribute('x', lx.toFixed(1)); l.lab.setAttribute('y', (ly + 3).toFixed(1));
      }
    }
    function start() { if (!raf && (alpha > .004 || alphaTarget > 0)) raf = requestAnimationFrame(frame); }
    function frame() {
      raf = 0; tick(); draw();
      if (alpha > .004 || alphaTarget > 0) raf = requestAnimationFrame(frame);
      else if (autoFit && !userMoved) { autoFit = false; fit(true); }
    }
    function fit(animate) {
      if (!nodes.length) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const n of nodes) {
        const lw = n.quiet ? n.r + 4 : Math.min(110, n.label.length * 3.6 + 16);
        x0 = Math.min(x0, n.x - Math.max(n.r, lw)); x1 = Math.max(x1, n.x + Math.max(n.r, lw));
        y0 = Math.min(y0, n.y - n.r - 6); y1 = Math.max(y1, n.y + n.r + (n.pillEl ? 28 : 16));
      }
      const wide = W > 640;
      const padL = wide ? 180 : 16, padR = 20, padT = 20, padB = wide ? 64 : 150;
      const k = clamp(Math.min((W - padL - padR) / (x1 - x0), (H - padT - padB) / (y1 - y0)), .25, 1.6);
      const cx = padL + (W - padL - padR) / 2 - W / 2, cy = padT + (H - padT - padB) / 2 - H / 2;
      const target = { k, x: cx - (x0 + x1) / 2 * k, y: cy - (y0 + y1) / 2 * k };
      cancelAnimationFrame(fitRaf);
      if (!animate) { view = target; draw(); return; }
      const from = { ...view }, t0 = performance.now();
      const stepFit = (now) => {
        const p = Math.min(1, (now - t0) / 480), e = 1 - Math.pow(1 - p, 3);
        view = { x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, k: from.k + (target.k - from.k) * e };
        draw(); if (p < 1) fitRaf = requestAnimationFrame(stepFit);
      };
      fitRaf = requestAnimationFrame(stepFit);
    }
    function focus() {
      const fid = [hoverId, selectedId, pinned].find((id) => id && byId.has(id));
      root.classList.toggle('has-focus', !!fid);
      const lit = new Set(fid ? [fid] : []);
      if (fid) for (const l of links) if (l.s.id === fid || l.t.id === fid) { lit.add(l.s.id); lit.add(l.t.id); }
      for (const n of nodes) { n.el.classList.toggle('is-lit', lit.has(n.id)); n.el.classList.toggle('is-selected', n.id === selectedId); }
      for (const l of links) { const x = !!fid && (l.s.id === fid || l.t.id === fid); l.el.classList.toggle('is-lit', x); l.lab.classList.toggle('is-lit', x); }
    }
    function select(id, fromUser) {
      selectedId = id && byId.has(id) ? id : null; focus();
      on.select && on.select(selectedId ? byId.get(selectedId) : null, !!fromUser);
    }
    const toWorld = (e) => { const r = stage.getBoundingClientRect(); return { x: (e.clientX - r.left - W / 2 - view.x) / view.k, y: (e.clientY - r.top - H / 2 - view.y) / view.k }; };
    const ignore = (e) => e.target.closest('.legend, .zoom, .graph-empty');
    let drag = null;
    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || ignore(e) || !nodes.length) return;
      const g = e.target.closest('.gnode');
      drag = { node: g ? byId.get(g.dataset.id) : null, sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!drag) {
        const g = !ignore(e) && e.target.closest && e.target.closest('.gnode');
        const id = g ? g.dataset.id : null;
        if (id !== hoverId) { hoverId = id; focus(); }
        on.hover && on.hover(id ? byId.get(id) : null, e.clientX, e.clientY);
        return;
      }
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      if (!drag.moved) { drag.moved = true; if (drag.node) { alphaTarget = .25; alpha = Math.max(alpha, .25); start(); } else stage.classList.add('is-panning'); }
      userMoved = true;
      if (drag.node) { const p = toWorld(e); drag.node.fx = p.x; drag.node.fy = p.y; }
      else { view.x = drag.vx + dx; view.y = drag.vy + dy; draw(); }
    });
    const endDrag = () => {
      if (!drag) return;
      const d = drag; drag = null; on.hover && on.hover(null); stage.classList.remove('is-panning');
      if (d.node) { if (d.moved) { d.node.fx = d.node.fy = null; alphaTarget = 0; start(); } else select(d.node.id === selectedId ? null : d.node.id, true); }
      else if (!d.moved) select(null, true);
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('pointerleave', () => { on.hover && on.hover(null); if (!drag && hoverId) { hoverId = null; focus(); } });
    stage.addEventListener('wheel', (e) => {
      if (e.target.closest('.legend') || !nodes.length) return;
      e.preventDefault();
      const r = stage.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      const k2 = clamp(view.k * Math.exp(-e.deltaY * .0016), .25, 3.5);
      const wx = (mx - W / 2 - view.x) / view.k, wy = (my - H / 2 - view.y) / view.k;
      view = { k: k2, x: mx - W / 2 - wx * k2, y: my - H / 2 - wy * k2 }; userMoved = true; draw();
    }, { passive: false });
    new ResizeObserver(() => {
      W = stage.clientWidth || 1; H = stage.clientHeight || 1;
      if (W < 40 || H < 40) return;
      if (!userMoved && nodes.length) fit(false); else draw();
    }).observe(stage);
    return {
      setData, clear, fit: () => { userMoved = false; fit(true); },
      relayout() {
        for (const n of nodes) { const h = hash(n.id + performance.now()); if (n.orbit) { n.x = (h % 400) - 200; n.y = ((h >> 8) % 400) - 200; } n.vx = n.vy = 0; }
        alpha = 1; userMoved = false; autoFit = true; start();
      },
      zoomBy(f) { const k2 = clamp(view.k * f, .25, 3.5); view = { k: k2, x: view.x * k2 / view.k, y: view.y * k2 / view.k }; userMoved = true; draw(); },
      setLabels(v) { root.classList.toggle('labels-on', v); },
      select, get selected() { return selectedId; }, has: (id) => byId.has(id),
      get size() { return { nodes: nodes.length, links: links.length }; }, on
    };
  })();

  function buildKnowledge(run) {
    const N = [], L = [];
    const ents = run.entities || [];
    if (!ents.length) return { N, L };
    N.push({ id: 't', type: 'topik', label: short(run.title, 30), r: 24, orbit: 0, ini: true, pill: true, data: { kind: 'topik' } });
    const deg = new Map();
    for (const r of run.relations || []) { deg.set(r.source, (deg.get(r.source) || 0) + 1); deg.set(r.target, (deg.get(r.target) || 0) + 1); }
    ents.forEach((e) => {
      N.push({ id: `e:${e.name}`, type: 'entitas', label: short(e.name, 26), tone: kindTone(e.kind), r: 8 + Math.min(10, (deg.get(e.name) || 0) * 1.7), orbit: 1, data: { kind: 'entitas', entity: e } });
      L.push({ id: `m:${e.name}`, source: 't', target: `e:${e.name}`, kind: 'membahas' });
    });
    (run.relations || []).forEach((r, i) => L.push({ id: `r:${i}:${r.source}>${r.target}`, source: `e:${r.source}`, target: `e:${r.target}`, kind: 'relasi', label: r.label }));
    for (const p of run.personas || []) {
      const anchor = p.entity ? `e:${p.entity}` : 't';
      N.push({ id: `a:${p.name}`, type: 'persona', label: short(p.name, 22), tone: stanceTone(p.stance), r: 6, orbit: 2, quiet: true, anchor, data: { kind: 'agen', persona: p } });
      if (p.entity) L.push({ id: `w:${p.name}`, source: `a:${p.name}`, target: `e:${p.entity}`, kind: 'mewakili', tone: stanceTone(p.stance) });
    }
    return { N, L };
  }
  function buildNetwork(run) {
    const N = [], L = [];
    const list = visiblePosts(run), st = stats(run, list);
    const last = list[list.length - 1];
    for (const p of run.personas || []) {
      const s = st.get(p.name) || {};
      N.push({ id: `a:${p.name}`, type: 'agen', label: short(p.name, 22), tone: stanceTone(p.stance), r: 12 + Math.min(14, Math.sqrt(s.influence || 0) * 2.4), orbit: 1, ini: true, pill: true, latest: run.status === 'running' && last && last.agent === p.name, data: { kind: 'agen', persona: p } });
    }
    const pair = new Map(); const byId = new Map(list.map((p) => [p.id, p]));
    const bump = (from, to, k) => { if (!from || !to || from === to) return; const key = `${from}>${to}`; if (!pair.has(key)) pair.set(key, { from, to, reply: 0, repost: 0, like: 0 }); pair.get(key)[k]++; };
    for (const p of list) {
      if (p.reply_to) bump(p.agent, (byId.get(p.reply_to) || {}).agent, 'reply');
      if (p.repost_of) bump(p.agent, (byId.get(p.repost_of) || {}).agent, 'repost');
      for (const who of p.likes || []) bump(who, p.agent, 'like');
    }
    for (const e of pair.values()) {
      const w = e.reply * 2 + e.repost * 1.5 + e.like * .6;
      const parts = [e.reply && `${e.reply} balasan`, e.repost && `${e.repost} sebar ulang`, e.like && `${e.like} suka`].filter(Boolean).join(', ');
      L.push({ id: `i:${e.from}>${e.to}`, source: `a:${e.from}`, target: `a:${e.to}`, kind: 'interaksi', tone: stanceTone((persona(run, e.from) || {}).stance), w: 1 + Math.min(5, Math.sqrt(w) * 1.1), label: parts, data: e });
    }
    const lim = S.replay || Infinity;
    for (const f of run.follows || []) if (f.round <= lim) L.push({ id: `f:${f.from}>${f.to}`, source: `a:${f.from}`, target: `a:${f.to}`, kind: 'mengikuti', label: 'mengikuti' });
    return { N, L };
  }

  /* ------------------------------------------------------------------ */
  /* Visualization pane                                                  */
  /* ------------------------------------------------------------------ */
  const vizArea = $('#viz-area');
  function renderLegend() {
    const lg = $('#legend'); lg.replaceChildren();
    const run = S.run;
    if (!run || !Graph.size.nodes || !['knowledge', 'network'].includes(S.viz)) { lg.hidden = true; return; }
    const item = (tone, label, cls = '') => { const r = el('div', `legend-row ${cls}`); const d = el('span', `legend-dot ${tone}`); r.append(d, el('span', '', label)); return r; };
    if (S.viz === 'knowledge') {
      lg.append(el('h3', '', 'Jenis entitas'));
      const present = new Set((run.entities || []).map((e) => kindName(e.kind)));
      const g = el('div', 'legend-group');
      for (const [k, t] of KINDS) if (present.has(k)) g.append(item(`tone-${t}`, k));
      if ([...present].some((k) => !KINDS.find(([n]) => n === k))) g.append(item('tone-7', 'Lainnya'));
      lg.append(g);
      if ((run.personas || []).length) { lg.append(el('h3', '', 'Agen')); const g2 = el('div', 'legend-group'); g2.append(item('tone-0', 'Titik kecil, warna sesuai sikap', 'small')); lg.append(g2); }
    } else {
      lg.append(el('h3', '', 'Sikap agen'));
      const g = el('div', 'legend-group');
      const present = new Set((run.personas || []).map((p) => stanceName(p.stance)));
      for (const [k, t] of STANCES) if (present.has(k)) g.append(item(`tone-${t}`, k));
      lg.append(g);
      lg.append(el('h3', '', 'Garis'));
      const g2 = el('div', 'legend-group');
      const line = (cls, label) => { const r = el('div', 'legend-row'); r.append(el('span', `legend-line ${cls}`), el('span', '', label)); return r; };
      g2.append(line('solid', 'Interaksi, makin tebal makin sering'), line('dashed', 'Mengikuti'));
      lg.append(g2, el('p', 'legend-note', 'Ukuran lingkaran menunjukkan pengaruh.'));
    }
    lg.hidden = false;
  }
  function renderGraph() {
    const run = S.run;
    const mode = S.viz === 'network' ? 'network' : 'knowledge';
    const key = `${run ? run.id : ''}:${mode}`;
    const data = !run ? { N: [], L: [] } : mode === 'network' ? buildNetwork(run) : buildKnowledge(run);
    if (key !== S.vizKey) { Graph.clear(); S.vizKey = key; Graph.setData(data.N, data.L, { reset: true }); }
    else Graph.setData(data.N, data.L);
    const empty = $('#graph-empty');
    empty.hidden = data.N.length > 0;
    $('#graph-tools').classList.toggle('is-off', !data.N.length);
    $('#zoom').hidden = !data.N.length;
    if (!data.N.length) {
      let t = 'Belum ada graf', x = 'Mulai simulasi baru. Graf akan tumbuh di sini.';
      if (run && mode === 'knowledge') {
        if (run.status === 'running' && run.stage === 'research') { t = 'Mencari konteks terbaru'; x = 'Civis Lab sedang mengumpulkan berita dan sumber dari internet.'; }
        else if (run.status === 'running' && run.stage === 'graph') { t = 'AI sedang membaca bahan'; x = 'Tokoh, lembaga, tempat, dan hubungannya akan muncul di sini.'; }
        else if (!(run.entities || []).length && posts(run).length) { t = 'Simulasi versi lama'; x = 'Simulasi ini dibuat sebelum ada graf pengetahuan. Buka tab Jaringan untuk melihat interaksi agen.'; }
      } else if (run && mode === 'network') {
        if (run.status === 'running') { t = 'Menunggu agen'; x = 'Jaringan interaksi muncul setelah agen dibuat.'; }
        else { t = 'Belum ada agen'; x = 'Simulasi ini berhenti sebelum agen dibuat.'; }
      }
      $('#graph-empty-title').textContent = t; $('#graph-empty-text').textContent = x;
    }
    empty.classList.toggle('is-busy', !!run && run.status === 'running' && !data.N.length);
    renderLegend();
  }
  function vizCaption() {
    const run = S.run, cap = $('#graph-count');
    if (!run) { cap.textContent = ''; return; }
    if (S.viz === 'knowledge') cap.textContent = (run.entities || []).length ? `${(run.entities || []).length} entitas, ${(run.relations || []).length} hubungan` : '';
    else if (S.viz === 'network') cap.textContent = (run.personas || []).length ? `${(run.personas || []).length} agen, ${Graph.size.links} hubungan` : '';
    else if (S.viz === 'flow') cap.textContent = posts(run).length ? `${visiblePosts(run).length} unggahan` : '';
    else cap.textContent = posts(run).length ? `${maxRound(run)} putaran` : '';
  }
  function renderViz() {
    vizArea.dataset.viz = S.viz;
    document.querySelectorAll('#viz-switch [data-viz]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.viz === S.viz)));
    $('#graph-tools').classList.toggle('is-off', !['knowledge', 'network'].includes(S.viz));
    if (S.viz === 'knowledge' || S.viz === 'network') renderGraph();
    else if (S.viz === 'flow') renderFlow();
    else renderDyn();
    renderReplay(); vizCaption();
  }
  function setViz(v, manual = true) {
    if (v === S.viz) return;
    S.viz = v; if (manual) { S.vizManual = true; localStorage.setItem('rasi-viz', v); }
    closeCard(); renderViz();
  }
  function vizEmpty(stage, title, text) { const b = el('div', 'viz-empty'); b.append(el('img'), el('strong', '', title), el('p', '', text)); b.firstChild.src = '/logo.svg'; b.firstChild.alt = ''; stage.replaceChildren(b); }

  function renderFlow() {
    const stage = $('#flow-stage'), run = S.run;
    const list = run ? visiblePosts(run) : [];
    if (!run || !list.length) { vizEmpty(stage, 'Belum ada unggahan', 'Alur menampilkan unggahan setiap agen per putaran, beserta siapa membalas siapa.'); return; }
    const agents = (run.personas || []).map((p) => p.name).filter((n) => list.some((p) => p.agent === n));
    const rounds = Math.max(1, ...list.map((p) => p.round));
    const cell = new Map();
    for (const p of list) { const k = `${p.agent}|${p.round}`; cell.set(k, (cell.get(k) || 0) + 1); }
    const maxIn = Math.max(1, ...cell.values());
    const labelW = 150, colW = Math.max(110, maxIn * 20 + 36), laneH = 44, top = 38;
    const Wd = labelW + rounds * colW + 20, Hd = top + agents.length * laneH + 16;
    const svg = svgEl('svg', { class: 'flow-svg', viewBox: `0 0 ${Wd} ${Hd}`, width: Wd, height: Hd });
    for (let r = 1; r <= rounds; r++) {
      const x = labelW + (r - 1) * colW;
      svg.append(svgEl('rect', { x, y: top - 6, width: colW, height: Hd - top, class: r % 2 ? 'flow-col' : 'flow-col alt', rx: 8 }));
      const t = svgEl('text', { x: x + colW / 2, y: 20, class: 'flow-head' }); t.textContent = `Putaran ${r}`; svg.append(t);
    }
    const pos = new Map(), seen = new Map();
    agents.forEach((a, i) => {
      const y = top + i * laneH + laneH / 2;
      svg.append(svgEl('line', { x1: labelW - 8, x2: Wd - 14, y1: y, y2: y, class: 'flow-lane' }));
      const p = persona(run, a);
      const g = svgEl('g', { class: `flow-agent ${p ? stanceTone(p.stance) : ''}` });
      g.append(svgEl('circle', { cx: 18, cy: y, r: 11 }));
      const ini = svgEl('text', { x: 18, y: y + .5, class: 'flow-ini' }); ini.textContent = initials(a);
      const nm = svgEl('text', { x: 36, y: y + 4, class: 'flow-name' }); nm.textContent = short(a, 15);
      g.append(ini, nm); svg.append(g);
    });
    for (const p of list) {
      const i = agents.indexOf(p.agent); if (i < 0) continue;
      const k = `${p.agent}|${p.round}`, n = seen.get(k) || 0; seen.set(k, n + 1);
      const tot = cell.get(k);
      const x = labelW + (p.round - 1) * colW + colW / 2 + (n - (tot - 1) / 2) * 20, y = top + i * laneH + laneH / 2;
      pos.set(p.id, { x, y });
    }
    const gl = svgEl('g'), gd = svgEl('g');
    for (const p of list) {
      const a = pos.get(p.id); if (!a) continue;
      const src = p.reply_to || p.repost_of; const b = src && pos.get(src);
      if (b) {
        const mx = (a.x + b.x) / 2 + (a.y === b.y ? 0 : 0), my = Math.min(a.y, b.y) - (a.y === b.y ? 22 : 0);
        const path = svgEl('path', { d: `M${b.x} ${b.y}Q${mx} ${a.y === b.y ? my : (a.y + b.y) / 2 - 10} ${a.x} ${a.y}`, class: `flow-link ${p.kind === 'repost' ? 'is-repost' : ''} ${stanceTone((persona(run, p.agent) || {}).stance)}` });
        gl.append(path);
      }
      const g = svgEl('g', { class: `flow-dot k-${p.kind} ${stanceTone((persona(run, p.agent) || {}).stance)}`, tabindex: 0 });
      const r = 6 + Math.min(4, (p.likes || []).length * .8);
      g.append(svgEl('circle', { cx: a.x, cy: a.y, r }));
      const tt = svgEl('title'); tt.textContent = `#${p.id} ${p.agent}: ${short(p.text || '(sebar ulang)', 120)}`; g.append(tt);
      g.addEventListener('click', () => openPost(p.id));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter') openPost(p.id); });
      gd.append(g);
    }
    svg.append(gl, gd);
    const wrap = el('div', 'flow-wrap');
    const key = el('div', 'viz-key');
    key.append(el('span', 'key-item shape k-post', 'Unggahan'), el('span', 'key-item shape k-reply', 'Balasan'), el('span', 'key-item shape k-repost', 'Sebar ulang'), el('span', 'key-hint', 'Warna mengikuti sikap agen. Klik titik untuk membuka unggahan.'));
    wrap.append(key, svg);
    stage.replaceChildren(wrap);
  }

  function card(title, sub) { const c = el('section', 'dyn-card'); const h = el('header'); h.append(el('h3', '', title)); if (sub) h.append(el('span', '', sub)); c.append(h); return c; }
  function renderDyn() {
    const stage = $('#dyn-stage'), run = S.run;
    const list = run ? visiblePosts(run) : [];
    if (!run || !list.length) { vizEmpty(stage, 'Belum ada data', 'Grafik aktivitas, sebaran sikap, dan aktor berpengaruh muncul setelah simulasi berjalan.'); return; }
    const wrap = el('div', 'dyn-grid');
    // Activity per round
    const rounds = Math.max(1, ...list.map((p) => p.round));
    const per = Array.from({ length: rounds }, () => ({ post: 0, reply: 0, repost: 0 }));
    list.forEach((p) => { per[p.round - 1][p.kind === 'reply' ? 'reply' : p.kind === 'repost' ? 'repost' : 'post']++; });
    const max = Math.max(1, ...per.map((r) => r.post + r.reply + r.repost));
    const c1 = card('Aktivitas per putaran', `${list.length} unggahan`);
    const cw = Math.max(260, rounds * 46), ch = 150;
    const svg = svgEl('svg', { viewBox: `0 0 ${cw} ${ch + 24}`, class: 'bars' });
    const bw = Math.min(30, (cw - 20) / rounds - 12);
    for (let g = 0; g <= 2; g++) { const y = 6 + (ch - 6) * g / 2; svg.append(svgEl('line', { x1: 0, x2: cw, y1: y, y2: y, class: 'grid-line' })); }
    per.forEach((r, i) => {
      const x = 10 + i * ((cw - 20) / rounds) + ((cw - 20) / rounds - bw) / 2;
      let y = ch;
      for (const k of ['post', 'reply', 'repost']) {
        const h = (r[k] / max) * (ch - 10); if (!h) continue;
        const rect = svgEl('rect', { x, y: y - h, width: bw, height: h, rx: 3, class: `bar k-${k}` });
        const tt = svgEl('title'); tt.textContent = `Putaran ${i + 1}: ${r[k]} ${k === 'post' ? 'unggahan' : k === 'reply' ? 'balasan' : 'sebar ulang'}`; rect.append(tt);
        svg.append(rect); y -= h;
      }
      const t = svgEl('text', { x: x + bw / 2, y: ch + 16, class: 'bar-label' }); t.textContent = `P${i + 1}`; svg.append(t);
    });
    const key = el('div', 'viz-key'); key.append(el('span', 'key-item k-post', 'Unggahan'), el('span', 'key-item k-reply', 'Balasan'), el('span', 'key-item k-repost', 'Sebar ulang'));
    c1.append(svg, key); wrap.append(c1);
    // Stance distribution
    const c2 = card('Sebaran sikap agen', `${(run.personas || []).length} agen`);
    const by = new Map(); (run.personas || []).forEach((p) => { const k = stanceName(p.stance); by.set(k, (by.get(k) || 0) + 1); });
    const bar = el('div', 'stack-bar'), lst = el('div', 'stack-list');
    const total = Math.max(1, (run.personas || []).length);
    [...by.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, n]) => {
      const seg = el('span', `seg ${stanceTone(k)}`); seg.style.flex = String(n); seg.title = `${k}: ${n}`; bar.append(seg);
      const row = el('div', 'stack-row'); row.append(el('span', `legend-dot ${stanceTone(k)}`), el('span', '', k), el('b', '', `${n} (${Math.round(n / total * 100)}%)`)); lst.append(row);
    });
    c2.append(bar, lst); wrap.append(c2);
    // Influence
    const st = stats(run, list);
    const top = [...st.entries()].sort((a, b) => b[1].influence - a[1].influence).slice(0, 6);
    const maxI = Math.max(1, ...top.map(([, s]) => s.influence));
    const c3 = card('Agen paling berpengaruh', 'suka, balasan, sebar ulang, pengikut');
    const inf = el('div', 'inf-list');
    top.forEach(([name, s]) => {
      const row = button('inf-row', [], () => selectAgent(name));
      const track = el('span', 'inf-track'); const fill = el('span', `inf-fill ${stanceTone((persona(run, name) || {}).stance)}`); fill.style.width = `${Math.max(4, s.influence / maxI * 100)}%`; track.append(fill);
      const nm = el('span', 'inf-name'); nm.append(avatar(run, name, 'xs'), el('span', '', short(name, 22)));
      row.append(nm, track, el('b', '', fmt(Math.round(s.influence))));
      inf.append(row);
    });
    c3.append(inf); wrap.append(c3);
    // Top posts
    const score = (p) => (p.likes || []).length * 2 + list.filter((x) => x.reply_to === p.id || x.repost_of === p.id).length * 3;
    const best = [...list].filter((p) => p.text).sort((a, b) => score(b) - score(a)).slice(0, 3);
    const c4 = card('Unggahan paling ramai');
    best.forEach((p) => {
      const b = button('mini-post', [], () => openPost(p.id));
      const head = el('span', 'mini-head'); head.append(avatar(run, p.agent, 'xs'), el('b', '', short(p.agent, 24)), el('span', '', `#${p.id}`));
      b.append(head, el('span', 'mini-text', short(p.text, 150)), el('span', 'mini-meta', `${(p.likes || []).length} suka, ${list.filter((x) => x.reply_to === p.id).length} balasan`));
      c4.append(b);
    });
    wrap.append(c4);
    // Interaction matrix
    const actors = [...st.entries()].sort((a, b) => (b[1].posts + b[1].replies + b[1].reposts) - (a[1].posts + a[1].replies + a[1].reposts)).slice(0, 10).map(([n]) => n);
    if (actors.length >= 2) {
      const byId = new Map(list.map((p) => [p.id, p]));
      const m = new Map(); let mx = 1;
      for (const p of list) { const src = byId.get(p.reply_to || p.repost_of); if (!src) continue; const k = `${p.agent}>${src.agent}`; m.set(k, (m.get(k) || 0) + 1); mx = Math.max(mx, m.get(k)); }
      const c5 = card('Siapa menanggapi siapa', 'baris menanggapi kolom'); c5.classList.add('wide');
      const tbl = el('div', 'matrix'); tbl.style.gridTemplateColumns = `130px repeat(${actors.length}, minmax(26px, 1fr))`;
      tbl.append(el('span'));
      actors.forEach((a) => { const h = el('span', 'mx-col'); h.append(avatar(run, a, 'xs')); h.title = a; tbl.append(h); });
      actors.forEach((r) => {
        const rh = el('span', 'mx-row'); rh.append(avatar(run, r, 'xs'), el('span', '', short(r, 14))); tbl.append(rh);
        actors.forEach((c) => {
          const v = m.get(`${r}>${c}`) || 0;
          const cellEl = el('span', `mx-cell ${r === c ? 'self' : ''} ${stanceTone((persona(run, r) || {}).stance)}`, v ? String(v) : '');
          cellEl.style.setProperty('--v', String(v / mx)); cellEl.title = `${r} menanggapi ${c}: ${v} kali`;
          tbl.append(cellEl);
        });
      });
      c5.append(tbl); wrap.append(c5);
    }
    stage.replaceChildren(wrap);
  }

  function renderReplay() {
    const box = $('#replay'), run = S.run;
    const R = run ? maxRound(run) : 0;
    const show = !!run && R > 1 && ['network', 'flow', 'dyn'].includes(S.viz);
    box.hidden = !show;
    if (!show) return;
    const range = $('#replay-range');
    range.max = String(R); range.value = String(S.replay || R);
    $('#replay-label').textContent = S.replay && S.replay < R ? `Sampai putaran ${S.replay} dari ${R}` : `Semua ${R} putaran`;
    box.classList.toggle('is-playing', !!S.replayTimer);
  }
  function stopReplay() { clearInterval(S.replayTimer); S.replayTimer = 0; renderReplay(); }

  /* Node card */
  const nodeCard = $('#node-card');
  function closeCard() { nodeCard.hidden = true; if (Graph.selected) Graph.select(null); }
  function renderNodeCard(n) {
    const run = S.run;
    if (!n || !run) { nodeCard.hidden = true; return; }
    nodeCard.replaceChildren();
    const close = button('icon-btn small card-close', icon('x'), () => closeCard(), 'Tutup');
    const d = n.data || {};
    if (d.kind === 'topik') {
      nodeCard.append(close, el('span', 'card-kicker', 'Persoalan'), el('h3', '', run.title), el('p', 'card-text', run.question));
      const m = el('div', 'card-stats'); m.append(statMini((run.entities || []).length, 'entitas'), statMini((run.relations || []).length, 'hubungan'), statMini((run.personas || []).length, 'agen'));
      nodeCard.append(m);
    } else if (d.kind === 'entitas') {
      const e = d.entity;
      const k = el('span', `card-kicker kind ${kindTone(e.kind)}`); k.append(el('i'), document.createTextNode(kindName(e.kind)));
      nodeCard.append(close, k, el('h3', '', e.name));
      if (e.summary) nodeCard.append(el('p', 'card-text', e.summary));
      const rels = (run.relations || []).filter((r) => r.source === e.name || r.target === e.name);
      if (rels.length) {
        const ul = el('ul', 'card-rels');
        rels.slice(0, 8).forEach((r) => {
          const li = el('li');
          const other = r.source === e.name ? r.target : r.source;
          li.append(el('span', 'rel-label', r.source === e.name ? r.label : `${r.label} (oleh)`), button('rel-target', other, () => Graph.select(`e:${other}`, true)));
          ul.append(li);
        });
        nodeCard.append(el('span', 'card-sub', 'Hubungan'), ul);
      }
      const reps = (run.personas || []).filter((p) => p.entity === e.name);
      if (reps.length) { const row = el('div', 'card-people'); reps.forEach((p) => row.append(button('person-chip', [avatar(run, p.name, 'xs'), el('span', '', short(p.name, 18))], () => selectAgent(p.name)))); nodeCard.append(el('span', 'card-sub', 'Diwakili agen'), row); }
      if (posts(run).length) { const act = el('div', 'card-actions'); act.append(button('btn btn-secondary btn-sm', [icon('chat'), el('span', '', 'Tanya agen laporan')], () => openChat('report', `Bagaimana peran ${e.name} dalam hasil simulasi ini?`))); nodeCard.append(act); }
    } else if (d.kind === 'agen') {
      const p = d.persona; const s = stats(run).get(p.name) || {};
      const head = el('div', 'card-person'); const info = el('div');
      info.append(el('h3', '', p.name), el('span', 'card-role', p.role || 'Agen'));
      head.append(avatar(run, p.name, 'lg'), info);
      nodeCard.append(close, head);
      const chips = el('div', 'card-chips'); chips.append(stanceChip(p.stance)); if (p.entity) chips.append(button('chip-entity', p.entity, () => { setViz('knowledge'); setTimeout(() => Graph.select(`e:${p.entity}`, true), 60); }));
      nodeCard.append(chips);
      if (p.background) nodeCard.append(el('p', 'card-text', p.background));
      const m = el('div', 'card-stats'); m.append(statMini((s.posts || 0) + (s.replies || 0) + (s.reposts || 0), 'unggahan'), statMini(s.likesGot || 0, 'suka'), statMini(s.followers || 0, 'pengikut'));
      nodeCard.append(m);
      const act = el('div', 'card-actions');
      if (posts(run).some((x) => x.agent === p.name)) act.append(button('btn btn-secondary btn-sm', 'Lihat unggahan', () => { S.agent = p.name; S.limit = 60; goStep('simulasi'); }));
      if (posts(run).length) act.append(button('btn btn-primary btn-sm', [icon('chat'), el('span', '', 'Ajak bicara')], () => openChat(p.name)));
      if (act.childElementCount) nodeCard.append(act);
    }
    nodeCard.hidden = false;
  }
  function statMini(v, label) { const d = el('div', 'stat-mini'); d.append(el('b', '', fmt(v)), el('span', '', label)); return d; }
  function selectAgent(name) {
    if (!['knowledge', 'network'].includes(S.viz)) setViz((S.run.posts || []).length ? 'network' : 'knowledge');
    const id = `a:${name}`;
    setTimeout(() => { if (Graph.has(id)) Graph.select(id, true); }, 50);
  }

  /* Tooltip */
  const tip = el('div', 'graph-tip'); tip.hidden = true; $('#graph-stage').append(tip);
  Graph.on.hover = (n, x, y) => {
    if (!n) { tip.hidden = true; return; }
    const d = n.data || {};
    tip.replaceChildren();
    if (d.kind === 'entitas') { tip.append(el('b', '', d.entity.name), el('span', '', kindName(d.entity.kind))); }
    else if (d.kind === 'agen') { tip.append(el('b', '', d.persona.name), el('span', '', `${d.persona.role || ''}${d.persona.stance ? `, ${stanceName(d.persona.stance)}` : ''}`)); }
    else { tip.append(el('b', '', S.run ? S.run.title : ''), el('span', '', 'Persoalan')); }
    const r = $('#graph-stage').getBoundingClientRect();
    tip.style.left = `${clamp(x - r.left + 14, 6, r.width - 220)}px`; tip.style.top = `${clamp(y - r.top + 14, 6, r.height - 60)}px`;
    tip.hidden = false;
  };
  Graph.on.select = (n) => renderNodeCard(n);

  /* ------------------------------------------------------------------ */
  /* Work pane                                                           */
  /* ------------------------------------------------------------------ */
  const workBody = $('#work-body');
  function stepState(run, id) {
    const i = stageIndex(run), running = run.status === 'running';
    const has = { graf: (run.entities || []).length > 0, lingkungan: (run.personas || []).length > 0, simulasi: posts(run).length > 0, laporan: !!run.report, interaksi: Object.keys(run.chats || {}).length > 0 };
    const idx = { graf: 0, lingkungan: 1, simulasi: 2, laporan: 3, interaksi: 4 }[id];
    if (id === 'interaksi') return has.simulasi ? (has.interaksi ? 'done' : 'ready') : 'wait';
    if (has[id] && (i > idx || !running)) return 'done';
    if (running && i === idx) return 'active';
    if (has[id]) return 'done';
    return 'wait';
  }
  function autoStep(run) {
    if (run.status === 'running') return ['graf', 'lingkungan', 'simulasi', 'simulasi', 'laporan'][stageIndex(run)];
    if (run.report) return 'laporan';
    if (posts(run).length) return 'simulasi';
    if ((run.personas || []).length) return 'lingkungan';
    return 'graf';
  }
  function renderStepper() {
    const nav = $('#stepper'); nav.replaceChildren();
    if (!S.run) { nav.hidden = true; return; }
    nav.hidden = false;
    STEPS.forEach(([id, label], i) => {
      const st = stepState(S.run, id);
      const b = button(`step is-${st}${S.step === id ? ' is-current' : ''}`, [], () => { S.stepManual = true; goStep(id); });
      b.append(el('span', 'step-label', label), el('span', 'step-bar'));
      b.title = `${i + 1}. ${label}: ${{ done: 'selesai', active: 'sedang berjalan', ready: 'siap', wait: 'menunggu' }[st]}`;
      b.setAttribute('aria-current', S.step === id ? 'step' : 'false');
      nav.append(b);
    });
  }
  function viewHead(title, text, extra) {
    const h = el('header', 'view-head'); const t = el('div');
    t.append(el('h2', '', title)); if (text) t.append(el('p', '', text));
    h.append(t); if (extra) h.append(extra); return h;
  }
  function waiting(title, text, busy) {
    const w = el('div', `waiting${busy ? ' is-busy' : ''}`);
    const track = el('div', 'wait-track'); track.append(el('span'));
    w.append(el('strong', '', title), el('p', '', text)); if (busy) w.prepend(track); return w;
  }
  function progressCard(run) {
    const c = el('section', `card status-card s-${run.status}`);
    const top = el('div', 'status-top');
    const dot = badge(run.status);
    const txt = el('div', 'status-text');
    txt.append(el('b', '', run.status === 'running' ? STAGE_LABEL[run.stage] || 'Berjalan' : run.status === 'completed' ? 'Simulasi selesai' : run.status === 'failed' ? 'Simulasi gagal' : 'Simulasi dihentikan'));
    txt.append(el('span', '', `${PROVIDER_NAME[run.provider] || run.provider}, ${run.agents} agen, ${run.rounds} putaran, ${fmt(run.calls || 0)} permintaan AI${run.status === 'running' ? `, ${run.progress || 0}%` : ''}`));
    top.append(txt, dot);
    if (run.status === 'running') top.append(button('btn btn-danger btn-sm', 'Hentikan', cancelRun));
    else top.append(button('btn btn-secondary btn-sm', [icon('retry'), el('span', '', 'Jalankan ulang')], () => rerun(run)));
    c.append(top);
    if (run.status === 'running') { const bar = el('div', 'progress'); const f = el('span'); f.style.width = `${run.progress || 2}%`; bar.append(f); c.append(bar); }
    if (run.error) c.append(el('p', 'status-error', run.error));
    return c;
  }

  function viewEmpty() {
    const w = el('div', 'view empty-view');
    const logo = el('img', 'empty-logo'); logo.src = '/logo.svg'; logo.alt = '';
    w.append(logo, el('h2', '', 'Belum ada simulasi yang dibuka'), el('p', '', 'Mulai simulasi baru atau buka salah satu dari daftar di Beranda.'));
    const row = el('div', 'empty-actions');
    row.append(button('btn btn-primary', [icon('plus'), el('span', '', 'Simulasi baru')], () => openSetup()), button('btn btn-secondary', 'Ke Beranda', () => go('home')));
    w.append(row);
    return w;
  }

  function researchCard(run) {
    const c = el('section', 'card research-card');
    const head = el('div', 'card-head'); const t = el('div');
    t.append(el('span', 'card-kicker', 'Konteks dari internet'), el('h3', 'card-title', run.sources && run.sources.length ? `${run.sources.length} sumber dirangkum` : 'Ringkasan riset'));
    head.append(t, icon('globe', 'ic head-ic')); c.append(head);
    if (run.research) { const b = renderMarkdown(run.research); b.classList.add('research-body'); c.append(b); }
    const list = el('div', 'source-list');
    (run.sources || []).forEach((src, i) => {
      const r = button('source', [], () => openExternal(src.url), `Buka ${src.url}`);
      const info = el('span', 'source-info');
      info.append(el('b', '', src.title || src.url), el('span', '', [src.publisher, src.date].filter(Boolean).join(', ') || hostOf(src.url)));
      r.append(el('span', 'source-no', `S${i + 1}`), info, icon('external'));
      list.append(r);
    });
    if ((run.sources || []).length) c.append(list);
    c.append(el('p', 'fine', 'Ringkasan dibuat AI dari sumber di atas. Periksa sumber aslinya sebelum mengutip.'));
    return c;
  }
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  async function openExternal(url) {
    try { await api('/api/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) }); toast('Membuka di peramban.'); }
    catch (e) { toast(e.message, 'bad'); }
  }

  function viewGraf(run) {
    const v = el('div', 'view');
    v.append(viewHead('Bahan dan graf pengetahuan', 'AI memetakan entitas dan hubungan dari bahan dan riset. Klik entitas untuk melihatnya di graf.'));
    const q = el('section', 'card question-card');
    q.append(el('span', 'card-kicker', 'Pertanyaan simulasi'), el('p', 'question', run.question));
    const meta = el('div', 'meta-row');
    meta.append(el('span', '', formatDate(run.created_at, true)), el('span', '', PROVIDER_NAME[run.provider] || run.provider));
    q.append(meta);
    const docs = run.docs || [];
    if (docs.length || run.context || (run.attachments || []).length || run.web) {
      const d = el('div', 'doc-chips');
      if (run.web) { const c = el('span', 'doc-chip'); c.append(icon('globe'), el('span', '', 'Riset internet'), el('em', '', run.sources && run.sources.length ? `${run.sources.length} sumber` : run.status === 'running' ? 'berjalan' : '')); d.append(c); }
      (run.attachments || []).forEach((x) => { const c = el('span', 'doc-chip'); c.append(icon('chart'), el('span', '', short(x.title, 34)), el('em', '', 'proyeksi')); d.append(c); });
      docs.forEach((x) => { const c = el('span', 'doc-chip'); c.append(icon('doc'), el('span', '', short(x.name, 34)), el('em', '', `${fmt(x.chars)} karakter`)); d.append(c); });
      if (run.context) { const c = el('span', 'doc-chip'); c.append(icon('doc'), el('span', '', 'Teks tempelan'), el('em', '', `${fmt(run.context.length)} karakter`)); d.append(c); }
      q.append(d);
    }
    v.append(q);
    if (run.status === 'running' && run.stage === 'research') { v.append(progressCard(run), waiting('Mencari konteks terbaru', run.provider === 'claude' ? 'Claude sedang menelusuri berita dan sumber resmi, lalu merangkumnya untuk para agen.' : 'Civis Lab mengumpulkan berita terbaru dan Wikipedia, lalu AI merangkumnya untuk para agen.', true)); return v; }
    if (run.research || (run.sources || []).length) v.append(researchCard(run));
    if (run.status === 'running' && run.stage === 'graph' && !(run.entities || []).length) { v.append(progressCard(run), waiting('Membaca bahan', 'AI sedang mencari tokoh, lembaga, tempat, kebijakan, dan hubungan di antaranya.', true)); return v; }
    const ents = run.entities || [];
    if (!ents.length) {
      if (run.status !== 'running') v.append(progressCard(run));
      v.append(waiting(posts(run).length ? 'Simulasi versi lama' : 'Belum ada graf', posts(run).length ? 'Simulasi ini dibuat sebelum fitur graf pengetahuan ada. Jalankan ulang untuk mendapatkannya.' : 'Graf tidak sempat dibuat.'));
      return v;
    }
    const m = el('div', 'metrics');
    m.append(metric(ents.length, 'Entitas', 'tone-0'), metric((run.relations || []).length, 'Hubungan', 'tone-3'), metric(new Set(ents.map((e) => kindName(e.kind))).size, 'Jenis', 'tone-1'));
    v.append(m);
    const groups = new Map();
    ents.forEach((e) => { const k = kindName(e.kind); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); });
    const sec = el('section', 'card');
    sec.append(el('h3', 'card-title', 'Entitas'));
    for (const [k, list] of groups) {
      const g = el('div', 'ent-group');
      const h = el('span', `ent-kind ${kindTone(k)}`); h.append(el('i'), document.createTextNode(`${k} (${list.length})`));
      const row = el('div', 'ent-chips');
      list.forEach((e) => { const b = button(`ent-chip ${kindTone(e.kind)}`, e.name, () => { setViz('knowledge'); setTimeout(() => Graph.select(`e:${e.name}`, true), 60); }); b.title = clean(e.summary || e.name); row.append(b); });
      g.append(h, row); sec.append(g);
    }
    v.append(sec);
    const rels = run.relations || [];
    if (rels.length) {
      const r = el('section', 'card'); r.append(el('h3', 'card-title', 'Hubungan utama'));
      const ul = el('ul', 'rel-list');
      rels.slice(0, 14).forEach((x) => { const li = el('li'); li.append(el('b', '', x.source), el('span', 'rel-verb', x.label), el('b', '', x.target)); ul.append(li); });
      r.append(ul);
      if (rels.length > 14) r.append(el('p', 'muted', `Dan ${rels.length - 14} hubungan lain di graf.`));
      v.append(r);
    }
    return v;
  }
  function metric(v, label, tone) { const d = el('div', `metric ${tone || ''}`); d.append(el('b', '', fmt(v)), el('span', '', label)); return d; }

  function viewLingkungan(run) {
    const v = el('div', 'view');
    const ps = run.personas || [];
    v.append(viewHead('Lingkungan simulasi', 'Agen dibuat dari graf pengetahuan. Masing-masing punya peran, sikap awal, dan kepentingan.'));
    if (!ps.length) {
      if (run.status === 'running') v.append(progressCard(run), waiting(stageIndex(run) < 1 ? 'Menunggu graf selesai' : 'Membangun agen', stageIndex(run) < 1 ? 'Agen dibuat setelah graf pengetahuan siap.' : 'AI sedang menulis persona setiap agen.', stageIndex(run) >= 1));
      else v.append(progressCard(run), waiting('Belum ada agen', 'Simulasi berhenti sebelum agen dibuat.'));
      return v;
    }
    const by = new Map(); ps.forEach((p) => { const k = stanceName(p.stance); by.set(k, (by.get(k) || 0) + 1); });
    const dist = el('section', 'card');
    dist.append(el('h3', 'card-title', `${ps.length} agen`));
    const bar = el('div', 'stack-bar'); const lg = el('div', 'stack-inline');
    [...by.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, n]) => { const s = el('span', `seg ${stanceTone(k)}`); s.style.flex = String(n); bar.append(s); const l = el('span'); l.append(el('i', `legend-dot ${stanceTone(k)}`), document.createTextNode(`${k} ${n}`)); lg.append(l); });
    dist.append(bar, lg); v.append(dist);
    const st = stats(run);
    const grid = el('div', 'persona-grid');
    ps.forEach((p) => {
      const s = st.get(p.name) || {};
      const c = el('article', 'persona');
      const head = el('div', 'persona-head'); const info = el('div', 'persona-info');
      info.append(el('b', '', p.name), el('span', '', p.role || 'Agen'));
      head.append(avatar(run, p.name), info, stanceChip(p.stance));
      c.append(head);
      if (p.background) c.append(el('p', 'persona-bg', p.background));
      const foot = el('div', 'persona-foot');
      if (p.entity) foot.append(el('span', 'persona-ent', p.entity));
      if (posts(run).length) foot.append(el('span', 'persona-stat', `${(s.posts || 0) + (s.replies || 0) + (s.reposts || 0)} unggahan, ${s.likesGot || 0} suka`));
      c.append(foot);
      const act = el('div', 'persona-act');
      act.append(button('link-btn', 'Lihat di graf', () => selectAgent(p.name)));
      if (posts(run).some((x) => x.agent === p.name)) act.append(button('link-btn', 'Unggahan', () => { S.agent = p.name; S.limit = 60; S.stepManual = true; goStep('simulasi'); }));
      if (posts(run).length) act.append(button('link-btn strong', 'Ajak bicara', () => openChat(p.name)));
      c.append(act);
      grid.append(c);
    });
    v.append(grid);
    return v;
  }

  function postEl(run, p, byId) {
    const a = el('article', `post k-${p.kind}`); a.id = `post-${p.id}`;
    const pp = persona(run, p.agent);
    a.append(avatar(run, p.agent));
    const body = el('div', 'post-body');
    const head = el('div', 'post-head');
    const name = button('post-name', p.agent, () => selectAgent(p.agent));
    head.append(name, el('span', 'post-role', pp ? pp.role : ''), el('span', 'post-meta', `P${p.round}, #${p.id}`));
    body.append(head);
    if (p.kind === 'repost') { const k = el('span', 'post-kind'); k.append(icon('repost'), document.createTextNode('menyebarkan ulang')); body.append(k); }
    const parent = byId.get(p.reply_to);
    if (parent) { const ctx = button('post-context', [], () => openPost(parent.id)); ctx.append(el('span', '', `Membalas ${parent.agent}`), el('em', '', short(parent.text, 90))); body.append(ctx); }
    if (p.text) body.append(el('p', 'post-text', p.text));
    const orig = byId.get(p.repost_of);
    if (orig) {
      const q = button('quote', [], () => openPost(orig.id));
      const qh = el('span', 'quote-head'); qh.append(avatar(run, orig.agent, 'xs'), el('b', '', orig.agent), el('span', '', `#${orig.id}`));
      q.append(qh, el('span', 'quote-text', short(orig.text, 220)));
      body.append(q);
    }
    const replies = posts(run).filter((x) => x.reply_to === p.id).length, reposts = posts(run).filter((x) => x.repost_of === p.id).length, likes = (p.likes || []).length;
    const foot = el('div', 'post-foot');
    const act = (ic, n, title, cls) => { const s = el('span', `post-act ${cls || ''}${n ? ' has' : ''}`); s.append(icon(ic), el('span', '', n ? fmt(n) : '')); s.title = title; return s; };
    foot.append(act('reply', replies, `${replies} balasan`), act('repost', reposts, `${reposts} sebar ulang`, 'rp'), act('heart', likes, likes ? `Disukai ${p.likes.join(', ')}` : 'Belum disukai', 'lk'));
    body.append(foot);
    a.append(body);
    return a;
  }
  function viewSimulasi(run) {
    const v = el('div', 'view');
    v.append(viewHead('Simulasi media sosial', 'Agen mengunggah, membalas, menyebarkan ulang, menyukai, dan mengikuti, berdasarkan persona dan ingatan masing-masing.'));
    v.append(progressCard(run));
    const all = posts(run);
    if (all.length || stageIndex(run) >= 2) {
      const c = counts(run);
      const m = el('div', 'metrics five');
      m.append(metric(c.posts, 'Unggahan', 'tone-0'), metric(c.replies, 'Balasan', 'tone-3'), metric(c.reposts, 'Sebar ulang', 'tone-1'), metric(c.likes, 'Suka', 'tone-4'), metric(c.follows, 'Ikuti', 'tone-5'));
      v.append(m);
    }
    if (run.status === 'running' && stageIndex(run) <= 2) v.append(injectBox(run));
    if (!all.length) {
      v.append(run.status === 'running' ? waiting(stageIndex(run) < 2 ? 'Menyiapkan dunia simulasi' : 'Putaran pertama dimulai', stageIndex(run) < 2 ? 'Simulasi dimulai setelah graf dan agen siap.' : 'Agen sedang membaca persoalan dan menulis unggahan pertama.', stageIndex(run) >= 2) : waiting('Belum ada unggahan', 'Simulasi berhenti sebelum agen beraktivitas.'));
      return v;
    }
    const R = maxRound(run);
    const bar = el('div', 'feed-bar');
    const chips = el('div', 'chips scroll');
    const chip = (label, val) => { const b = button(`chip${S.round === val ? ' is-on' : ''}`, label, () => { S.round = val; S.limit = 60; renderWork(true); }); return b; };
    chips.append(chip('Semua', 0)); for (let r = 1; r <= R; r++) chips.append(chip(`Putaran ${r}`, r));
    const sort = el('div', 'segmented small');
    [['new', 'Terbaru'], ['old', 'Kronologis'], ['top', 'Terpopuler']].forEach(([k, l]) => { const b = button('', l, () => { S.sort = k; renderWork(true); }); b.setAttribute('aria-checked', String(S.sort === k)); b.setAttribute('role', 'radio'); sort.append(b); });
    const search = el('label', 'search-field'); search.append(icon('search'));
    const qi = el('input'); qi.id = 'feed-q'; qi.type = 'search'; qi.placeholder = 'Cari kata dalam unggahan'; qi.value = S.q; qi.dataset.keep = '1';
    qi.addEventListener('input', () => { S.q = qi.value; S.limit = 60; renderWork(true); });
    search.append(qi);
    bar.append(chips, search, sort);
    v.append(bar);
    if (S.agent) { const f = el('div', 'filter-pill'); f.append(avatar(run, S.agent, 'xs'), el('span', '', `Hanya unggahan ${S.agent}`), button('icon-btn small', icon('x'), () => { S.agent = null; renderWork(true); }, 'Hapus filter')); v.append(f); }
    const byId = new Map(all.map((p) => [p.id, p]));
    const needle = S.q.trim().toLowerCase();
    let list = all.filter((p) => (!S.round || p.round === S.round) && (!S.agent || p.agent === S.agent) && (!needle || `${p.agent} ${p.text}`.toLowerCase().includes(needle)));
    const score = (p) => (p.likes || []).length * 2 + all.filter((x) => x.reply_to === p.id || x.repost_of === p.id).length * 3;
    if (S.sort === 'new') list = [...list].reverse(); else if (S.sort === 'top') list = [...list].sort((a, b) => score(b) - score(a) || b.id - a.id);
    const feed = el('div', 'feed');
    if (run.status === 'running' && stageIndex(run) === 2 && S.sort === 'new') { const t = el('div', 'typing'); t.append(el('span', 'shimmer-text', `Agen sedang menulis putaran ${Math.max(1, maxRound(run) + (run.stage === 'simulating' ? 0 : 1))}`)); feed.append(t); }
    const inj = (run.injections || []).filter((x) => !S.round || x.round === S.round);
    const injCard = (x) => { const c = el('div', 'inject-card'); c.append(icon('bolt'), el('div')); c.lastChild.append(el('b', '', `Kejadian disisipkan, putaran ${x.round}`), el('p', '', x.text)); return c; };
    const shown = list.slice(0, S.limit);
    if (S.sort === 'top') { inj.forEach((x) => feed.append(injCard(x))); shown.forEach((p) => feed.append(postEl(run, p, byId))); }
    else {
      const desc = S.sort === 'new';
      const placed = new Set();
      shown.forEach((p) => {
        if (!desc) inj.forEach((x, i) => { if (!placed.has(i) && x.round <= p.round) { placed.add(i); feed.append(injCard(x)); } });
        feed.append(postEl(run, p, byId));
        if (desc) inj.forEach((x, i) => { const next = shown[shown.indexOf(p) + 1]; if (!placed.has(i) && x.round === p.round && (!next || next.round < x.round)) { placed.add(i); feed.append(injCard(x)); } });
      });
      inj.forEach((x, i) => { if (!placed.has(i)) feed.append(injCard(x)); });
    }
    if (!list.length) feed.append(el('p', 'muted center pad', needle ? `Tidak ada unggahan berisi "${S.q.trim()}".` : 'Tidak ada unggahan untuk pilihan ini.'));
    v.append(feed);
    if (list.length > S.limit) v.append(button('btn btn-secondary more', `Tampilkan ${Math.min(60, list.length - S.limit)} lagi`, () => { S.limit += 60; renderWork(true); }));
    return v;
  }
  function injectBox(run) {
    const box = el('section', 'card inject');
    const h = el('div', 'inject-head'); const ic = el('span', 'inject-icon'); ic.append(icon('bolt'));
    const t = el('div'); t.append(el('b', '', 'Sisipkan kejadian'), el('span', '', 'Agen akan bereaksi pada putaran berikutnya. Misalnya: Gubernur mengumumkan penundaan kebijakan.'));
    h.append(ic, t);
    const row = el('div', 'inject-row');
    const ta = el('textarea'); ta.id = 'inject-text'; ta.rows = 2; ta.maxLength = 800; ta.placeholder = 'Tulis kejadian baru...'; ta.dataset.keep = '1';
    const send = button('btn btn-primary', 'Sisipkan', async () => {
      const text = ta.value.trim(); if (!text) { ta.focus(); return; }
      send.disabled = true;
      try { await api(`/api/runs/${run.id}/inject`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }); ta.value = ''; toast('Kejadian akan dibaca agen di putaran berikutnya.', 'ok'); refresh(); }
      catch (e) { toast(e.message, 'bad'); } finally { send.disabled = false; }
    });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send.click(); });
    row.append(ta, send);
    box.append(h, row);
    if ((run.pending || []).length) { const p = el('div', 'pending'); run.pending.forEach((x) => p.append(el('span', 'pending-item', `Menunggu putaran berikutnya: ${short(x, 80)}`))); box.append(p); }
    return box;
  }

  function viewLaporan(run) {
    const v = el('div', 'view');
    if (!run.report) {
      v.append(viewHead('Laporan prediksi', 'Agen laporan menyusun prediksi dari seluruh aktivitas simulasi.'));
      if (run.status === 'running') v.append(progressCard(run), waiting(run.stage === 'report' ? 'Laporan sedang ditulis' : 'Menunggu simulasi selesai', run.stage === 'report' ? 'Agen laporan membaca seluruh linimasa dan menyusun prediksi.' : 'Laporan disusun setelah semua putaran selesai.', run.stage === 'report'));
      else v.append(progressCard(run), waiting('Laporan belum tersedia', 'Simulasi berhenti sebelum laporan disusun. Gunakan Jalankan ulang untuk mencoba lagi.'));
      return v;
    }
    const tools = el('div', 'head-tools');
    tools.append(button('icon-btn', icon('copy'), async () => { try { await navigator.clipboard.writeText(run.report); toast('Laporan disalin.', 'ok'); } catch (e) { toast('Gagal menyalin.', 'bad'); } }, 'Salin laporan'));
    tools.append(button('icon-btn', icon('print'), () => printReport(run), 'Cetak atau simpan sebagai PDF'));
    tools.append(button('btn btn-secondary btn-sm', [icon('download'), el('span', '', 'Ekspor')], (e) => exportMenu(e.currentTarget, run), 'Ekspor laporan dan data'));
    v.append(viewHead('Laporan prediksi', run.title, tools));
    const c = counts(run);
    const m = el('div', 'metrics'); m.append(metric((run.personas || []).length, 'Agen', 'tone-0'), metric(maxRound(run), 'Putaran', 'tone-3'), metric(c.total, 'Unggahan', 'tone-1'), metric(c.likes, 'Suka', 'tone-4'));
    v.append(m);
    const body = renderMarkdown(run.report);
    const heads = [...body.querySelectorAll('h3')];
    if (heads.length > 2) {
      const toc = el('div', 'chips scroll toc');
      heads.forEach((h) => toc.append(button('chip', h.textContent, () => { const t = document.getElementById(h.id); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); })));
      v.append(toc);
    }
    const doc = el('article', 'card report'); doc.append(body); v.append(doc);
    const ask = el('section', 'card ask-card');
    ask.append(el('b', '', 'Ada yang ingin ditanyakan?'), el('p', '', 'Tanya agen laporan tentang alasan di balik prediksi, atau ajak bicara agen tertentu.'));
    ask.append(button('btn btn-primary', [icon('chat'), el('span', '', 'Tanya agen laporan')], () => openChat('report')));
    if ((run.sources || []).length) v.append(researchCard(run));
    v.append(methodCard(run));
    v.append(ask, el('p', 'disclaimer', 'Hasil ini adalah gambaran kemungkinan dari simulasi AI, bukan survei atau kepastian.'));
    return v;
  }
  function methodCard(run) {
    const c = el('section', 'card method-card');
    c.append(el('h3', 'card-title', 'Metode dan keterbatasan'));
    const dl = el('dl', 'kv');
    const row = (k, v2) => { dl.append(el('dt', '', k), el('dd', '', v2)); };
    row('Mesin AI', PROVIDER_NAME[run.provider] || run.provider);
    row('Dunia simulasi', `${(run.personas || []).length} agen, ${maxRound(run)} putaran, ${counts(run).total} unggahan`);
    row('Permintaan AI', fmt(run.calls || 0));
    row('Bahan', [(run.docs || []).length ? `${run.docs.length} dokumen` : '', run.context ? 'teks tempelan' : '', run.web ? `riset internet (${(run.sources || []).length} sumber)` : '', (run.attachments || []).length ? `${run.attachments.length} proyeksi data` : ''].filter(Boolean).join(', ') || 'Pertanyaan saja');
    row('Dibuat', formatDate(run.created_at, true));
    c.append(dl);
    c.append(el('p', 'fine', 'Agen adalah tokoh rekaan yang dibentuk AI dari bahan. Sikap dan unggahan mereka adalah simulasi, bukan pendapat orang sungguhan. Hasil dapat berbeda bila dijalankan ulang. Gunakan sebagai bahan diskusi dan perencanaan skenario, bukan pengganti survei, kajian lapangan, atau data resmi.'));
    return c;
  }
  function saveFile(name, text, type) {
    const blob = new Blob([text], { type });
    const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const fileBase = (t) => `Civis Lab ${clean(t).replace(/[\\/:*?"<>|]/g, '').slice(0, 80)}`;
  const csvCell = (v) => { const x = String(v ?? ''); return /[",\n;]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
  function exportMenu(anchor, run) {
    const items = [
      ['Laporan (Markdown)', () => saveFile(`${fileBase(run.title)}.md`, `# ${run.title}\n\n**Pertanyaan:** ${run.question}\n\n${run.report}\n${(run.sources || []).length ? `\n## Sumber\n${run.sources.map((x, i) => `[S${i + 1}] ${x.title}, ${x.publisher || hostOf(x.url)}${x.date ? `, ${x.date}` : ''}. ${x.url}`).join('\n')}\n` : ''}`, 'text/markdown')],
      ['Unggahan agen (CSV)', () => saveFile(`${fileBase(run.title)} unggahan.csv`, '\ufeff' + [['id', 'putaran', 'agen', 'peran', 'sikap', 'jenis', 'membalas', 'menyebarkan', 'suka', 'teks'].join(','), ...posts(run).map((p) => { const pp = persona(run, p.agent) || {}; return [p.id, p.round, p.agent, pp.role, pp.stance, p.kind, p.reply_to || '', p.repost_of || '', (p.likes || []).length, p.text].map(csvCell).join(','); })].join('\n'), 'text/csv')],
      ['Agen dan persona (CSV)', () => saveFile(`${fileBase(run.title)} agen.csv`, '\ufeff' + [['nama', 'peran', 'sikap', 'entitas', 'latar'].join(','), ...(run.personas || []).map((p) => [p.name, p.role, p.stance, p.entity, p.background].map(csvCell).join(','))].join('\n'), 'text/csv')],
      ['Seluruh data (JSON)', () => saveFile(`${fileBase(run.title)}.json`, JSON.stringify(run, null, 2), 'application/json')]
    ];
    popMenu(anchor, items);
  }
  function popMenu(anchor, items) {
    document.querySelectorAll('.menu').forEach((m) => m.remove());
    const m = el('div', 'menu glass'); const r = anchor.getBoundingClientRect();
    items.forEach(([label, fn]) => m.append(button('menu-item', label, () => { m.remove(); fn(); })));
    document.body.append(m);
    const w = m.offsetWidth;
    m.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w))}px`; m.style.top = `${r.bottom + 6}px`;
    setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('pointerdown', off); } }), 0);
  }
  function printReport(run) {
    const area = el('div', 'print-area');
    const h = el('header', 'print-head'); const logo = el('img'); logo.src = '/logo.svg'; logo.alt = '';
    const ht = el('div'); ht.append(el('b', '', 'Civis Lab'), el('span', '', `Laporan simulasi, ${formatDate(run.created_at, true)}`));
    h.append(logo, ht);
    area.append(h, el('h1', '', run.title), el('p', 'print-q', run.question));
    area.append(renderMarkdown(run.report));
    if ((run.sources || []).length) {
      area.append(el('h3', '', 'Sumber'));
      const ol = el('ol', 'print-src'); run.sources.forEach((x) => ol.append(el('li', '', `${x.title}, ${x.publisher || hostOf(x.url)}${x.date ? `, ${x.date}` : ''}. ${x.url}`))); area.append(ol);
    }
    area.append(methodCard(run));
    document.body.append(area); document.body.classList.add('printing');
    const done = () => { area.remove(); document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 80);
  }

  const SUGGEST = {
    report: ['Apa prediksi paling penting dari simulasi ini?', 'Kelompok mana yang paling dirugikan dan mengapa?', 'Apa yang sebaiknya dilakukan pemerintah dalam sebulan ke depan?'],
    agent: ['Mengapa Anda bersikap seperti itu?', 'Apa yang bisa membuat Anda berubah pikiran?', 'Apa kekhawatiran terbesar Anda?']
  };
  function viewInteraksi(run) {
    const v = el('div', 'view chat-view');
    v.append(viewHead('Interaksi', 'Tanya agen laporan, atau ajak bicara agen untuk memahami alasan di balik sikapnya.'));
    if (!posts(run).length) { v.append(waiting('Belum bisa mengobrol', run.status === 'running' ? 'Obrolan tersedia setelah agen mulai beraktivitas.' : 'Simulasi ini belum memiliki aktivitas agen.')); return v; }
    const targets = el('div', 'chat-targets');
    const tBtn = (id, label, sub, av) => {
      const b = button(`chat-target${S.chatTarget === id ? ' is-on' : ''}`, [], () => { S.chatTarget = id; renderWork(false); });
      const info = el('span', 'ct-info'); info.append(el('b', '', short(label, 20)), el('span', '', short(sub, 24)));
      b.append(av, info);
      const n = ((run.chats || {})[id] || []).length; if (n) b.append(el('span', 'ct-count', `${n / 2 | 0} pesan`));
      return b;
    };
    const rlogo = el('span', 'avatar report-av'); const img = el('img'); img.src = '/logo.svg'; img.alt = ''; rlogo.append(img);
    targets.append(tBtn('report', 'Agen laporan', 'Merangkum seluruh simulasi', rlogo));
    (run.personas || []).forEach((p) => targets.append(tBtn(p.name, p.name, p.role || stanceName(p.stance), avatar(run, p.name))));
    targets.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { targets.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    v.append(targets);
    const target = S.chatTarget === 'report' || persona(run, S.chatTarget) ? S.chatTarget : 'report';
    const thread = el('div', 'chat-thread');
    const msgs = [...((run.chats || {})[target] || [])];
    if (S.chatPending && S.chatPending.target === target) msgs.push({ role: 'user', text: S.chatPending.text });
    const p = persona(run, target);
    if (!msgs.length) {
      const e = el('div', 'chat-empty');
      if (p) { e.append(avatar(run, p.name, 'lg'), el('b', '', p.name), el('span', '', `${p.role || ''}${p.stance ? `, ${stanceName(p.stance)}` : ''}`)); }
      else { const big = rlogo.cloneNode(true); big.classList.add('lg'); e.append(big, el('b', '', 'Agen laporan'), el('span', '', 'Bertanya tentang hasil, alasan, dan rekomendasi')); }
      const sg = el('div', 'suggest');
      (p ? SUGGEST.agent : SUGGEST.report).forEach((s) => sg.append(button('chip', s, () => sendChat(s))));
      e.append(sg); thread.append(e);
    }
    msgs.forEach((m) => {
      const row = el('div', `msg ${m.role === 'user' ? 'me' : 'them'}`);
      if (m.role !== 'user') row.append(p ? avatar(run, p.name, 'sm') : (() => { const r = rlogo.cloneNode(true); r.classList.add('sm'); return r; })());
      const bub = el('div', 'bubble'); if (m.role === 'user') bub.textContent = clean(m.text); else bub.append(renderMarkdown(m.text));
      row.append(bub); thread.append(row);
    });
    if (S.chatBusy && S.chatPending && S.chatPending.target === target) { const row = el('div', 'msg them'); const t = el('div', 'bubble typing-bubble'); t.append(el('span', 'shimmer-text', p ? `${p.name} sedang mengetik` : 'Agen laporan sedang menyusun jawaban')); row.append(t); thread.append(row); }
    v.append(thread);
    const form = el('form', 'chat-input');
    const ta = el('textarea'); ta.id = 'chat-text'; ta.rows = 1; ta.maxLength = 2000; ta.dataset.keep = '1';
    ta.placeholder = p ? `Tulis pesan untuk ${p.name}...` : 'Tanya agen laporan...';
    const send = button('send-btn', icon('send'), null, 'Kirim'); send.type = 'submit'; send.disabled = S.chatBusy;
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
    ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(140, ta.scrollHeight)}px`; });
    form.addEventListener('submit', (e) => { e.preventDefault(); const t = ta.value.trim(); if (t && !S.chatBusy) { ta.value = ''; sendChat(t); } });
    form.append(ta, send);
    v.append(form);
    setTimeout(() => { thread.scrollTop = thread.scrollHeight; const on = targets.querySelector('.is-on'); if (on) targets.scrollLeft = Math.max(0, on.offsetLeft - 40); }, 0);
    return v;
  }
  async function sendChat(text) {
    const run = S.run; if (!run || S.chatBusy) return;
    const target = S.chatTarget === 'report' || persona(run, S.chatTarget) ? S.chatTarget : 'report';
    S.chatBusy = true; S.chatPending = { target, text }; renderWork(false);
    try {
      const r = await api(`/api/runs/${run.id}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target, message: text }) });
      if (S.run && S.run.id === run.id) { S.run.chats = S.run.chats || {}; S.run.chats[target] = r.messages; S.sig = signature(S.run); }
    } catch (e) { toast(e.message, 'bad'); }
    S.chatBusy = false; S.chatPending = null;
    if (S.step === 'interaksi') renderWork(false); renderStepper();
    setTimeout(() => { const t = $('#chat-text'); t && t.focus(); }, 30);
  }
  function openChat(target, draft) {
    S.chatTarget = target; S.stepManual = true; goStep('interaksi');
    if (draft) setTimeout(() => { const t = $('#chat-text'); if (t) { t.value = draft; t.focus(); } }, 30);
  }
  function openPost(id) {
    if (!S.run) return;
    S.round = 0; S.agent = null; S.sort = 'old';
    const idx = posts(S.run).findIndex((p) => p.id === id);
    S.limit = Math.max(60, idx + 10);
    S.stepManual = true; goStep('simulasi');
    setTimeout(() => { const n = document.getElementById(`post-${id}`); if (n) { n.scrollIntoView({ behavior: 'smooth', block: 'center' }); n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 1600); } }, 60);
  }

  function renderWork(keepScroll) {
    const top = workBody.scrollTop;
    const keep = {};
    workBody.querySelectorAll('[data-keep]').forEach((x) => { keep[x.id] = { v: x.value, f: document.activeElement === x, s: x.selectionStart, e: x.selectionEnd }; });
    let view;
    const run = S.run;
    if (!run) view = S.loaded ? viewEmpty() : el('div');
    else view = ({ graf: viewGraf, lingkungan: viewLingkungan, simulasi: viewSimulasi, laporan: viewLaporan, interaksi: viewInteraksi })[S.step](run);
    workBody.replaceChildren(view);
    workBody.classList.toggle('is-chat', !!run && S.step === 'interaksi');
    for (const id in keep) { const x = document.getElementById(id); if (x) { x.value = keep[id].v; if (keep[id].f) { x.focus(); try { x.setSelectionRange(keep[id].s, keep[id].e); } catch (e) {} } } }
    if (keepScroll) workBody.scrollTop = top;
  }
  function goStep(id) { S.step = id; renderStepper(); renderWork(false); if (id !== 'interaksi') workBody.scrollTop = 0; }
  function renderTop() {
    const run = S.run;
    $('#run-title').textContent = run ? clean(run.title) : 'Simulasi';
    const b = $('#run-badge'); b.hidden = !run;
    if (run) { b.className = `badge s-${run.status}`; b.textContent = run.status === 'running' ? `${STATUS.running} ${run.progress || 0}%` : STATUS[run.status] || run.status; }
    $('#run-meta').textContent = run ? `${PROVIDER_NAME[run.provider] || run.provider}, ${formatDate(run.created_at)}` : '';
    $('#run-delete').hidden = !run || run.status === 'running';
    const ns = $('#nav-sim-state'); ns.textContent = run && run.status === 'running' ? `${run.progress || 0}%` : ''; ns.hidden = !ns.textContent;
    document.title = run ? `${clean(run.title)}, Civis Lab` : 'Civis Lab';
  }
  function renderAll(opts = {}) {
    renderTop(); renderStepper(); renderWork(opts.keepScroll); renderViz();
    if (Graph.selected && !opts.keepCard) renderNodeCard(null);
  }

  /* ------------------------------------------------------------------ */
  /* Data flow                                                           */
  /* ------------------------------------------------------------------ */
  async function loadHistory() {
    try { const d = await api('/api/runs'); S.runs = d.runs || []; } catch (e) { S.runs = []; }
    renderRecent();
    const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest('#page-home') && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    if (S.page === 'home' && S.loaded && !typing) renderHome();
  }
  async function loadProviders() {
    try { const d = await api('/api/providers'); S.providers = d.providers || []; if (d.version) S.version = d.version; } catch (e) { S.providers = []; }
    renderProviders(); renderProviderStatus();
  }
  function schedule() {
    clearTimeout(S.timer);
    if (S.run && S.run.status === 'running') S.timer = setTimeout(refresh, 2000);
  }
  async function refresh() {
    if (!S.runId) return;
    try {
      const run = await api(`/api/runs/${S.runId}`);
      if (run.id !== S.runId) return;
      const sig = signature(run);
      const statusChanged = !S.run || S.run.status !== run.status;
      if (sig !== S.sig) {
        S.run = run; S.sig = sig;
        if (!S.stepManual) S.step = autoStep(run);
        if (!S.vizManual && run.status === 'running') S.viz = stageIndex(run) >= 2 && posts(run).length ? 'network' : 'knowledge';
        const typing = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.keep;
        renderTop(); renderStepper(); renderViz();
        if (!(typing && S.step === 'interaksi')) renderWork(true);
        if (statusChanged || run.status === 'running') loadHistory();
        if (statusChanged) { if (run.status === 'completed') toast('Simulasi selesai. Laporan siap dibaca.', 'ok'); else if (run.status === 'failed') toast(run.error ? `Simulasi gagal. ${run.error}` : 'Simulasi gagal.', 'bad', 9000); }
        if (Graph.selected) { /* keep card fresh */ }
      }
    } catch (e) { /* retry on next tick */ }
    schedule();
  }
  async function openRun(id) {
    stopReplay();
    S.runId = id; S.run = null; S.sig = ''; S.stepManual = false; S.vizManual = false; S.round = 0; S.agent = null; S.limit = 60; S.replay = null; S.chatTarget = 'report';
    localStorage.setItem('rasi-last', id);
    try {
      const run = await api(`/api/runs/${id}`);
      S.run = run; S.sig = signature(run); S.step = autoStep(run);
      const saved = savedViz();
      S.viz = run.status === 'running' ? (stageIndex(run) >= 2 && posts(run).length ? 'network' : 'knowledge') : (saved || ((run.entities || []).length ? 'knowledge' : 'network'));
      if (S.viz === 'knowledge' && !(run.entities || []).length && posts(run).length) S.viz = 'network';
    } catch (e) { toast(e.message, 'bad'); S.runId = null; }
    closeCard(); go('sim'); schedule();
  }
  function goHome() {
    clearTimeout(S.timer); stopReplay();
    S.runId = null; S.run = null; S.sig = ''; localStorage.removeItem('rasi-last');
    closeCard(); renderAll(); go('home');
  }
  async function cancelRun() {
    if (!S.run || !confirm('Hentikan simulasi ini? Hasil yang sudah ada tetap tersimpan.')) return;
    try { await api(`/api/runs/${S.run.id}/cancel`, { method: 'POST' }); toast('Simulasi dihentikan.'); } catch (e) { toast(e.message, 'bad'); }
    refresh(); loadHistory();
  }
  async function rerun(run) {
    try {
      const d = await api(`/api/runs/${run.id}/rerun`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      toast('Simulasi baru dimulai dengan bahan yang sama.', 'ok'); await loadHistory(); openRun(d.id);
    } catch (e) { toast(e.message, 'bad'); }
  }

  /* In-app confirmation sheet, resolves true when the user confirms. */
  function askConfirm({ title, text = '', ok = 'Hapus', danger = true }) {
    const dlg = $('#confirm-dialog');
    $('#confirm-title').textContent = title; $('#confirm-text').textContent = text; $('#confirm-text').hidden = !text;
    const okBtn = $('#confirm-ok'); okBtn.textContent = ok; okBtn.className = `btn ${danger ? 'btn-solid-danger' : 'btn-primary'}`;
    dlg.returnValue = '';
    return new Promise((resolve) => {
      dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true });
      dlg.showModal(); okBtn.focus();
    });
  }
  function forgetRun(id) {
    if (S.runId !== id) return false;
    clearTimeout(S.timer); stopReplay(); S.runId = null; S.run = null; S.sig = ''; localStorage.removeItem('rasi-last');
    return true;
  }
  async function deleteRun(r) {
    if (r.status === 'running') { toast('Hentikan simulasi sebelum menghapusnya.', 'bad'); return; }
    if (!(await askConfirm({ title: 'Hapus simulasi ini?', text: `"${clean(r.title)}" beserta graf, unggahan, laporan, dan obrolannya akan dihapus permanen.` }))) return;
    try {
      await api(`/api/runs/${r.id}`, { method: 'DELETE' });
      const wasOpen = forgetRun(r.id);
      await loadHistory(); toast('Simulasi dihapus.', 'ok');
      if (wasOpen && S.page === 'sim') { closeCard(); go('home'); }
      if (S.page === 'settings') renderHistoryCard();
    } catch (err) { toast(err.message, 'bad'); }
  }
  async function deleteAll(kind) {
    const sims = kind === 'sim', list = sims ? S.runs.filter((r) => r.status !== 'running') : S.forecasts;
    if (!list.length) return;
    const noun = sims ? 'simulasi' : 'proyeksi';
    if (!(await askConfirm({ title: `Hapus semua ${noun}?`, text: `${list.length} ${noun} akan dihapus permanen dari komputer ini. Tindakan ini tidak bisa dibatalkan.`, ok: `Hapus ${list.length} ${noun}` }))) return;
    let done = 0;
    for (const x of list) {
      try { await api(`/api/${sims ? 'runs' : 'forecasts'}/${x.id}`, { method: 'DELETE' }); done++; if (sims) forgetRun(x.id); } catch (e) { /* keep going */ }
    }
    if (sims) await loadHistory(); else if (window.RASI.forecast) await window.RASI.forecast.load();
    renderRecent(); renderHistoryCard();
    toast(done === list.length ? `${done} ${noun} dihapus.` : `${done} dari ${list.length} ${noun} dihapus.`, done === list.length ? 'ok' : 'bad');
  }
  function renderHistoryCard() {
    const box = $('#history-card'); if (!box) return; box.replaceChildren();
    const running = S.runs.filter((r) => r.status === 'running').length;
    const sims = S.runs.length - running, fcs = S.forecasts.length;
    const row = (label, detail, count, kind) => {
      const r = el('div', 'set-row');
      const t = el('div', 'set-text'); t.append(el('b', '', label), el('span', '', detail)); r.append(t);
      const b = button('btn btn-danger btn-sm', count ? 'Hapus semua' : 'Kosong', () => deleteAll(kind)); b.disabled = !count; r.append(b);
      return r;
    };
    box.append(row('Riwayat simulasi', `${sims} simulasi tersimpan${running ? `, ${running} sedang berjalan` : ''}`, sims, 'sim'));
    box.append(row('Riwayat proyeksi', `${fcs} proyeksi tersimpan`, fcs, 'fc'));
  }
  $('#run-delete').addEventListener('click', () => { if (S.run) deleteRun(S.run); });

  /* ------------------------------------------------------------------ */
  /* Pages and navigation                                                */
  /* ------------------------------------------------------------------ */
  const PAGES = ['home', 'sim', 'forecast', 'settings', 'help', 'about'];
  function go(page, opts = {}) {
    if (!PAGES.includes(page)) page = 'home';
    const changed = S.page !== page;
    S.page = page; localStorage.setItem('rasi-page', page);
    document.querySelectorAll('.page').forEach((x) => { x.hidden = x.dataset.page !== page; });
    document.querySelectorAll('#side-nav [data-page]').forEach((b) => b.classList.toggle('is-on', b.dataset.page === page));
    if (page === 'home') renderHome();
    else if (page === 'sim') renderAll();
    else if (page === 'settings') openSettings();
    else if (page === 'about') renderAbout();
    else if (page === 'forecast' && window.RASI.forecast) window.RASI.forecast.show(opts);
    const pg = document.querySelector(`.page[data-page="${page}"]`);
    if (changed && pg) { pg.scrollTop = 0; pg.classList.remove('page-in'); void pg.offsetWidth; pg.classList.add('page-in'); }
    renderRecent();
  }
  document.querySelectorAll('#side-nav [data-page]').forEach((b) => b.addEventListener('click', () => go(b.dataset.page)));
  $('#brand').addEventListener('click', () => go('home'));

  function renderRecent() {
    const box = $('#recent-list'); if (!box) return; box.replaceChildren();
    const cur = window.RASI && window.RASI.forecast ? window.RASI.forecast.current() : null;
    const items = [...S.runs.map((r) => ({ type: 'sim', id: r.id, title: r.title, at: r.created_at, status: r.status, progress: r.progress })),
      ...S.forecasts.map((f) => ({ type: 'fc', id: f.id, title: f.title, at: f.created_at }))]
      .sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 8);
    if (!items.length) { box.append(el('p', 'recent-empty', 'Belum ada pekerjaan tersimpan.')); return; }
    items.forEach((it) => {
      const on = it.type === 'sim' ? (S.page === 'sim' && it.id === S.runId) : (S.page === 'forecast' && cur === it.id);
      const wrap = el('div', `recent-row${on ? ' is-on' : ''}`);
      const b = button('recent', [], () => (it.type === 'sim' ? openRun(it.id) : go('forecast', { id: it.id })));
      b.append(icon(it.type === 'sim' ? 'graph' : 'chart'));
      const t = el('span', 'recent-text');
      t.append(el('span', 'recent-title', it.title), el('span', `recent-meta${it.status === 'running' ? ' live' : ''}`, it.type === 'sim' ? (it.status === 'running' ? `Berjalan ${it.progress || 0}%` : `${STATUS[it.status] || ''}, ${formatDate(it.at)}`) : `Proyeksi, ${formatDate(it.at)}`));
      b.append(t); wrap.append(b);
      if (it.status !== 'running') {
        const label = it.type === 'sim' ? 'Hapus simulasi' : 'Hapus proyeksi';
        wrap.append(button('icon-btn small recent-del', icon('trash'), (e) => {
          e.stopPropagation();
          if (it.type === 'sim') deleteRun(S.runs.find((r) => r.id === it.id) || it);
          else if (window.RASI.forecast) window.RASI.forecast.remove(S.forecasts.find((f) => f.id === it.id) || it);
        }, label));
      }
      box.append(wrap);
    });
  }

  /* About */
  const DEV = {
    name: 'Rian Firnanda Irsyadani',
    role: 'Profesional teknologi informasi',
    focus: 'Operasional digital, manajemen sistem, dan tata kelola sektor publik.',
    bio: 'Latar administrasi publik yang bertemu dengan kebiasaan ngoprek teknologi. Senang mengubah proses administrasi yang berbelit menjadi sesuatu yang sederhana dan benar-benar dipakai orang.',
    place: 'Bengkulu, Indonesia',
    portfolio: 'https://rianfirnanda.vercel.app',
    github: 'https://github.com/Rianfirnanda',
    repo: 'https://github.com/Rianfirnanda/civis-lab'
  };
  function linkRow(label, url, text) {
    const r = button('set-row link-row', [], () => openExternal(url));
    const t = el('div', 'set-text'); t.append(el('b', '', label), el('span', '', text || url.replace(/^https?:\/\//, '')));
    r.append(t, icon('external')); r.title = url;
    return r;
  }
  /* Updates: the app downloads new releases itself; this only shows the state. */
  function updateText(u) {
    switch (u.state) {
      case 'checking': return 'Memeriksa versi terbaru di GitHub';
      case 'current': return `Sudah versi terbaru${u.checked_at ? `. Diperiksa ${u.checked_at}` : ''}`;
      case 'downloading': return `Mengunduh versi ${u.latest}, ${u.progress || 0}%`;
      case 'ready': return u.error ? `Versi ${u.latest} siap, tetapi belum terpasang: ${u.error}` : `Versi ${u.latest} siap. Terpasang otomatis setelah simulasi yang berjalan selesai.`;
      case 'installing': return `Memasang versi ${u.latest}. Civis Lab akan tertutup sebentar lalu terbuka lagi.`;
      case 'available': return `Versi ${u.latest} tersedia. Unduh installer dari halaman rilis.`;
      case 'error': return u.error || 'Pemeriksaan pembaruan gagal.';
      default: return 'Pembaruan diperiksa otomatis setiap kali Civis Lab dibuka';
    }
  }
  async function loadUpdate() {
    let u; try { u = await api('/api/update'); } catch (e) { return; }
    const was = S.update && S.update.state;
    S.update = u; renderUpdatePill();
    if (S.page === 'about') renderUpdateCard();
    if (u.state === 'installing' && was !== 'installing') toast(`Memasang versi ${u.latest}. Civis Lab akan tertutup sebentar lalu terbuka lagi.`, 'ok', 12000);
    clearTimeout(S.updTimer);
    const fast = ['checking', 'downloading', 'installing'].includes(u.state);
    S.updTimer = setTimeout(loadUpdate, fast ? 1500 : u.state === 'idle' || u.state === 'ready' ? 4000 : 60000);
  }
  async function checkUpdate() {
    try { S.update = await api('/api/update/check', { method: 'POST' }); } catch (e) { toast(e.message, 'bad'); }
    renderUpdatePill(); renderUpdateCard();
    clearTimeout(S.updTimer); S.updTimer = setTimeout(loadUpdate, 1200);
  }
  async function applyUpdate() {
    const u = S.update || {};
    const ok = await askConfirm({ title: `Perbarui ke versi ${u.latest}?`, text: 'Civis Lab akan tertutup sebentar lalu terbuka lagi. Riwayat, pengaturan, dan kunci API tetap tersimpan.', ok: 'Perbarui', danger: false });
    if (!ok) return;
    try { await api('/api/update/apply', { method: 'POST' }); toast('Memasang pembaruan. Civis Lab akan terbuka lagi.', 'ok', 10000); S.update = { ...u, state: 'installing' }; renderUpdatePill(); renderUpdateCard(); }
    catch (e) { toast(e.message, 'bad', 6000); }
  }
  function renderUpdatePill() {
    const box = $('#update-pill'); if (!box) return;
    const u = S.update || {};
    const show = ['downloading', 'ready', 'available', 'installing'].includes(u.state);
    box.hidden = !show; if (!show) return;
    box.replaceChildren();
    const t = el('div', 'update-text');
    t.append(el('b', '', u.state === 'installing' ? 'Memasang pembaruan' : `Versi ${u.latest}`), el('span', '', u.state === 'downloading' ? `Mengunduh, ${u.progress || 0}%` : u.state === 'ready' ? 'Siap dipasang' : u.state === 'installing' ? 'Sebentar lagi terbuka' : 'Tersedia di GitHub'));
    box.append(t);
    if (u.state === 'ready') box.append(button('btn btn-primary btn-sm', 'Perbarui', applyUpdate));
    else if (u.state === 'available') box.append(button('btn btn-secondary btn-sm', 'Unduh', () => openExternal(u.page || `${DEV.repo}/releases/latest`)));
    if (u.state === 'downloading') { const bar = el('div', 'progress update-bar'); const f = el('span'); f.style.width = `${u.progress || 2}%`; bar.append(f); box.append(bar); }
  }
  function renderUpdateCard() {
    const box = $('#update-card'); if (!box) return;
    const u = S.update || { state: 'idle' };
    box.replaceChildren();
    const r = el('div', 'set-row');
    const t = el('div', 'set-text'); t.append(el('b', '', `Versi ${S.version || u.current || ''}`), el('span', '', updateText(u))); r.append(t);
    if (u.state === 'ready') r.append(button('btn btn-primary btn-sm', 'Perbarui sekarang', applyUpdate));
    else if (u.state === 'available') r.append(button('btn btn-secondary btn-sm', 'Buka rilis', () => openExternal(u.page || `${DEV.repo}/releases/latest`)));
    else { const b = button('btn btn-secondary btn-sm', u.state === 'checking' ? 'Memeriksa' : 'Periksa sekarang', checkUpdate); b.disabled = ['checking', 'downloading', 'installing'].includes(u.state); r.append(b); }
    box.append(r);
    if (u.state === 'downloading') { const bar = el('div', 'progress'); const f = el('span'); f.style.width = `${u.progress || 2}%`; bar.append(f); box.append(bar); }
    if (u.notes && ['ready', 'available', 'downloading'].includes(u.state)) {
      const n = el('details', 'update-notes'); n.append(el('summary', '', 'Apa yang baru'));
      n.append(renderMarkdown(u.notes)); box.append(n);
    }
  }
  function renderAbout() {
    const page = $('#page-about');
    const inner = el('div', 'page-inner narrow about');
    const app = el('header', 'about-app');
    const logo = el('img', 'about-logo'); logo.src = '/logo.svg'; logo.alt = '';
    const at = el('div'); at.append(el('h1', '', 'Civis Lab'), el('p', 'about-ver', `Versi ${S.version || '0.3'}`), el('p', '', 'Ruang simulasi kebijakan dengan banyak agen AI, riset isu terbaru dari internet, dan proyeksi data angka dengan TimesFM. Dibuat agar mudah dipakai pemangku kebijakan dan peneliti.'));
    app.append(logo, at); inner.append(app);

    inner.append(el('div', 'group-caption', 'Pengembang'));
    const dev = el('section', 'group glass dev-card');
    const head = el('div', 'dev-head');
    const av = el('div', 'dev-avatar', 'RF'); av.setAttribute('aria-hidden', 'true');
    const who = el('div', 'dev-who'); who.append(el('h2', '', DEV.name), el('p', 'dev-role', DEV.role), el('p', 'dev-place', DEV.place));
    head.append(av, who);
    const cta = button('btn btn-primary', [el('span', '', 'Buka portofolio'), icon('external')], () => openExternal(DEV.portfolio)); cta.title = DEV.portfolio;
    head.append(cta);
    dev.append(head, el('p', 'dev-focus', DEV.focus), el('p', 'dev-bio', DEV.bio));
    inner.append(dev);
    const links = el('div', 'group glass');
    links.append(linkRow('Portofolio', DEV.portfolio), linkRow('GitHub', DEV.github));
    inner.append(links);

    inner.append(el('div', 'group-caption', 'Aplikasi'));
    const info = el('div', 'group glass');
    const fact = (k, v) => { const r = el('div', 'set-row'); const t = el('div', 'set-text'); t.append(el('b', '', k), el('span', '', v)); r.append(t); return r; };
    info.append(fact('Nama', 'Civis dari bahasa Latin, artinya warga. Lab berarti laboratorium. Civis Lab adalah laboratorium warga untuk menguji kebijakan sebelum diterapkan. Sebelumnya bernama RASI Bengkulu.'), linkRow('Kode sumber', DEV.repo), fact('Teknologi', 'Rust, WebView2, dan TimesFM dari Google Research'), fact('Data', 'Riwayat, pengaturan, dan kunci API tersimpan di komputer ini saja'));
    inner.append(info);
    inner.append(el('div', 'group-caption', 'Pembaruan'));
    const upd = el('div', 'group glass'); upd.id = 'update-card'; inner.append(upd);
    inner.append(el('p', 'group-note', 'Civis Lab memeriksa rilis terbaru di GitHub, mengunduhnya di latar belakang, lalu langsung memasangnya saat tidak ada simulasi berjalan. Aplikasi tertutup beberapa detik lalu terbuka lagi. Data Anda tidak ikut berubah.'));
    inner.append(el('p', 'group-note', 'Hasil simulasi dan proyeksi adalah bahan pertimbangan, bukan kepastian. Periksa sumber dan gunakan penilaian manusia sebelum mengambil keputusan.'));
    page.replaceChildren(inner);
    renderUpdateCard(); loadUpdate();
  }

  /* Home */
  const greeting = () => { const h = new Date().getHours(); return h < 4 || h >= 19 ? 'Selamat malam' : h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : 'Selamat sore'; };
  const ASK_EXAMPLES = ['Apa dampak pergantian wakil presiden bagi kebijakan daerah?', 'Bagaimana reaksi warga jika harga beras naik menjelang Ramadan?', 'Apa tanggapan publik terhadap rencana relokasi warga bantaran sungai?'];
  const SCALES = [['6,2', 'Cepat'], ['10,3', 'Seimbang'], ['16,5', 'Mendalam']];
  function scaleControl(value, onPick) {
    const seg = el('div', 'segmented small'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Skala simulasi');
    SCALES.forEach(([v, l]) => {
      const b = button('', l, () => { seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b))); onPick(v); });
      const [a, r] = v.split(','); b.title = `${a} agen, ${r} putaran`; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(v === value)); seg.append(b);
    });
    return seg;
  }
  function renderHome() {
    const page = $('#page-home');
    const focused = document.activeElement && document.activeElement.id === 'home-ask';
    const inner = el('div', 'page-inner');
    const hero = el('header', 'home-hero');
    hero.append(el('span', 'eyebrow', greeting()), el('h1', '', 'Apa yang ingin Anda pahami hari ini?'), el('p', '', 'Tanyakan isu terbaru atau rencana kebijakan. Agen AI dengan beragam kepentingan akan membahasnya, lalu Civis Lab menyusun laporan prediksi lengkap dengan sumbernya.'));
    inner.append(hero);
    const ask = el('form', 'ask glass');
    const ta = el('textarea'); ta.id = 'home-ask'; ta.rows = 2; ta.maxLength = 2000; ta.value = S.homeQuery;
    ta.placeholder = 'Tulis pertanyaan, misalnya: Apa dampak pergantian wakil presiden bagi daerah?';
    ta.addEventListener('input', () => { S.homeQuery = ta.value; });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask.requestSubmit(); } });
    const bar = el('div', 'ask-bar');
    const web = el('label', 'toggle'); const wi = el('input'); wi.type = 'checkbox'; wi.checked = S.homeWeb; wi.addEventListener('change', () => { S.homeWeb = wi.checked; });
    const tr = el('span', 'toggle-track'); tr.append(el('span')); web.append(wi, tr, el('span', 'toggle-text', 'Cari konteks dari internet'));
    const sendBtn = button('btn btn-primary', [el('span', '', 'Diskusikan'), icon('arrow')]); sendBtn.type = 'submit';
    bar.append(web, scaleControl(S.homeScale, (v) => { S.homeScale = v; }), el('span', 'grow'), button('btn btn-plain btn-sm', 'Atur detail', () => openSetup({ question: ta.value.trim(), web: wi.checked, scale: S.homeScale })), sendBtn);
    ask.append(ta, bar);
    ask.addEventListener('submit', (e) => { e.preventDefault(); quickStart(ta.value.trim(), wi.checked, S.homeScale, sendBtn); });
    inner.append(ask);
    const ex = el('div', 'ask-examples');
    ASK_EXAMPLES.forEach((q) => ex.append(button('chip', q, () => { ta.value = q; S.homeQuery = q; ta.focus(); })));
    inner.append(ex);
    const tiles = el('div', 'tiles');
    tiles.append(tile('Simulasi kebijakan', 'Uji rancangan kebijakan dengan dokumen Anda sendiri.', 'sim', () => openSetup({ web: false })));
    tiles.append(tile('Proyeksi data', 'Unggah tabel Excel, lihat perkiraan angka ke depan dengan TimesFM.', 'fc', () => go('forecast', { create: true })));
    tiles.append(tile('Panduan', 'Cara membaca hasil, batasan, dan tips memakai Civis Lab.', 'help', () => go('help')));
    inner.append(tiles);
    inner.append(simTable());
    if (window.RASI.forecast) inner.append(window.RASI.forecast.table());
    const eng = el('div', 'engine-line');
    eng.append(el('span', 'engine-cap', 'Mesin AI'));
    S.providers.forEach((p) => { const x = el('span', `engine-item${p.available ? ' ok' : ''}`); x.append(el('b', '', p.label), el('span', '', p.available ? 'Siap' : 'Belum siap')); eng.append(x); });
    eng.append(button('link-btn', 'Atur', () => go('settings')));
    inner.append(eng);
    page.replaceChildren(inner);
    if (focused) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  }
  function tile(title, text, kind, fn) {
    const t = button('tile glass', [], fn);
    const art = svgEl('svg', { viewBox: '0 0 120 56', class: `tile-art art-${kind}`, 'aria-hidden': 'true' });
    if (kind === 'sim') {
      const pts = [[18, 28], [48, 12], [52, 42], [84, 22], [102, 44], [96, 8]];
      [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [1, 2]].forEach(([a, b]) => art.append(svgEl('line', { x1: pts[a][0], y1: pts[a][1], x2: pts[b][0], y2: pts[b][1], class: 'a-line' })));
      pts.forEach(([x, y], i) => { const k = i === 3 ? 6 : 4; art.append(svgEl('rect', { x: x - k, y: y - k, width: 2 * k, height: 2 * k, rx: i === 3 ? 3.5 : 2.5, class: `a-node n${i % 4}` })); });
    } else if (kind === 'fc') {
      art.append(svgEl('path', { d: 'M70 30 L84 20 L98 26 L114 12 L114 34 L98 42 L84 38 L70 34 Z', class: 'a-band' }));
      art.append(svgEl('polyline', { points: '6,44 18,38 30,41 42,30 54,33 70,32', class: 'a-hist' }));
      art.append(svgEl('polyline', { points: '70,32 84,29 98,34 114,23', class: 'a-fc' }));
      art.append(svgEl('line', { x1: 70, y1: 6, x2: 70, y2: 52, class: 'a-now' }));
    } else {
      [[8, 14, 70], [8, 24, 96], [8, 34, 84], [8, 44, 52]].forEach(([x, y, w], i) => art.append(svgEl('rect', { x, y, width: w, height: 4, rx: 2, class: `a-text${i === 0 ? ' strong' : ''}` })));
    }
    t.append(art, el('b', '', title), el('span', '', text));
    return t;
  }
  function emptyRow(text) { return el('p', 'table-empty', text); }
  function simTable() {
    const sec = el('section', 'home-sec');
    const head = el('div', 'sec-head'); head.append(el('h2', '', 'Simulasi'));
    const search = el('label', 'search-field'); search.append(icon('search'));
    const si = el('input'); si.type = 'search'; si.placeholder = 'Cari simulasi'; si.value = S.homeFilter || ''; search.append(si);
    if (S.runs.length > 4) head.append(search);
    sec.append(head);
    const wrap = el('div', 'table-wrap glass');
    const draw = () => {
      S.homeFilter = si.value; const q = si.value.trim().toLowerCase();
      wrap.replaceChildren();
      if (!S.runs.length) { wrap.append(emptyRow('Belum ada simulasi. Tulis pertanyaan di atas untuk memulai yang pertama.')); return; }
      const list = S.runs.filter((r) => !q || `${r.title} ${r.question || ''}`.toLowerCase().includes(q));
      const t = el('table', 'table'); const th = el('thead'); const hr = el('tr');
      [['Judul', ''], ['Status', ''], ['Mesin', 'hide-sm'], ['Skala', 'hide-sm'], ['Dibuat', ''], ['', '']].forEach(([h, c]) => hr.append(el('th', c, h))); th.append(hr);
      const tb = el('tbody');
      list.forEach((r) => {
        const row = el('tr', 'row-link'); row.tabIndex = 0;
        row.addEventListener('click', () => openRun(r.id)); row.addEventListener('keydown', (e) => { if (e.key === 'Enter') openRun(r.id); });
        const tdT = el('td', 'td-title'); tdT.append(el('b', '', r.title)); if (r.question) tdT.append(el('span', '', short(r.question, 110)));
        const tdS = el('td'); const bd = badge(r.status); if (r.status === 'running') bd.textContent = `Berjalan ${r.progress || 0}%`; tdS.append(bd);
        const tdA = el('td', 'td-act');
        if (r.status !== 'running') tdA.append(button('icon-btn small', icon('trash'), (e) => { e.stopPropagation(); deleteRun(r); }, 'Hapus simulasi'));
        row.append(tdT, tdS, el('td', 'hide-sm', `${PROVIDER_NAME[r.provider] || r.provider || ''}${r.web ? ', internet' : ''}`), el('td', 'num hide-sm', `${r.agents} agen${r.rounds ? `, ${r.rounds} putaran` : ''}`), el('td', 'num', formatDate(r.created_at)), tdA);
        tb.append(row);
      });
      t.append(th, tb); wrap.append(t);
      if (!list.length) wrap.append(emptyRow(`Tidak ada simulasi berisi "${si.value.trim()}".`));
    };
    si.addEventListener('input', draw); draw();
    sec.append(wrap); return sec;
  }
  const titleFrom = (q) => { const t = clean(q).replace(/[?!.]+$/, '').replace(/^(apa|bagaimana|mengapa|kenapa|siapa|seberapa|apakah)\s+/i, ''); const w = t.split(/\s+/).slice(0, 9).join(' '); return (w.charAt(0).toUpperCase() + w.slice(1)).slice(0, 120) || 'Simulasi baru'; };
  function pickProvider() {
    const saved = localStorage.getItem('rasi-provider');
    const avail = S.providers.filter((p) => p.available);
    return (avail.find((p) => p.id === saved) || avail[0] || {}).id;
  }
  async function quickStart(question, web, scale, btn) {
    if (!question) { toast('Tulis pertanyaan lebih dulu.', 'bad'); const t = $('#home-ask'); if (t) t.focus(); return; }
    if (!web) { openSetup({ question, web, scale }); return; }
    const provider = pickProvider();
    if (!provider) { toast('Belum ada mesin AI yang siap. Atur di Pengaturan.', 'bad'); go('settings'); return; }
    const [agents, rounds] = scale.split(',').map(Number);
    btn.disabled = true;
    try {
      const d = await api('/api/runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: titleFrom(question), question, context: '', provider, agents, rounds, docs: [], web: true, forecasts: [] }) });
      S.homeQuery = ''; await loadHistory(); openRun(d.id);
    } catch (e) { toast(e.message, 'bad'); }
    btn.disabled = false;
  }

  /* ------------------------------------------------------------------ */
  /* Setup sheet                                                         */
  /* ------------------------------------------------------------------ */
  const form = $('#simulation-form'), dialog = $('#setup-dialog'), errorBox = $('#form-error');
  function showError(msg) { errorBox.textContent = clean(msg); errorBox.hidden = !msg; if (msg) errorBox.scrollIntoView({ block: 'nearest' }); }
  function setScale(v) { const [a, r] = v.split(','); $('#agents').value = a; $('#rounds').value = r; updateEstimate(); }
  function syncScale() {
    const v = `${$('#agents').value},${$('#rounds').value}`;
    document.querySelectorAll('#scale-presets [data-scale]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.scale === v)));
  }
  document.querySelectorAll('#scale-presets [data-scale]').forEach((b) => b.addEventListener('click', () => setScale(b.dataset.scale)));
  async function openSetup(opts = {}) {
    showError('');
    if (opts.question) $('#question').value = opts.question;
    if (opts.title) $('#title').value = opts.title;
    if (opts.web != null) $('#web').checked = !!opts.web;
    if (opts.scale) setScale(opts.scale);
    if (opts.forecasts) S.attach = new Set(opts.forecasts);
    try { const d = await api('/api/forecasts'); S.forecasts = d.forecasts || []; } catch (e) { /* keep */ }
    renderDocs(); renderProviders(); renderAttach(); updateEstimate(); updateWebHint();
    if (!dialog.open) dialog.showModal();
    setTimeout(() => ($('#question').value ? $('#submit-button') : $('#question')).focus(), 60);
  }
  const ex = $('#examples');
  EXAMPLES.forEach((e) => ex.append(button('chip', e.label, () => { $('#title').value = e.title; $('#question').value = e.question; $('#context').value = e.context; $('#web').checked = false; updateEstimate(); updateWebHint(); })));
  function renderAttach() {
    const box = $('#attach-box'), list = $('#attach-list'); list.replaceChildren();
    box.hidden = !S.forecasts.length;
    S.forecasts.slice(0, 12).forEach((f) => {
      const on = S.attach.has(f.id);
      const b = button(`chip attach${on ? ' is-on' : ''}`, [icon(on ? 'check' : 'chart'), el('span', '', short(f.title, 40))], () => { if (S.attach.has(f.id)) S.attach.delete(f.id); else S.attach.add(f.id); renderAttach(); });
      b.setAttribute('aria-pressed', String(on)); list.append(b);
    });
  }
  function updateWebHint() {
    const prov = (form.querySelector('input[name=provider]:checked') || {}).value;
    $('#web-hint').textContent = !$('#web').checked ? 'Mati. Agen hanya memakai bahan yang Anda berikan.' : prov === 'claude' ? 'Claude menelusuri web sendiri, ditambah berita terbaru dan Wikipedia. Hasilnya dibahas semua agen.' : 'Berita terbaru dan Wikipedia dirangkum lebih dulu, lalu dibahas semua agen.';
  }
  $('#web').addEventListener('change', () => { updateWebHint(); updateEstimate(); });
  function renderProviders() {
    const box = $('#provider-list'); if (!box) return; box.replaceChildren();
    const pick = pickProvider();
    const grp = el('div', 'group');
    S.providers.forEach((p) => {
      const row = el('label', `provider${p.available ? '' : ' is-off'}`);
      const input = el('input'); input.type = 'radio'; input.name = 'provider'; input.value = p.id; input.disabled = !p.available; input.checked = p.id === pick;
      const logo = el('span', `prov-logo p-${p.id}`, p.id === 'claude' ? 'C' : p.id === 'codex' ? 'G' : 'API');
      const info = el('span', 'prov-info'); info.append(el('b', '', p.label), el('span', '', p.detail));
      row.append(input, logo, info);
      row.append(el('span', `prov-badge ${p.available ? 'ok' : ''}`, p.available ? 'Siap' : 'Belum siap'));
      if (p.id === 'custom') row.append(button('btn btn-secondary btn-sm', p.available ? 'Ubah' : 'Atur', (e) => { e.preventDefault(); dialog.close(); go('settings'); }));
      grp.append(row);
    });
    box.append(grp);
    if (!S.providers.some((p) => p.available)) box.append(el('p', 'hint warn', 'Belum ada mesin AI yang siap. Masuk ke Claude Code atau Codex di komputer ini, atau atur API kustom di Pengaturan.'));
  }
  $('#provider-list').addEventListener('change', (e) => { if (e.target.name === 'provider') { localStorage.setItem('rasi-provider', e.target.value); updateWebHint(); } });
  function docChars() { return S.docs.reduce((a, d) => a + d.chars, 0) + $('#context').value.length; }
  function updateEstimate() {
    const agents = +$('#agents').value, rounds = +$('#rounds').value;
    $('#agents-value').textContent = agents; $('#rounds-value').textContent = rounds;
    for (const r of [$('#agents'), $('#rounds')]) r.style.setProperty('--p', `${(r.value - r.min) / (r.max - r.min) * 100}%`);
    syncScale();
    const chars = docChars();
    $('#char-count').textContent = `${fmt(chars)} karakter bahan${S.docs.length ? ` dari ${S.docs.length} dokumen` : ''}`;
    const web = $('#web').checked;
    const g = clamp(Math.ceil((chars + (web ? 4000 : 0)) / 12000), 1, 3);
    const calls = (web ? 1 : 0) + g + 1 + Math.ceil(agents / 5) * rounds + 1;
    const lo = Math.max(1, Math.round(calls * 20 / 60)), hi = Math.max(2, Math.round(calls * 60 / 60)) + (web ? 2 : 0);
    const box = $('#request-estimate'); box.replaceChildren();
    box.append(el('b', '', `Sekitar ${calls} permintaan AI, ${lo} sampai ${hi} menit`), el('span', '', 'Satu permintaan melayani hingga lima agen sekaligus agar kuota langganan lebih hemat.'));
  }
  ['agents', 'rounds', 'context'].forEach((id) => $(`#${id}`).addEventListener('input', updateEstimate));
  function renderDocs() {
    const box = $('#doc-list'); box.replaceChildren();
    S.docs.forEach((d, i) => {
      const c = el('div', 'doc-item'); c.append(icon('doc'), el('span', 'doc-name', d.name), el('em', '', `${fmt(d.chars)} karakter`));
      c.append(button('icon-btn small', icon('x'), () => { S.docs.splice(i, 1); renderDocs(); updateEstimate(); }, `Hapus ${d.name}`));
      box.append(c);
    });
    if (S.uploading) { const c = el('div', 'doc-item is-loading'); const tr = el('span', 'mini-track'); tr.append(el('span')); c.append(tr, el('span', 'doc-name', `Membaca ${S.uploading} berkas...`)); box.append(c); }
  }
  async function addFiles(files) {
    for (const f of files) {
      if (f.size > 20 * 1024 * 1024) { showError(`${f.name} lebih dari 20 MB.`); continue; }
      if (S.docs.length >= 10) { showError('Maksimal 10 dokumen.'); break; }
      S.uploading++; renderDocs();
      try {
        const d = await api('/api/extract', { method: 'POST', headers: { 'x-file-name': encodeURIComponent(f.name) }, body: f });
        S.docs.push({ name: d.name, text: d.text, chars: d.chars }); showError('');
      } catch (e) { showError(`${f.name}: ${e.message}`); }
      S.uploading--; renderDocs(); updateEstimate();
    }
  }
  const dz = $('#dropzone'), fileInput = $('#file-input');
  fileInput.addEventListener('change', () => { addFiles([...fileInput.files]); fileInput.value = ''; });
  dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
  ['dragenter', 'dragover'].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.remove('is-over'); }));
  dz.addEventListener('drop', (e) => addFiles([...e.dataTransfer.files]));
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); showError('');
    const question = $('#question').value.trim(), context = $('#context').value.trim(), web = $('#web').checked;
    const title = $('#title').value.trim() || titleFrom(question);
    const provider = (form.querySelector('input[name=provider]:checked') || {}).value;
    const forecasts = [...S.attach].filter((id) => S.forecasts.some((f) => f.id === id));
    if (!question) { showError('Tulis apa yang ingin dibahas atau diprediksi.'); $('#question').focus(); return; }
    if (!context && !S.docs.length && !web && !forecasts.length) { showError('Aktifkan riset internet, unggah dokumen, tempel teks, atau lampirkan proyeksi.'); return; }
    if (S.uploading) { showError('Tunggu sampai semua berkas selesai dibaca.'); return; }
    if (!provider) { showError('Pilih mesin AI yang siap dipakai.'); return; }
    const btn = $('#submit-button'); btn.disabled = true; btn.textContent = 'Memulai...';
    try {
      const d = await api('/api/runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, question, context, provider, agents: +$('#agents').value, rounds: +$('#rounds').value, docs: S.docs.map(({ name, text }) => ({ name, text })), web, forecasts }) });
      dialog.close(); form.reset(); S.docs = []; S.attach = new Set(); $('#web').checked = true; setScale('10,3');
      await loadHistory(); openRun(d.id);
    } catch (err) { showError(err.message); }
    btn.disabled = false; btn.textContent = 'Mulai simulasi';
  });
  $('#close-setup').addEventListener('click', () => dialog.close());
  $('#cancel-setup').addEventListener('click', () => dialog.close());
  $('#new-simulation').addEventListener('click', () => openSetup());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  /* ------------------------------------------------------------------ */
  /* Settings page                                                       */
  /* ------------------------------------------------------------------ */
  const sres = $('#settings-result');
  /* Model and effort per CLI engine. Empty values keep the engine's own default. */
  const ENGINE_OPTS = {
    claude: {
      models: [['', 'Bawaan Claude Code'], ['fable', 'Fable, paling cerdas'], ['opus', 'Opus, sangat cerdas'], ['sonnet', 'Sonnet, seimbang'], ['haiku', 'Haiku, cepat dan hemat']],
      efforts: [['', 'Bawaan'], ['low', 'Rendah'], ['medium', 'Sedang'], ['high', 'Tinggi'], ['xhigh', 'Sangat tinggi'], ['max', 'Maksimal']]
    },
    codex: {
      models: [['', 'Bawaan Codex']],
      efforts: [['', 'Bawaan'], ['low', 'Rendah'], ['medium', 'Sedang'], ['high', 'Tinggi']]
    }
  };
  const OTHER = '__lain';
  function engineConfig(p) {
    const opts = ENGINE_OPTS[p.id]; const cur = p.engine || {};
    const wrap = el('div', 'engine-cfg');
    const known = opts.models.some(([v]) => v === (cur.model || ''));
    const model = el('select'); model.setAttribute('aria-label', 'Model');
    opts.models.concat([[OTHER, 'Lainnya, ketik nama model']]).forEach(([v, l]) => { const o = el('option', '', l); o.value = v; model.append(o); });
    model.value = known ? (cur.model || '') : OTHER;
    const custom = el('input'); custom.placeholder = p.id === 'claude' ? 'contoh: claude-opus-5-5' : 'nama model Codex'; custom.spellcheck = false; custom.autocomplete = 'off';
    custom.value = known ? '' : (cur.model || ''); custom.hidden = model.value !== OTHER; custom.setAttribute('aria-label', 'Nama model');
    const effort = el('select'); effort.setAttribute('aria-label', 'Effort');
    opts.efforts.forEach(([v, l]) => { const o = el('option', '', l); o.value = v; effort.append(o); });
    effort.value = cur.effort || '';
    const save = async () => {
      const m = model.value === OTHER ? custom.value.trim() : model.value;
      if (model.value === OTHER && !m) return;
      try {
        await api('/api/settings/engine', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, model: m, effort: effort.value }) });
        toast(`Pengaturan ${p.id === 'claude' ? 'Claude' : 'ChatGPT'} disimpan.`, 'ok'); loadProviders();
      } catch (e) { toast(e.message, 'bad'); }
    };
    model.addEventListener('change', () => { custom.hidden = model.value !== OTHER; if (model.value === OTHER) custom.focus(); else save(); });
    custom.addEventListener('change', save);
    effort.addEventListener('change', save);
    const f1 = el('label', 'engine-field'); f1.append(el('span', '', 'Model'), model, custom);
    const f2 = el('label', 'engine-field'); f2.append(el('span', '', 'Effort'), effort);
    wrap.append(f1, f2);
    return wrap;
  }
  function renderProviderStatus() {
    const box = $('#provider-status'); if (!box) return;
    if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    box.replaceChildren();
    S.providers.forEach((p) => {
      const r = el('div', 'set-row');
      const logo = el('span', `prov-logo p-${p.id}`, p.id === 'claude' ? 'C' : p.id === 'codex' ? 'G' : 'API');
      const info = el('span', 'prov-info'); info.append(el('b', '', p.label), el('span', '', p.detail));
      r.append(logo, info, el('span', `prov-badge ${p.available ? 'ok' : ''}`, p.available ? 'Siap' : 'Belum siap'));
      box.append(r);
      if (p.available && ENGINE_OPTS[p.id]) box.append(engineConfig(p));
    });
  }
  function renderPresets() {
    const box = $('#preset-list'); box.replaceChildren();
    PRESETS.forEach((p) => box.append(button(`chip${S.preset === p.id ? ' is-on' : ''}`, p.label, () => {
      S.preset = p.id; if (p.base) $('#set-base').value = p.base; if (p.model) $('#set-model').value = p.model;
      $('#key-hint').textContent = p.id === 'ollama' ? 'Ollama lokal tidak memerlukan kunci. Pastikan Ollama sedang berjalan.' : 'Buat kunci di situs layanan tersebut lalu tempel di sini.';
      renderPresets();
    })));
  }
  async function openSettings() {
    sres.hidden = true;
    loadProviders();
    try { const d = await api('/api/settings'); S.settings = d.custom; } catch (e) { S.settings = {}; }
    const c = S.settings || {};
    S.preset = c.preset || ''; $('#set-base').value = c.base_url || ''; $('#set-model').value = c.model || ''; $('#set-key').value = '';
    $('#set-key').placeholder = c.has_key ? 'Kunci tersimpan. Isi hanya jika ingin mengganti.' : 'Tempel kunci API';
    renderPresets();
    if (window.RASI.forecast) window.RASI.forecast.engineCard();
    renderHistoryCard();
  }
  async function saveSettings() {
    const body = { base_url: $('#set-base').value.trim(), model: $('#set-model').value.trim(), preset: S.preset, api_key: $('#set-key').value.trim() || null };
    if (!body.base_url || !body.model) throw new Error('Isi alamat API dan nama model.');
    await api('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    await loadProviders();
  }
  $('#settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await saveSettings(); sres.hidden = false; sres.className = 'settings-result ok'; sres.textContent = 'Pengaturan API disimpan.'; } catch (err) { sres.hidden = false; sres.className = 'settings-result bad'; sres.textContent = clean(err.message); }
  });
  $('#test-settings').addEventListener('click', async () => {
    const b = $('#test-settings'); b.disabled = true; b.textContent = 'Menguji...'; sres.hidden = true;
    try { await saveSettings(); const r = await api('/api/settings/test', { method: 'POST' }); sres.className = 'settings-result ok'; sres.textContent = `Berhasil. Model menjawab: "${clean(r.reply)}"`; }
    catch (err) { sres.className = 'settings-result bad'; sres.textContent = clean(err.message); }
    sres.hidden = false; b.disabled = false; b.textContent = 'Simpan dan uji';
  });

  /* ------------------------------------------------------------------ */
  /* Controls                                                            */
  /* ------------------------------------------------------------------ */
  document.querySelectorAll('#viz-switch [data-viz]').forEach((b) => b.addEventListener('click', () => setViz(b.dataset.viz)));
  $('#fit-graph').addEventListener('click', () => Graph.fit());
  $('#relayout-graph').addEventListener('click', () => Graph.relayout());
  document.querySelectorAll('#zoom [data-zoom]').forEach((b) => b.addEventListener('click', () => Graph.zoomBy(b.dataset.zoom === 'in' ? 1.25 : .8)));
  const labelsBox = $('#edge-labels');
  labelsBox.checked = localStorage.getItem('rasi-edge-labels') === '1'; Graph.setLabels(labelsBox.checked);
  labelsBox.addEventListener('change', () => { Graph.setLabels(labelsBox.checked); localStorage.setItem('rasi-edge-labels', labelsBox.checked ? '1' : '0'); });
  $('#replay-range').addEventListener('input', (e) => { stopReplay(); const v = +e.target.value; S.replay = v >= maxRound(S.run) ? null : v; renderViz(); });
  $('#replay-play').addEventListener('click', () => {
    if (S.replayTimer) { stopReplay(); return; }
    const R = maxRound(S.run); S.replay = 1; renderViz();
    S.replayTimer = setInterval(() => { if (!S.replay || S.replay >= R) { S.replay = null; stopReplay(); renderViz(); return; } S.replay++; renderViz(); }, 1300);
    renderReplay();
  });
  function setView(v) {
    $('#workspace').dataset.view = v; localStorage.setItem('rasi-view', v);
    document.querySelectorAll('#view-switch [data-view]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.view === v)));
  }
  document.querySelectorAll('#view-switch [data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  setView(localStorage.getItem('rasi-view') || 'split');

  /* Theme */
  const media = matchMedia('(prefers-color-scheme: dark)');
  function applyTheme(pref) {
    if (!['auto', 'light', 'dark'].includes(pref)) pref = 'auto';
    const t = pref === 'auto' ? (media.matches ? 'dark' : 'light') : pref;
    document.documentElement.dataset.theme = t; localStorage.setItem('rasi-theme', pref);
    document.querySelectorAll('#theme-switch [data-theme-pref]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.themePref === pref)));
  }
  document.querySelectorAll('#theme-switch [data-theme-pref]').forEach((b) => b.addEventListener('click', () => applyTheme(b.dataset.themePref)));
  media.addEventListener('change', () => { if ((localStorage.getItem('rasi-theme') || 'auto') === 'auto') applyTheme('auto'); });
  applyTheme(localStorage.getItem('rasi-theme') || 'auto');

  /* Glass light: a soft highlight follows the pointer on glass surfaces. */
  let glassRaf = 0, glassEvt = null;
  document.addEventListener('pointermove', (e) => {
    glassEvt = e; if (glassRaf) return;
    glassRaf = requestAnimationFrame(() => {
      glassRaf = 0; const t = glassEvt.target.closest && glassEvt.target.closest('.glass'); if (!t) return;
      const r = t.getBoundingClientRect();
      t.style.setProperty('--mx', `${glassEvt.clientX - r.left}px`); t.style.setProperty('--my', `${glassEvt.clientY - r.top}px`);
    });
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { document.querySelectorAll('.menu').forEach((m) => m.remove()); if (!nodeCard.hidden) closeCard(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); openSetup(); }
  });

  /* Shared helpers for forecast.js */
  window.RASI = {
    el, svgEl, button, icon, api, toast, clean, fmt, short, formatDate, renderMarkdown, saveFile, fileBase, csvCell, popMenu, badge,
    providers: () => S.providers, pickProvider, go, openSetup, page: () => S.page, askConfirm, openExternal,
    setForecasts(list) { S.forecasts = list; renderRecent(); if (S.page === 'settings') renderHistoryCard(); },
    forecasts: () => S.forecasts, refreshRecent: renderRecent, renderHome: () => { if (S.page === 'home') renderHome(); }
  };

  /* Boot: wait for forecast.js so the home page can show projections too. */
  window.addEventListener('load', async () => {
    await Promise.all([loadProviders(), loadHistory(), window.RASI.forecast ? window.RASI.forecast.load() : null]);
    S.loaded = true;
    loadUpdate();
    const running = S.runs.find((r) => r.status === 'running');
    const last = localStorage.getItem('rasi-last');
    const lastPage = localStorage.getItem('rasi-page');
    const pick = running || (lastPage === 'sim' && S.runs.find((r) => r.id === last));
    if (pick) openRun(pick.id);
    else go(['forecast', 'settings', 'help'].includes(lastPage) ? lastPage : 'home');
    updateEstimate();
  });
})();
