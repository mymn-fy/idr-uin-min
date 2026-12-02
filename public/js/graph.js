(() => {
  'use strict';

  const elements = {
    network: document.getElementById('network'),
    graphLoading: document.getElementById('graphLoading'),
    graphError: document.getElementById('graphError'),
    graphErrorTitle: document.getElementById('graphErrorTitle'),
    graphErrorMessage: document.getElementById('graphErrorMessage'),
    retryGraphBtn: document.getElementById('retryGraphBtn'),
    graphStatus: document.getElementById('graphStatus'),
    graphCenterTitle: document.getElementById('graphCenterTitle'),
    graphTooltip: document.getElementById('graphTooltip'),
    connectionLimitGroup: document.getElementById('connectionLimitGroup'),
    fitGraphBtn: document.getElementById('fitGraphBtn'),
    themeToggle: document.getElementById('themeToggle'),
    themeIcon: document.getElementById('themeIcon'),
    inspectorEmpty: document.getElementById('inspectorEmpty'),
    inspectorDetails: document.getElementById('inspectorDetails'),
    inspectorSimilarity: document.getElementById('inspectorSimilarity'),
    inspectorType: document.getElementById('inspectorType'),
    inspectorTitle: document.getElementById('inspectorTitle'),
    inspectorAuthor: document.getElementById('inspectorAuthor'),
    inspectorYear: document.getElementById('inspectorYear'),
    inspectorCategory: document.getElementById('inspectorCategory'),
    inspectorDepartment: document.getElementById('inspectorDepartment'),
    inspectorSubjects: document.getElementById('inspectorSubjects'),
    inspectorKeywords: document.getElementById('inspectorKeywords'),
    makeCenterBtn: document.getElementById('makeCenterBtn'),
    openIdrBtn: document.getElementById('openIdrBtn')
  };

  const nodeRecords = new Map();
  const edgeRecords = new Map();
  const expandedNodeIds = new Set();
  const params = new URLSearchParams(window.location.search);
  let currentCenterId = params.get('id');
  const connectionLimits = [8, 12, 16, 20];
  const requestedLimit = params.get('limit');
  const parsedLimit = requestedLimit === null ? 12 : Number(requestedLimit);
  let currentLimit = Number.isFinite(parsedLimit)
    ? connectionLimits.reduce((closest, limit) =>
      Math.abs(limit - parsedLimit) < Math.abs(closest - parsedLimit) ? limit : closest,
    12)
    : 12;
  let selectedNodeId = null;
  let hoveredNodeId = null;
  let network;
  let nodesData;
  let edgesData;
  let requestSequence = 0;
  let currentTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';

  function graphColors() {
    const isDark = currentTheme === 'dark';
    return {
      text: isDark ? '#c9d1d9' : '#334155',
      background: isDark ? '#0d1117' : '#f8fafc',
      edge: isDark ? 'rgba(139, 148, 158, 0.22)' : 'rgba(100, 116, 139, 0.25)',
      edgeHover: isDark ? '#58a6ff' : '#6366f1'
    };
  }

  function createBookNodeSvg(isCenter, isDark, isActive) {
    const background = isDark ? '#0d1117' : '#ffffff';
    const accent = isDark ? '#58a6ff' : '#6366f1';
    const border = isCenter ? '#6366f1' : (isActive ? accent : (isDark ? '#30363d' : '#cbd5e1'));
    const book = isCenter
      ? (isDark ? '#58a6ff' : '#4f46e5')
      : (isActive ? accent : (isDark ? '#8b949e' : '#64748b'));
    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
          <circle cx="32" cy="32" r="28" fill="${background}" stroke="${border}" stroke-width="1.5"/>
          <path d="M32 24c-5.5-3.2-11-3.2-16.5-1v20c5.5-2.2 11-2.2 16.5 1m0-20c5.5-3.2 11-3.2 16.5-1v20c-5.5-2.2-11-2.2-16.5 1m0-20v20" fill="none" stroke="${book}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M20 28c3.5-.8 6.7-.4 9.5 1.1M20 34c3.5-.8 6.7-.4 9.5 1.1m14.5-7.1c-3.5-.8-6.7-.4-9.5 1.1m9.5 4.9c-3.5-.8-6.7-.4-9.5 1.1" fill="none" stroke="${book}" stroke-width="1.6" stroke-linecap="round"/>
        </svg>
    `.trim();
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  function shortNodeLabel(node) {
    const fullTitle = String(node.fullTitle || node.label || '')
      .replace(/\s+/g, ' ')
      .trim();
    return fullTitle.length > 28
      ? `${fullTitle.slice(0, 28).trimEnd()}...`
      : fullTitle;
  }

  function containsArabic(text) {
    return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(String(text || ''));
  }

  function bilingualParts(rawTitle) {
    const title = String(rawTitle || '').trim();
    if (!title.includes('=')) return null;
    const separatorIndex = title.indexOf('=');
    const arabicPart = title.slice(0, separatorIndex).trim();
    const indoPart = title.slice(separatorIndex + 1).trim();
    return arabicPart && indoPart && containsArabic(arabicPart)
      ? { arabicPart, indoPart }
      : null;
  }

  function renderBilingualTitle(container, rawTitle) {
    const title = String(rawTitle || '').trim();
    container.replaceChildren();
    const parts = bilingualParts(title);

    if (parts) {
      const arabic = document.createElement('span');
      arabic.className = 'inspector-title-arabic';
      arabic.dir = 'rtl';
      arabic.lang = 'ar';
      arabic.textContent = parts.arabicPart;

      const divider = document.createElement('span');
      divider.className = 'inspector-title-divider';
      divider.setAttribute('aria-hidden', 'true');

      const translation = document.createElement('span');
      translation.className = 'inspector-title-translation';
      translation.dir = 'ltr';
      translation.lang = 'id';
      translation.textContent = parts.indoPart;

      container.append(arabic, divider, translation);
      return;
    }

    if (containsArabic(title)) {
      const arabic = document.createElement('span');
      arabic.className = 'inspector-title-arabic';
      arabic.dir = 'rtl';
      arabic.lang = 'ar';
      arabic.textContent = title;
      container.appendChild(arabic);
      return;
    }

    container.textContent = title;
  }

  function headerTitle(rawTitle) {
    const title = String(rawTitle || '').trim();
    return bilingualParts(title)?.indoPart || title;
  }

  function connectedEdges(nodeId) {
    return Array.from(edgeRecords.values())
      .filter((edge) => edge.from === nodeId || edge.to === nodeId)
      .sort((a, b) => (Number(b.weight) || 0) - (Number(a.weight) || 0));
  }

  function toVisNode(node) {
    const colors = graphColors();
    const isCenter = Boolean(node.isCenter);
    const nodeId = String(node.id);
    const isDark = currentTheme === 'dark';
    const isActive = nodeId === selectedNodeId || nodeId === hoveredNodeId;
    const label = shortNodeLabel(node);
    const hasArabic = containsArabic(label);

    return {
      id: nodeId,
      label,
      fullTitle: node.fullTitle || node.label || '',
      shape: 'image',
      image: createBookNodeSvg(isCenter, isDark, isActive),
      size: isCenter ? 24 : 17,
      font: {
        face: hasArabic ? "'Amiri', serif" : 'Inter, system-ui, sans-serif',
        color: colors.text,
        size: hasArabic ? (isCenter ? 15 : 14) : (isCenter ? 12 : 11),
        bold: isCenter,
        vadjust: hasArabic ? 6 : 4,
        strokeWidth: 3,
        strokeColor: colors.background
      },
      widthConstraint: { maximum: 130 }
    };
  }

  function toVisEdge(edge) {
    const colors = graphColors();
    const weight = Number(edge.weight) || 20;
    const baseLength = 150 + Math.max(0, (80 - weight) * 2.8);
    const jitter = ((Number.isInteger(edge.index) ? edge.index : 0) % 3) * 35;

    return {
      id: edge.id,
      from: String(edge.from),
      to: String(edge.to),
      length: baseLength + jitter,
      width: 1,
      color: {
        color: colors.edge,
        highlight: colors.edgeHover,
        hover: colors.edgeHover,
        inherit: false
      },
      selectionWidth: 1.5,
      hoverWidth: 1.5,
      smooth: false
    };
  }

  function initializeNetwork() {
    if (!window.vis || !window.vis.Network || !window.vis.DataSet) {
      showError('Library graph tidak tersedia', 'Muat ulang halaman atau periksa koneksi internet Anda.');
      return false;
    }

    nodesData = new window.vis.DataSet();
    edgesData = new window.vis.DataSet();
    const colors = graphColors();
    network = new window.vis.Network(elements.network, {
      nodes: nodesData,
      edges: edgesData
    }, {
      autoResize: true,
      interaction: {
        hover: true,
        hoverConnectedEdges: true,
        tooltipDelay: 100,
        zoomView: true,
        dragView: true,
        dragNodes: true,
        navigationButtons: false,
        keyboard: { enabled: true }
      },
      nodes: {
        shape: 'image',
        widthConstraint: { maximum: 130 },
        font: {
          face: 'Inter, system-ui, sans-serif',
          color: colors.text,
          size: 11,
          vadjust: 4,
          strokeWidth: 3,
          strokeColor: colors.background
        },
        chosen: true
      },
      edges: {
        smooth: false,
        width: 1,
        color: {
          color: colors.edge,
          highlight: colors.edgeHover,
          hover: colors.edgeHover
        },
        selectionWidth: 1.5,
        chosen: true
      },
      physics: {
        enabled: true,
        solver: 'barnesHut',
        barnesHut: {
          gravitationalConstant: -6500,
          centralGravity: 0.15,
          springLength: 165,
          springConstant: 0.025,
          damping: 0.15,
          avoidOverlap: 1
        },
        stabilization: { enabled: true, iterations: 180, fit: true },
        adaptiveTimestep: true
      }
    });
    network.on('click', (event) => {
      if (event.nodes.length > 0) {
        showInspector(String(event.nodes[0]));
      }
    });
    network.on('doubleClick', (event) => {
      if (event.nodes.length > 0) expandFromNode(String(event.nodes[0]));
    });
    network.on('hoverNode', (event) => {
      hoveredNodeId = String(event.node);
      refreshNodeStyles();
      showNodeTooltip(String(event.node), event.pointer.DOM);
    });
    network.on('blurNode', (event) => {
      if (hoveredNodeId === String(event.node)) hoveredNodeId = null;
      refreshNodeStyles();
      hideGraphTooltip();
    });
    network.on('hoverEdge', (event) => {
      const edge = edgeRecords.get(String(event.edge));
      if (edge) showEdgeTooltip(edge, event.pointer.DOM);
    });
    network.on('blurEdge', hideGraphTooltip);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => network.redraw());
    }
    return true;
  }

  function refreshNodeStyles() {
    for (const node of nodeRecords.values()) {
      nodesData.update(toVisNode(node));
    }
  }

  function showGraphTooltip(lines, pointer) {
    if (!pointer) return;
    elements.graphTooltip.textContent = lines.filter(Boolean).join('\n');
    elements.graphTooltip.hidden = false;
    const width = elements.network.clientWidth;
    const height = elements.network.clientHeight;
    let left = pointer.x + 14;
    let top = pointer.y + 14;

    if (left + elements.graphTooltip.offsetWidth > width - 8) {
      left = pointer.x - elements.graphTooltip.offsetWidth - 14;
    }
    if (top + elements.graphTooltip.offsetHeight > height - 8) {
      top = pointer.y - elements.graphTooltip.offsetHeight - 14;
    }
    elements.graphTooltip.style.left = `${Math.max(8, left)}px`;
    elements.graphTooltip.style.top = `${Math.max(8, top)}px`;
  }

  function showNodeTooltip(nodeId, pointer) {
    const node = nodeRecords.get(nodeId);
    if (!node) return;
    const edge = connectedEdges(nodeId)[0];
    showGraphTooltip([
      node.fullTitle || node.label || 'Tanpa judul',
      `${Number(node.similarity) || 0}% kemiripan`,
      edge?.sharedKeywords.length ? `Kata kunci: ${edge.sharedKeywords.join(', ')}` : '',
      edge?.sharedSubjects.length ? `Subjek: ${edge.sharedSubjects.join(', ')}` : ''
    ], pointer);
  }

  function showEdgeTooltip(edge, pointer) {
    showGraphTooltip([
      `${Number(edge.weight) || 0}% kemiripan`,
      `Kata kunci: ${edge.sharedKeywords.join(', ') || '—'}`,
      `Subjek: ${edge.sharedSubjects.join(', ') || '—'}`
    ], pointer);
  }

  function hideGraphTooltip() {
    elements.graphTooltip.hidden = true;
  }

  function addEdge(edge) {
    const from = String(edge.from);
    const to = String(edge.to);
    const pair = [from, to].sort();
    const id = `${pair[0]}::${pair[1]}`;
    if (edgeRecords.has(id)) return false;

    const record = {
      ...edge,
      id,
      from,
      to,
      index: edgeRecords.size,
      sharedKeywords: Array.isArray(edge.sharedKeywords) ? edge.sharedKeywords : [],
      sharedSubjects: Array.isArray(edge.sharedSubjects) ? edge.sharedSubjects : []
    };
    edgeRecords.set(id, record);
    edgesData.add(toVisEdge(record));
    return true;
  }

  function replaceGraph(data) {
    nodesData.clear();
    edgesData.clear();
    nodeRecords.clear();
    edgeRecords.clear();
    expandedNodeIds.clear();

    for (const node of data.nodes || []) {
      const record = { ...node, id: String(node.id) };
      nodeRecords.set(record.id, record);
      nodesData.add(toVisNode(record));
    }
    for (const edge of data.edges || []) addEdge(edge);
    for (const node of nodeRecords.values()) nodesData.update(toVisNode(node));

    currentCenterId = String(data.center.id);
    const centerTitle = headerTitle(data.center.title || 'Jaringan dokumen terkait');
    elements.graphCenterTitle.textContent = centerTitle;
    elements.graphCenterTitle.classList.toggle('is-arabic', containsArabic(centerTitle));
    updateGraphStatus();
    selectedNodeId = currentCenterId;
    showInspector(currentCenterId);
    stabilizeAndFit(180);
  }

  function stabilizeAndFit(iterations = 120) {
    network.stabilize(iterations);
    window.setTimeout(() => {
      network.fit({ animation: { duration: 450, easingFunction: 'easeInOutQuad' } });
    }, 350);
  }

  function updateGraphStatus(message) {
    if (message) {
      elements.graphStatus.textContent = message;
      return;
    }
    elements.graphStatus.textContent =
      `${nodeRecords.size} dokumen · ${edgeRecords.size} koneksi`;
  }

  function addChips(container, values, className, emptyMessage) {
    container.replaceChildren();
    const normalized = Array.from(new Set((values || [])
      .filter((value) => typeof value === 'string')
      .map((value) => value.trim())
      .filter(Boolean)));

    if (normalized.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'inspector-empty-value';
      empty.textContent = emptyMessage;
      container.appendChild(empty);
      return;
    }

    for (const value of normalized) {
      const chip = document.createElement('span');
      chip.className = `inspector-chip ${className}`.trim();
      chip.textContent = value;
      container.appendChild(chip);
    }
  }

  function safeExternalUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
    } catch {
      return '';
    }
  }

  function showInspector(nodeId) {
    const node = nodeRecords.get(String(nodeId));
    if (!node) return;

    selectedNodeId = String(node.id);
    refreshNodeStyles();
    elements.inspectorEmpty.hidden = true;
    elements.inspectorDetails.hidden = false;
    const inspectorTitle = node.fullTitle || node.label || 'Tanpa judul';
    renderBilingualTitle(elements.inspectorTitle, inspectorTitle);
    elements.inspectorType.textContent = node.type || 'Jenis tidak diketahui';
    elements.inspectorAuthor.textContent = node.author || 'Tidak tersedia';
    elements.inspectorYear.textContent = node.year || 'Tidak tersedia';
    elements.inspectorCategory.textContent = node.category || 'Tidak tersedia';
    elements.inspectorDepartment.textContent = node.department || 'Tidak tersedia';

    const strongestEdge = connectedEdges(selectedNodeId)[0];
    const similarity = node.isCenter ? 100 : strongestEdge?.weight ?? node.similarity ?? 0;
    elements.inspectorSimilarity.textContent = `${similarity}% mirip`;
    elements.inspectorSimilarity.hidden = false;
    addChips(elements.inspectorSubjects, node.subjects, '', 'Belum ada subjek');
    addChips(
      elements.inspectorKeywords,
      strongestEdge?.sharedKeywords,
      'keyword',
      'Tidak ada kata kunci bersama'
    );

    elements.makeCenterBtn.disabled = selectedNodeId === currentCenterId;
    const documentUrl = safeExternalUrl(node.link);
    if (documentUrl) {
      elements.openIdrBtn.href = documentUrl;
      elements.openIdrBtn.removeAttribute('aria-disabled');
      elements.openIdrBtn.tabIndex = 0;
    } else {
      elements.openIdrBtn.href = '#';
      elements.openIdrBtn.setAttribute('aria-disabled', 'true');
      elements.openIdrBtn.tabIndex = -1;
    }
  }

  function renderTheme() {
    document.documentElement.setAttribute('data-theme', currentTheme);
    const lightMode = currentTheme === 'dark';
    elements.themeIcon.textContent = lightMode ? 'light_mode' : 'dark_mode';
    elements.themeToggle.setAttribute(
      'aria-label',
      lightMode ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'
    );

    if (network) {
      for (const node of nodeRecords.values()) {
        nodesData.update(toVisNode(node));
      }
      for (const edge of edgeRecords.values()) {
        edgesData.update(toVisEdge(edge));
      }
      network.redraw();
    }
  }

  function showError(title, message) {
    elements.graphLoading.hidden = true;
    elements.graphErrorTitle.textContent = title;
    elements.graphErrorMessage.textContent = message;
    elements.graphError.hidden = false;
    updateGraphStatus('Graph tidak tersedia');
  }

  function graphUrl(id) {
    const url = new URL('/graph.html', window.location.origin);
    url.searchParams.set('id', id);
    url.searchParams.set('limit', String(currentLimit));
    return `${url.pathname}${url.search}`;
  }

  async function loadGraph(id, historyMode = 'replace') {
    const requestId = ++requestSequence;
    currentCenterId = String(id);
    elements.graphError.hidden = true;
    elements.graphLoading.hidden = false;
    updateGraphStatus('Memuat dokumen terkait...');

    try {
      const response = await fetch(
        `/api/graph/${encodeURIComponent(currentCenterId)}?limit=${currentLimit}`
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      if (requestId !== requestSequence) return;

      replaceGraph(data);
      elements.graphLoading.hidden = true;

      const nextUrl = graphUrl(currentCenterId);
      if (historyMode === 'push') {
        window.history.pushState({ id: currentCenterId }, '', nextUrl);
      } else if (historyMode === 'replace') {
        window.history.replaceState({ id: currentCenterId }, '', nextUrl);
      }
    } catch (error) {
      if (requestId !== requestSequence) return;
      showError(
        'Graph tidak dapat dimuat',
        error.message || 'Terjadi kesalahan saat mengambil data graph.'
      );
    }
  }

  async function expandFromNode(nodeId) {
    const node = nodeRecords.get(String(nodeId));
    if (!node || node.isCenter || expandedNodeIds.has(String(nodeId))) return;
    expandedNodeIds.add(String(nodeId));
    updateGraphStatus('Memperluas jaringan...');

    try {
      const response = await fetch(`/api/graph/${encodeURIComponent(nodeId)}?limit=6`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);

      for (const relatedNode of data.nodes || []) {
        const id = String(relatedNode.id);
        if (nodeRecords.has(id)) continue;
        const record = { ...relatedNode, id, isCenter: false };
        nodeRecords.set(id, record);
        nodesData.add(toVisNode(record));
      }
      for (const edge of data.edges || []) addEdge(edge);
      for (const relatedNode of nodeRecords.values()) nodesData.update(toVisNode(relatedNode));

      updateGraphStatus();
      showInspector(selectedNodeId);
      stabilizeAndFit(120);
    } catch (error) {
      expandedNodeIds.delete(String(nodeId));
      updateGraphStatus(`Ekspansi gagal: ${error.message}`);
    }
  }

  function init() {
    elements.connectionLimitGroup.querySelectorAll('.conn-option').forEach((button) => {
      const active = Number(button.dataset.limit) === currentLimit;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    renderTheme();

    elements.themeToggle.addEventListener('click', () => {
      currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('theme', currentTheme);
      renderTheme();
    });
    elements.fitGraphBtn.addEventListener('click', () => {
      if (network) network.fit({ animation: { duration: 350, easingFunction: 'easeInOutQuad' } });
    });
    elements.connectionLimitGroup.addEventListener('click', (event) => {
      const button = event.target.closest('.conn-option');
      if (!button || !elements.connectionLimitGroup.contains(button)) return;
      const nextLimit = Number(button.dataset.limit);
      if (!connectionLimits.includes(nextLimit) || nextLimit === currentLimit) return;
      currentLimit = nextLimit;
      elements.connectionLimitGroup.querySelectorAll('.conn-option').forEach((option) => {
        const active = option === button;
        option.classList.toggle('is-active', active);
        option.setAttribute('aria-pressed', String(active));
      });
      if (currentCenterId) loadGraph(currentCenterId, 'replace');
    });
    elements.retryGraphBtn.addEventListener('click', () => {
      if (currentCenterId) loadGraph(currentCenterId, 'replace');
    });
    elements.makeCenterBtn.addEventListener('click', () => {
      if (selectedNodeId && selectedNodeId !== currentCenterId) {
        loadGraph(selectedNodeId, 'push');
      }
    });
    window.addEventListener('popstate', () => {
      const currentParams = new URLSearchParams(window.location.search);
      const id = currentParams.get('id');
      const limitParam = currentParams.get('limit');
      const limit = limitParam === null ? 12 : Number(limitParam);
      if (Number.isFinite(limit)) {
        currentLimit = connectionLimits.reduce((closest, option) =>
          Math.abs(option - limit) < Math.abs(closest - limit) ? option : closest,
        12);
        elements.connectionLimitGroup.querySelectorAll('.conn-option').forEach((button) => {
          const active = Number(button.dataset.limit) === currentLimit;
          button.classList.toggle('is-active', active);
          button.setAttribute('aria-pressed', String(active));
        });
      }
      if (id) loadGraph(id, 'none');
    });

    if (!initializeNetwork()) return;
    if (!currentCenterId) {
      showError('ID dokumen tidak ditemukan', 'Buka graph melalui tombol “Lihat Skripsi yang Berhubungan” pada detail dokumen.');
      return;
    }
    loadGraph(currentCenterId, 'none');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
