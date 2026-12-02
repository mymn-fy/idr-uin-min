require('dotenv').config();
const axios = require('axios');
const cheerio = require('cheerio');
const { Pool } = require('pg');

const BASE_SUBJECTS_URL = 'https://idr.uin-antasari.ac.id/view/subjects/';
const BASE_DOCUMENT_URL = 'https://idr.uin-antasari.ac.id';
const TABLE_NAME = 'documents';
const BATCH_SIZE = 100;
const DELAY_MS = 400;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let lastRequestAt = 0;

function normalizeText(text) {
  return text.replace(/\s+/g, ' ').trim();
}

async function fetchHtml(url) {
  if (lastRequestAt) {
    const remainingDelay = DELAY_MS - (Date.now() - lastRequestAt);
    if (remainingDelay > 0) await sleep(remainingDelay);
  }

  lastRequestAt = Date.now();
  const { data } = await axios.get(url, {
    timeout: 20000,
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; IDR-UIN-Antasari-Subject-Enricher/1.0)'
    }
  });
  return data;
}

async function parseSubjectTree() {
  console.log('Mengambil pohon subjek dari:', BASE_SUBJECTS_URL);
  const html = await fetchHtml(BASE_SUBJECTS_URL);
  const $ = cheerio.load(html);
  const subjects = new Map();

  $('.ep_view_menu > ul > li > ul a[href]').each((_, element) => {
    const href = $(element).attr('href');
    if (!href) return;

    try {
      const url = new URL(href, BASE_SUBJECTS_URL);
      if (url.hostname !== 'idr.uin-antasari.ac.id') return;

      const match = url.pathname.match(/^\/view\/subjects\/([a-z0-9]+)\.html$/i);
      if (!match || match[1].length < 2 || match[1].toLowerCase() === 'subjects') return;

      const code = match[1];
      const label = normalizeText($(element).text());
      if (!label || subjects.has(code)) return;

      subjects.set(code, {
        code,
        label,
        url: `${BASE_SUBJECTS_URL}${code}.html`
      });
    } catch {
      // Ignore malformed subject links.
    }
  });

  return Array.from(subjects.values());
}

function extractSubjectDocumentIds(html, subjectUrl) {
  const $ = cheerio.load(html);
  const ids = new Set();

  $('.ep_view_page a[href]').each((_, element) => {
    const href = $(element).attr('href');
    if (!href) return;

    try {
      const url = new URL(href, subjectUrl);
      if (url.hostname !== 'idr.uin-antasari.ac.id') return;

      const match =
        url.pathname.match(/^\/id\/eprint\/(\d+)\/?$/i) ||
        url.pathname.match(/^\/(\d+)\/?$/);
      if (match) ids.add(match[1]);
    } catch {
      // Ignore malformed document links.
    }
  });

  return Array.from(ids);
}

function getLinkVariants(documentIds) {
  return Array.from(new Set(documentIds.flatMap((id) => [
    `${BASE_DOCUMENT_URL}/${id}/`,
    `${BASE_DOCUMENT_URL}/${id}`,
    `${BASE_DOCUMENT_URL}/id/eprint/${id}/`
  ])));
}

async function updateSubjectsBatch(db, documentIds, subject) {
  const linkVariants = getLinkVariants(documentIds);
  let updatedCount = 0;

  for (let i = 0; i < linkVariants.length; i += BATCH_SIZE) {
    const batch = linkVariants.slice(i, i + BATCH_SIZE);
    const result = await db.query(
      `UPDATE ${TABLE_NAME}
       SET subjects = array_append(COALESCE(subjects, '{}'::TEXT[]), $1)
       WHERE link = ANY($2::TEXT[])
         AND NOT ($1 = ANY(COALESCE(subjects, '{}'::TEXT[])))`,
      [subject, batch]
    );
    updatedCount += result.rowCount;
  }

  return updatedCount;
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL tidak ditemukan di .env');
  }

  const db = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 1
  });

  try {
    await db.query(`ALTER TABLE ${TABLE_NAME} ADD COLUMN IF NOT EXISTS subjects TEXT[]`);

    const subjects = await parseSubjectTree();
    console.log(`Ditemukan ${subjects.length} subjek.\n`);

    for (let i = 0; i < subjects.length; i++) {
      const subject = subjects[i];
      let updated = 0;

      try {
        const html = await fetchHtml(subject.url);
        const documentIds = extractSubjectDocumentIds(html, subject.url);
        updated = await updateSubjectsBatch(db, documentIds, subject.label);
      } catch (error) {
        console.error(`Gagal memproses ${subject.label}: ${error.message}`);
      }

      console.log(`[${i + 1}/${subjects.length}] ${subject.label} -> ${updated} diperbarui`);
    }

    console.log('\nSelesai! Seluruh subjek telah diproses.');
  } finally {
    await db.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('\n[X] Fatal error:', error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  normalizeText,
  parseSubjectTree,
  extractSubjectDocumentIds,
  getLinkVariants,
  updateSubjectsBatch
};
