(() => {
  const $ = (selector) => document.querySelector(selector);
  const form = $('#simulation-form');
  const history = $('#history');
  const detail = $('#detail');
  const provider = $('#provider');
  const errorBox = $('#form-error');
  let providers = [];
  let selectedRun = null;
  let timer = null;
  let selectedAgent = null;
  let currentRun = null;
  let graphMode = 'replies';
  let graphRound = 'all';
  let detailView = 'activity';
  let replayStep = null;
  let replayTimer = null;
  let graphZoom = 1;
  let graphDragging = false;
  let selectedEventIndex = null;
  const graphPositions = new Map();

  // Normalize typography only in the view; the saved simulation stays intact.
  const displayText = (value) => String(value).replace(/\s*\u2014\s*/g, ', ');

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = displayText(text);
    return node;
  };
  const labelStatus = (status) => ({ running: 'Sedang berjalan', completed: 'Selesai', failed: 'Gagal', cancelled: 'Dibatalkan' }[status] || status || 'Belum diketahui');
  const agentNames = ['Warga', 'Pemerintah daerah', 'Pelaku usaha', 'Akademisi', 'Kelompok rentan', 'Pelaksana lapangan', 'Organisasi masyarakat', 'Pengamat lingkungan'];
  function agentTone(name) {
    const known = agentNames.indexOf(name);
    const fallback = Array.from(String(name)).reduce((sum, char) => sum + char.codePointAt(0), 0);
    return `tone-${known < 0 ? fallback % 8 : known}`;
  }
  const formatDate = (value) => {
    if (!value) return '';
    const date = new Date(typeof value === 'number' && value < 100000000000 ? value * 1000 : value);
    return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
  };
  async function api(path, options = {}) {
    const response = await fetch(path, options);
    let data;
    try { data = await response.json(); } catch (_) { throw new Error(`Respons server tidak dapat dibaca (${response.status}).`); }
    if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : (data.message || `Permintaan gagal (${response.status}).`));
    return data;
  }
  function showError(message) { errorBox.textContent = displayText(message); errorBox.hidden = !message; }
  function visibleEvents(run) {
    const events = Array.isArray(run.events) ? run.events : [];
    return replayStep === null ? events : events.slice(0, replayStep);
  }
  function stopReplay() { clearInterval(replayTimer); replayTimer = null; }
  function showHint() {
    const item = providers.find((p) => p.id === provider.value);
    $('#provider-hint').textContent = displayText(item ? item.detail : 'Memeriksa koneksi penyedia AI…');
  }
  async function loadProviders() {
    try {
      const data = await api('/api/providers');
      providers = data.providers || [];
      let old = '';
      try { old = localStorage.getItem('rasi-provider') || ''; } catch (_) { /* Storage is optional. */ }
      provider.replaceChildren();
      for (const item of providers) {
        const option = el('option', '', `${item.label}${item.available ? '' : ' (belum tersedia)'}`);
        option.value = item.id;
        option.disabled = !item.available;
        provider.append(option);
      }
      if (providers.some((p) => p.id === old && p.available)) provider.value = old;
      else {
        const first = providers.find((p) => p.id === 'claude' && p.available) || providers.find((p) => p.available);
        if (first) provider.value = first.id;
      }
      $('#submit-button').disabled = !providers.some((p) => p.available);
      showHint();
      if (!providers.some((p) => p.available)) showError('Belum ada sumber AI yang siap. Siapkan salah satu penyedia, lalu muat ulang halaman.');
    } catch (err) {
      $('#submit-button').disabled = true;
      showError(`Tidak dapat memeriksa sumber AI: ${err.message}`);
    }
  }
  function createEmpty(title, description) {
    const box = el('div', 'empty');
    box.append(el('strong', '', title), el('p', '', description));
    return box;
  }
  function renderReport(text) {
    const wrapper = el('div', 'report');
    let list = null;
    function addInline(target, value) {
      const parts = value.split(/(\*\*[^*]+\*\*)/g);
      for (const part of parts) {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) target.append(el('strong', '', part.slice(2, -2)));
        else target.append(document.createTextNode(displayText(part)));
      }
    }
    for (const line of String(text).split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) { list = null; continue; }
      const heading = trimmed.match(/^#{1,4}\s+(.+)$/);
      const item = trimmed.match(/^(?:([-*])\s+|(\d+)[.)]\s+)(.+)$/);
      if (heading) { list = null; const h = el('h5', '', heading[1]); wrapper.append(h); }
      else if (item) {
        const type = item[2] ? 'ol' : 'ul';
        if (!list || list.tagName.toLowerCase() !== type) { list = el(type); wrapper.append(list); }
        const li = el('li'); addInline(li, item[3]); list.append(li);
      } else { list = null; const p = el('p'); addInline(p, trimmed); wrapper.append(p); }
    }
    return wrapper;
  }
  async function loadHistory() {
    try {
      const data = await api('/api/runs');
      const runs = Array.isArray(data.runs) ? data.runs : [];
      history.replaceChildren();
      if (!runs.length) { history.append(createEmpty('Belum ada simulasi', 'Simulasi yang Anda jalankan akan muncul di sini.')); return; }
      const list = el('div', 'run-list');
      for (const run of runs) {
        const button = el('button', `run-item${run.id === selectedRun ? ' is-selected' : ''}`); button.type = 'button'; button.dataset.runId = run.id;
        const content = el('div'); content.append(el('span', 'run-title', run.title || 'Simulasi tanpa judul'));
        content.append(el('span', 'run-meta', [formatDate(run.created_at), run.provider].filter(Boolean).join(' · ')));
        button.append(content, el('span', `badge ${run.status || ''}`, labelStatus(run.status)));
        button.addEventListener('click', () => openRun(run.id, true)); list.append(button);
      }
      history.append(list);
      if (!selectedRun && runs.length) await openRun(runs[0].id);
    } catch (err) { history.replaceChildren(createEmpty('Daftar simulasi tidak dapat dimuat', err.message)); }
  }
  function renderGraph(run) {
    const stage = $('#graph');
    const recordedEvents = Array.isArray(run.events) ? run.events.filter(event => event.agent) : [];
    const allEvents = visibleEvents(run).filter(event => event.agent);
    const phases = [...new Set(recordedEvents.map(event => event.phase).filter(Boolean))];
    $('#selected-title').textContent = displayText(run.title || 'Simulasi');
    $('#stat-agents').textContent = new Set(allEvents.map(event => event.agent)).size;
    $('#stat-rounds').textContent = new Set(allEvents.map(event => event.phase).filter(Boolean)).size;
    $('#stat-events').textContent = allEvents.length;
    const phaseSelect = $('#graph-round');
    const previousPhases = Array.from(phaseSelect.options).map(option => option.value).slice(1);
    if (phases.join('\u0000') !== previousPhases.join('\u0000')) {
      phaseSelect.replaceChildren(new Option('Semua putaran', 'all'), ...phases.map(phase => new Option(displayText(phase), phase)));
    }
    if (graphRound !== 'all' && !phases.includes(graphRound)) graphRound = 'all';
    phaseSelect.value = graphRound;
    const hasReplies = allEvents.some(event => event.responds_to);
    const mode = graphMode === 'replies' && hasReplies ? 'replies' : 'sequence';
    $('#graph-mode').value = mode;
    $('#graph-mode').options[0].disabled = !hasReplies;
    const events = graphRound === 'all' ? allEvents : allEvents.filter(event => event.phase === graphRound);
    const names = [...new Set(events.flatMap(event => mode === 'replies' && event.responds_to ? [event.agent, event.responds_to] : [event.agent]))];
    const counts = new Map(names.map(name => [name, events.filter(event => event.agent === name).length]));
    $('#graph-note').textContent = mode === 'replies' ? 'Panah bergerak dari pendapat awal ke agen yang menanggapinya. Hubungan ini berasal dari diskusi simulasi.' : 'Panah menunjukkan urutan berbicara, bukan hubungan faktual antaragen.';
    $('#graph-status').textContent = replayStep === null ? labelStatus(run.status) : (replayTimer ? 'Memutar ulang' : 'Putar ulang dijeda');
    $('#graph-count').textContent = `${events.length} tanggapan`;
    const replayAvailable = run.status !== 'running' && recordedEvents.length > 1;
    $('#replay-controls').hidden = !replayAvailable;
    $('#replay-position').max = String(recordedEvents.length);
    $('#replay-position').value = String(replayStep === null ? recordedEvents.length : replayStep);
    $('#replay-count').textContent = `${replayStep === null ? recordedEvents.length : replayStep} / ${recordedEvents.length}`;
    $('#replay-button').textContent = replayTimer ? 'Jeda' : (replayStep === null ? 'Putar ulang' : 'Lanjutkan');
    $('#replay-reset').hidden = replayStep === null;
    stage.replaceChildren();
    $('#graph-links').replaceChildren();
    $('#agent-legend').replaceChildren();
    $('#graph-details').hidden = false;
    $('#zoom-in').disabled = !events.length || graphZoom >= 1.6;
    $('#zoom-out').disabled = !events.length || graphZoom <= .8;
    $('#reset-layout').disabled = !events.length;
    $('#zoom-value').textContent = `${Math.round(graphZoom * 100)}%`;
    if (!events.length) {
      const empty = el('div', 'graph-empty');
      empty.append(el('span', 'graph-empty-icon', '○'), el('strong', '', run.status === 'running' ? 'Menunggu tanggapan pertama' : 'Belum ada aktivitas'), el('p', '', run.status === 'running' ? 'Peta akan muncul saat agen mulai merespons.' : 'Simulasi ini belum memiliki tanggapan agen.'));
      stage.append(empty); return;
    }
    const positions = names.map((name, i) => {
      const angle = -Math.PI / 2 + i * (2 * Math.PI / names.length);
      const rx = 28 + (i % 3) * 3, ry = 26 + ((i + 1) % 3) * 3;
      return graphPositions.get(name) || (names.length === 1 ? {x: 50, y: 50} : {x: 50 + rx * Math.cos(angle), y: 50 + ry * Math.sin(angle)});
    });
    const byAgent = new Map(names.map(name => [name, []]));
    const responseNodes = events.map(event => {
      const group = byAgent.get(event.agent);
      const node = {event, parent:names.indexOf(event.agent), index:run.events.indexOf(event), order:group.length};
      group.push(node); return node;
    });
    const canvas = el('div', 'graph-canvas');
    canvas.style.transform = `scale(${graphZoom})`;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
    const defs = document.createElementNS(ns, 'defs');
    const marker = document.createElementNS(ns, 'marker');
    marker.setAttribute('id', 'graph-arrow'); marker.setAttribute('viewBox', '0 0 10 10'); marker.setAttribute('refX', '9'); marker.setAttribute('refY', '5'); marker.setAttribute('markerWidth', '4'); marker.setAttribute('markerHeight', '4'); marker.setAttribute('orient', 'auto-start-reverse');
    const arrow = document.createElementNS(ns, 'path'); arrow.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z'); arrow.setAttribute('fill', 'var(--edge)'); marker.append(arrow); defs.append(marker); svg.append(defs);
    const edges = new Map();
    events.forEach((event, index) => {
      const from = mode === 'replies' ? event.responds_to : events[index - 1]?.agent;
      const to = event.agent;
      if (!from || from === to || !names.includes(from)) return;
      const key = `${from}\u0000${to}`;
      const edge = edges.get(key) || { from, to, count: 0 };
      edge.count += 1; edges.set(key, edge);
    });
    function updateEdges() {
     for (const edge of edges.values()) {
      const line = edge.line;
      const a = positions[names.indexOf(edge.from)], b = positions[names.indexOf(edge.to)], dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy) || 1;
      const start = 5 / distance, end = 6 / distance;
      const bend = edges.has(`${edge.to}\u0000${edge.from}`) ? 0.13 : 0;
      line.setAttribute('d', `M ${a.x + dx * start} ${a.y + dy * start} Q ${(a.x + b.x) / 2 - dy * bend} ${(a.y + b.y) / 2 + dx * bend} ${b.x - dx * end} ${b.y - dy * end}`);
     }
     for (const node of responseNodes) {
      const parent = positions[node.parent];
      const total = byAgent.get(node.event.agent).length;
      const angle = -Math.PI + (node.order + 1) * Math.PI / (total + 1);
      const x = Math.max(3, Math.min(97, parent.x + 7.8 * Math.cos(angle)));
      const y = Math.max(4, Math.min(96, parent.y + 12 * Math.sin(angle)));
      node.line.setAttribute('x1', parent.x); node.line.setAttribute('y1', parent.y);
      node.line.setAttribute('x2', x); node.line.setAttribute('y2', y);
      node.button.style.left = `${x}%`; node.button.style.top = `${y}%`;
     }
    }
    for (const edge of edges.values()) {
      const line = document.createElementNS(ns, 'path');
      edge.line = line;
      line.setAttribute('class', `graph-edge${selectedAgent && edge.from !== selectedAgent && edge.to !== selectedAgent ? ' is-muted' : ''}`); line.setAttribute('marker-end', 'url(#graph-arrow)'); svg.append(line);
    }
    for (const node of responseNodes) {
      node.line = document.createElementNS(ns, 'line');
      node.line.setAttribute('class', `response-edge ${agentTone(node.event.agent)}`); svg.append(node.line);
      node.button = el('button', `response-node ${agentTone(node.event.agent)}${selectedEventIndex === node.index ? ' is-selected' : ''}`, node.index + 1);
      node.button.type = 'button';
      node.button.setAttribute('aria-pressed', String(selectedEventIndex === node.index));
      node.button.setAttribute('aria-label', displayText(`Baca tanggapan ${node.index + 1} dari ${node.event.agent}, ${node.event.phase || ''}`));
      node.button.addEventListener('click', () => { selectedEventIndex = selectedEventIndex === node.index ? null : node.index; if (currentRun) renderGraph(currentRun); });
    }
    canvas.append(svg); responseNodes.forEach(node => canvas.append(node.button)); updateEdges(); stage.append(canvas);
    names.forEach((name, index) => {
      const button = el('button', `graph-node ${agentTone(name)}${selectedAgent === name ? ' is-selected' : ''}`);
      button.type = 'button'; button.style.left = `${positions[index].x}%`; button.style.top = `${positions[index].y}%`;
      button.setAttribute('aria-pressed', String(selectedAgent === name));
      button.setAttribute('aria-label', displayText(`${name}, ${counts.get(name)} tanggapan. Pilih atau seret agen ini.`));
      const circle = el('span', 'node-circle', name.split(/\s+/).map(word => word[0]).slice(0, 2).join('').toUpperCase());
      button.append(circle, el('span', 'node-label', name));
      let drag = null; let suppressClick = false;
      function moveNode(x, y) {
        positions[index] = {x: Math.max(6, Math.min(94, x)), y: Math.max(8, Math.min(90, y))};
        graphPositions.set(name, positions[index]);
        button.style.left = `${positions[index].x}%`; button.style.top = `${positions[index].y}%`; updateEdges();
      }
      button.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        drag = {x:event.clientX, y:event.clientY, start:{...positions[index]}, moved:false};
        graphDragging = true; button.setPointerCapture(event.pointerId);
      });
      button.addEventListener('pointermove', event => {
        if (!drag) return;
        const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
        if (Math.hypot(dx, dy) < 4 && !drag.moved) return;
        drag.moved = true; button.classList.add('is-dragging');
        const bounds = canvas.getBoundingClientRect();
        moveNode(drag.start.x + dx / bounds.width * 100, drag.start.y + dy / bounds.height * 100);
      });
      function finishDrag() {
        if (!drag) return;
        suppressClick = drag.moved; drag = null; graphDragging = false; button.classList.remove('is-dragging');
        setTimeout(() => { suppressClick = false; }, 0);
      }
      button.addEventListener('pointerup', finishDrag); button.addEventListener('pointercancel', finishDrag); button.addEventListener('lostpointercapture', finishDrag);
      button.addEventListener('keydown', event => {
        const shifts = {ArrowLeft:[-2,0], ArrowRight:[2,0], ArrowUp:[0,-2], ArrowDown:[0,2]};
        if (!shifts[event.key]) return;
        event.preventDefault(); const [dx, dy] = shifts[event.key]; moveNode(positions[index].x + dx, positions[index].y + dy);
      });
      button.addEventListener('click', () => { if (suppressClick) return; selectedAgent = selectedAgent === name ? null : name; if (currentRun) renderRun(currentRun); });
      canvas.append(button);
      const legendItem = el('button', `agent-chip ${agentTone(name)}${selectedAgent === name ? ' is-selected' : ''}`);
      legendItem.type = 'button'; legendItem.setAttribute('aria-pressed', String(selectedAgent === name));
      legendItem.append(el('span', 'agent-dot'), el('span', '', name));
      legendItem.addEventListener('click', () => { selectedAgent = selectedAgent === name ? null : name; if (currentRun) renderRun(currentRun); });
      $('#agent-legend').append(legendItem);
    });
    if (selectedAgent) {
      const clear = el('button', 'graph-clear', 'Tampilkan semua agen'); clear.type = 'button';
      clear.addEventListener('click', () => { selectedAgent = null; if (currentRun) renderRun(currentRun); }); stage.append(clear);
    }
    const selectedResponse = responseNodes.find(node => node.index === selectedEventIndex);
    if (selectedResponse) {
      const card = el('section', 'graph-inspector'); card.setAttribute('aria-label', 'Rincian tanggapan');
      const head = el('div', 'inspector-head');
      const title = el('div'); title.append(el('strong', '', selectedResponse.event.agent), el('span', '', `Tanggapan ${selectedResponse.index + 1} · ${selectedResponse.event.phase || ''}`));
      const close = el('button', 'inspector-close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Tutup rincian tanggapan');
      close.addEventListener('click', () => { selectedEventIndex = null; if (currentRun) renderGraph(currentRun); });
      head.append(title, close); card.append(head, renderReport(selectedResponse.event.text || '')); stage.append(card);
    }
    const links = $('#graph-links'); links.replaceChildren();
    const relevant = [...edges.values()].filter(edge => !selectedAgent || edge.from === selectedAgent || edge.to === selectedAgent);
    if (relevant.length) {
      const heading = el('strong', '', mode === 'replies' ? 'Tanggapan antaragen' : 'Urutan aktivitas'); links.append(heading);
      const list = el('ul');
      for (const edge of relevant) list.append(el('li', '', mode === 'replies' ? `${edge.to} menanggapi ${edge.from}${edge.count > 1 ? ` (${edge.count} kali)` : ''}` : `${edge.from} lalu ${edge.to}${edge.count > 1 ? ` (${edge.count} kali)` : ''}`));
      links.append(list);
    }
  }
  function renderRun(run) {
    currentRun = run;
    renderGraph(run);
    detail.hidden = false;
    detail.replaceChildren();
    const panel = el('article', 'result-detail');
    const top = el('div', 'detail-top');
    const heading = el('div'); heading.append(el('h3', '', run.title || 'Simulasi'));
    heading.append(el('p', 'detail-meta', [formatDate(run.created_at), run.provider].filter(Boolean).join(' · ')));
    top.append(heading, el('span', `badge ${run.status || ''}`, labelStatus(run.status))); panel.append(top);
    if (run.question) panel.append(el('p', 'detail-meta', `Pertanyaan: ${run.question}`));
    if (run.status === 'running') {
      const pct = Math.max(0, Math.min(100, Number(run.progress) || 0));
      const bar = el('div', 'progress-bar'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuenow', pct); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
      const fill = el('div', 'progress-fill'); fill.style.width = `${pct}%`; bar.append(fill);
      panel.append(bar, el('p', 'detail-meta', `Simulasi berjalan · ${pct}%`));
      const actions = el('div', 'detail-actions'); const cancel = el('button', 'secondary-button', 'Batalkan simulasi'); cancel.type = 'button';
      cancel.addEventListener('click', async () => {
        cancel.disabled = true;
        try { await api(`/api/runs/${encodeURIComponent(run.id)}/cancel`, { method: 'POST' }); await openRun(run.id); }
        catch (err) { cancel.disabled = false; panel.append(el('div', 'error', `Tidak dapat membatalkan: ${err.message}`)); }
      });
      actions.append(cancel); panel.append(actions);
    }
    if (run.error) panel.append(el('div', 'error', typeof run.error === 'string' ? run.error : JSON.stringify(run.error)));
    const tabs = el('div', 'detail-tabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Tampilan hasil');
    for (const [view, label] of [['activity', 'Aktivitas agen'], ['report', 'Laporan']]) {
      const button = el('button', `detail-tab${detailView === view ? ' is-active' : ''}`, label);
      button.type = 'button'; button.setAttribute('aria-pressed', String(detailView === view));
      button.addEventListener('click', () => { detailView = view; renderRun(run); }); tabs.append(button);
    }
    panel.append(tabs);
    const displayedEvents = visibleEvents(run);
    if (detailView === 'activity' && displayedEvents.length) {
      const events = el('div', 'event-list');
      const shownEvents = displayedEvents.filter(event => (!selectedAgent || event.agent === selectedAgent) && (graphRound === 'all' || event.phase === graphRound));
      const eventHeading = el('div', 'event-heading'); eventHeading.append(el('h4', '', 'Linimasa aktivitas'), el('span', '', selectedAgent ? `${selectedAgent} · ${shownEvents.length} tanggapan` : `${shownEvents.length} tanggapan`)); events.append(eventHeading);
      for (const [index, event] of displayedEvents.entries()) {
        if ((selectedAgent && event.agent !== selectedAgent) || (graphRound !== 'all' && event.phase !== graphRound)) continue;
        const item = el('div', 'event');
        const avatar = el('span', `event-avatar ${agentTone(event.agent || 'RASI')}`, String(event.agent || 'RASI').split(/\s+/).map(word => word[0]).slice(0, 2).join('').toUpperCase());
        const body = el('div', 'event-body'); const meta = el('div', 'event-meta');
        meta.append(el('strong', '', event.agent || 'RASI'), el('span', 'event-phase', event.phase || ''), el('span', 'event-order', `Tanggapan ${index + 1}`));
        if (event.responds_to) meta.append(el('span', 'event-reply', `Menanggapi ${event.responds_to}${event.responds_to_phase ? ` pada ${event.responds_to_phase.toLowerCase()}` : ''}`));
        body.append(meta, renderReport(event.text || '')); item.append(avatar, body); events.append(item);
      }
      panel.append(events);
    }
    if (detailView === 'activity' && !displayedEvents.length) panel.append(createEmpty('Belum ada tanggapan', replayStep !== null ? 'Mulai pemutaran untuk melihat aktivitas agen.' : 'Aktivitas agen akan muncul di sini saat simulasi berjalan.'));
    if (detailView === 'report' && run.report) {
      const title = el('h4', 'report-heading', 'Laporan simulasi'); panel.append(title);
      panel.append(renderReport(typeof run.report === 'string' ? run.report : JSON.stringify(run.report, null, 2)));
    }
    if (detailView === 'report' && !run.report) panel.append(createEmpty('Laporan belum tersedia', run.status === 'running' ? 'Laporan akan disusun setelah diskusi selesai.' : 'Belum ada laporan untuk simulasi ini.'));
    detail.append(panel);
  }
  async function openRun(id, shouldScroll = false) {
    if (graphDragging && selectedRun === id) { clearTimeout(timer); timer = setTimeout(() => openRun(id), 500); return; }
    if (selectedRun !== id) { stopReplay(); replayStep = null; selectedAgent = null; selectedEventIndex = null; graphRound = 'all'; graphMode = 'replies'; detailView = 'activity'; graphPositions.clear(); graphZoom = 1; graphDragging = false; }
    selectedRun = id;
    history.querySelectorAll('.run-item').forEach(button => button.classList.toggle('is-selected', button.dataset.runId === id));
    clearTimeout(timer);
    try {
      const run = await api(`/api/runs/${encodeURIComponent(id)}`);
      if (selectedRun !== id) return;
      renderRun(run);
      if (shouldScroll) document.querySelector('.graph-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (run.status === 'running') timer = setTimeout(() => openRun(id), 2500);
      else await loadHistory();
    } catch (err) {
      detail.hidden = false; detail.replaceChildren(createEmpty('Hasil tidak dapat dimuat', err.message));
    }
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); showError('');
    const button = $('#submit-button'); button.disabled = true; button.querySelector('span').textContent = 'Menyiapkan simulasi…';
    try {
      const payload = { title: $('#title').value.trim(), context: $('#context').value.trim(), question: $('#question').value.trim(), provider: provider.value, agents: Number($('#agents').value), rounds: Number($('#rounds').value) };
      if (!payload.title || !payload.context || !payload.question) throw new Error('Isi judul, konteks, dan pertanyaan terlebih dahulu.');
      const data = await api('/api/runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      $('#setup-dialog').close();
      await loadHistory(); await openRun(data.id, true);
    } catch (err) { showError(err.message); }
    finally { button.disabled = !providers.some((p) => p.available); button.querySelector('span').textContent = 'Mulai simulasi'; }
  });
  $('#context').addEventListener('input', (event) => { $('#char-count').textContent = `${event.target.value.length.toLocaleString('id-ID')} karakter`; });
  provider.addEventListener('change', () => { try { localStorage.setItem('rasi-provider', provider.value); } catch (_) { /* Storage is optional. */ } showHint(); });
  function updateEstimate() { const count = Number($('#agents').value) * Number($('#rounds').value) + 1; $('#request-estimate').textContent = `Sekitar ${count} permintaan AI, termasuk laporan. Simulasi lebih besar membutuhkan lebih banyak waktu dan kuota.`; }
  $('#agents').addEventListener('change', updateEstimate); $('#rounds').addEventListener('change', updateEstimate); updateEstimate();
  $('#graph-mode').addEventListener('change', event => { graphMode = event.target.value; if (currentRun) renderRun(currentRun); });
  $('#graph-round').addEventListener('change', event => { graphRound = event.target.value; selectedAgent = null; if (currentRun) renderRun(currentRun); });
  function changeZoom(delta) { graphZoom = Math.max(.8, Math.min(1.6, Math.round((graphZoom + delta) * 10) / 10)); if (currentRun) renderGraph(currentRun); }
  $('#zoom-in').addEventListener('click', () => changeZoom(.1));
  $('#zoom-out').addEventListener('click', () => changeZoom(-.1));
  $('#reset-layout').addEventListener('click', () => { graphPositions.clear(); graphZoom = 1; if (currentRun) renderGraph(currentRun); });
  $('#zoom-in').disabled = true; $('#zoom-out').disabled = true; $('#reset-layout').disabled = true;
  $('#replay-button').addEventListener('click', () => {
    if (!currentRun || currentRun.status === 'running') return;
    if (replayTimer) { stopReplay(); renderRun(currentRun); return; }
    const total = (currentRun.events || []).length;
    if (total < 2) return;
    if (replayStep === null || replayStep >= total) { replayStep = 0; graphRound = 'all'; selectedAgent = null; detailView = 'activity'; }
    replayTimer = setInterval(() => {
      if (!currentRun) { stopReplay(); return; }
      if (graphDragging) return;
      replayStep = Math.min(replayStep + 1, (currentRun.events || []).length);
      if (replayStep >= (currentRun.events || []).length) { stopReplay(); replayStep = null; }
      renderRun(currentRun);
    }, 1000);
    renderRun(currentRun);
  });
  $('#replay-position').addEventListener('input', event => {
    stopReplay(); replayStep = Number(event.target.value); selectedAgent = null;
    if (currentRun) renderRun(currentRun);
  });
  $('#replay-reset').addEventListener('click', () => { stopReplay(); replayStep = null; if (currentRun) renderRun(currentRun); });
  $('#refresh-button').addEventListener('click', () => { loadHistory(); if (selectedRun) openRun(selectedRun); });
  function openSetup() { if (!$('#setup-dialog').open) $('#setup-dialog').showModal(); }
  $('#open-setup').addEventListener('click', openSetup);
  $('#new-simulation').addEventListener('click', openSetup);
  $('#close-setup').addEventListener('click', () => $('#setup-dialog').close());
  function updateThemeButton() {
    const dark = document.documentElement.dataset.theme === 'dark';
    $('#theme-toggle').setAttribute('aria-label', dark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap');
    $('#theme-toggle').setAttribute('title', dark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap');
  }
  $('#theme-toggle').addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('rasi-theme', theme); } catch (_) { /* Storage is optional. */ }
    updateThemeButton();
  });
  updateThemeButton();
  $('#help-button').addEventListener('click', () => $('#help-dialog').showModal());
  document.querySelectorAll('.close-dialog').forEach((button) => button.addEventListener('click', () => $('#help-dialog').close()));
  loadProviders(); loadHistory();
})();
