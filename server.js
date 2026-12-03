require('dotenv').config();
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');

const express = require('express');
const path = require('path');
const { scrapePage, scrapeLatest, scrapeMultiple, crawlWebsite } = require('./scraper');
const { enrichMissingMetadata } = require('./department-enrichment');
const {
  calculateSimilarity,
  extractKeywords,
  normalizeStringArray,
  toGraphNode
} = require('./graph-utils');
const db_module = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const MAX_GRAPH_CANDIDATES = 200;

// Middleware
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// Database setup
const db = db_module.initConnection();

// ==========================================
// KEAMANAN: Validasi Secret & Domain UIN
// ==========================================
const requireSecret = (req, res, next) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Unauthorized: Secret tidak valid' });
  }
  next();
};

function isUinUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname === 'idr.uin-antasari.ac.id'
    );
  } catch {
    return false;
  }
}

// ==========================================
// ROUTES
// ==========================================
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Search endpoint
app.get('/search', async (req, res) => {
  try {
    const query = req.query.q || '';
    const type = req.query.type || 'all';
    const requestedCategory = req.query.category;
    const category = typeof requestedCategory === 'string' ? requestedCategory.trim() : 'all';
    const requestedDepartment = req.query.department;
    const department = typeof requestedDepartment === 'string' ? requestedDepartment.trim() : 'all';
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 10, 50);
    const sort = req.query.sort || 'newest';
    
    if (requestedCategory !== undefined && typeof requestedCategory !== 'string') {
      return res.status(400).json({ error: 'Parameter category harus berupa teks' });
    }

    if (requestedDepartment !== undefined && typeof requestedDepartment !== 'string') {
      return res.status(400).json({ error: 'Parameter department harus berupa teks' });
    }

    if (sort !== 'newest') {
      return res.status(400).json({ error: 'Parameter sort hanya mendukung newest' });
    }

    if (page < 1 || limit < 1) {
      return res.status(400).json({ error: 'Parameter page dan limit harus bernilai positif' });
    }
    
    const searchData = await db_module.searchDocumentsWithFTS(
      db, query, type, page, limit, category, department
    );
    
    res.json({
      results: searchData.results,
      total: searchData.total,
      page: searchData.page,
      totalPages: searchData.totalPages,
      count: searchData.results.length
    });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: 'Error searching database' });
  }
});

app.get('/api/graph/:id', async (req, res) => {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(Number(req.params.id))) {
      return res.status(400).json({ error: 'ID dokumen tidak valid' });
    }

    let limit = 12;
    if (req.query.limit !== undefined) {
      if (typeof req.query.limit !== 'string' || !/^\d+$/.test(req.query.limit)) {
        return res.status(400).json({ error: 'Parameter limit harus berupa bilangan bulat positif' });
      }

      const requestedLimit = Number(req.query.limit);
      if (!Number.isSafeInteger(requestedLimit) || requestedLimit < 1) {
        return res.status(400).json({ error: 'Parameter limit harus berupa bilangan bulat positif' });
      }
      limit = Math.min(requestedLimit, 20);
    }

    const centerResult = await db.query(
      `SELECT id, title, author, year, category, department, type, link,
              COALESCE(subjects, '{}'::TEXT[]) AS subjects
       FROM documents
       WHERE id = $1`,
      [Number(req.params.id)]
    );
    const centerDoc = centerResult.rows[0];

    if (!centerDoc) {
      return res.status(404).json({ error: 'Dokumen tidak ditemukan' });
    }

    if (typeof centerDoc.title === 'string') {
      centerDoc.title = centerDoc.title.replace(/\s+/g, ' ').trim();
    }
    centerDoc.subjects = normalizeStringArray(centerDoc.subjects);
    const centerKeywords = extractKeywords(centerDoc.title);
    const candidateConditions = [];
    const candidateParams = [centerDoc.id];

    if (centerDoc.subjects.length > 0) {
      candidateParams.push(centerDoc.subjects);
      candidateConditions.push(
        `COALESCE(subjects, '{}'::TEXT[]) && $${candidateParams.length}::TEXT[]`
      );
    }

    if (centerKeywords.length > 0) {
      candidateParams.push(centerKeywords.map((keyword) => `%${keyword}%`));
      candidateConditions.push(`title ILIKE ANY($${candidateParams.length}::TEXT[])`);
    }

    let candidateRows = [];
    if (candidateConditions.length > 0) {
      candidateParams.push(MAX_GRAPH_CANDIDATES);
      const candidatesResult = await db.query(
        `SELECT id, title, author, year, category, department, type, link,
                COALESCE(subjects, '{}'::TEXT[]) AS subjects
         FROM documents
         WHERE id <> $1 AND (${candidateConditions.join(' OR ')})
         ORDER BY created_at DESC NULLS LAST, id DESC
         LIMIT $${candidateParams.length}`,
        candidateParams
      );
      candidateRows = candidatesResult.rows;
    }

    const relatedDocuments = candidateRows
      .map((document) => ({
        document,
        ...calculateSimilarity(centerDoc, document)
      }))
      .filter((item) =>
        (item.sharedKeywords.length > 0 || item.sharedSubjects.length > 0) &&
        item.similarityScore >= 15
      )
      .sort((a, b) => b.totalScore - a.totalScore || Number(b.document.id) - Number(a.document.id))
      .slice(0, limit);

    const nodes = [
      toGraphNode(centerDoc, true, 100),
      ...relatedDocuments.map(({ document, similarityScore }) =>
        toGraphNode(document, false, similarityScore)
      )
    ];
    const edges = relatedDocuments.map(({ document, similarityScore, sharedKeywords, sharedSubjects }) => ({
      from: String(centerDoc.id),
      to: String(document.id),
      weight: similarityScore,
      sharedKeywords,
      sharedSubjects
    }));

    res.json({
      center: centerDoc,
      nodes,
      edges
    });
  } catch (error) {
    console.error('Graph endpoint error:', error);
    res.status(500).json({ error: 'Terjadi kesalahan saat membuat graph dokumen' });
  }
});

// Scraping endpoint - single URL (DILINDUNGI)
app.post('/api/scrape', requireSecret, async (req, res) => {
  try {
    const { url } = req.body;

    if (!url || !isUinUrl(url)) {
      return res.status(400).json({ error: 'URL tidak valid atau bukan domain idr.uin-antasari.ac.id' });
    }

    const results = await scrapePage(url);

    if (results.error) {
      return res.status(400).json({ error: 'Gagal melakukan scraping halaman' });
    }

    const insertResults = await db_module.insertDocuments(db, results);

    res.json({
      success: true,
      url: url,
      itemsFound: results.length,
      database: insertResults
    });
  } catch (error) {
    console.error('Scraping error:', error);
    res.status(500).json({ error: 'Terjadi kesalahan internal saat scraping' });
  }
});

// Scraping endpoint - multiple URLs (DILINDUNGI)
app.post('/api/scrape-multiple', requireSecret, async (req, res) => {
  try {
    const { urls, delay } = req.body;

    if (!urls || !Array.isArray(urls) || urls.length === 0) {
      return res.status(400).json({ error: 'URLs array diperlukan' });
    }

    const invalidUrl = urls.find(u => !isUinUrl(u));
    if (invalidUrl) {
      return res.status(400).json({ error: `URL ditolak (bukan domain kampus): ${invalidUrl}` });
    }

    const results = await scrapeMultiple(urls, delay || 1000);
    const insertResults = await db_module.insertDocuments(db, results);

    res.json({
      success: true,
      urls: urls,
      itemsFound: results.length,
      database: insertResults
    });
  } catch (error) {
    console.error('Multiple scraping error:', error);
    res.status(500).json({ error: 'Terjadi kesalahan internal saat scraping' });
  }
});

// Crawling endpoint (DILINDUNGI)
app.post('/api/crawl', requireSecret, async (req, res) => {
  try {
    const { url, maxPages, delay } = req.body;

    if (!url || !isUinUrl(url)) {
      return res.status(400).json({ error: 'URL awal tidak valid atau bukan domain idr.uin-antasari.ac.id' });
    }

    const safeMaxPages = Math.min(parseInt(maxPages) || 20, 50);
    const crawlResults = await crawlWebsite(url, safeMaxPages, delay || 1000);
    const insertResults = await db_module.insertDocuments(db, crawlResults);

    res.json({
      success: true,
      startUrl: url,
      itemsFound: crawlResults.length,
      database: {
        ...insertResults,
        searchReady: true
      }
    });
  } catch (error) {
    console.error('Crawl error:', error);
    res.status(500).json({ error: 'Terjadi kesalahan internal saat crawling' });
  }
});

// Cron Job Endpoint (menambahkan dokumen baru dan melengkapi metadata jurusan kosong)
app.get('/api/cron/crawl', requireSecret, async (req, res) => {
  try {
    const targets = [
      { url: 'https://idr.uin-antasari.ac.id/view/doctype/thesis.html', type: 'Tesis' },
      { url: 'https://idr.uin-antasari.ac.id/view/doctype/skripsi.html', type: 'Skripsi' },
      { url: 'https://idr.uin-antasari.ac.id/view/doctype/article.html', type: 'Artikel' },
      { url: 'https://idr.uin-antasari.ac.id/view/doctype/monograph.html', type: 'Monografi' },
      { url: 'https://idr.uin-antasari.ac.id/view/doctype/laporan=5Fpenelitian.html', type: 'Laporan Penelitian' },
      { url: 'https://idr.uin-antasari.ac.id/view/doctype/conference=5Fitem.html', type: 'Konferensi' },
      { url: 'https://idr.uin-antasari.ac.id/view/doctype/disertasi.html', type: 'Disertasi' },
      { url: 'https://idr.uin-antasari.ac.id/view/doctype/book.html', type: 'Buku' },
      { url: 'https://idr.uin-antasari.ac.id/view/doctype/other.html', type: 'Lainnya' },
    ];
    
    // 1. Ambil semua link yang sudah ada di DB dalam 1 query cepat
    const existingLinks = await db_module.getExistingLinks(db);
    console.log(`📦 Total dokumen saat ini di DB: ${existingLinks.size}`);
    
    const newItemsOnly = [];

    const latestItems = await scrapeLatest();
    if (!latestItems.error && Array.isArray(latestItems)) {
      for (const item of latestItems) {
        if (!existingLinks.has(item.link)) {
          existingLinks.add(item.link);
          newItemsOnly.push(item);
        }
      }
    } else {
      console.warn('⚠️ Gagal scrape dokumen terbaru:', latestItems.message || 'Unknown error');
    }

    for (const t of targets) {
      const items = await scrapePage(t.url);
      if (!items.error && Array.isArray(items)) {
        // 2. Saring HANYA dokumen yang link-nya BELUM ada di database
        for (const item of items) {
          if (!existingLinks.has(item.link)) {
            existingLinks.add(item.link);
            newItemsOnly.push({ ...item, type: t.type });
          }
        }
      } else {
        console.warn(`⚠️ Gagal scrape kategori ${t.type} (${t.url}):`, items.message || 'Unknown error');
      }
    }

    // 3. Simpan dokumen baru, lalu lengkapi metadata jurusan yang masih kosong.
    const insertResults = newItemsOnly.length > 0
      ? await db_module.insertDocuments(db, newItemsOnly)
      : { inserted: 0, updated: 0, duplicates: 0, errors: 0 };
    const metadataEnriched = await enrichMissingMetadata(db);

    if (newItemsOnly.length === 0) {
      console.log('✨ Tidak ada dokumen baru hari ini. Cron selesai.');
      return res.json({
        success: true,
        message: 'Tidak ada dokumen baru',
        database: { inserted: 0, skipped: existingLinks.size },
        ...metadataEnriched
      });
    }
    
    console.log(`✅ Cron Selesai: ${insertResults.inserted} dokumen baru disimpan.`);
    res.json({
      success: true,
      newItemsFound: newItemsOnly.length,
      database: insertResults,
      ...metadataEnriched
    });
  } catch (error) {
    console.error('Cron error:', error);
    res.status(500).json({ error: 'Terjadi kesalahan saat menjalankan cron' });
  }
});

// Get scraped data endpoint
app.get('/api/scraped-data', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 100, 200);
    const data = await db_module.getAllDocuments(db, limit);
    const stats = await db_module.getStatistics(db);

    res.json({
      total: stats.total,
      unique: stats.unique_links,
      latest: stats.latest_added,
      data: data
    });
  } catch (error) {
    console.error('Error fetching data:', error);
    res.status(500).json({ error: 'Error fetching data' });
  }
});

// Get document by ID
app.get('/api/documents/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await db_module.getDocumentById(db, id);

    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }

    res.json(doc);
  } catch (error) {
    console.error('Error fetching document:', error);
    res.status(500).json({ error: 'Error fetching document' });
  }
});

// Get database statistics
app.get('/api/statistics', async (req, res) => {
  try {
    const stats = await db_module.getStatistics(db);
    res.json(stats);
  } catch (error) {
    console.error('Error getting statistics:', error);
    res.status(500).json({ error: 'Error getting statistics' });
  }
});

// Start server
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running di http://localhost:${PORT}`);
  });
}

// Graceful shutdown
process.on('SIGINT', () => {
  db.end(() => {
    console.log('PostgreSQL pool closed');
    process.exit(0);
  });
});

module.exports = app;