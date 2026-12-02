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
    graphLegend: document.getElementById('graphLegend'),
    connectionLimit: document.getElementById('connectionLimit'),
    connectionLimitValue: document.getElementById('connectionLimitValue'),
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

  const categoryPalette = [
    '#69c5ff', '#bd9cff', '#55d6be', '#f4b860',
    '#ff83aa', '#8bd17c', '#f08080', '#b8a1ff'
  ];
  const nodeRecords = new Map();
  const edgeRecords = new Map();
  const expandedNodeIds = new Set();
  const params = new URLSearchParams(window.location.search);
  let currentCenterId = params.get('id');
  let selectedNodeId = null;
  let network;
  let nodesData;
  let edgesData;
  let requestSequence = 0;
  let currentTheme = localStorage.getItem('theme') === 'light' ? 'light' : 'dark';

  function graphColors() {
    return currentTheme === 'dark'
      ? {
          text: '#e6edf3',
          muted: '#8b949e',
          background: '#0d1117',
          edge: 'rgba(147, 161, 185, 0.22)',
          edgeHover: 'rgba(164, 151, 255, 0.95)'
        }
      : {
          text: '#20283a',
          muted: '#64708a',
          background: '#f3f5fa',
          edge: 'rgba(82, 94, 120, 0.25)',
          edgeHover: 'rgba(101, 88, 217, 0.9)'
        };
  }

  function groupColor(node) {
    const group = node.department || node.category || 'Belum diklasifikasikan';
    let hash = 0;
    for (const character of group) {
      hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
    }
    return categoryPalette[hash % categoryPalette.length];
  }

  function connectedEdges(nodeId) {
    return Array.from(edgeRecords.values())
      .filter((edge) => edge.from === nodeId || edge.to === nodeId)
      .sort((a, b) => (Number(b.weight) || 0) - (Number(a.weight) || 0));
  }

  function toVisNode(node) {
    const colors = graphColors();
    const isCenter = Boolean(node.isCenter);
    const departmentColor = groupColor(node);
    const strongestEdge = connectedEdges(String(node.id))[0];
    const title = [
      node.fullTitle || node.label,
      `${Number(node.similarity) || 0}% kemiripan`,
      node.department ? `Jurusan: ${node.department}` : '',
      strongestEdge?.sharedKeywords.length
        ? `Kata kunci bersama: ${strongestEdge.sharedKeywords.join(', ')}`
        : '',
      strongestEdge?.sharedSubjects.length
        ? `Subjek bersama: ${strongestEdge.sharedSubjects.join(', ')}`
        : ''
    ].filter(Boolean).join('\n');

    return {
      id: String(node.id),
      label: node.label || node.fullTitle || '',
      title,
      shape: 'dot',
      size: isCenter ? 31 : 14 + Math.min(20, (Number(node.similarity) || 0) * 0.18),
      borderWidth: isCenter ? 5 : 2,
      color: isCenter
        ? {
            background: '#927cff',
            border: '#e3dcff',
            highlight: { background: '#a796ff', border: '#ffffff' },
            hover: { background: '#a796ff', border: '#ffffff' }
          }
        : {
            background: departmentColor,
            border: `${departmentColor}bb`,
            highlight: { background: departmentColor, border: colors.text },
            hover: { background: departmentColor, border: colors.text }
          },
      font: {
        face: 'Inter, sans-serif',
        color: colors.text,
        size: isCenter ? 12 : 10,
        bold: isCenter,
        strokeWidth: 3,
        strokeColor: colors.background
      },
      shadow: isCenter
        ? { enabled: true, color: 'rgba(146, 124, 255, 0.55)', size: 25, x: 0, y: 0 }
        : { enabled: true, color: 'rgba(0, 0, 0, 0.22)', size: 8, x: 0, y: 2 }
    };
  }

  function toVisEdge(edge) {
    const colors = graphColors();
    const sharedKeywords = Array.isArray(edge.sharedKeywords) ? edge.sharedKeywords : [];
    const sharedSubjects = Array.isArray(edge.sharedSubjects) ? edge.sharedSubjects : [];
    const title = [
      `Kemiripan: ${Number(edge.weight) || 0}%`,
      `Kata kunci: ${sharedKeywords.join(', ') || '—'}`,
      `Subjek: ${sharedSubjects.join(', ') || '—'}`
    ].join('\n');

    return {
      id: edge.id,
      from: String(edge.from),
      to: String(edge.to),
      title,
      width: Math.min(4, 0.8 + (Number(edge.weight) || 0) / 35),
      color: {
        color: colors.edge,
        highlight: colors.edgeHover,
        hover: colors.edgeHover,
        inherit: false
      },
      selectionWidth: 1.5,
      hoverWidth: 1.5,
      smooth: { enabled: true, type: 'continuous', roundness: 0.35 }
    };
  }

  function initializeNetwork() {
    if (!window.vis || !window.vis.Network || !window.vis.DataSet) {
      showError('Library graph tidak tersedia', 'Muat ulang halaman atau periksa koneksi internet Anda.');
      return false;
    }

    nodesData = new window.vis.DataSet();
    edgesData = new window.vis.DataSet();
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
        chosen: true,
        scaling: { min: 14, max: 35 }
      },
      edges: {
        chosen: true,
        font: { face: 'Inter, sans-serif', size: 10, align: 'middle' }
      },
      physics: {
        enabled: true,
        solver: 'barnesHut',
        barnesHut: {
          gravitationalConstant: -5200,
          centralGravity: 0.18,
          springLength: 205,
          springConstant: 0.035,
          damping: 0.12,
          avoidOverlap: 0.6
        },
        stabilization: { enabled: true, iterations: 180, fit: true },
        adaptiveTimestep: true
      }
    });

    network.on('click', (event) => {
      if (event.nodes.length > 0) showInspector(String(event.nodes[0]));
    });
    network.on('doubleClick', (event) => {
      if (event.nodes.length > 0) expandFromNode(String(event.nodes[0]));
    });
    return true;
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
    elements.graphCenterTitle.textContent = data.center.title || 'Jaringan dokumen terkait';
    renderLegend();
    updateGraphStatus();
    selectedNodeId = currentCenterId;
    showInspector(currentCenterId);
    network.selectNodes([currentCenterId]);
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

  function renderLegend() {
    elements.graphLegend.replaceChildren();

    const centerLegend = document.createElement('span');
    centerLegend.className = 'legend-center';
    const centerDot = document.createElement('i');
    centerLegend.append(centerDot, document.createTextNode('Pusat'));
    elements.graphLegend.appendChild(centerLegend);

    const groups = new Map();
    for (const node of nodeRecords.values()) {
      if (node.isCenter) continue;
      const label = node.department || node.category || 'Belum diklasifikasikan';
      if (!groups.has(label)) groups.set(label, groupColor(node));
    }

    for (const [label, color] of Array.from(groups.entries()).slice(0, 7)) {
      const item = document.createElement('span');
      item.className = 'legend-item';
      item.style.setProperty('--legend-color', color);
      const dot = document.createElement('i');
      const text = document.createElement('span');
      text.textContent = label;
      item.append(dot, text);
      elements.graphLegend.appendChild(item);
    }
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
    elements.inspectorEmpty.hidden = true;
    elements.inspectorDetails.hidden = false;
    elements.inspectorTitle.textContent = node.fullTitle || node.label || 'Tanpa judul';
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
    url.searchParams.set('limit', elements.connectionLimit.value);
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
        `/api/graph/${encodeURIComponent(currentCenterId)}?limit=${encodeURIComponent(elements.connectionLimit.value)}`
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

      renderLegend();
      updateGraphStatus();
      showInspector(selectedNodeId);
      stabilizeAndFit(120);
    } catch (error) {
      expandedNodeIds.delete(String(nodeId));
      updateGraphStatus(`Ekspansi gagal: ${error.message}`);
    }
  }

  function init() {
    const initialLimit = Number(params.get('limit'));
    elements.connectionLimit.value = String(
      Number.isFinite(initialLimit) && initialLimit >= 5
        ? Math.min(initialLimit, 20)
        : 12
    );
    elements.connectionLimitValue.value = elements.connectionLimit.value;
    elements.connectionLimitValue.textContent = elements.connectionLimit.value;
    renderTheme();

    elements.themeToggle.addEventListener('click', () => {
      currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('theme', currentTheme);
      renderTheme();
    });
    elements.fitGraphBtn.addEventListener('click', () => {
      if (network) network.fit({ animation: { duration: 350, easingFunction: 'easeInOutQuad' } });
    });
    elements.connectionLimit.addEventListener('input', () => {
      elements.connectionLimitValue.value = elements.connectionLimit.value;
      elements.connectionLimitValue.textContent = elements.connectionLimit.value;
    });
    elements.connectionLimit.addEventListener('change', () => {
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
      const id = new URLSearchParams(window.location.search).get('id');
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
