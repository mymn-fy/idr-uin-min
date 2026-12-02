// ========================================
// DOM Elements
// ========================================
const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearch');
const resultsDiv = document.getElementById('results');
const loadingDiv = document.getElementById('loading');
const noResultsDiv = document.getElementById('noResults');
const resultInfoDiv = document.getElementById('resultInfo');
const resultInfoMain = resultInfoDiv.querySelector('.result-info-main');
const resultInfoPrefix = document.getElementById('resultInfoPrefix');
const totalDocsCount = document.getElementById('totalDocsCount');
const resultInfoSuffix = document.getElementById('resultInfoSuffix');
const resultInfoSub = document.getElementById('resultInfoSub');
const infoFac = document.getElementById('infoFac');
const infoSep = document.getElementById('infoSep');
const infoDept = document.getElementById('infoDept');
const sortFilter = document.getElementById('sortFilter');
const paginationDiv = document.getElementById('pagination');
const prevPageBtn = document.getElementById('prevPage');
const nextPageBtn = document.getElementById('nextPage');
const pageNumbersDiv = document.getElementById('pageNumbers');
const infiniteLoader = document.getElementById('infiniteLoader');
const infiniteEnd = document.getElementById('infiniteEnd');
const scrollSentinel = document.getElementById('scrollSentinel');
const sidebar = document.getElementById('sidebar');
const sidebarLogoBtn = document.getElementById('sidebarLogoBtn');
const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const sidebarOverlay = document.getElementById('sidebarOverlay');
const themeToggle = document.getElementById('themeToggle');
const themeIcon = document.getElementById('themeIcon');
const toastContainer = document.getElementById('toastContainer');
const navItems = document.querySelectorAll('.nav-item');
const filterBtn = document.getElementById('filterBtn');
const filterDropdown = document.getElementById('filterDropdown');
const filterDropdownOverlay = document.getElementById('filterDropdownOverlay');

const DEPARTMENTS_BY_FACULTY = {
  'Tarbiyah dan Keguruan': [
    'Bimbingan dan Konseling Pendidikan Islam',
    'Ilmu Perpustakaan dan Informasi Islam',
    'Manajemen Pendidikan Islam',
    'Pendidikan Agama Islam',
    'Pendidikan Bahasa Arab',
    'Pendidikan Guru Madrasah Ibtidaiyah',
    'Pendidikan Islam Anak Usia Dini',
    'Pendidikan Matematika',
    'Tadris Bahasa Inggris',
    'Tadris Biologi',
    'Tadris Fisika',
    'Tadris Kimia'
  ],
  Syariah: [
    'Hukum Ekonomi Syariah (Muamalah)',
    'Hukum Keluarga Islam (Ahwal Syakhshiyyah)',
    'Hukum Tatanegara (Siyasah Syariyyah)',
    'Perbandingan Mazhab'
  ],
  'Ushuluddin dan Humaniora': [
    'Aqidah dan Filsafat Islam',
    'Ilmu Al-Quran dan Tafsir',
    'Ilmu Hadist',
    'Psikologi Islam',
    'Studi Agama-Agama'
  ],
  'Dakwah dan Ilmu Komunikasi': [
    'Bimbingan dan Penyuluhan Islam',
    'Komunikasi dan Penyiaran Islam',
    'Manajemen Dakwah'
  ],
  'Ekonomi dan Bisnis Islam': [
    'Asuransi Syariah',
    'Ekonomi Syariah',
    'Manajemen Bisnis Syariah',
    'Perbankan Syariah'
  ],
  Pascasarjana: [
    'S2 Hukum Ekonomi Syariah (Muamalah)',
    'S2 Hukum Keluarga (Akhwal Syakhshiyyah)',
    'S2 Ilmu Tasawuf',
    'S2 Manajemen Pendidikan Islam',
    'S2 Pendidikan Agama Islam',
    'S2 Pendidikan Bahasa Arab',
    'S3 Ilmu Syariah',
    'S3 Pendidikan Agama Islam'
  ],
  'Sains dan Teknologi': []
};

// Stats elements
const statTotal = document.getElementById('statTotal');
const statLatest = document.getElementById('statLatest');
const statStatus = document.getElementById('statStatus');

// ========================================
// Modal Management
// ========================================
const documentModal = document.createElement('div');
documentModal.className = 'document-modal';
documentModal.innerHTML = `
  <div class="document-modal-overlay"></div>
  <div class="document-modal-container">
    <div class="modal-top-bar">
      <div class="modal-badge-container"></div>
      <button class="document-modal-close" aria-label="Tutup"><span class="material-symbols-rounded">close</span></button>
    </div>
    <div class="document-modal-body"></div>
    <div class="modal-sticky-footer">
      <div class="modal-footer-actions">
        <a href="#" target="_blank" rel="noopener noreferrer" class="modal-action-btn">
          <span class="material-symbols-rounded">open_in_new</span> Buka Dokumen Asli
        </a>
        <a id="modalGraphBtn" href="#" target="_blank" rel="noopener noreferrer" class="btn-graph-capsule">
          <span class="material-symbols-rounded">hub</span>
          Lihat Skripsi yang Berhubungan
        </a>
      </div>
    </div>
  </div>
`;
document.body.appendChild(documentModal);

const modalOverlay = documentModal.querySelector('.document-modal-overlay');
const modalCloseBtn = documentModal.querySelector('.document-modal-close');
const modalBody = documentModal.querySelector('.document-modal-body');
const modalBadgeContainer = documentModal.querySelector('.modal-badge-container');
const modalActionBtn = documentModal.querySelector('.modal-action-btn');
const modalGraphBtn = documentModal.querySelector('#modalGraphBtn');
const modalContainer = documentModal.querySelector('.document-modal-container');

function closeDocumentModal() {
  documentModal.classList.remove('active');
  document.body.style.overflow = '';
}

modalOverlay.addEventListener('click', closeDocumentModal);
modalCloseBtn.addEventListener('click', closeDocumentModal);

function showDocumentModal(result) {
  const typeKey = getTypeKey(result.type);
  const badgeClass = `result-badge--${typeKey}`;
  const typeColor = getTypeColor(result.type);
  
  modalContainer.style.setProperty('--type-color', typeColor);
  modalBadgeContainer.innerHTML = result.type ? `<span class="result-badge ${badgeClass}">${escapeHtml(result.type)}</span>` : '';
  modalActionBtn.href = escapeHtml(result.link);
  modalGraphBtn.href = `/graph.html?id=${encodeURIComponent(result.id)}`;
  
  const cleanTitle = fixTypos(result.title);

  let arabicTitle = '';
  let latinTitle = cleanTitle;

  if (cleanTitle.includes('=')) {
    const parts = cleanTitle.split('=').map(p => p.trim()).filter(p => p.length > 0);
    const arabicParts = parts.filter(p => getTextDirection(p) === 'rtl');
    const latinParts = parts.filter(p => getTextDirection(p) === 'ltr');
    
    arabicTitle = arabicParts.join(' = ');
    latinTitle = latinParts.join(' = ');
  } else {
    if (getTextDirection(cleanTitle) === 'rtl') {
      arabicTitle = cleanTitle;
      latinTitle = '';
    } else {
      arabicTitle = '';
      latinTitle = cleanTitle;
    }
  }

  const metaItems = [];
  if (result.author) {
    metaItems.push(`
        <div class="modal-chip">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
          <span>${escapeHtml(formatAuthorNames(result.author))}</span>
        </div>
      `);
  }
  if (result.year) {
    metaItems.push(`
      <div class="modal-chip">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        <span>${escapeHtml(result.year)}</span>
      </div>
    `);
  }
  if (result.category) {
    metaItems.push(`
      <div class="modal-chip">
        <span class="material-symbols-rounded">account_balance</span>
        <span>${escapeHtml(result.category)}</span>
      </div>
    `);
  }
  if (result.department) {
    metaItems.push(`
      <div class="modal-chip badge-department">
        <span class="material-symbols-rounded">school</span>
        <span>${escapeHtml(result.department)}</span>
      </div>
    `);
  }
  const metaHtml = metaItems.length ? `<div class="modal-meta-chips">${metaItems.join('')}</div>` : '';

  let arabicHtml = '';
  if (arabicTitle) {
    arabicHtml = `
          <div class="modal-arabic-wrapper">
            <span class="ar-badge">AR</span>
            <div class="modal-arabic-title" dir="rtl">${wrapArabic(escapeHtml(toTitleCase(arabicTitle)))}</div>
          </div>
        `;
  }
  
  let latinHtml = '';
  if (latinTitle) {
    latinHtml = `
      <div class="modal-latin-title">${escapeHtml(toTitleCase(latinTitle))}</div>
    `;
  }

  let separatorHtml = (arabicHtml && latinHtml) ? `<div class="modal-title-separator"></div>` : '';

  modalBody.innerHTML = `
    <div class="modal-label">JUDUL</div>
    ${arabicHtml}
    ${separatorHtml}
    ${latinHtml}
    ${metaHtml}
  `;

  documentModal.classList.add('active');
  document.body.style.overflow = 'hidden';
}

// ========================================
// State Management
// ========================================
const state = {
  query: '',
  page: 1,
  totalPages: 1,
  total: 0,
  results: [],
  isLoading: false,
  isLoadingMore: false,
  error: null,
  sortBy: 'newest',
  viewMode: 'pagination',
  selectedCategory: 'all',
  selectedDepartment: 'all',
  selectedType: 'all'
};

let debounceTimer;
let activeSearchRequest = 0;
let infiniteScrollObserver;

// ========================================
// Theme & Font Management
// ========================================
function initFontMode() {
  const savedFont = localStorage.getItem('arabicFont') || 'amiri';
  if (savedFont === 'aref') {
    document.body.classList.add('font-aref');
  } else {
    document.body.classList.remove('font-aref');
  }
}

function toggleFontMode() {
  toastContainer.innerHTML = '';

  const isAref = document.body.classList.contains('font-aref');
  if (isAref) {
    document.body.classList.remove('font-aref');
    localStorage.setItem('arabicFont', 'amiri');
    showToast('Font Arab diubah ke Amiri', 'info');
  } else {
    document.body.classList.add('font-aref');
    localStorage.setItem('arabicFont', 'aref');
    showToast('Font Arab diubah ke Aref Ruqaa', 'info');
  }
}

// ========================================
// Theme Management
// ========================================
function initTheme() {
  const saved = localStorage.getItem('theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = saved || (prefersDark ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', theme);
  updateThemeIcon(theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('theme', next);
  updateThemeIcon(next);
}

function updateThemeIcon(theme) {
  themeIcon.textContent = theme === 'dark' ? 'light_mode' : 'dark_mode';
}

// ========================================
// Sidebar Management
// ========================================
function toggleSidebar() {
  const isMobile = window.innerWidth <= 768;
  if (isMobile) {
    sidebar.classList.toggle('open');
    sidebarOverlay.classList.toggle('active');
    document.body.style.overflow = sidebar.classList.contains('open') ? 'hidden' : '';
  } else {
    sidebar.classList.toggle('collapsed');
    localStorage.setItem('sidebarCollapsed', sidebar.classList.contains('collapsed'));
  }
}

// ========================================
// Sidebar Mode Management
// ========================================

function setSidebarMode(mode) {
  const isCollapsed = mode === 'collapsed';
  sidebar.classList.toggle('collapsed', isCollapsed);
  localStorage.setItem('sidebarMode', isCollapsed ? 'collapsed' : 'expanded');
  localStorage.setItem('sidebarCollapsed', String(isCollapsed));
}

function initSidebarMode() {
  const savedMode = localStorage.getItem('sidebarMode');
  setSidebarMode(savedMode === 'collapsed' ? 'collapsed' : 'expanded');
}

function closeMobileSidebar() {
  sidebar.classList.remove('open');
  sidebarOverlay.classList.remove('active');
  document.body.style.overflow = '';
}

// ========================================
// Toast Notifications
// ========================================
function showToast(message, type = 'info') {
  while (toastContainer.children.length >= 3) {
    toastContainer.removeChild(toastContainer.firstElementChild);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;

  const icons = {
    success: 'check_circle',
    error: 'error',
    info: 'info'
  };

  toast.innerHTML = `
    <span class="material-symbols-rounded toast-icon">${icons[type]}</span>
    <span class="toast-message">${escapeHtml(message)}</span>
    <div class="toast-progress"></div>
  `;

  toastContainer.appendChild(toast);

  setTimeout(() => {
    if (toast.parentNode === toastContainer) {
      toast.classList.add('removing');
      toast.addEventListener('animationend', () => toast.remove());
    }
  }, 4000);
}

// ========================================
// Statistics
// ========================================
async function loadStatistics() {
  try {
    const response = await fetch('/api/statistics');
    if (!response.ok) return;

    const data = await response.json();

    if (typeof data.total === 'number') {
      statTotal.textContent = formatNumber(data.total);
    }

    if (data.latest_added) {
      statLatest.textContent = formatRelativeTime(data.latest_added);
    }

    statStatus.textContent = 'Online';
    statStatus.style.color = '#10b981';
  } catch (e) {
    statStatus.textContent = 'Offline';
    statStatus.style.color = '#ef4444';
  }
}

function formatNumber(num) {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
  return num.toString();
}

function formatRelativeTime(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const diff = Math.floor((now - date) / 1000);

  if (diff < 60) return 'Baru saja';
  if (diff < 3600) return Math.floor(diff / 60) + ' menit lalu';
  if (diff < 86400) return Math.floor(diff / 3600) + ' jam lalu';
  if (diff < 604800) return Math.floor(diff / 86400) + ' hari lalu';
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

// ========================================
// Event Listeners
// ========================================
searchInput.addEventListener('input', () => {
  const rawQuery = searchInput.value;
  state.query = rawQuery.replace(/<[^>]*>?/gm, '').trim();

  clearSearchBtn.classList.toggle('visible', searchInput.value.length > 0);

  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    state.page = 1;
    search();
  }, 350);
});

clearSearchBtn.addEventListener('click', () => {
  searchInput.value = '';
  state.query = '';
  clearSearchBtn.classList.remove('visible');
  state.page = 1;
  search();
  searchInput.focus();
});

searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && searchInput.value) {
    clearSearchBtn.click();
  }
});

// Sidebar nav items
navItems.forEach(item => {
  item.addEventListener('click', () => {
    navItems.forEach(n => n.classList.remove('active'));
    item.classList.add('active');
    state.selectedType = item.dataset.type;
    state.page = 1;
    search();

    if (window.innerWidth <= 768) {
      closeMobileSidebar();
    }
  });
});

// ========================================
// Custom Dropdown Sort Filter
// ========================================

const sortFilterTrigger = document.getElementById('sortFilterTrigger');
const sortFilterDropdown = document.getElementById('sortFilterDropdown');
const sortFilterOptions = sortFilterDropdown.querySelectorAll('.custom-select-option');
const sortFilterValue = sortFilterTrigger.querySelector('.custom-select-value');
const deptFilterWrapper = document.getElementById('deptFilterWrapper');
const deptFilterTrigger = document.getElementById('deptFilterTrigger');
const deptFilterDropdown = document.getElementById('deptFilterDropdown');
const deptFilterValue = document.getElementById('deptFilterValue');
const viewModeButtons = document.querySelectorAll('.view-mode-btn');

function updateViewModeButtons() {
  viewModeButtons.forEach(button => {
    const isActive = button.dataset.mode === state.viewMode;
    button.classList.toggle('active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });
}

function initViewMode() {
  const savedMode = localStorage.getItem('viewMode');
  state.viewMode = savedMode === 'pagination' || savedMode === 'infinite'
    ? savedMode
    : window.innerWidth <= 768 ? 'infinite' : 'pagination';
  updateViewModeButtons();
}

function setViewMode(mode) {
  if (mode !== 'pagination' && mode !== 'infinite') return;

  state.viewMode = mode;
  localStorage.setItem('viewMode', mode);
  state.page = 1;
  state.results = [];
  state.total = 0;
  state.totalPages = 1;
  state.error = null;
  updateViewModeButtons();
  search(false);
}

function toggleSortDropdown(e) {
  e.stopPropagation();
  const isOpen = sortFilterDropdown.classList.contains('open');
  
  document.querySelectorAll('.custom-select-dropdown.open').forEach(d => {
    if (d !== sortFilterDropdown) d.classList.remove('open');
  });
  document.querySelectorAll('.custom-select-trigger.open').forEach(t => {
    if (t !== sortFilterTrigger) t.classList.remove('open');
  });
  
  sortFilterDropdown.classList.toggle('open', !isOpen);
  sortFilterTrigger.classList.toggle('open', !isOpen);
}

function closeSortDropdown() {
  sortFilterDropdown.classList.remove('open');
  sortFilterTrigger.classList.remove('open');
}

function toggleDepartmentDropdown(e) {
  e.stopPropagation();
  const isOpen = deptFilterDropdown.classList.contains('open');

  document.querySelectorAll('.custom-select-dropdown.open').forEach(dropdown => {
    if (dropdown !== deptFilterDropdown) dropdown.classList.remove('open');
  });
  document.querySelectorAll('.custom-select-trigger.open').forEach(trigger => {
    if (trigger !== deptFilterTrigger) trigger.classList.remove('open');
  });

  deptFilterDropdown.classList.toggle('open', !isOpen);
  deptFilterTrigger.classList.toggle('open', !isOpen);
}

function closeDepartmentDropdown() {
  deptFilterDropdown.classList.remove('open');
  deptFilterTrigger.classList.remove('open');
}

function renderDepartmentOptions() {
  const departments = state.selectedCategory === 'all'
    ? [...new Set(Object.values(DEPARTMENTS_BY_FACULTY).flat())]
        .sort((a, b) => a.localeCompare(b, 'id'))
    : DEPARTMENTS_BY_FACULTY[state.selectedCategory] || [];

  if (state.selectedDepartment !== 'all' && !departments.includes(state.selectedDepartment)) {
    state.selectedDepartment = 'all';
  }

  deptFilterWrapper.hidden = departments.length === 0;
  closeDepartmentDropdown();
  if (departments.length === 0) return;

  const options = ['all', ...departments].map((department) => {
    const isAll = department === 'all';
    const label = isAll ? 'Semua Jurusan' : department;
    const isActive = state.selectedDepartment === department;
    return `
      <div class="custom-select-option${isActive ? ' active' : ''}" data-department="${escapeHtml(department)}">
        <span class="material-symbols-rounded">${isAll ? 'menu_book' : 'school'}</span>
        <span>${escapeHtml(label)}</span>
      </div>
    `;
  });

  deptFilterDropdown.innerHTML = options.join('');
  const selectedLabel = state.selectedDepartment === 'all'
    ? 'Semua Jurusan'
    : state.selectedDepartment;
  deptFilterValue.textContent = selectedLabel;
}

sortFilterTrigger.addEventListener('click', toggleSortDropdown);
deptFilterTrigger.addEventListener('click', toggleDepartmentDropdown);

deptFilterDropdown.addEventListener('click', (event) => {
  const option = event.target.closest('.custom-select-option');
  if (!option || !deptFilterDropdown.contains(option)) return;

  state.selectedDepartment = option.dataset.department;
  state.page = 1;
  deptFilterValue.textContent = option.querySelector('span:last-child').textContent;
  deptFilterDropdown.querySelectorAll('.custom-select-option').forEach(item => {
    item.classList.toggle('active', item === option);
  });

  closeDepartmentDropdown();
  search();
});

sortFilterOptions.forEach(option => {
  option.addEventListener('click', () => {
    const category = option.dataset.category;
    const label = option.querySelector('span:last-child').textContent;
    
    state.selectedCategory = category;
    state.selectedDepartment = 'all';
    state.page = 1;
    
    sortFilterValue.textContent = label;
    sortFilterOptions.forEach(o => o.classList.remove('active'));
    option.classList.add('active');
    deptFilterValue.textContent = 'Semua Jurusan';
    renderDepartmentOptions();
    
    closeSortDropdown();
    search();
  });
});

viewModeButtons.forEach(button => {
  button.addEventListener('click', () => {
    setViewMode(button.dataset.mode);
  });
});

document.addEventListener('click', (e) => {
  if (!sortFilterTrigger.contains(e.target) && !sortFilterDropdown.contains(e.target)) {
    closeSortDropdown();
  }
  if (!deptFilterTrigger.contains(e.target) && !deptFilterDropdown.contains(e.target)) {
    closeDepartmentDropdown();
  }
  if (!filterBtn.contains(e.target) && !filterDropdown.contains(e.target)) {
    closeFilterDropdown();
  }
});

prevPageBtn.addEventListener('click', () => {
  if (state.page > 1) {
    state.page--;
    search();
  }
});

nextPageBtn.addEventListener('click', () => {
  if (state.page < state.totalPages) {
    state.page++;
    search();
  }
});

if (sidebarLogoBtn) {
  sidebarLogoBtn.addEventListener('pointerdown', () => {
    if (window.innerWidth > 768 && sidebar.classList.contains('collapsed')) {
      sidebarLogoBtn.classList.add('is-pressed');
    }
  });

  window.addEventListener('pointerup', () => {
    sidebarLogoBtn.classList.remove('is-pressed');
  });

  sidebarLogoBtn.addEventListener('pointercancel', () => {
    sidebarLogoBtn.classList.remove('is-pressed');
  });

  sidebarLogoBtn.addEventListener('click', (e) => {
    if (window.innerWidth > 768 && sidebar.classList.contains('collapsed')) {
      e.preventDefault();
      sidebarLogoBtn.classList.remove('is-pressed');
      setSidebarMode('expanded');
    }
  });
}

if (sidebarCloseBtn) {
  sidebarCloseBtn.addEventListener('click', () => {
    setSidebarMode('collapsed');
  });
}

mobileMenuBtn.addEventListener('click', toggleSidebar);
sidebarOverlay.addEventListener('click', closeMobileSidebar);
themeToggle.addEventListener('click', toggleTheme);

// ========================================
// Search
// ========================================
async function search(append = false) {
  if (append && (
    state.viewMode !== 'infinite' ||
    state.isLoading ||
    state.isLoadingMore ||
    state.page > state.totalPages
  )) {
    return;
  }

  const requestId = ++activeSearchRequest;
  const requestedPage = state.page;
  let appendedResults = null;
  let requestSucceeded = false;

  if (append) {
    state.isLoadingMore = true;
    renderPagination();
  } else {
    state.isLoading = true;
    state.isLoadingMore = false;
    state.error = null;
    renderAll();
  }

  try {
    const response = await fetch(
      `/search?q=${encodeURIComponent(state.query)}&type=${encodeURIComponent(state.selectedType)}&page=${state.page}&sort=${state.sortBy}&category=${encodeURIComponent(state.selectedCategory)}&department=${encodeURIComponent(state.selectedDepartment)}`
    );

    if (!response.ok) {
      throw new Error('Error fetching search results');
    }

    const data = await response.json();
    if (requestId !== activeSearchRequest) return;

    const newResults = Array.isArray(data.results) ? data.results : [];
    state.total = data.total || 0;
    state.totalPages = data.totalPages || 0;

    if (append) {
      const seenLinks = new Set(state.results.map(result => result.link));
      appendedResults = newResults.filter(result => {
        if (seenLinks.has(result.link)) return false;
        seenLinks.add(result.link);
        return true;
      });
      state.results = [...state.results, ...appendedResults];
    } else {
      state.results = newResults;
    }
    requestSucceeded = true;
  } catch (error) {
    if (requestId !== activeSearchRequest) return;

    console.error('Search error:', error);
    const message = 'Terjadi kesalahan saat mencari. Silakan coba lagi.';
    if (append) {
      state.page = Math.max(1, requestedPage - 1);
      appendedResults = [];
    } else {
      state.error = message;
      state.results = [];
      state.total = 0;
      state.totalPages = 0;
    }
    showToast(message, 'error');
  } finally {
    if (requestId !== activeSearchRequest) return;

    if (append) {
      state.isLoadingMore = false;
    } else {
      state.isLoading = false;
    }

    renderAll(appendedResults);
    if (!append && state.viewMode === 'pagination' && requestedPage > 1) {
      resultsDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (requestSucceeded && infiniteScrollObserver && state.viewMode === 'infinite') {
      infiniteScrollObserver.unobserve(scrollSentinel);
      infiniteScrollObserver.observe(scrollSentinel);
    }
  }
}

// ========================================
// Rendering
// ========================================
function renderAll(appendedResults = null) {
  renderResults(appendedResults);
  renderPagination();
}

function updateResultInfo(errorMessage = null) {
  if (errorMessage) {
    resultInfoMain.classList.add('error');
    resultInfoPrefix.textContent = errorMessage;
    totalDocsCount.style.display = 'none';
    resultInfoSuffix.style.display = 'none';
    resultInfoSub.style.display = 'none';
    return;
  }

  resultInfoMain.classList.remove('error');
  totalDocsCount.style.display = '';
  resultInfoSuffix.style.display = '';
  totalDocsCount.textContent = Number(state.total || 0).toLocaleString('id-ID');

  if (state.query) {
    resultInfoPrefix.textContent = 'Ditemukan';
    resultInfoSuffix.textContent = `hasil untuk "${state.query}"`;
  } else {
    resultInfoPrefix.textContent = 'Menampilkan';
    resultInfoSuffix.textContent = state.selectedType !== 'all'
      ? `dokumen ${state.selectedType}`
      : 'dokumen';
  }

  const hasFaculty = state.selectedCategory !== 'all';
  const hasDepartment = state.selectedDepartment !== 'all';
  infoFac.textContent = hasFaculty ? `Fakultas: ${state.selectedCategory}` : '';
  infoDept.textContent = hasDepartment ? `Jurusan: ${state.selectedDepartment}` : '';
  infoFac.style.display = hasFaculty ? 'inline' : 'none';
  infoSep.style.display = hasDepartment ? 'inline' : 'none';
  infoDept.style.display = hasDepartment ? 'inline' : 'none';
  resultInfoSub.style.display = hasFaculty || hasDepartment ? 'block' : 'none';
}

function renderResults(appendedResults = null) {
  updateResultInfo(state.error);

  if (state.isLoading) {
    resultsDiv.innerHTML = '';
    loadingDiv.style.display = 'block';
    noResultsDiv.style.display = 'none';
    return;
  }

  loadingDiv.style.display = 'none';

  if (state.error) {
    resultsDiv.innerHTML = '';
    noResultsDiv.style.display = 'none';
    return;
  }

  if (state.results.length === 0) {
    resultsDiv.innerHTML = '';
    noResultsDiv.style.display = 'flex';
    return;
  }

  noResultsDiv.style.display = 'none';

  if (appendedResults !== null) {
    appendedResults.forEach(result => {
      resultsDiv.appendChild(createResultCard(result));
    });
    return;
  }

  resultsDiv.innerHTML = '';
  state.results.forEach(result => {
    resultsDiv.appendChild(createResultCard(result));
  });
}

function createResultCard(result) {
  const card = document.createElement('div');
  card.className = 'result-card';
  card.dataset.link = result.link;

  const typeKey = getTypeKey(result.type);
  const badgeClass = `result-badge--${typeKey}`;
  const typeColor = getTypeColor(result.type);

  const cleanTitle = fixTypos(result.title);
  const cleanDesc = fixTypos(result.description);
  const cleanContent = fixTypos(result.content);

  const metaItems = [];
  if (result.author) {
    metaItems.push(`<span class="result-meta-item"><span class="material-symbols-rounded">person</span> ${escapeHtml(formatAuthorNames(result.author))}</span>`);
  }
  if (result.year) {
    metaItems.push(`<span class="result-meta-item"><span class="material-symbols-rounded">calendar_today</span> ${escapeHtml(result.year)}</span>`);
  }
  const metaHtml = metaItems.length ? `<div class="result-meta">${metaItems.join('')}</div>` : '';

  const cleanCategory = result.category ? result.category.trim() : '';
  const cleanDepartment = result.department ? result.department.trim() : '';
  const departmentHtml = cleanDepartment
    ? `<span class="result-faculty-badge badge-department"><span class="material-symbols-rounded">school</span>${escapeHtml(cleanDepartment)}</span>`
    : '';
  const affiliationHtml = cleanCategory || cleanDepartment
    ? `<div class="result-faculty">${cleanCategory ? `<span class="result-faculty-badge"><span class="material-symbols-rounded">account_balance</span>${escapeHtml(cleanCategory)}</span>` : ''}${departmentHtml}</div>`
    : '';

  const descDir = getTextDirection(cleanDesc);
  const descHtml = cleanDesc
    ? `<div class="result-description" dir="${descDir}">${wrapArabic(highlightQuery(cleanDesc, state.query))}</div>`
    : '';

  const contentDir = getTextDirection(cleanContent);
  const contentHtml = cleanContent
    ? `<div class="result-content" dir="${contentDir}">${wrapArabic(highlightQuery(cleanContent, state.query))}</div>`
    : '';

  card.style.setProperty('--type-color', typeColor);
  card.innerHTML = `
    <div class="result-header">
      <h3 class="result-title">${formatTitle(cleanTitle)}</h3>
      ${result.type ? `<span class="result-badge ${badgeClass}">${escapeHtml(result.type)}</span>` : ''}
    </div>
    <a href="${escapeHtml(result.link)}" target="_blank" rel="noopener noreferrer" class="result-url">${escapeHtml(result.link)}</a>
    ${metaHtml}
    ${affiliationHtml}
    ${descHtml}
    ${contentHtml}
  `;

  card.addEventListener('click', (e) => {
    if (!e.target.closest('.result-url')) {
      showDocumentModal(result);
    }
  });

  return card;
}

function renderPagination() {
  if (state.viewMode === 'infinite') {
    paginationDiv.style.display = 'none';
    infiniteLoader.style.display = state.isLoadingMore ? 'flex' : 'none';
    infiniteEnd.style.display = (
      state.results.length > 0 &&
      state.page >= state.totalPages &&
      !state.isLoading &&
      !state.isLoadingMore
    ) ? 'block' : 'none';
    return;
  }

  infiniteLoader.style.display = 'none';
  infiniteEnd.style.display = 'none';

  if (state.totalPages <= 1 || state.isLoading || state.results.length === 0) {
    paginationDiv.style.display = 'none';
    return;
  }

  paginationDiv.style.display = 'flex';
  prevPageBtn.disabled = state.page <= 1;
  nextPageBtn.disabled = state.page >= state.totalPages;

  pageNumbersDiv.innerHTML = '';
  const pages = getPageNumbers(state.page, state.totalPages);

  const totalEllipsis = pages.filter(p => p === '...').length;
  let ellipsisCount = 0;

  pages.forEach(p => {
    if (p === '...') {
      ellipsisCount++;
      
      if (totalEllipsis > 1 && ellipsisCount === 1) {
        const span = document.createElement('span');
        span.className = 'page-number ellipsis';
        span.textContent = '...';
        pageNumbersDiv.appendChild(span);
        return;
      }

      const jumpWrapper = document.createElement('div');
      jumpWrapper.className = 'page-jump-wrapper';

      const jumpInput = document.createElement('input');
      jumpInput.type = 'number';
      jumpInput.className = 'page-input';
      jumpInput.min = 1;
      jumpInput.max = state.totalPages;
      jumpInput.placeholder = 'Ke..';
      jumpInput.title = `Lompat ke halaman (1 - ${state.totalPages})`;

      jumpInput.addEventListener('change', () => {
        let val = parseInt(jumpInput.value, 10);
        if (!isNaN(val) && val >= 1 && val <= state.totalPages && val !== state.page) {
          state.page = val;
          search();
        } else if (jumpInput.value !== '') {
          jumpInput.value = '';
          showToast(`Masukkan angka 1 - ${state.totalPages}`, 'error');
        }
      });

      jumpInput.addEventListener('focus', (e) => {
        if (window.innerWidth <= 768) {
          setTimeout(() => {
            e.target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 300);
        }
      });

      jumpWrapper.appendChild(jumpInput);
      pageNumbersDiv.appendChild(jumpWrapper);
    } else {
      const btn = document.createElement('button');
      btn.className = `page-number ${p === state.page ? 'active' : ''}`;
      btn.textContent = p;
      btn.addEventListener('click', () => {
        state.page = p;
        search();
      });
      pageNumbersDiv.appendChild(btn);
    }
  });
}

function getPageNumbers(current, total) {
  const pages = [];

  if (total <= 7) {
    for (let i = 1; i <= total; i++) pages.push(i);
  } else {
    pages.push(1);

    if (current > 3) pages.push('...');

    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);

    for (let i = start; i <= end; i++) {
      if (!pages.includes(i)) pages.push(i);
    }

    if (current < total - 2) pages.push('...');

    if (!pages.includes(total)) pages.push(total);
  }

  return pages;
}

// ========================================
// Helpers
// ========================================
function getTypeKey(type) {
  if (!type) return 'lainnya';
  const map = {
    'Artikel': 'artikel',
    'Monografi': 'monografi',
    'Buku': 'buku',
    'Book': 'buku',
    'Laporan Penelitian': 'laporan',
    'Konferensi': 'konferensi',
    'Skripsi': 'skripsi',
    'Tesis': 'tesis',
    'Disertasi': 'disertasi'
  };
  return map[type] || 'lainnya';
}

function getTextDirection(text) {
  if (!text) return 'ltr';
  const match = text.match(/[a-zA-Z\u0600-\u06FF]/);
  return match && /[\u0600-\u06FF]/.test(match[0]) ? 'rtl' : 'ltr';
}

function formatTitle(title) {
  if (!title) return '';
  
  if (title.includes('=')) {
    const parts = title.split('=').filter(p => p.trim().length > 0);
    const formattedParts = parts.map(part => {
      const trimmed = part.trim();
      const dir = getTextDirection(trimmed);
      return `<div class="title-part" dir="${dir}">${wrapArabic(escapeHtml(toTitleCase(trimmed)))}</div>`;
    });
    return formattedParts.join('<div class="title-separator"></div>');
  }
  
  const dir = getTextDirection(title);
  return `<div class="title-part" dir="${dir}">${wrapArabic(escapeHtml(toTitleCase(title)))}</div>`;
}

function getTypeColor(type) {
  const map = {
    'Artikel': '#10b981',
    'Monografi': '#f59e0b',
    'Buku': '#8b5cf6',
    'Book': '#8b5cf6',
    'Laporan Penelitian': '#3b82f6',
    'Konferensi': '#8b5cf6',
    'Skripsi': '#06b6d4',
    'Tesis': '#ec4899',
    'Disertasi': '#ef4444',
    'Lainnya': '#6b7280'
  };
  return map[type] || '#6366f1';
}

function highlightQuery(content, query) {
  if (!query || !content) return escapeHtml(content || '');

  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escapedQuery})`, 'gi');
  return escapeHtml(content).replace(regex, '<mark>$1</mark>');
}

function wrapArabic(text) {
  if (!text) return '';
  const arabicRegex = /([\u0600-\u06FF\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+(?:(?:[\s0-9.,\-\/()\[\]{}:'"=+]|<\/?mark>|&(?:[a-z]+|#\d+);)+[\u0600-\u06FF\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+)*)/g;
  
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  
  return text.replace(arabicRegex, (match) => {
    const converted = match.replace(/(<[^>]+>|&#?\w+;)|([0-9])/g, (m, htmlOrEntity, digit) => {
      if (htmlOrEntity) return htmlOrEntity;
      return arabicDigits[digit];
    });
    return `<span class="arabic-text" dir="rtl">${converted}</span>`;
  });
}

function fixTypos(text) {
  if (!text) return '';
  
  let fixedText = text.normalize('NFKC');

  const corrections = [
    { error: /ةديشرلا[\s\u200B-\u200F\uFEFF]*ةءارقلا/g, fix: 'القراءة الرشيدة' },
    { error: /Qur;an/gi, fix: "Qur'an" },
    { error: /Qira;ah/gi, fix: "Qira'ah" },
    { error: /\(([^()]+?)\s*\((دراسة\s*داللية|دراسةداللية)\./g, fix: '$1 (دراسة داللية)' }
  ];
  
  corrections.forEach(c => {
    fixedText = fixedText.replace(c.error, c.fix);
  });
  
  return fixedText;
}

function escapeHtml(text) {
  if (!text) return '';
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, char => map[char]);
}

function formatAuthorNames(authorStr) {
  if (!authorStr) return '';
  
  let fixedStr = authorStr.replace(/([a-z])([A-Z])/g, '$1; $2');
  
  let authors = fixedStr.split(/\s*;\s*|\s+and\s+|\s*&\s*/i);
  
  let formattedAuthors = authors.map(author => {
    author = author.trim();
    if (author.includes(',')) {
      let parts = author.split(',');
      if (parts.length >= 2) {
        const lastName = parts[0].trim();
        const firstName = parts.slice(1).join(',').trim();
        if (!firstName) return toTitleCase(lastName);
        return `${toTitleCase(firstName)} ${toTitleCase(lastName)}`.trim();
      }
    }
    return toTitleCase(author);
  });
  
  return formattedAuthors.filter(a => a).join(', ');
}

function toTitleCase(str) {
  if (!str) return '';

  const acronyms = [
    'UPT', 'UIN', 'IAIN', 'IDR', 'PTIPD', 'LPM', 'LP2M', 'NIDN', 'NIP', 
    'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 
    'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX',
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I',
    'ST', 'SI', 'TI', 'KKN', 'PPL', 'SK', 'UU', 'KUA', 'DIY', 'KTP', 'UMKM', 'BPJS', 'KKN', 'PPL', 'SK', 'UU', 'KUA', 'DIY',
    'SD', 'SMP', 'SMA', 'SMK', 'SMAK', 'TK', 'PAUD', 'MI', 'MTS', 'MTSN', 'MA', 'SDN', 'SMPN', 'SMAN', 'SMKN', 'MAN', 'MIN',
    'ITB', 'UGM', 'UI', 'UNAIR', 'UNPADM', 'UNSYIAH', 'UNDIP', 'IPB',
    'PhD', 'M.A.', 'M.SI', 'M.ENG', 'DR', 'PROF', 'ASSOC',
    'ISSN', 'ISBN', 'DOI', 'URL', 'API', 'PHP', 'HTML', 'CSS', 'SQL',
    'PDF', 'JPG', 'PNG', 'MP4', 'MOV', 'ZIP', 'RAR', 'XML', 'JSON'
  ];

  const minorWords = [
    'di', 'ke', 'dari', 'pada', 'dalam', 'dan', 'yang', 'untuk', 
    'dengan', 'terhadap', 'sebagai', 'oleh', 'a', 'an', 'the', 'of', 'in',
    'by', 'about', 'after', 'before', 'at', 'as', 'or', 'but', 'is', 'on'
  ];

  return str
    .toLowerCase()
    .split(' ')
    .map((word, index) => {
      const cleanWord = word.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").toUpperCase();

      if (acronyms.includes(cleanWord)) {
        return word.toUpperCase();
      }
      
      if (index > 0 && minorWords.includes(word)) {
        return word;
      }

      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function initFontToggleBtn() {
  if (document.getElementById('fontToggleBtn')) return;
  const fontToggleBtn = document.createElement('button');
  fontToggleBtn.id = 'fontToggleBtn';
  fontToggleBtn.className = 'icon-btn desktop-only'; 
  fontToggleBtn.title = 'Ganti Font Arab (Amiri / Aref Ruqaa)';
  fontToggleBtn.innerHTML = '<span class="material-symbols-rounded">text_format</span>';
  fontToggleBtn.addEventListener('click', toggleFontMode);
  
  if (themeToggle && themeToggle.parentNode) {
    themeToggle.parentNode.insertBefore(fontToggleBtn, themeToggle);
  }
}

// ========================================
// Global Click Handler
// ========================================

document.addEventListener('click', (e) => {
  if (!sortFilterTrigger.contains(e.target) && !sortFilterDropdown.contains(e.target)) {
    closeSortDropdown();
  }
  if (!deptFilterTrigger.contains(e.target) && !deptFilterDropdown.contains(e.target)) {
    closeDepartmentDropdown();
  }
  
  if (!filterBtn.contains(e.target) && !filterDropdown.contains(e.target)) {
    closeFilterDropdown();
  }
  
});

// ========================================
// Initialization
// ========================================

function handleMobileDropdown() {
  const isMobile = window.innerWidth <= 768;
  const headerLeft = document.querySelector('.header-left');
  
  if (isMobile) {
    if (filterDropdown && filterDropdown.parentNode !== document.body) {
      document.body.appendChild(filterDropdown);
    }
  } else {
    if (filterDropdown && headerLeft && filterDropdown.parentNode !== headerLeft) {
      headerLeft.appendChild(filterDropdown);
    }
  }
}

function initInfiniteScroll() {
  if (!scrollSentinel || !('IntersectionObserver' in window)) return;

  infiniteScrollObserver = new IntersectionObserver((entries) => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    if (
      state.viewMode !== 'infinite' ||
      state.isLoading ||
      state.isLoadingMore ||
      state.page >= state.totalPages
    ) {
      return;
    }

    state.page++;
    search(true);
  }, { rootMargin: '300px' });

  infiniteScrollObserver.observe(scrollSentinel);
}

window.addEventListener('DOMContentLoaded', () => {
  initViewMode();
  initTheme();
  initSidebarMode();
  initFontMode();
  initFontToggleBtn();
  renderDepartmentOptions();
  handleMobileDropdown();
  initInfiniteScroll();
  loadStatistics();
  if (window.innerWidth > 768) {
    searchInput.focus();
  }
  search();
});

window.addEventListener('resize', () => {
  handleMobileDropdown();
});

// ========================================
// Filter Dropdown
// ========================================

const filterOptions = document.querySelectorAll('.filter-option');
let filterDebounceTimer;
let touchStartY = 0;
let touchEndY = 0;

function toggleFilterDropdown(e) {
  e.stopPropagation();
  const isOpen = filterDropdown.classList.contains('open');
  
  closeSortDropdown();
  
  filterDropdown.classList.toggle('open', !isOpen);
  filterBtn.classList.toggle('active', !isOpen);
  
  if (filterDropdownOverlay) {
    filterDropdownOverlay.classList.toggle('active', !isOpen);
  }

  if (window.innerWidth <= 768) {
    document.body.style.overflow = !isOpen ? 'hidden' : '';
  }
}

function closeFilterDropdown() {
  filterDropdown.classList.remove('open');
  filterBtn.classList.remove('active');
  filterDropdown.style.transform = '';
  
  if (filterDropdownOverlay) {
    filterDropdownOverlay.classList.remove('active');
  }
  
  document.body.style.overflow = '';
}

if (filterDropdown) {
  filterDropdown.addEventListener('touchstart', (e) => {
    touchStartY = e.touches[0].clientY;
    touchEndY = touchStartY;
    filterDropdown.style.transition = 'none';
  }, { passive: true });
  
  filterDropdown.addEventListener('touchmove', (e) => {
    touchEndY = e.touches[0].clientY;
    const swipeDistance = touchEndY - touchStartY;
    if (swipeDistance > 0 && filterDropdown.scrollTop <= 0) {
      filterDropdown.style.transform = `translateY(${swipeDistance}px)`;
      if(e.cancelable) e.preventDefault();
    }
  }, { passive: false });
  
  filterDropdown.addEventListener('touchend', () => {
    filterDropdown.style.transition = '';
    const swipeDistance = touchEndY - touchStartY;
    if (swipeDistance > 80 && filterDropdown.scrollTop <= 0) {
      closeFilterDropdown();
    } else {
      filterDropdown.style.transform = '';
    }
  }, { passive: true });
}

filterBtn.addEventListener('click', toggleFilterDropdown);

if (filterDropdownOverlay) {
  filterDropdownOverlay.addEventListener('click', closeFilterDropdown);
}

filterOptions.forEach(option => {
  option.addEventListener('click', () => {
    const type = option.dataset.type;
    
    filterOptions.forEach(o => o.classList.remove('active'));
    option.classList.add('active');
    
    navItems.forEach(n => {
      n.classList.toggle('active', n.dataset.type === type);
    });
    
    state.selectedType = type;
    state.page = 1;
    closeFilterDropdown();

    clearTimeout(filterDebounceTimer);
    filterDebounceTimer = setTimeout(() => {
      search();
    }, 300);
  });
});