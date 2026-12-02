const axios = require('axios');
const cheerio = require('cheerio');
const db_module = require('./database');

const DIVISION_CODE_MAP = Object.freeze({
  bpi: 'Bimbingan dan Penyuluhan Islam',
  kpi: 'Komunikasi dan Penyiaran Islam',
  md: 'Manajemen Dakwah',
  asuransi: 'Asuransi Syariah',
  es: 'Ekonomi Syariah',
  mbs: 'Manajemen Bisnis Syariah',
  perbankan: 'Perbankan Syariah',
  ps: 'Perbankan Syariah',
  hes: 'Hukum Ekonomi Syariah (Muamalah)',
  hki: 'Hukum Keluarga Islam (Ahwal Syakhshiyyah)',
  htn: 'Hukum Tatanegara (Siyasah Syariyyah)',
  pm: 'Perbandingan Mazhab',
  sch_soc: 'Bimbingan dan Konseling Pendidikan Islam',
  ipii: 'Ilmu Perpustakaan dan Informasi Islam',
  mpi: 'Manajemen Pendidikan Islam',
  sch_edu: 'Pendidikan Agama Islam',
  sch_art: 'Pendidikan Bahasa Arab',
  sch_man: 'Pendidikan Guru Madrasah Ibtidaiyah',
  sch_law: 'Pendidikan Islam Anak Usia Dini',
  pend_mtk: 'Pendidikan Matematika',
  sch_hum: 'Tadris Bahasa Inggris',
  biologi: 'Tadris Biologi',
  fisika: 'Tadris Fisika',
  kimia: 'Tadris Kimia',
  afi: 'Aqidah dan Filsafat Islam',
  sch_med: 'Ilmu Al-Quran dan Tafsir',
  ilha: 'Ilmu Hadist',
  sch_psy: 'Psikologi Islam',
  sch_bio: 'Studi Agama-Agama',
  sch_ecs: 'S2 Hukum Ekonomi Syariah (Muamalah)',
  sch_eng: 'S2 Hukum Keluarga (Akhwal Syakhshiyyah)',
  sch_civ: 'S2 Ilmu Tasawuf',
  sch_geo: 'S2 Manajemen Pendidikan Islam',
  sch_mat: 'S2 Pendidikan Agama Islam',
  sch_che: 'S2 Pendidikan Bahasa Arab',
  s3_is: 'S3 Ilmu Syariah',
  sch_phy: 'S3 Pendidikan Agama Islam'
});

const MAX_DEPARTMENT_ENRICHMENTS = 20;
const REQUEST_DELAY_MS = 250;
const REQUEST_TIMEOUT_MS = 10000;
const DOCUMENT_HOST = 'idr.uin-antasari.ac.id';
const DEPARTMENT_NAMES = Array.from(new Set(Object.values(DIVISION_CODE_MAP)))
  .sort((a, b) => b.length - a.length);

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizeText(text) {
  return text.replace(/\s+/g, ' ').trim();
}

function findDivisionsRow($) {
  let divisionsRow = null;

  $('tr').each((_, row) => {
    const $cells = $(row).children('th, td');
    const label = normalizeText($cells.first().text()).replace(/:$/, '').toLowerCase();
    if ($cells.length > 1 && (label === 'division' || label === 'divisions')) {
      divisionsRow = $(row);
      return false;
    }
  });

  return divisionsRow;
}

function findDepartmentInText(text) {
  const normalizedText = normalizeText(text).toLowerCase();
  return DEPARTMENT_NAMES.find((name) => normalizedText.includes(name.toLowerCase())) || '';
}

function findDepartmentFromMeta($) {
  let department = '';

  $('meta[name="eprints.divisions"]').each((_, element) => {
    const content = ($(element).attr('content') || '').toLowerCase();
    const codes = content.split(/[\s,;|]+/).filter(Boolean);
    for (const code of codes) {
      if (DIVISION_CODE_MAP[code]) {
        department = DIVISION_CODE_MAP[code];
        return false;
      }
    }
  });

  return department;
}

function findCategoryInRow($, $row, department) {
  const rowText = normalizeText($row.text()).toLowerCase();
  if (!rowText.includes(department.toLowerCase())) return '';

  let category = '';
  $row.find('a').each((_, element) => {
    const label = normalizeText($(element).text());
    const normalizedLabel = label.toLowerCase();
    if (
      label &&
      !normalizedLabel.includes(department.toLowerCase()) &&
      !/^[a-z0-9_-]+$/i.test(label)
    ) {
      category = label;
      return false;
    }
  });
  return category;
}

function parseDepartmentMetadata(html) {
  const $ = cheerio.load(html);
  const divisionsRow = findDivisionsRow($);
  let department = findDepartmentFromMeta($);

  if (!department && divisionsRow) {
    department = findDepartmentInText(divisionsRow.text());
  }

  return {
    department,
    category: department && divisionsRow ? findCategoryInRow($, divisionsRow, department) : ''
  };
}

function normalizeDocumentUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (
      (url.protocol !== 'http:' && url.protocol !== 'https:') ||
      url.hostname !== DOCUMENT_HOST
    ) return null;

    const match = url.pathname.match(/^\/(?:id\/eprint\/)?(\d+)\/?$/i);
    return match ? `https://${DOCUMENT_HOST}/${match[1]}/` : null;
  } catch {
    return null;
  }
}

async function enrichMissingDepartments(db) {
  const documents = await db_module.getDocumentsMissingDepartment(
    db,
    MAX_DEPARTMENT_ENRICHMENTS
  );
  let departmentsEnriched = 0;
  let madeRequest = false;

  for (const document of documents.slice(0, MAX_DEPARTMENT_ENRICHMENTS)) {
    const documentUrl = normalizeDocumentUrl(document.link);
    if (!documentUrl) {
      console.warn(`Lewati URL dokumen yang tidak valid untuk pengayaan jurusan: ${document.link}`);
      continue;
    }

    if (madeRequest) await delay(REQUEST_DELAY_MS);
    madeRequest = true;

    let metadata;
    try {
      const response = await axios.get(documentUrl, {
        timeout: REQUEST_TIMEOUT_MS,
        maxRedirects: 5,
        validateStatus: (status) => status >= 200 && status < 400,
        beforeRedirect: (options) => {
          if (
            options.protocol !== 'https:' ||
            options.hostname !== DOCUMENT_HOST ||
            (options.port && options.port !== '443')
          ) {
            throw new Error('Redirect ditolak karena tujuan bukan host HTTPS IDR UIN Antasari');
          }
        },
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml'
        }
      });
      if (response.status >= 300) {
        console.warn(
          `Gagal memperkaya jurusan dokumen ${documentUrl}; redirect Location: ${response.headers.location || 'tidak tersedia'} (HTTP ${response.status})`
        );
        continue;
      }
      metadata = parseDepartmentMetadata(response.data);
    } catch (error) {
      console.warn(
        `Gagal memperkaya jurusan dokumen ${documentUrl}; redirect Location: ${error.response?.headers?.location || 'tidak tersedia'}: ${error.message}`
      );
      continue;
    }

    if (!metadata.department) {
      console.info(`Metadata jurusan tidak ditemukan: ${document.link}`);
      continue;
    }

    const updated = await db_module.updateDocumentDepartment(
      db,
      document.id,
      metadata.department,
      metadata.category
    );
    if (updated) departmentsEnriched++;
  }

  return departmentsEnriched;
}

module.exports = {
  DIVISION_CODE_MAP,
  normalizeDocumentUrl,
  parseDepartmentMetadata,
  enrichMissingDepartments
};
