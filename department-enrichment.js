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

const SUBJECT_CODE_MAP = Object.freeze({
  AC: 'AC Collections. Series. Collected works',
  AI: 'AI Indexes (General)',
  AM: 'AM Museums (General). Collectors and collecting (General)',
  AS: 'AS Academies and learned societies (General)',
  AZ: 'AZ History of Scholarship The Humanities',
  B1: 'B Philosophy (General)',
  BC: 'BC Logic',
  BD: 'BD Speculative Philosophy',
  BF: 'BF Psychology',
  BH: 'BH Aesthetics',
  BJ: 'BJ Ethics',
  BL: 'BL Religion',
  BM: 'BM Judaism',
  BP: 'BP Islam. Bahaism. Theosophy, etc',
  BQ: 'BQ Buddhism',
  BR: 'BR Christianity',
  BT: 'BT Doctrinal Theology',
  BV: 'BV Practical Theology',
  BV1460: 'BV1460 Religious Education',
  CB: 'CB History of civilization',
  CT: 'CT Biography',
  D1: 'D History (General)',
  D204: 'D204 Modern History',
  D880: 'D880 Developing Countries',
  DA: 'DA Great Britain',
  DS: 'DS Asia',
  F001: 'F001 United States local history',
  G1: 'G Geography (General)',
  GF: 'GF Human ecology. Anthropogeography',
  GN: 'GN Anthropology',
  GR: 'GR Folklore',
  H1: 'H Social Sciences (General)',
  HA: 'HA Statistics',
  HB: 'HB Economic Theory',
  HC: 'HC Economic History and Conditions',
  HD: 'HD Industries. Land use. Labor',
  HD28: 'HD28 Management. Industrial Management',
  HD61: 'HD61 Risk Management',
  HE: 'HE Transportation and Communications',
  HF: 'HF Commerce',
  HF5601: 'HF5601 Accounting',
  HG: 'HG Finance',
  HJ: 'HJ Public Finance',
  HM: 'HM Sociology',
  HN: 'HN Social history and conditions. Social problems. Social reform',
  HQ: 'HQ The family. Marriage. Woman',
  HS: 'HS Societies secret benevolent etc',
  HT: 'HT Communities. Classes. Races',
  HV: 'HV Social pathology. Social and public welfare',
  HX: 'HX Socialism. Communism. Anarchism',
  J1: 'J General legislative and executive papers',
  JA: 'JA Political science (General)',
  JC: 'JC Political theory',
  JF: 'JF Political institutions (General)',
  JQ: 'JQ Political institutions Asia',
  JS: 'JS Local government Municipal government',
  JX: 'JX International law',
  K1: 'K Law (General)',
  KD: 'KD England and Wales',
  KF: 'KF United States Federal Law',
  KZ: 'KZ Law of Nations',
  L1: 'L Education (General)',
  LA: 'LA History of education',
  LB: 'LB Theory and practice of education',
  LB1501: 'LB1501 Primary Education',
  LB1603: 'LB1603 Secondary Education. High schools',
  LB2300: 'LB2300 Higher Education',
  LB2361: 'LB2361 Curriculum',
  LC: 'LC Special aspects of education',
  LC5201: 'LC5201 Education extension. Adult education. Continuing education',
  LD: 'LD Individual institutions (United States)',
  LG: 'LG Individual institutions (Asia. Africa)',
  LT: 'LT Textbooks',
  M1: 'M Music',
  ML: 'ML Literature of music',
  MT: 'MT Musical instruction and study',
  N1: 'N Visual arts (General) For photography, see TR',
  NX: 'NX Arts in general',
  P1: 'P Philology. Linguistics',
  PA: 'PA Classical philology',
  PB: 'PB Modern European Languages',
  PC: 'PC Romance languages',
  PE: 'PE English',
  PI: 'PI Oriental languages and literatures',
  PJ: 'PJ Semitic',
  PL: 'PL Languages and literatures of Eastern Asia, Africa, Oceania',
  PN: 'PN Literature (General)',
  PN0080: 'PN0080 Criticism',
  PN0441: 'PN0441 Literary History',
  PN1990: 'PN1990 Broadcasting',
  PR: 'PR English literature',
  PS: 'PS American literature',
  Q1: 'Q Science (General)',
  QA: 'QA Mathematics',
  QB: 'QB Astronomy',
  QC: 'QC Physics',
  QD: 'QD Chemistry',
  QE: 'QE Geology',
  QH: 'QH Natural history',
  QH301: 'QH301 Biology',
  QK: 'QK Botany',
  QL: 'QL Zoology',
  QP: 'QP Physiology',
  R1: 'R Medicine (General)',
  RA: 'RA Public aspects of medicine',
  RA0421: 'RA0421 Public health. Hygiene. Preventive Medicine',
  RG: 'RG Gynecology and obstetrics',
  RM: 'RM Therapeutics. Pharmacology',
  RT: 'RT Nursing',
  S1: 'S Agriculture (General)',
  SF: 'SF Animal culture',
  T1: 'T Technology (General)',
  TA: 'TA Engineering (General). Civil engineering (General)',
  TD: 'TD Environmental technology. Sanitary engineering',
  Z004: 'Z004 Books. Writing. Paleography',
  Z665: 'Z665 Library Science. Information Science',
  Z719: 'Z719 Libraries (General)',
  ZA: 'ZA Information resources',
  ZA4050: 'ZA4050 Electronic information resources',
  ZA4450: 'ZA4450 Databases'
});

const MAX_METADATA_ENRICHMENTS = 20;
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

function findSubjectsRow($) {
  let subjectsRow = null;

  $('tr').each((_, row) => {
    const $cells = $(row).children('th, td');
    const label = normalizeText($cells.first().text()).replace(/:$/, '').toLowerCase();
    if ($cells.length > 1 && (label === 'subject' || label === 'subjects')) {
      subjectsRow = $(row);
      return false;
    }
  });

  return subjectsRow;
}

function extractSubjectsFromRow($, subjectsRow) {
  if (!subjectsRow) return [];

  const $cells = subjectsRow.children('th, td').slice(1);
  const linkedSubjects = [];
  $cells.find('a').each((_, element) => {
    const subject = normalizeText($(element).text());
    if (subject) linkedSubjects.push(subject);
  });

  const subjects = linkedSubjects.length > 0
    ? linkedSubjects
    : $cells.toArray().map((cell) => normalizeText($(cell).text())).filter(Boolean);
  return Array.from(new Set(subjects));
}

function parseSubjectMetadata(html) {
  const $ = cheerio.load(html);
  const subjects = [];
  let hasUnknownCode = false;

  $('meta[name="eprints.subjects"]').each((_, element) => {
    const content = $(element).attr('content') || '';
    for (const value of content.split(/[,;|]+/)) {
      const normalizedValue = value.trim();
      if (normalizedValue.toLowerCase() === 'subjects') continue;
      const match = normalizedValue.match(/^([a-z]{1,2}\d*)\b/i);
      if (!match) continue;

      const code = match[1].toUpperCase();
      if (code.length === 1) continue;
      if (SUBJECT_CODE_MAP[code]) {
        subjects.push(SUBJECT_CODE_MAP[code]);
      } else {
        hasUnknownCode = true;
      }
    }
  });

  if (hasUnknownCode) {
    subjects.push(...extractSubjectsFromRow($, findSubjectsRow($)));
  }

  return Array.from(new Set(subjects));
}

function parseDocumentMetadata(html) {
  return {
    ...parseDepartmentMetadata(html),
    subjects: parseSubjectMetadata(html)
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

async function enrichMissingMetadata(db) {
  const documents = await db_module.getDocumentsMissingMetadata(
    db,
    MAX_METADATA_ENRICHMENTS
  );
  let departmentsEnriched = 0;
  let subjectsEnriched = 0;
  let madeRequest = false;

  for (const document of documents.slice(0, MAX_METADATA_ENRICHMENTS)) {
    const documentUrl = normalizeDocumentUrl(document.link);
    if (!documentUrl) {
      console.warn(`Lewati URL dokumen yang tidak valid untuk pengayaan metadata: ${document.link}`);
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
      metadata = parseDocumentMetadata(response.data);
    } catch (error) {
      console.warn(
        `Gagal memperkaya metadata dokumen ${documentUrl}; redirect Location: ${error.response?.headers?.location || 'tidak tersedia'}: ${error.message}`
      );
      continue;
    }

    const departmentMissing = !document.department || !document.department.trim();
    const existingSubjects = Array.isArray(document.subjects) ? document.subjects : [];
    const subjectsChanged = metadata.subjects.length > 0 &&
      (existingSubjects.length !== metadata.subjects.length ||
        existingSubjects.some((subject, index) => subject !== metadata.subjects[index]));
    if (!metadata.department && metadata.subjects.length === 0) {
      console.info(`Metadata jurusan dan subjek tidak ditemukan: ${document.link}`);
      continue;
    }

    const updated = await db_module.updateDocumentMetadata(
      db,
      document.id,
      metadata.department,
      metadata.category,
      metadata.subjects
    );
    if (updated) {
      if (departmentMissing && metadata.department) departmentsEnriched++;
      if (subjectsChanged) subjectsEnriched++;
    }
  }

  return { departmentsEnriched, subjectsEnriched };
}

module.exports = {
  DIVISION_CODE_MAP,
  SUBJECT_CODE_MAP,
  normalizeDocumentUrl,
  parseDepartmentMetadata,
  parseSubjectMetadata,
  parseDocumentMetadata,
  enrichMissingMetadata
};
