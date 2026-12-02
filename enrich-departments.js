require('dotenv').config();
const axios = require('axios');
const cheerio = require('cheerio');
const { Pool } = require('pg');

const BASE_DIVISIONS_URL = 'https://idr.uin-antasari.ac.id/view/divisions/';
const BASE_DOCUMENT_URL = 'https://idr.uin-antasari.ac.id';
const TABLE_NAME = 'documents';
const BATCH_SIZE = 100;
const DELAY_MS = 400;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let lastRequestAt = 0;

function normalizeText(text) {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
}

function normalizeFacultyName(raw) {
  return normalizeText(raw);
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
      'User-Agent': 'Mozilla/5.0 (compatible; IDR-UIN-Antasari-Enricher/1.0)'
    }
  });
  return data;
}

async function parseDivisionTree() {
  console.log('Mengambil struktur pohon divisi dari:', BASE_DIVISIONS_URL);
  const html = await fetchHtml(BASE_DIVISIONS_URL);
  const $ = cheerio.load(html);
  const groupedEntries = new Map();

  $('.ep_view_menu > ul > li > ul > li').each((_, facultyEl) => {
    const facultyLink = $(facultyEl).children('a').first();
    const category = normalizeFacultyName(facultyLink.text());

    $(facultyEl).find('ul > li').each((__, departmentEl) => {
      const departmentLink = $(departmentEl).children('a').first();
      const href = departmentLink.attr('href');
      const department = normalizeText(departmentLink.text());
      if (!href || !department) return;

      const url = new URL(href, BASE_DIVISIONS_URL).href;
      const key = `${category}\0${department}`;
      let entry = groupedEntries.get(key);
      if (!entry) {
        entry = { category, department, urls: [] };
        groupedEntries.set(key, entry);
      }
      if (!entry.urls.includes(url)) entry.urls.push(url);
    });
  });

  return Array.from(groupedEntries.values());
}

function normalizeDocumentUrl(href, baseUrl) {
  let url;
  try {
    url = new URL(href, baseUrl);
  } catch {
    return null;
  }

  if (url.hostname !== 'idr.uin-antasari.ac.id') return null;
  const match = url.pathname.match(/^\/(?:id\/eprint\/)?(\d+)\/?$/i);
  return match ? `${BASE_DOCUMENT_URL}/${match[1]}/` : null;
}

async function scrapeDepartmentDocLinks(departmentUrls) {
  const yearUrls = new Set();

  for (const departmentUrl of departmentUrls) {
    try {
      const indexHtml = await fetchHtml(departmentUrl);
      const $ = cheerio.load(indexHtml);

      $('.ep_view_menu a[href]').each((_, element) => {
        const href = $(element).attr('href');
        if (!href) return;

        try {
          const yearUrl = new URL(href, departmentUrl);
          const filename = yearUrl.pathname.split('/').pop();
          if (
            yearUrl.hostname === 'idr.uin-antasari.ac.id' &&
            /\.html$/i.test(filename) &&
            filename.toLowerCase() !== 'index.html'
          ) {
            yearUrls.add(yearUrl.href);
          }
        } catch {
          // Ignore malformed navigation links.
        }
      });
    } catch (error) {
      console.warn(`  [!] Gagal mengambil halaman jurusan ${departmentUrl}: ${error.message}`);
    }
  }

  const docLinks = new Set();
  for (const yearUrl of yearUrls) {
    try {
      const yearHtml = await fetchHtml(yearUrl);
      const $year = cheerio.load(yearHtml);

      $year('a[href]').each((_, element) => {
        const href = $year(element).attr('href');
        if (!href) return;

        const docUrl = normalizeDocumentUrl(href, yearUrl);
        if (docUrl) docLinks.add(docUrl);
      });
    } catch (error) {
      console.warn(`  [!] Gagal mengambil halaman tahun ${yearUrl}: ${error.message}`);
    }
  }

  return Array.from(docLinks);
}

function getLinkVariants(links) {
  return Array.from(new Set(links.flatMap((url) => {
    const withoutTrailingSlash = url.replace(/\/$/, '');
    return [withoutTrailingSlash, `${withoutTrailingSlash}/`];
  })));
}

async function updateDatabaseBatch(db, links, department, category) {
  let updatedCount = 0;
  const linkVariants = getLinkVariants(links);

  for (let i = 0; i < linkVariants.length; i += BATCH_SIZE) {
    const batch = linkVariants.slice(i, i + BATCH_SIZE);
    const departmentResult = await db.query(
      `UPDATE ${TABLE_NAME} SET department = $1 WHERE link = ANY($2)`,
      [department, batch]
    );
    const categoryResult = await db.query(
      `UPDATE ${TABLE_NAME} SET category = $1 WHERE link = ANY($2) AND (category IS NULL OR category = '')`,
      [category, batch]
    );

    updatedCount += departmentResult.rowCount;
    if (categoryResult.rowCount > 0) {
      console.log(`   Mengisi kategori kosong pada ${categoryResult.rowCount} baris.`);
    }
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
    await db.query(`ALTER TABLE ${TABLE_NAME} ADD COLUMN IF NOT EXISTS department TEXT`);
    await db.query(
      `CREATE INDEX IF NOT EXISTS idx_documents_department ON ${TABLE_NAME} (department)`
    );

    const divisionEntries = await parseDivisionTree();
    console.log(`Ditemukan ${divisionEntries.length} jurusan unik.\n`);

    for (let i = 0; i < divisionEntries.length; i++) {
      const { category, department, urls } = divisionEntries[i];
      console.log(
        `[${i + 1}/${divisionEntries.length}] ${category} -> ${department} (${urls.join(', ')})`
      );

      try {
        const docLinks = await scrapeDepartmentDocLinks(urls);
        console.log(`   Ditemukan ${docLinks.length} tautan dokumen.`);

        if (docLinks.length > 0) {
          const updated = await updateDatabaseBatch(db, docLinks, department, category);
          console.log(`   Berhasil memperbarui ${updated} baris di PostgreSQL.`);
        }
      } catch (error) {
        console.error(`   [X] Gagal memproses ${department}: ${error.message}`);
      }
    }

    console.log('\nSelesai! Seluruh data jurusan telah diperbarui.');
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
  normalizeDocumentUrl,
  parseDivisionTree,
  scrapeDepartmentDocLinks,
  updateDatabaseBatch
};
