(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';

  const AGENTS = ['Warga', 'Pemerintah daerah', 'Pelaku usaha', 'Akademisi', 'Kelompok rentan', 'Pelaksana lapangan', 'Organisasi masyarakat', 'Pengamat lingkungan'];
  const ROLES = {
    'Warga': 'Merasakan dampak kebijakan secara langsung dalam keseharian.',
    'Pemerintah daerah': 'Menimbang anggaran, kewenangan, dan aturan yang berlaku.',
    'Pelaku usaha': 'Menghitung biaya, peluang, dan kelangsungan usaha.',
    'Akademisi': 'Menguji asumsi dengan data dan kajian.',
    'Kelompok rentan': 'Menyuarakan kebutuhan pihak yang paling mudah terdampak.',
    'Pelaksana lapangan': 'Melihat apa yang mudah dan sulit dikerjakan di lapangan.',
    'Organisasi masyarakat': 'Menjembatani aspirasi warga dan pengawasan publik.',
    'Pengamat lingkungan': 'Menilai dampak terhadap alam dan keberlanjutan.'
  };
  const PROVIDERS = { claude: 'Claude', codex: 'ChatGPT / Codex', deepseek: 'DeepSeek' };
  const STEPS = [['persoalan', 'Persoalan'], ['agen', 'Agen'], ['simulasi', 'Simulasi'], ['laporan', 'Laporan']];
  const STATUS = { running: 'Sedang berjalan', completed: 'Selesai', failed: 'Gagal', cancelled: 'Dibatalkan' };

  const S = {
    providers: [], runs: [], runId: null, run: null, step: null,
    agent: null, round: 'all', replay: null, replayTimer: null,
    selected: null, timer: null, seen: Infinity, loaded: false, viz: 'graph', expanded: new Set(), contextOpen: false
  };

  // Typography is normalised only for display; saved simulations stay untouched.
  const clean = (v) => String(v ?? '').replace(/\s*\u2014\s*/g, ', ');
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = clean(text);
    return n;
  }
  function svgEl(tag, attrs = {}) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  }
  function button(cls, text, onClick) {
    const b = el('button', cls, text);
    b.type = 'button';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) | 0; return Math.abs(h); };
  const tone = (name) => { const i = AGENTS.indexOf(name); return `tone-${i < 0 ? hash(name) % 8 : i}`; };
  const initials = (name) => String(name || 'R').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const short = (s, n) => { s = clean(s); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
  const statusLabel = (s) => STATUS[s] || 'Belum diketahui';
  const formatDate = (v, long) => {
    if (!v) return '';
    const d = new Date(/^\d+$/.test(String(v)) ? Number(v) * (String(v).length <= 10 ? 1000 : 1) : v);
    if (Number.isNaN(d.getTime())) return String(v);
    return new Intl.DateTimeFormat('id-ID', long ? { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
  };
  function avatar(name, size = '') {
    return el('span', `avatar ${size} ${tone(name)}`, initials(name));
  }

  async function api(path, options = {}) {
    const res = await fetch(path, options);
    let data;
    try { data = await res.json(); } catch (_) { throw new Error(`Respons aplikasi tidak dapat dibaca (${res.status}).`); }
    if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : (data.message || `Permintaan gagal (${res.status}).`));
    return data;
  }

  function renderReport(text) {
    const wrap = el('div', 'report');
    let list = null;
    const inline = (target, value) => {
      for (const part of value.split(/(\*\*[^*]+\*\*)/g)) {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) target.append(el('strong', '', part.slice(2, -2)));
        else if (part) target.append(document.createTextNode(clean(part)));
      }
    };
    for (const line of String(text || '').split(/\r?\n/)) {
      const t = line.trim();
      if (!t) { list = null; continue; }
      const h = t.match(/^#{1,4}\s+(.+)$/);
      const item = t.match(/^(?:([-*•])\s+|(\d+)[.)]\s+)(.+)$/);
      if (h) { list = null; wrap.append(el('h5', '', h[1].replace(/\*\*/g, ''))); }
      else if (item) {
        const type = item[2] ? 'ol' : 'ul';
        if (!list || list.tagName.toLowerCase() !== type) { list = el(type); wrap.append(list); }
        const li = el('li'); inline(li, item[3]); list.append(li);
      } else { list = null; const p = el('p'); inline(p, t); wrap.append(p); }
    }
    return wrap;
  }

  /* ------------------------------------------------------------------ */
  /* Force-directed relation graph                                       */
  /* ------------------------------------------------------------------ */
  const Graph = (() => {
    const stage = $('#graph-stage');
    const root = svgEl('svg', { class: 'graph-svg', 'aria-hidden': 'true' });
    const defs = svgEl('defs');
    const marker = svgEl('marker', { id: 'arrow', viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '7', markerHeight: '7', markerUnits: 'userSpaceOnUse', orient: 'auto' });
    const head = svgEl('path', { d: 'M0 1 L9 5 L0 9 z' });
    head.style.fill = 'var(--edge-strong)';
    marker.append(head); defs.append(marker);
    const vp = svgEl('g'), gO = svgEl('g', { class: 'orbits' }), gL = svgEl('g'), gT = svgEl('g'), gN = svgEl('g');
    gT.style.display = 'none';
    const orbits = [svgEl('circle', { r: 70 }), svgEl('circle', { r: 210 }), svgEl('circle', { r: 296 })];
    gO.append(...orbits);
    gO.style.display = 'none';
    vp.append(gO, gL, gT, gN); root.append(defs, vp); stage.prepend(root);
    let ringA = 210;

    const Q = { topik: 700, agen: 520, putaran: 280, pendapat: 100 };
    const LK = { membahas: [200, .05], tahap: [80, .1], menyampaikan: [58, .6], menanggapi: [180, .008], pada: [140, 0] };
    let nodes = [], links = [], byId = new Map();
    let view = { x: 0, y: 0, k: 1 }, W = stage.clientWidth || 1, H = stage.clientHeight || 1;
    let alpha = 0, alphaTarget = 0, raf = 0, userMoved = false, autoFit = false, fitRaf = 0;
    let hoverId = null, selectedId = null, pinned = null, labels = false;
    const on = {};

    function nodeEl(n) {
      if (!n.el) {
        n.el = svgEl('g', { 'data-id': n.id });
        n.halo = svgEl('circle', { class: 'halo' });
        n.body = svgEl('circle', { class: 'body' });
        n.el.append(n.halo, n.body);
        if (n.type === 'topik' || n.type === 'agen') {
          n.ini = svgEl('text', { class: 'initials' });
          n.pill = svgEl('rect', { class: 'pill', rx: 9, height: 19 });
          n.el.append(n.ini, n.pill);
        }
        n.name = svgEl('text', { class: 'name' });
        n.el.append(n.name);
        gN.append(n.el);
        if (n.delay) n.el.style.animationDelay = n.body.style.animationDelay = `${n.delay}ms`;
        if (n.isNew) setTimeout(() => n.el && n.el.classList.remove('is-new'), 900 + (n.delay || 0));
      }
      n.el.setAttribute('class', `gnode t-${n.type} ${n.tone}${n.isNew ? ' is-new' : ''}${n.data && n.data.latest ? ' is-latest' : ''}`);
      n.isNew = false;
      n.body.setAttribute('r', n.r);
      n.halo.setAttribute('r', n.r + 4);
      if (n.ini) n.ini.textContent = initials(n.label);
      if (n.name.textContent !== n.label) { n.name.textContent = n.label; n.pw = 0; }
      if (n.type === 'pendapat') { n.name.setAttribute('x', n.r + 3); n.name.setAttribute('y', 3); }
      else if (n.pill) { n.name.setAttribute('x', 0); n.name.setAttribute('y', n.r + 18.5); n.pill.setAttribute('y', n.r + 5); n.pw = 0; }
      else { n.name.setAttribute('x', 0); n.name.setAttribute('y', n.r + 14); }
    }
    function linkEl(l) {
      if (!l.el) {
        l.el = svgEl('path');
        l.lab = svgEl('text', { class: 'glabel' });
        gL.append(l.el); gT.append(l.lab);
      }
      l.el.setAttribute('class', `glink k-${l.kind} ${l.tone}`);
      if (l.kind === 'menanggapi') l.el.setAttribute('marker-end', 'url(#arrow)');
      l.lab.textContent = l.label;
    }

    function setData(defsN, defsL, opt = {}) {
      const next = new Map();
      let added = 0;
      for (const d of defsN) {
        let n = byId.get(d.id);
        if (!n) {
          const a = d.anchor && (next.get(d.anchor) || byId.get(d.anchor));
          const h = hash(d.id), ang = (h % 360) * Math.PI / 180, rad = a ? 26 + (h % 23) : 0;
          const bx = d.seed ? d.seed.x : (a ? a.x : 0), by = d.seed ? d.seed.y : (a ? a.y : 0);
          n = { id: d.id, x: bx + Math.cos(ang) * rad, y: by + Math.sin(ang) * rad, vx: 0, vy: 0, fx: null, fy: null, isNew: true, delay: opt.reset ? next.size * 28 : 0 };
          added++;
        }
        Object.assign(n, { type: d.type, label: d.label, tone: d.tone || '', r: d.r, data: d.data });
        next.set(d.id, n);
      }
      for (const [id, n] of byId) if (!next.has(id) && n.el) n.el.remove();
      byId = next; nodes = [...next.values()];
      const old = new Map(links.map((l) => [l.id, l]));
      links = [];
      for (const d of defsL) {
        const s = byId.get(d.source), t = byId.get(d.target);
        if (!s || !t || s === t) continue;
        let l = old.get(d.id);
        if (l) old.delete(d.id); else l = { id: d.id };
        Object.assign(l, { s, t, kind: d.kind, label: d.label, tone: d.tone || '' });
        links.push(l);
      }
      for (const l of old.values()) { l.el && l.el.remove(); l.lab && l.lab.remove(); }
      nodes.forEach(nodeEl); links.forEach(linkEl);
      gN.append(...nodes.filter((n) => n.type !== 'pendapat').map((n) => n.el));
      if (selectedId && !byId.has(selectedId)) select(null);
      if (pinned && !byId.has(pinned)) pinned = null;
      ringA = Math.max(130, nodes.filter((n) => n.type === 'agen').length * 32);
      orbits[1].setAttribute('r', ringA); orbits[2].setAttribute('r', ringA + 74);
      gO.style.display = nodes.length ? '' : 'none';
      if (opt.reset) {
        userMoved = false; alpha = 1;
        for (let i = 0; i < 260; i++) tick();
        fit(false);
      } else if (added) { alpha = Math.max(alpha, .45); autoFit = !userMoved; }
      focus(); draw(); start();
    }

    function clear() {
      nodes.forEach((n) => n.el && n.el.remove());
      links.forEach((l) => { l.el && l.el.remove(); l.lab && l.lab.remove(); });
      nodes = []; links = []; byId = new Map(); gO.style.display = 'none';
      selectedId = hoverId = pinned = null; view = { x: 0, y: 0, k: 1 }; alpha = 0;
      draw();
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
          if (d < 420) {
            const f = (Q[p.type] + Q[q.type]) * .5 * a / d2;
            p.vx -= dx * f; p.vy -= dy * f; q.vx += dx * f; q.vy += dy * f;
          }
          const min = p.r + q.r + (p.type === 'pendapat' && q.type === 'pendapat' ? 5 : 14);
          if (d < min) {
            const push = (min - d) / d * .25;
            p.x -= dx * push; p.y -= dy * push; q.x += dx * push; q.y += dy * push;
          }
        }
      }
      for (const l of links) {
        const [L, st] = LK[l.kind] || [100, .1];
        const dx = l.t.x + l.t.vx - l.s.x - l.s.vx, dy = l.t.y + l.t.vy - l.s.y - l.s.vy;
        const d = Math.hypot(dx, dy) || 1, f = (d - L) / d * a * st;
        l.t.vx -= dx * f * .5; l.t.vy -= dy * f * .5; l.s.vx += dx * f * .5; l.s.vy += dy * f * .5;
      }
      for (const n of nodes) {
        if (n.fx !== null) { n.x = n.fx; n.y = n.fy; n.vx = n.vy = 0; continue; }
        if (n.type === 'topik') { n.vx -= n.x * .2 * a; n.vy -= n.y * .2 * a; }
        else {
          const ring = n.type === 'agen' ? ringA : n.type === 'pendapat' ? ringA + 74 : 70;
          const st = n.type === 'agen' ? .2 : n.type === 'putaran' ? .3 : .08;
          const d = Math.hypot(n.x, n.y) || 1, f = (ring - d) / d * st * a;
          n.vx += n.x * f; n.vy += n.y * f;
        }
        n.vx *= .6; n.vy *= .6;
        n.x += n.vx; n.y += n.vy;
      }
      alpha += (alphaTarget - alpha) * .022;
    }

    function draw() {
      vp.setAttribute('transform', `translate(${(W / 2 + view.x).toFixed(1)} ${(H / 2 + view.y).toFixed(1)}) scale(${view.k.toFixed(3)})`);
      root.classList.toggle('is-zoomed', view.k > 1.15);
      for (const n of nodes) {
        n.el.setAttribute('transform', `translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})`);
        if (n.pill && !n.pw) {
          const w = n.name.getComputedTextLength();
          if (w) { n.pw = w; n.pill.setAttribute('x', (-w / 2 - 8).toFixed(1)); n.pill.setAttribute('width', (w + 16).toFixed(1)); }
        }
      }
      for (const l of links) {
        const { s, t } = l;
        const dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        let lx, ly;
        if (l.kind === 'menanggapi') {
          const sx = s.x + ux * s.r, sy = s.y + uy * s.r, ex = t.x - ux * (t.r + 3), ey = t.y - uy * (t.r + 3);
          const mx = (sx + ex) / 2 - uy * d * .14, my = (sy + ey) / 2 + ux * d * .14;
          l.el.setAttribute('d', `M${sx.toFixed(1)} ${sy.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`);
          lx = .25 * sx + .5 * mx + .25 * ex; ly = .25 * sy + .5 * my + .25 * ey;
        } else if (l.kind === 'menyampaikan') {
          const ex = t.x - ux * t.r, ey = t.y - uy * t.r, sx = s.x + ux * s.r, sy = s.y + uy * s.r;
          l.el.setAttribute('d', `M${sx.toFixed(1)} ${sy.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`);
          lx = (sx + ex) / 2; ly = (sy + ey) / 2;
        } else {
          l.el.setAttribute('d', `M${s.x.toFixed(1)} ${s.y.toFixed(1)}L${t.x.toFixed(1)} ${t.y.toFixed(1)}`);
          lx = (s.x + t.x) / 2; ly = (s.y + t.y) / 2;
        }
        if (labels) { l.lab.setAttribute('x', lx.toFixed(1)); l.lab.setAttribute('y', (ly + 3).toFixed(1)); }
      }
      on.zoom && on.zoom(view.k);
    }

    function start() { if (!raf && (alpha > .004 || alphaTarget > 0)) raf = requestAnimationFrame(frame); }
    function frame() {
      raf = 0;
      tick(); draw();
      if (alpha > .004 || alphaTarget > 0) raf = requestAnimationFrame(frame);
      else if (autoFit && !userMoved) { autoFit = false; fit(true); }
    }

    function fit(animate) {
      if (!nodes.length) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const n of nodes) {
        const lw = n.type === 'pendapat' ? 24 : Math.min(100, n.label.length * 3.6 + 16);
        x0 = Math.min(x0, n.x - Math.max(n.r, lw)); x1 = Math.max(x1, n.x + Math.max(n.r, lw));
        y0 = Math.min(y0, n.y - n.r - 6); y1 = Math.max(y1, n.y + n.r + (n.pill ? 28 : 12));
      }
      const padL = W > 640 ? 190 : 20, padR = 24, padT = 64, padB = W > 640 ? 24 : 150;
      const k = clamp(Math.min((W - padL - padR) / (x1 - x0), (H - padT - padB) / (y1 - y0)), .3, 1.5);
      const cx = padL + (W - padL - padR) / 2 - W / 2, cy = padT + (H - padT - padB) / 2 - H / 2;
      const target = { k, x: cx - (x0 + x1) / 2 * k, y: cy - (y0 + y1) / 2 * k };
      cancelAnimationFrame(fitRaf);
      if (!animate) { view = target; draw(); return; }
      const from = { ...view }, t0 = performance.now();
      const stepFit = (now) => {
        const p = Math.min(1, (now - t0) / 480), e = 1 - Math.pow(1 - p, 3);
        view = { x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, k: from.k + (target.k - from.k) * e };
        draw();
        if (p < 1) fitRaf = requestAnimationFrame(stepFit);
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
      selectedId = id && byId.has(id) ? id : null;
      focus();
      on.select && on.select(selectedId ? byId.get(selectedId) : null, !!fromUser);
    }

    const toWorld = (e) => {
      const r = stage.getBoundingClientRect();
      return { x: (e.clientX - r.left - W / 2 - view.x) / view.k, y: (e.clientY - r.top - H / 2 - view.y) / view.k };
    };
    const ignore = (e) => e.target.closest('.legend, .node-card, .zoom, .replay');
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
      if (!drag.moved) {
        drag.moved = true;
        if (drag.node) { alphaTarget = .25; alpha = Math.max(alpha, .25); start(); } else stage.classList.add('is-panning');
      }
      userMoved = true;
      if (drag.node) { const p = toWorld(e); drag.node.fx = p.x; drag.node.fy = p.y; }
      else { view.x = drag.vx + dx; view.y = drag.vy + dy; draw(); }
    });
    const endDrag = () => {
      if (!drag) return;
      const d = drag; drag = null;
      on.hover && on.hover(null);
      stage.classList.remove('is-panning');
      if (d.node) {
        if (d.moved) { d.node.fx = d.node.fy = null; alphaTarget = 0; start(); }
        else select(d.node.id === selectedId ? null : d.node.id, true);
      } else if (!d.moved) select(null, true);
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('pointerleave', () => { on.hover && on.hover(null); if (!drag && hoverId) { hoverId = null; focus(); } });
    stage.addEventListener('wheel', (e) => {
      if (e.target.closest('.node-card, .legend') || !nodes.length) return;
      e.preventDefault();
      const r = stage.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      const k2 = clamp(view.k * Math.exp(-e.deltaY * .0016), .3, 3);
      const wx = (mx - W / 2 - view.x) / view.k, wy = (my - H / 2 - view.y) / view.k;
      view = { k: k2, x: mx - W / 2 - wx * k2, y: my - H / 2 - wy * k2 };
      userMoved = true; draw();
    }, { passive: false });
    new ResizeObserver(() => {
      W = stage.clientWidth || 1; H = stage.clientHeight || 1;
      if (W < 40 || H < 40) return;
      if (!userMoved && nodes.length) fit(false); else draw();
    }).observe(stage);

    return {
      setData, clear, fit: () => { userMoved = false; fit(true); },
      relayout() {
        for (const n of nodes) {
          const h = hash(n.id + performance.now());
          if (n.type !== 'topik') { n.x = (h % 400) - 200; n.y = ((h >> 8) % 400) - 200; }
          n.vx = n.vy = 0;
        }
        alpha = 1; userMoved = false; autoFit = true; start();
      },
      zoomBy(f) { const k2 = clamp(view.k * f, .3, 3); view = { k: k2, x: view.x * k2 / view.k, y: view.y * k2 / view.k }; userMoved = true; draw(); },
      setLabels(v) { labels = v; gT.style.display = v ? '' : 'none'; draw(); },
      pin(id) { pinned = id; focus(); },
      select, get selected() { return selectedId; },
      get size() { return { nodes: nodes.length, links: links.length }; },
      on
    };
  })();

  /* ------------------------------------------------------------------ */
  /* Data shaping                                                        */
  /* ------------------------------------------------------------------ */
  const allEvents = () => (S.run && Array.isArray(S.run.events) ? S.run.events : []);
  const visibleEvents = () => (S.replay === null ? allEvents() : allEvents().slice(0, S.replay));
  function agentList(run, events) {
    const names = AGENTS.slice(0, clamp(Number(run.agents) || 0, 0, 8));
    for (const e of events) {
      if (e.agent && !names.includes(e.agent)) names.push(e.agent);
      if (e.responds_to && !names.includes(e.responds_to)) names.push(e.responds_to);
    }
    return names;
  }
  function phaseList(run, events) {
    const list = Array.from({ length: clamp(Number(run.rounds) || 0, 0, 10) }, (_, i) => `Putaran ${i + 1}`);
    for (const e of events) if (e.phase && !list.includes(e.phase)) list.push(e.phase);
    return list;
  }

  function buildGraph(run, events) {
    const names = agentList(run, events), phases = phaseList(run, events);
    const N = [], L = [];
    N.push({ id: 't', type: 'topik', label: short(run.title || 'Simulasi', 34), r: 22, seed: { x: 0, y: 0 } });
    const counts = new Map(names.map((n) => [n, events.filter((e) => e.agent === n).length]));
    const ring = Math.max(130, names.length * 32);
    names.forEach((name, i) => {
      const ang = -Math.PI / 2 + i * 2 * Math.PI / Math.max(1, names.length);
      N.push({ id: `a:${name}`, type: 'agen', label: name, tone: tone(name), r: 14 + Math.min(9, counts.get(name) * 1.6), seed: { x: Math.cos(ang) * ring, y: Math.sin(ang) * ring } });
      L.push({ id: `m:${name}`, source: 't', target: `a:${name}`, kind: 'membahas', label: 'membahas' });
    });
    phases.forEach((p, i) => {
      const ang = Math.PI / 4 + i * 2 * Math.PI / Math.max(1, phases.length);
      N.push({ id: `r:${p}`, type: 'putaran', label: p, r: 8, seed: { x: Math.cos(ang) * 78, y: Math.sin(ang) * 78 } });
      L.push({ id: `p:${p}`, source: 't', target: `r:${p}`, kind: 'tahap', label: 'tahap' });
    });
    events.forEach((e, i) => {
      if (!e.agent || (S.round !== 'all' && e.phase !== S.round)) return;
      const id = `e:${i}`;
      const latest = run.status === 'running' && S.replay === null && i === events.length - 1;
      N.push({ id, type: 'pendapat', label: `#${i + 1}`, tone: tone(e.agent), r: 7, anchor: `a:${e.agent}`, data: { index: i, latest } });
      L.push({ id: `s:${i}`, source: `a:${e.agent}`, target: id, kind: 'menyampaikan', label: 'menyampaikan', tone: tone(e.agent) });
      if (e.phase) L.push({ id: `o:${i}`, source: id, target: `r:${e.phase}`, kind: 'pada', label: 'pada' });
      if (e.responds_to) L.push({ id: `q:${i}`, source: id, target: `a:${e.responds_to}`, kind: 'menanggapi', label: 'menanggapi', tone: tone(e.agent) });
    });
    return { N, L, names, phases };
  }

  function agentStats(name, events) {
    const own = events.filter((e) => e.agent === name);
    return {
      count: own.length,
      replies: own.filter((e) => e.responds_to).length,
      received: events.filter((e) => e.responds_to === name).length,
      targets: [...new Set(own.map((e) => e.responds_to).filter(Boolean))],
      from: [...new Set(events.filter((e) => e.responds_to === name).map((e) => e.agent))]
    };
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */
  const workBody = $('#work-body');

  function stepStates(run) {
    const ev = (run.events || []).length, running = run.status === 'running';
    return {
      persoalan: ' is-done',
      agen: ev > 0 || !running ? ' is-done' : ' is-live',
      simulasi: running ? (ev > 0 ? ' is-live' : '') : (ev > 0 ? ' is-done' : ''),
      laporan: run.report ? ' is-done' : ''
    };
  }
  function currentStage(run) {
    if (!run) return 0;
    const ev = (run.events || []).length;
    if (run.report) return 3;
    if (run.status === 'running' && !ev) return 1;
    return 2;
  }
  const defaultStep = (run) => (run.status === 'running' ? ((run.events || []).length ? 'simulasi' : 'agen') : (run.report ? 'laporan' : 'simulasi'));

  function renderTop() {
    const run = S.run;
    $('#run-switch-title').textContent = run ? clean(run.title || 'Simulasi tanpa judul') : (S.runs.length ? 'Pilih simulasi' : 'Belum ada simulasi');
    $('#run-switch-dot').className = `run-switch-dot${run ? ` is-${run.status}` : ''}`;
    const st = currentStage(run);
    $('#step-pill').textContent = !run ? '' : (run.report ? 'Semua tahap selesai' : `Tahap ${st + 1} dari 4, ${STEPS[st][1]}`);
  }

  function renderHistory() {
    const box = $('#history');
    box.replaceChildren();
    if (!S.runs.length) { box.append(el('div', 'history-empty', 'Simulasi yang Anda jalankan akan tersimpan di sini.')); return; }
    for (const run of S.runs) {
      const b = button(`history-item${run.id === S.runId ? ' is-current' : ''}`, null, () => { closeHistory(); openRun(run.id); });
      b.append(el('span', `status-dot is-${run.status}`), el('span', 'history-title', run.title || 'Simulasi tanpa judul'),
        el('span', 'history-meta', [formatDate(run.created_at), PROVIDERS[run.provider] || run.provider, `${(run.events || []).length} pendapat`, statusLabel(run.status)].filter(Boolean).join(' · ')));
      box.append(b);
    }
  }

  function renderLegend(names) {
    const box = $('#legend');
    box.hidden = false;
    box.replaceChildren();
    box.append(el('h3', '', 'Jenis entitas'));
    const types = el('div', 'legend-group');
    for (const [cls, label] of [['topik', 'Topik'], ['putaran', 'Putaran'], ['pendapat', 'Pendapat']]) {
      const item = el('span', 'legend-item'); item.append(el('span', `legend-swatch ${cls}`), el('span', '', label)); types.append(item);
    }
    box.append(types, el('h3', '', 'Agen'));
    const agents = el('div', 'legend-group');
    for (const name of names) {
      const item = button(`legend-item${S.agent === name ? ' is-active' : ''}`, null, () => setAgent(S.agent === name ? null : name));
      item.setAttribute('aria-pressed', String(S.agent === name));
      item.append(el('span', `legend-swatch ${tone(name)}`), el('span', '', name));
      agents.append(item);
    }
    box.append(agents);
  }

  function renderReplay() {
    const run = S.run, total = allEvents().length;
    const show = !!run && run.status !== 'running' && total > 1;
    $('#replay').hidden = !show;
    if (!show) return;
    const pos = S.replay === null ? total : S.replay;
    $('#replay-position').max = String(total);
    $('#replay-position').value = String(pos);
    $('#replay-count').textContent = `${pos} / ${total}`;
    $('#replay').classList.toggle('is-playing', !!S.replayTimer);
  }

  function renderNodeCard(node) {
    const card = $('#node-card');
    if (!node || !S.run) { card.hidden = true; card.replaceChildren(); return; }
    const run = S.run, events = visibleEvents();
    card.hidden = false; card.replaceChildren();
    const headBox = el('div', 'node-card-head');
    const title = el('div', 'node-card-title');
    const close = button('node-card-close', '×', () => Graph.select(null, true));
    close.setAttribute('aria-label', 'Tutup rincian');
    const props = el('dl', 'props');
    const prop = (k, v) => { props.append(el('dt', '', k), el('dd', '', v)); };
    const body = el('div', 'node-card-body');
    const actions = el('div', 'node-card-actions');
    if (node.type === 'topik') {
      title.append(el('small', '', 'Topik'), el('strong', '', run.title || 'Simulasi'));
      headBox.append(title, close);
      prop('Status', statusLabel(run.status)); prop('Sumber AI', PROVIDERS[run.provider] || run.provider);
      prop('Agen', String(run.agents)); prop('Putaran', String(run.rounds)); prop('Pendapat', String(events.length));
      body.append(el('p', 'eyebrow', 'Pertanyaan utama'), el('p', 'question', run.question));
    } else if (node.type === 'agen') {
      const name = node.label, st = agentStats(name, events);
      title.append(el('small', '', 'Agen'), el('strong', '', name));
      headBox.append(avatar(name), title, close);
      prop('Pendapat', String(st.count)); prop('Menanggapi', st.targets.length ? st.targets.join(', ') : 'Belum ada');
      prop('Ditanggapi oleh', st.from.length ? st.from.join(', ') : 'Belum ada');
      body.append(el('p', 'context-text', ROLES[name] || 'Agen dalam simulasi.'));
      actions.append(button('btn btn-secondary', S.agent === name ? 'Tampilkan semua agen' : 'Sorot di linimasa', () => { setAgent(S.agent === name ? null : name); if (S.agent) goStep('simulasi'); }));
    } else if (node.type === 'putaran') {
      const own = events.filter((e) => e.phase === node.label);
      title.append(el('small', '', 'Putaran'), el('strong', '', node.label));
      headBox.append(title, close);
      prop('Pendapat', String(own.length)); prop('Agen yang berbicara', String(new Set(own.map((e) => e.agent)).size));
      prop('Saling tanggap', String(own.filter((e) => e.responds_to).length));
      actions.append(button('btn btn-secondary', S.round === node.label ? 'Tampilkan semua putaran' : 'Saring putaran ini', () => { S.round = S.round === node.label ? 'all' : node.label; renderAll(); }));
    } else {
      const i = node.data.index, e = allEvents()[i];
      if (!e) { card.hidden = true; return; }
      title.append(el('small', '', `Pendapat #${i + 1}, ${e.phase || ''}`), el('strong', '', e.agent));
      headBox.append(avatar(e.agent), title, close);
      prop('Putaran', e.phase || '-');
      prop('Menanggapi', e.responds_to ? `${e.responds_to}${e.responds_to_phase ? `, ${e.responds_to_phase}` : ''}` : 'Pendapat awal');
      body.append(renderReport(e.text));
      actions.append(button('btn btn-secondary', 'Buka di linimasa', () => { goStep('simulasi'); requestAnimationFrame(() => scrollToPost(i)); }));
    }
    card.append(headBox, props);
    if (body.childNodes.length) card.append(body);
    if (actions.childNodes.length) { if (!body.childNodes.length) actions.style.paddingTop = '4px'; card.append(actions); }
  }

  function renderStepper() {
    const nav = $('#stepper');
    nav.replaceChildren();
    const st = S.run ? stepStates(S.run) : {};
    STEPS.forEach(([id, label], i) => {
      const state = st[id] || '';
      const b = button(`step${state}${S.run && S.step === id ? ' is-active' : ''}`, null, () => goStep(id));
      b.disabled = !S.run;
      if (S.run && S.step === id) b.setAttribute('aria-current', 'step');
      const num = el('span', 'step-num', state === ' is-done' ? '✓' : String(i + 1)); num.setAttribute('aria-hidden', 'true');
      b.append(num, el('span', 'step-label', label));
      nav.append(b);
    });
  }

  function viewHead(n, title, text) {
    const h = el('header', 'view-head');
    h.append(el('p', 'eyebrow', `Langkah ${n}`), el('h1', '', title));
    if (text) h.append(el('p', '', text));
    return h;
  }

  function viewWelcome() {
    const v = el('div', 'welcome');
    const art = svgEl('svg', { class: 'welcome-art', viewBox: '0 0 320 120', 'aria-hidden': 'true' });
    const pts = [[160, 60, 16, 'topic'], [62, 30, 10, 0], [258, 28, 10, 3], [40, 92, 9, 1], [280, 94, 9, 4], [110, 104, 8, 2], [214, 106, 8, 5]];
    pts.slice(1).forEach(([x, y]) => art.append(svgEl('line', { x1: 160, y1: 60, x2: x, y2: y, class: 'wa-line' })));
    art.append(svgEl('path', { d: 'M62 30 Q160 -6 258 28', class: 'wa-arc tone-0' }), svgEl('path', { d: 'M40 92 Q160 140 280 94', class: 'wa-arc tone-1' }));
    pts.forEach(([x, y, r, t], i) => { const c = svgEl('circle', { cx: x, cy: y, r, class: `wa-node ${t === 'topic' ? 'is-topic' : `tone-${t}`}` }); c.style.animationDelay = `${i * 90}ms`; art.append(c); });
    v.append(art, el('p', 'eyebrow', 'RASI Bengkulu'), el('h1', '', 'Uji kebijakan sebelum diterapkan.'),
      el('p', '', 'Tulis persoalan, lalu biarkan beberapa agen AI dengan sudut pandang berbeda membahasnya. Hasilnya berupa graf hubungan, linimasa diskusi, dan laporan.'));
    const ol = el('ol', 'welcome-steps');
    for (const [t, d] of [['Tulis persoalan', 'Judul, pertanyaan utama, dan latar belakang situasinya.'], ['Pilih sumber AI', 'Claude, ChatGPT, atau DeepSeek yang sudah terpasang di komputer ini.'], ['Amati diskusi', 'Graf tumbuh setiap kali agen berpendapat atau menanggapi.'], ['Baca laporan', 'Ringkasan temuan, titik sepakat, dan hal yang perlu diperiksa.']]) {
      const li = el('li'); const box = el('div'); box.append(el('strong', '', t), el('span', '', d)); li.append(box); ol.append(li);
    }
    v.append(ol, button('btn btn-primary', 'Mulai simulasi pertama', openSetup));
    return v;
  }

  function viewPersoalan(run) {
    const v = el('div', 'view');
    v.append(viewHead(1, 'Persoalan', 'Bahan yang dibahas oleh para agen.'));
    const q = el('section', 'card card-pad'); q.append(el('h3', '', 'Pertanyaan utama'), el('p', 'question', run.question));
    const c = el('section', 'card card-pad'); c.append(el('h3', '', 'Situasi atau kebijakan'));
    const ctx = el('p', `context-text${S.contextOpen ? '' : ' is-clamped'}`, run.context);
    c.append(ctx);
    if (String(run.context || '').length > 420) c.append(button('more-btn', S.contextOpen ? 'Ringkas' : 'Tampilkan semua', () => { S.contextOpen = !S.contextOpen; renderWork(true); }));
    const meta = el('section', 'card card-pad');
    const kv = el('dl', 'kv');
    const row = (k, val) => { const d = el('div'); const dd = el('dd'); if (val instanceof Node) dd.append(val); else dd.textContent = clean(val); d.append(el('dt', '', k), dd); kv.append(d); };
    const chip = el('span', 'status-chip'); chip.append(el('span', `status-dot is-${run.status}`), el('span', '', statusLabel(run.status)));
    row('Status', chip); row('Sumber AI', PROVIDERS[run.provider] || run.provider); row('Jumlah agen', `${run.agents} agen`);
    row('Putaran', `${run.rounds} putaran`); row('Dibuat', formatDate(run.created_at, true));
    meta.append(kv);
    v.append(q, c, meta);
    return v;
  }

  function viewAgen(run, events) {
    const v = el('div', 'view');
    v.append(viewHead(2, 'Agen', 'Setiap agen mewakili satu sudut pandang. Pilih agen untuk menyorotnya di graf dan linimasa.'));
    const names = agentList(run, events);
    const max = Math.max(1, ...names.map((n) => agentStats(n, events).count));
    const grid = el('div', 'agent-grid');
    for (const name of names) {
      const st = agentStats(name, events);
      const card = button(`agent-card ${tone(name)}${S.agent === name ? ' is-active' : ''}`, null, () => { setAgent(S.agent === name ? null : name); Graph.select(S.agent ? `a:${name}` : null); });
      card.setAttribute('aria-pressed', String(S.agent === name));
      const top = el('div', 'agent-card-top'); const nm = el('div');
      nm.append(el('strong', '', name), el('small', '', st.count ? `${st.count} pendapat` : (run.status === 'running' ? 'Menunggu giliran' : 'Belum berpendapat')));
      top.append(avatar(name, 'lg'), nm);
      const bar = el('div', 'agent-bar'); const fill = el('span'); fill.style.width = `${st.count / max * 100}%`; bar.append(fill);
      const stats = el('div', 'agent-stats');
      for (const [k, val] of [['Menanggapi', st.replies], ['Ditanggapi', st.received]]) { const s = el('span', '', `${k} `); s.append(el('b', '', String(val))); stats.append(s); }
      card.append(top, el('p', '', ROLES[name] || 'Agen dalam simulasi.'), bar, stats);
      grid.append(card);
    }
    v.append(grid);
    return v;
  }

  function scrollToPost(i) {
    const p = workBody.querySelector(`.post[data-index="${i}"]`);
    if (p) p.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function viewSimulasi(run, events) {
    const v = el('div', 'view');
    v.append(viewHead(3, 'Simulasi', 'Linimasa diskusi antaragen. Pilih pendapat untuk melihat posisinya di graf.'));
    const total = (Number(run.agents) || 0) * (Number(run.rounds) || 0);
    if (run.status === 'running') {
      const pct = clamp(Number(run.progress) || 0, 0, 100);
      const box = el('section', 'card progress-card');
      const top = el('div', 'progress-top');
      const last = events[events.length - 1];
      top.append(el('strong', '', last ? `${last.phase || 'Diskusi'} sedang berlangsung` : 'Menyiapkan agen'), el('span', '', `${pct}%`));
      const bar = el('div', 'progress'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuenow', String(pct)); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
      const fill = el('span'); fill.style.width = `${pct}%`; bar.append(fill);
      const foot = el('div', 'progress-foot');
      foot.append(el('span', '', `${events.length} dari ${total} pendapat, lalu laporan`));
      const cancel = button('btn btn-danger', 'Batalkan', async () => {
        cancel.disabled = true;
        try { await api(`/api/runs/${encodeURIComponent(run.id)}/cancel`, { method: 'POST' }); openRun(run.id); }
        catch (err) { cancel.disabled = false; box.append(el('div', 'alert', `Tidak dapat membatalkan: ${err.message}`)); }
      });
      foot.append(cancel);
      box.append(top, bar, foot);
      v.append(box);
    }
    if (run.error) v.append(el('div', 'alert', typeof run.error === 'string' ? run.error : JSON.stringify(run.error)));

    const metrics = el('div', 'metrics');
    for (const [k, val] of [['Agen aktif', new Set(events.map((e) => e.agent)).size], ['Putaran', new Set(events.map((e) => e.phase).filter(Boolean)).size], ['Pendapat', events.length], ['Saling tanggap', events.filter((e) => e.responds_to).length]]) {
      const m = el('div', `metric tone-${[0, 3, 1, 4][metrics.childElementCount]}`); m.append(el('strong', '', String(val)), el('span', '', k)); metrics.append(m);
    }
    v.append(metrics);
    if (events.length) v.append(shareCard(run, events));

    const phases = phaseList(run, events).filter((p) => events.some((e) => e.phase === p));
    const filters = el('div', 'filters');
    const chips = el('div', 'chips');
    for (const [val, label] of [['all', 'Semua putaran'], ...phases.map((p) => [p, p])]) {
      const c = button(`chip${S.round === val ? ' is-active' : ''}`, label, () => { S.round = val; renderAll(); });
      c.setAttribute('aria-pressed', String(S.round === val));
      chips.append(c);
    }
    if (S.agent) {
      const c = button(`chip is-active ${tone(S.agent)}`, null, () => setAgent(null));
      c.append(el('span', 'legend-swatch'), el('span', '', `${S.agent}  ×`));
      c.setAttribute('aria-label', `Hapus saringan ${S.agent}`);
      chips.append(c);
    }
    filters.append(chips);
    v.append(filters);

    const shown = events.map((e, i) => [e, i]).filter(([e]) => (!S.agent || e.agent === S.agent) && (S.round === 'all' || e.phase === S.round));
    if (!shown.length) {
      const empty = el('div', 'empty-state');
      empty.append(el('strong', '', events.length ? 'Tidak ada pendapat yang cocok' : 'Belum ada pendapat'),
        el('p', '', events.length ? 'Ubah saringan putaran atau agen.' : (run.status === 'running' ? 'Pendapat pertama akan muncul sebentar lagi.' : 'Simulasi ini tidak memiliki pendapat agen.')));
      v.append(empty);
    }
    let phase = null;
    const selIndex = Graph.selected && Graph.selected.startsWith('e:') ? Number(Graph.selected.slice(2)) : null;
    for (const [e, i] of shown) {
      if (e.phase !== phase) { phase = e.phase; v.append(el('div', 'round-head', phase || 'Diskusi')); }
      const post = el('article', `post ${tone(e.agent)}${selIndex === i ? ' is-selected' : ''}${i >= S.seen ? ' is-new' : ''}`);
      post.dataset.index = String(i);
      const body = el('div');
      const meta = el('div', 'post-meta');
      meta.append(el('strong', '', e.agent), el('span', '', `#${i + 1}`));
      body.append(meta);
      if (e.responds_to) {
        const r = el('div', 'post-reply');
        r.append(svgIcon('M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v3'), document.createTextNode('Menanggapi '));
        r.append(el('b', tone(e.responds_to), e.responds_to));
        body.append(r);
      }
      const open = S.expanded.has(i);
      const text = renderReport(e.text);
      text.classList.add('post-text');
      if (!open) text.classList.add('is-clamped');
      body.append(text);
      if (String(e.text || '').length > 380) {
        body.append(button('more-btn', open ? 'Ringkas' : 'Selengkapnya', (ev) => { ev.stopPropagation(); if (open) S.expanded.delete(i); else S.expanded.add(i); renderWork(true); }));
      }
      post.append(avatar(e.agent), body);
      post.addEventListener('click', () => Graph.select(selIndex === i ? null : `e:${i}`, true));
      v.append(post);
    }
    if (run.status === 'running' && S.replay === null) {
      const t = el('div', 'typing'); const dots = el('i'); dots.append(el('span'), el('span'), el('span'));
      t.append(dots, el('span', '', events.length >= total ? 'Menyusun laporan' : 'Agen berikutnya sedang menyusun pendapat'));
      v.append(t);
    }
    return v;
  }
  function svgIcon(d) {
    const s = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    s.append(svgEl('path', { d }));
    return s;
  }

  function viewLaporan(run) {
    const v = el('div', 'view');
    v.append(viewHead(4, 'Laporan', 'Ringkasan hasil diskusi yang disusun setelah semua putaran selesai.'));
    if (!run.report) {
      const empty = el('div', 'empty-state');
      empty.append(el('strong', '', 'Laporan belum tersedia'), el('p', '', run.status === 'running' ? 'Laporan disusun otomatis setelah putaran terakhir.' : 'Simulasi ini berhenti sebelum laporan disusun.'));
      v.append(empty);
      return v;
    }
    const report = renderReport(typeof run.report === 'string' ? run.report : JSON.stringify(run.report, null, 2));
    const actions = el('div', 'report-actions');
    const copy = button('btn btn-secondary', 'Salin laporan', async () => {
      try { await navigator.clipboard.writeText(String(run.report)); copy.textContent = 'Tersalin'; }
      catch (_) { copy.textContent = 'Gagal menyalin'; }
      setTimeout(() => { copy.textContent = 'Salin laporan'; }, 1600);
    });
    actions.append(copy);
    const heads = [...report.querySelectorAll('h5')];
    const toc = el('div', 'toc');
    heads.forEach((h) => toc.append(button('chip', h.textContent, () => h.scrollIntoView({ behavior: 'smooth', block: 'start' }))));
    const doc = el('article', 'card report-doc'); doc.append(report);
    v.append(actions);
    if (heads.length > 1) v.append(toc);
    v.append(doc);
    return v;
  }

  function renderWork(keepScroll) {
    const top = workBody.scrollTop;
    workBody.replaceChildren();
    if (!S.run) { if (S.loaded) workBody.append(viewWelcome()); return; }
    const events = visibleEvents();
    const view = { persoalan: viewPersoalan, agen: viewAgen, simulasi: viewSimulasi, laporan: viewLaporan }[S.step] || viewSimulasi;
    workBody.append(view(S.run, events));
    if (keepScroll) workBody.scrollTop = top;
  }

  function renderAll(opts = {}) {
    renderTop();
    renderStepper();
    const run = S.run;
    if (!run) {
      Graph.clear();
      $('#graph-empty').hidden = false; $('#legend').hidden = true; $('#replay').hidden = true;
      renderNodeCard(null);
      $('#graph-count').textContent = '';
      $('#flow-stage').replaceChildren(); $('#matrix-stage').replaceChildren();
      renderWork();
      return;
    }
    const events = visibleEvents();
    if (opts.reset) Graph.clear();
    const g = buildGraph(run, events);
    Graph.setData(g.N, g.L, { reset: !!opts.reset });
    Graph.pin(S.agent ? `a:${S.agent}` : null);
    $('#graph-empty').hidden = true;
    renderLegend(g.names);
    renderReplay();
    renderViz();
    renderWork(!opts.reset && opts.keepScroll !== false);
    const sel = Graph.selected;
    if (sel) Graph.select(sel); else renderNodeCard(null);
    S.seen = events.length;
  }


  /* ------------------------------------------------------------------ */
  /* Flow and matrix visualisations                                      */
  /* ------------------------------------------------------------------ */
  function vizEmpty(title, text) {
    const box = el('div', 'graph-empty viz-empty');
    box.append(el('strong', '', title), el('p', '', text));
    return box;
  }
  function shareCard(run, events) {
    const card = el('section', 'card card-pad share');
    card.append(el('h3', '', 'Porsi bicara'));
    const names = agentList(run, events).filter((n) => events.some((e) => e.agent === n));
    const bar = el('div', 'share-bar');
    const legend = el('div', 'share-legend');
    for (const name of names) {
      const c = events.filter((e) => e.agent === name).length, pct = c / events.length * 100;
      const seg = el('span', tone(name)); seg.style.width = `${pct}%`; seg.title = `${name}: ${c} pendapat`;
      bar.append(seg);
      const item = button(`share-item ${tone(name)}${S.agent === name ? ' is-active' : ''}`, null, () => setAgent(S.agent === name ? null : name));
      item.append(el('span', 'legend-swatch'), el('span', '', name), el('b', '', `${Math.round(pct)}%`));
      legend.append(item);
    }
    card.append(bar, legend);
    return card;
  }

  function renderFlow() {
    const box = $('#flow-stage');
    box.replaceChildren();
    const run = S.run;
    if (!run) return;
    const all = visibleEvents();
    const events = all.map((e, i) => [e, i]).filter(([e]) => e.agent && (S.round === 'all' || e.phase === S.round));
    if (!events.length) { box.append(vizEmpty('Alur masih kosong', 'Urutan bicara antaragen akan tergambar setelah agen mulai berpendapat.')); return; }
    const names = agentList(run, all);
    const left = 196, right = 40, top = 92;
    const rowH = clamp(((box.clientHeight || 500) - top - 80) / Math.max(1, names.length), 54, 84);
    const avail = Math.max(320, box.clientWidth || 600);
    const step = Math.max(40, (avail - left - right) / events.length);
    const width = left + step * events.length + right, height = top + rowH * names.length + 70;
    const X = (k) => left + step * (k + .5), Y = (name) => top + rowH * (names.indexOf(name) + .5);
    const svg = svgEl('svg', { class: 'flow-svg', width, height, viewBox: `0 0 ${width} ${height}` });
    const defs = svgEl('defs');
    const mk = svgEl('marker', { id: 'farrow', viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '7', markerHeight: '7', markerUnits: 'userSpaceOnUse', orient: 'auto' });
    const mp = svgEl('path', { d: 'M0 1 L9 5 L0 9 z' }); mp.style.fill = 'var(--edge-strong)'; mk.append(mp); defs.append(mk); svg.append(defs);
    // round bands
    let k0 = 0;
    events.forEach(([e], k) => {
      const last = k === events.length - 1 || events[k + 1][0].phase !== e.phase;
      if (!last) return;
      const band = svgEl('rect', { class: `flow-band${(names.length && k0 % 2) ? '' : ''}`, x: left + step * k0 + 2, y: top - 40, width: step * (k - k0 + 1) - 4, height: rowH * names.length + 48, rx: 12 });
      const label = svgEl('text', { class: 'flow-band-label', x: left + step * k0 + 14, y: top - 18 });
      label.textContent = clean(e.phase || 'Diskusi');
      svg.append(band, label);
      k0 = k + 1;
    });
    // lanes
    names.forEach((name) => {
      const y = Y(name);
      const g = svgEl('g', { class: `flow-lane ${tone(name)}${S.agent && S.agent !== name ? ' is-dim' : ''}` });
      g.append(svgEl('line', { x1: left - 6, x2: width - right / 2, y1: y, y2: y }));
      g.append(svgEl('circle', { class: 'flow-ava', cx: 30, cy: y, r: 13 }));
      const ini = svgEl('text', { class: 'flow-ini', x: 30, y }); ini.textContent = initials(name);
      const nm = svgEl('text', { class: 'flow-name', x: 52, y: y - 3 }); nm.textContent = short(name, 20);
      const ct = svgEl('text', { class: 'flow-sub', x: 52, y: y + 12 }); ct.textContent = `${all.filter((e) => e.agent === name).length} pendapat`;
      g.append(ini, nm, ct);
      g.addEventListener('click', () => setAgent(S.agent === name ? null : name));
      svg.append(g);
    });
    // speaking order
    svg.append(svgEl('polyline', { class: 'flow-order', points: events.map(([e], k) => `${X(k).toFixed(1)},${Y(e.agent).toFixed(1)}`).join(' ') }));
    // replies
    events.forEach(([e], k) => {
      if (!e.responds_to || !names.includes(e.responds_to)) return;
      let j = -1;
      for (let m = k - 1; m >= 0; m--) if (events[m][0].agent === e.responds_to) { j = m; break; }
      const x1 = j >= 0 ? X(j) : X(k) - step * .7, y1 = Y(e.responds_to), x2 = X(k), y2 = Y(e.agent);
      const dy = y2 - y1, sign = dy >= 0 ? 1 : -1;
      const ex = x2, ey = y2 - sign * 10;
      const path = svgEl('path', { class: `flow-reply ${tone(e.agent)}${S.agent && S.agent !== e.agent && S.agent !== e.responds_to ? ' is-dim' : ''}`, d: `M${x1} ${y1 + sign * 9}C${x1} ${(y1 + ey) / 2} ${ex} ${(y1 + ey) / 2} ${ex} ${ey}`, 'marker-end': 'url(#farrow)' });
      svg.append(path);
    });
    // dots
    const sel = Graph.selected && Graph.selected.startsWith('e:') ? Number(Graph.selected.slice(2)) : null;
    events.forEach(([e, i], k) => {
      const g = svgEl('g', { class: `flow-dot ${tone(e.agent)}${sel === i ? ' is-selected' : ''}${S.agent && S.agent !== e.agent ? ' is-dim' : ''}`, transform: `translate(${X(k).toFixed(1)} ${Y(e.agent).toFixed(1)})`, tabindex: '0', role: 'button', 'aria-label': clean(`Pendapat ${i + 1} dari ${e.agent}`) });
      g.append(svgEl('circle', { class: 'ring', r: 15 }), svgEl('circle', { class: 'dot', r: 10 }));
      const t = svgEl('text', { class: 'flow-num' }); t.textContent = String(i + 1); g.append(t);
      const title = svgEl('title'); title.textContent = clean(`${e.agent}, ${e.phase || ''}${e.responds_to ? `, menanggapi ${e.responds_to}` : ''}`); g.append(title);
      const pick = () => Graph.select(sel === i ? null : `e:${i}`, true);
      g.addEventListener('click', pick);
      g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); } });
      svg.append(g);
    });
    const note = svgEl('text', { class: 'flow-note', x: left, y: height - 22 });
    note.textContent = 'Garis abu-abu: urutan bicara. Lengkung berwarna: tanggapan langsung ke agen lain.';
    svg.append(note);
    box.append(svg);
  }

  function renderMatrix() {
    const box = $('#matrix-stage');
    box.replaceChildren();
    const run = S.run;
    if (!run) return;
    const all = visibleEvents();
    const events = all.filter((e) => e.agent && (S.round === 'all' || e.phase === S.round));
    if (!events.length) { box.append(vizEmpty('Matriks masih kosong', 'Statistik interaksi akan muncul setelah agen mulai berpendapat.')); return; }
    const names = agentList(run, all);
    const wrap = el('div', 'matrix-wrap');
    const nameCell = (tag, name) => {
      const c = el(tag, 'mx-name');
      const b = button(`mx-agent${S.agent === name ? ' is-active' : ''}`, null, () => setAgent(S.agent === name ? null : name));
      b.append(avatar(name, 'sm'), el('span', '', name));
      c.append(b); return c;
    };

    // Reply matrix
    const c1 = el('section', 'viz-card');
    c1.append(el('h3', '', 'Siapa menanggapi siapa'), el('p', '', 'Baris menanggapi kolom. Warna makin pekat berarti makin sering.'));
    const replies = events.filter((e) => e.responds_to);
    if (!replies.length) c1.append(el('div', 'viz-inline-empty', 'Belum ada tanggapan langsung antaragen pada simulasi ini. Tanggapan biasanya muncul mulai putaran kedua.'));
    else {
      const max = Math.max(1, ...names.flatMap((a) => names.map((b) => replies.filter((e) => e.agent === a && e.responds_to === b).length)));
      const table = el('table', 'matrix');
      const head = el('tr'); head.append(el('th'));
      names.forEach((n) => { const th = el('th', 'mx-col'); th.title = n; th.append(avatar(n, 'sm')); head.append(th); });
      head.append(el('th', 'mx-total', 'Total'));
      const thead = el('thead'); thead.append(head); table.append(thead);
      const tbody = el('tbody');
      for (const a of names) {
        const tr = el('tr'); tr.append(nameCell('th', a));
        let total = 0;
        for (const b of names) {
          const c = replies.filter((e) => e.agent === a && e.responds_to === b).length; total += c;
          const td = el('td', `mx-cell ${tone(a)}${a === b ? ' is-diag' : ''}${c ? '' : ' is-zero'}`, c ? String(c) : '');
          if (c) td.style.setProperty('--mx', `${Math.round(18 + c / max * 70)}%`);
          td.title = `${a} menanggapi ${b}: ${c} kali`;
          tr.append(td);
        }
        tr.append(el('td', 'mx-total', String(total)));
        tbody.append(tr);
      }
      table.append(tbody);
      const scroller = el('div', 'mx-scroll'); scroller.append(table);
      c1.append(scroller);
    }

    // Activity per round
    const phases = phaseList(run, all).filter((p) => all.some((e) => e.phase === p) && (S.round === 'all' || p === S.round));
    const c2 = el('section', 'viz-card');
    c2.append(el('h3', '', 'Keaktifan per putaran'), el('p', '', 'Ukuran lingkaran menunjukkan jumlah pendapat agen pada putaran tersebut.'));
    const maxA = Math.max(1, ...names.flatMap((a) => phases.map((p) => events.filter((e) => e.agent === a && e.phase === p).length)));
    const t2 = el('table', 'activity');
    const h2 = el('tr'); h2.append(el('th'));
    phases.forEach((p) => h2.append(el('th', 'act-col', p.replace('Putaran ', 'P'))));
    h2.append(el('th', 'act-col', 'Total'));
    const th2 = el('thead'); th2.append(h2); t2.append(th2);
    const tb2 = el('tbody');
    const maxT = Math.max(1, ...names.map((a) => events.filter((e) => e.agent === a).length));
    for (const a of names) {
      const tr = el('tr'); tr.append(nameCell('th', a));
      for (const p of phases) {
        const c = events.filter((e) => e.agent === a && e.phase === p).length;
        const td = el('td', `act-cell ${tone(a)}`);
        if (c) { const b = el('span', 'bubble', String(c)); const size = 18 + c / maxA * 14; b.style.width = b.style.height = `${size}px`; td.append(b); }
        else td.append(el('span', 'bubble is-zero'));
        td.title = `${a}, ${p}: ${c} pendapat`;
        tr.append(td);
      }
      const total = events.filter((e) => e.agent === a).length;
      const tt = el('td', `act-total ${tone(a)}`);
      const bar = el('span', 'act-bar'); const fill = el('span'); fill.style.width = `${total / maxT * 100}%`; bar.append(fill);
      tt.append(bar, el('b', '', String(total)));
      tr.append(tt); tb2.append(tr);
    }
    t2.append(tb2);
    const sc2 = el('div', 'mx-scroll'); sc2.append(t2);
    c2.append(sc2);
    wrap.append(c1, c2);
    box.append(wrap);
  }

  function vizCaption() {
    const ev = visibleEvents().filter((e) => e.agent && (S.round === 'all' || e.phase === S.round));
    const size = Graph.size;
    $('#graph-count').textContent = !S.run ? '' : S.viz === 'graph' ? `${size.nodes} entitas, ${size.links} relasi`
      : S.viz === 'flow' ? `${ev.length} pendapat dalam urutan bicara` : `${ev.filter((e) => e.responds_to).length} tanggapan langsung`;
  }
  function renderViz() {
    vizCaption();
    if (S.viz === 'flow') renderFlow();
    else if (S.viz === 'matrix') renderMatrix();
  }
  function setViz(v) {
    S.viz = v;
    $('#viz-area').dataset.viz = v;
    document.querySelectorAll('.viz-switch button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.viz === v)));
    $('#graph-tools').hidden = v !== 'graph';
    vizCaption();
    try { localStorage.setItem('rasi-viz', v); } catch (_) { /* optional */ }
    renderViz();
  }

  function goStep(id) { S.step = id; renderStepper(); renderWork(false); workBody.scrollTop = 0; }
  function setAgent(name) { S.agent = name; renderAll(); }

  Graph.on.select = (node, fromUser) => {
    renderNodeCard(node);
    if (S.viz === 'flow' && S.run) renderFlow();
    workBody.querySelectorAll('.post.is-selected').forEach((p) => p.classList.remove('is-selected'));
    if (node && node.type === 'pendapat') {
      const p = workBody.querySelector(`.post[data-index="${node.data.index}"]`);
      if (p) { p.classList.add('is-selected'); if (fromUser) p.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    }
  };
  const tip = el('div', 'graph-tip'); tip.hidden = true; $('#graph-stage').append(tip);
  Graph.on.hover = (node, x, y) => {
    if (!node || !S.run) { tip.hidden = true; return; }
    const events = visibleEvents();
    let kind = '', title = node.label, sub = '';
    if (node.type === 'agen') { const st = agentStats(node.label, events); kind = 'Agen'; sub = `${st.count} pendapat, ${st.received} kali ditanggapi`; }
    else if (node.type === 'topik') { kind = 'Topik'; title = S.run.title; sub = `${events.length} pendapat dari ${S.run.agents} agen`; }
    else if (node.type === 'putaran') { kind = 'Putaran'; sub = `${events.filter((e) => e.phase === node.label).length} pendapat`; }
    else { const e = allEvents()[node.data.index]; kind = `Pendapat ${node.label}`; title = e ? e.agent : ''; sub = e ? (e.responds_to ? `Menanggapi ${e.responds_to}` : 'Pendapat awal') : ''; }
    tip.className = `graph-tip ${node.tone || ''}`;
    tip.replaceChildren(el('small', '', kind), el('strong', '', short(title, 48)), el('span', '', sub));
    const r = $('#graph-stage').getBoundingClientRect();
    tip.hidden = false;
    const w = tip.offsetWidth;
    tip.style.left = `${clamp(x - r.left + 14, 8, r.width - w - 8)}px`;
    tip.style.top = `${clamp(y - r.top + 16, 8, r.height - 70)}px`;
  };
  Graph.on.zoom = (k) => { $('#zoom-value').textContent = `${Math.round(k * 100)}%`; };

  /* ------------------------------------------------------------------ */
  /* Data loading                                                        */
  /* ------------------------------------------------------------------ */
  async function loadHistory(autoOpen = true) {
    try {
      const data = await api('/api/runs');
      S.runs = Array.isArray(data.runs) ? data.runs : [];
      S.loaded = true;
      renderHistory(); renderTop();
      if (autoOpen && !S.runId && S.runs.length) openRun(S.runs[0].id);
      else if (!S.runs.length && !S.run) renderAll();
    } catch (err) {
      S.loaded = true;
      $('#history').replaceChildren(el('div', 'history-empty', `Riwayat tidak dapat dimuat: ${err.message}`));
      if (!S.run) renderAll();
    }
  }

  async function openRun(id) {
    const switching = id !== S.runId;
    if (switching) {
      stopReplay(); S.replay = null; S.agent = null; S.round = 'all'; S.expanded.clear(); S.contextOpen = false; S.step = null; S.seen = Infinity;
      Graph.select(null);
    }
    S.runId = id;
    clearTimeout(S.timer);
    try {
      const run = await api(`/api/runs/${encodeURIComponent(id)}`);
      if (S.runId !== id) return;
      const prev = S.run && S.run.id === id ? S.run.status : null;
      S.run = run;
      if (!S.step) S.step = defaultStep(run);
      if (prev === 'running' && run.status !== 'running' && run.report && S.step === 'simulasi') S.step = 'laporan';
      if (prev === 'running' && run.status === 'running' && S.step === 'agen' && (run.events || []).length) S.step = 'simulasi';
      renderAll({ reset: switching });
      if (run.status === 'running') S.timer = setTimeout(() => openRun(id), 2500);
      if (switching || prev !== run.status) loadHistory(false);
    } catch (err) {
      workBody.replaceChildren(el('div', 'view'));
      workBody.firstChild.append(el('div', 'alert', `Simulasi tidak dapat dimuat: ${err.message}`));
    }
  }

  /* Replay */
  function stopReplay() { clearInterval(S.replayTimer); S.replayTimer = null; }
  $('#replay-button').addEventListener('click', () => {
    if (!S.run || S.run.status === 'running') return;
    const total = allEvents().length;
    if (S.replayTimer) { stopReplay(); renderReplay(); return; }
    if (S.replay === null || S.replay >= total) { S.replay = 0; S.round = 'all'; Graph.select(null); S.seen = 0; }
    if (S.step !== 'simulasi' && S.step !== 'agen') S.step = 'simulasi';
    S.replayTimer = setInterval(() => {
      S.replay = Math.min(S.replay + 1, total);
      if (S.replay >= total) { stopReplay(); S.replay = null; }
      renderAll();
      if (S.step === 'simulasi') workBody.scrollTop = workBody.scrollHeight;
    }, 900);
    renderAll({ keepScroll: false });
  });
  $('#replay-position').addEventListener('input', (e) => {
    stopReplay();
    const total = allEvents().length, v = Number(e.target.value);
    S.replay = v >= total ? null : v;
    renderAll();
  });

  /* Graph controls */
  $('#zoom-in').addEventListener('click', () => Graph.zoomBy(1.2));
  $('#zoom-out').addEventListener('click', () => Graph.zoomBy(1 / 1.2));
  $('#fit-graph').addEventListener('click', () => Graph.fit());
  $('#relayout-graph').addEventListener('click', () => Graph.relayout());
  $('#edge-labels').addEventListener('change', (e) => { Graph.setLabels(e.target.checked); try { localStorage.setItem('rasi-edge-labels', e.target.checked ? '1' : '0'); } catch (_) { /* optional */ } });
  try { if (localStorage.getItem('rasi-edge-labels') === '1') { $('#edge-labels').checked = true; Graph.setLabels(true); } } catch (_) { /* optional */ }

  /* Layout switch */
  function setView(v) {
    $('#workspace').dataset.view = v;
    document.querySelectorAll('.view-switch button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.view === v)));
    try { localStorage.setItem('rasi-view', v); } catch (_) { /* optional */ }
  }
  document.querySelectorAll('.view-switch button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  let savedView = 'split';
  try { savedView = localStorage.getItem('rasi-view') || 'split'; } catch (_) { /* optional */ }
  setView(['graph', 'split', 'work'].includes(savedView) ? savedView : 'split');

  document.querySelectorAll('.viz-switch button').forEach((b) => b.addEventListener('click', () => setViz(b.dataset.viz)));
  let savedViz = 'graph';
  try { savedViz = localStorage.getItem('rasi-viz') || 'graph'; } catch (_) { /* optional */ }
  let flowTimer = 0;
  new ResizeObserver(() => { if (S.viz === 'flow') { clearTimeout(flowTimer); flowTimer = setTimeout(renderFlow, 120); } }).observe($('#viz-area'));

  /* History popover */
  const pop = $('#history-pop'), switcher = $('#run-switch');
  function closeHistory() { pop.hidden = true; switcher.setAttribute('aria-expanded', 'false'); }
  switcher.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!pop.hidden) { closeHistory(); return; }
    const r = switcher.getBoundingClientRect();
    pop.style.setProperty('--pop-left', `${Math.max(10, r.left)}px`);
    renderHistory();
    pop.hidden = false; switcher.setAttribute('aria-expanded', 'true');
  });
  document.addEventListener('click', (e) => { if (!pop.hidden && !pop.contains(e.target)) closeHistory(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!pop.hidden) closeHistory();
    else if (Graph.selected && !$('#setup-dialog').open) Graph.select(null, true);
  });
  $('#refresh-button').addEventListener('click', () => { loadHistory(false); if (S.runId) openRun(S.runId); });

  /* Theme */
  $('#theme-toggle').addEventListener('click', () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('rasi-theme', t); } catch (_) { /* optional */ }
  });

  /* New simulation sheet */
  const form = $('#simulation-form'), dialog = $('#setup-dialog'), errorBox = $('#form-error');
  function showError(msg) { errorBox.textContent = clean(msg); errorBox.hidden = !msg; }
  function openSetup() { closeHistory(); if (!dialog.open) dialog.showModal(); setTimeout(() => $('#title').focus(), 50); }
  $('#new-simulation').addEventListener('click', openSetup);
  $('#close-setup').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  function renderProviders() {
    const box = $('#provider-list');
    box.replaceChildren();
    let saved = '';
    try { saved = localStorage.getItem('rasi-provider') || ''; } catch (_) { /* optional */ }
    const ready = S.providers.filter((p) => p.available);
    const pick = (ready.find((p) => p.id === saved) || ready.find((p) => p.id === 'claude') || ready[0] || {}).id;
    for (const p of S.providers) {
      const row = el('label', `provider-row${p.available ? '' : ' is-off'}`);
      const input = el('input'); input.type = 'radio'; input.name = 'provider'; input.value = p.id; input.disabled = !p.available; input.checked = p.id === pick;
      const name = el('strong', '', p.label);
      name.append(el('span', `tag ${p.available ? 'ok' : 'off'}`, p.available ? 'Siap' : 'Belum tersedia'));
      row.append(input, name, el('small', '', p.detail), el('span', 'provider-check'));
      box.append(row);
    }
    if (!S.providers.length) box.append(el('div', 'row-loading', 'Tidak ada sumber AI yang dikenali.'));
    $('#submit-button').disabled = !ready.length;
    if (!ready.length) showError('Belum ada sumber AI yang siap. Pasang dan masuk ke Claude Code atau Codex, atau atur kunci DeepSeek, lalu buka ulang aplikasi.');
  }
  async function loadProviders() {
    try { const data = await api('/api/providers'); S.providers = data.providers || []; renderProviders(); }
    catch (err) { $('#submit-button').disabled = true; $('#provider-list').replaceChildren(el('div', 'row-loading', 'Sumber AI tidak dapat diperiksa.')); showError(err.message); }
  }
  function updateEstimate() {
    const a = Number(form.elements.agents.value), r = Number(form.elements.rounds.value);
    $('#request-estimate').textContent = `${a} agen × ${r} putaran, sekitar ${a * r + 1} permintaan AI termasuk laporan. Makin besar simulasi, makin lama waktu dan kuota yang dipakai.`;
  }
  form.addEventListener('change', (e) => {
    if (e.target.name === 'provider') { try { localStorage.setItem('rasi-provider', e.target.value); } catch (_) { /* optional */ } }
    updateEstimate();
  });
  $('#context').addEventListener('input', (e) => { $('#char-count').textContent = e.target.value.length.toLocaleString('id-ID'); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('');
    const btn = $('#submit-button'), label = btn.querySelector('span');
    const payload = {
      title: $('#title').value.trim(), context: $('#context').value.trim(), question: $('#question').value.trim(),
      provider: form.elements.provider ? form.elements.provider.value : '',
      agents: Number(form.elements.agents.value), rounds: Number(form.elements.rounds.value)
    };
    if (!payload.title || !payload.context || !payload.question) { showError('Isi judul, pertanyaan utama, dan situasi terlebih dahulu.'); return; }
    if (!payload.provider) { showError('Pilih sumber AI yang sudah siap.'); return; }
    btn.disabled = true; label.textContent = 'Menyiapkan…';
    try {
      const data = await api('/api/runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      dialog.close(); form.reset(); $('#char-count').textContent = '0'; renderProviders(); updateEstimate();
      await openRun(data.id);
    } catch (err) { showError(err.message); }
    finally { btn.disabled = !S.providers.some((p) => p.available); label.textContent = 'Mulai'; }
  });

  updateEstimate();
  setViz(['graph', 'flow', 'matrix'].includes(savedViz) ? savedViz : 'graph');
  renderAll();
  loadProviders();
  loadHistory();
})();
