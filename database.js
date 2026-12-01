const { Pool } = require('pg');

/**
 * Database Module - Manajemen PostgreSQL (Supabase) untuk Search Engine
 */

function promisifyDb(db) {
  return {
    run: async (sql, params = []) => {
      let i = 1;
      const pgSql = sql.replace(/\?/g, () => `$${i++}`);
      const res = await db.query(pgSql, params);
      return { id: res.rows[0]?.id, changes: res.rowCount };
    },
    get: async (sql, params = []) => {
      let i = 1;
      const pgSql = sql.replace(/\?/g, () => `$${i++}`);
      const res = await db.query(pgSql, params);
      return res.rows[0];
    },
    all: async (sql, params = []) => {
      let i = 1;
      const pgSql = sql.replace(/\?/g, () => `$${i++}`);
      const res = await db.query(pgSql, params);
      return res.rows;
    }
  };
}

// Initialize database connection (max: 1 penting untuk Vercel Serverless)
function initConnection() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 1
  });
  console.log('✓ Supabase PostgreSQL connected');
  return pool;
}

// Initialize database tables
async function initDatabase(db) {
  const asyncDb = promisifyDb(db);
  
  try {
    await asyncDb.run(`
      CREATE TABLE IF NOT EXISTS documents (
        id SERIAL PRIMARY KEY,
        title TEXT NOT NULL,
        link TEXT NOT NULL UNIQUE,
        description TEXT,
        content TEXT,
        type TEXT DEFAULT 'Lainnya',
        author TEXT,
        year TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `, []);
    
    await asyncDb.run(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS category TEXT`, []);
    await asyncDb.run(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'Lainnya'`, []);
    await asyncDb.run(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS author TEXT`, []);
    await asyncDb.run(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS year TEXT`, []);

    console.log('✓ Database schema verified');
    return true;
  } catch (error) {
    console.error('❌ Error initializing database:', error);
    return false;
  }
}

// Insert sample data
async function insertSampleData(db) {
  const asyncDb = promisifyDb(db);
  
  const samples = [
    {
      title: 'Universitas Islam Negeri Antasari',
      link: 'https://idr.uin-antasari.ac.id',
      category: 'Homepage',
      type: 'Lainnya',
      author: '',
      year: '',
      description: 'Halaman utama UIN Antasari Banjarmasin',
      content: 'Universitas Islam Negeri Antasari Banjarmasin adalah perguruan tinggi negeri yang berlokasi di Banjarmasin, Indonesia'
    }
  ];

  try {
    for (const sample of samples) {
      await asyncDb.run(
        `INSERT INTO documents (title, link, description, content, category, type, author, year) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (link) DO NOTHING`,
        [sample.title, sample.link, sample.description, sample.content, sample.category, sample.type, sample.author, sample.year]
      );
    }
  } catch (error) {
    if (error.code !== '23505') {
      console.error('❌ Error inserting sample data:', error);
    }
  }
}

// Ambil semua link yang sudah terdaftar dalam satu kali query cepat (untuk Cron hemat kuota)
async function getExistingLinks(db) {
  try {
    const res = await db.query('SELECT link FROM documents');
    return new Set(res.rows.map((row) => row.link));
  } catch (error) {
    console.error('❌ Error fetching existing links:', error);
    return new Set();
  }
}

async function documentExists(db, link) {
  const asyncDb = promisifyDb(db);
  try {
    const result = await asyncDb.get(`SELECT id FROM documents WHERE link = ?`, [link]);
    return result ? result.id : null;
  } catch (error) {
    console.error('❌ Error checking document:', error);
    return null;
  }
}

// Insert multiple documents (batch insert)
async function insertDocuments(db, documents) {
  const asyncDb = promisifyDb(db);
  
  const results = {
    inserted: 0,
    updated: 0,
    duplicates: 0,
    errors: 0
  };

  const total = documents.length;
  if (total > 0) {
    console.log(`\n⏳ Memproses ${total} data ke database...`);
  }

  try {
    for (let i = 0; i < total; i++) {
      const doc = documents[i];
      
      if ((i + 1) % 500 === 0 || i + 1 === total) {
        console.log(`   ➔ Progress: [${i + 1}/${total}] data diproses...`);
      }

      try {
        if (!doc.title || !doc.link) {
          results.errors++;
          continue;
        }

        const cleanLink = doc.link.replace('/id/eprint/', '/');

        // Cek apakah link sudah ada
        const existingDoc = await asyncDb.get(
          'SELECT id, type, author, year FROM documents WHERE link = ?', 
          [cleanLink]
        );

        if (existingDoc) {
          const isAuthorEmpty = !existingDoc.author || existingDoc.author === '' || existingDoc.author === 'Penulis Tidak Diketahui';
          const isYearEmpty = !existingDoc.year || existingDoc.year === '';
          const isTypeUpgrade = existingDoc.type === 'Lainnya' && doc.type && doc.type !== 'Lainnya';

          const author = isAuthorEmpty ? (doc.author || existingDoc.author) : existingDoc.author;
          const year   = isYearEmpty   ? (doc.year   || existingDoc.year)   : existingDoc.year;
          const type   = isTypeUpgrade ? doc.type : existingDoc.type;

          const changed = author !== existingDoc.author || year !== existingDoc.year || type !== existingDoc.type;

          if (changed) {
            await asyncDb.run(
              `UPDATE documents SET author = ?, year = ?, type = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
              [author, year, type, existingDoc.id]
            );
            results.updated++;
          } else {
            results.duplicates++;
          }
          continue;
        }

        // Jika benar-benar data baru, lakukan INSERT
        await asyncDb.run(
          `INSERT INTO documents (title, link, description, content, type, author, year) 
           VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
          [doc.title, cleanLink, doc.description || '', '', doc.type || 'Lainnya', doc.author || '', doc.year || '']
        );

        results.inserted++;
      } catch (error) {
        results.errors++;
      }
    }
  } catch (error) {
    console.error('❌ Error in batch insert:', error);
  }

  return results;
}

// Search documents dengan filter, pagination, dan dukungan pencarian multi-kata (urutan bebas)
async function searchDocumentsWithFTS(db, query, typeFilter, page = 1, limit = 10, sortBy = 'relevance') {
  try {
    const safeLimit = Math.min(Math.max(parseInt(limit) || 10, 1), 50);
    const safePage = Math.max(parseInt(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;
    
    let params = [];
    let whereClauses = [];
    const cleanQuery = query ? query.trim() : '';

    // 1. Logika Pencarian Multi-Kata (urutan bebas, cocok untuk nama penulis terbalik "Belakang, Depan")
    if (cleanQuery !== '') {
      const words = cleanQuery
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w.replace(/[%_\\]/g, '\\$&'));

      const wordConditions = words.map((word) => {
        params.push(`%${word}%`);
        const idx = params.length;
        return `(title ILIKE $${idx} OR author ILIKE $${idx} OR description ILIKE $${idx})`;
      });

      whereClauses.push(`(${wordConditions.join(' AND ')})`);
    }

    // 2. Logika Filter Tipe
    if (typeFilter && typeFilter !== 'all') {
      params.push(typeFilter);
      whereClauses.push(`type = $${params.length}`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    // 3. Hitung Total Data
    const countSql = `SELECT COUNT(*) as total FROM documents ${whereSql}`;
    const countRes = await db.query(countSql, params);
    const total = parseInt(countRes.rows[0].total);

    // 4. Tentukan Urutan (Sort)
    const typePriority = `(CASE WHEN type = 'Skripsi' THEN 1 WHEN type = 'Tesis' THEN 2 WHEN type = 'Disertasi' THEN 3 ELSE 4 END)`;

    let orderBy = `ORDER BY year DESC NULLS LAST, created_at DESC`;
    if (sortBy === 'relevance') {
      if (cleanQuery !== '') {
        params.push(`%${cleanQuery.replace(/[%_\\]/g, '\\$&')}%`);
        const fullPhraseIdx = params.length;
        orderBy = `ORDER BY (CASE WHEN title ILIKE $${fullPhraseIdx} OR author ILIKE $${fullPhraseIdx} THEN 1 ELSE 2 END), ${typePriority}, created_at DESC`;
      } else {
        orderBy = `ORDER BY ${typePriority}, created_at DESC`;
      }
    }

    // 5. Ambil Data dengan Limit & Offset
    params.push(safeLimit, offset);
    const dataSql = `
      SELECT id, title, link, description, category, type, author, year, created_at
      FROM documents 
      ${whereSql} 
      ${orderBy} 
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `;
    
    const dataRes = await db.query(dataSql, params);
    
    return {
      results: dataRes.rows,
      total: total,
      page: safePage,
      totalPages: Math.ceil(total / safeLimit)
    };
  } catch (error) {
    console.error('❌ Error searching with PostgreSQL:', error);
    return { results: [], total: 0, page: 1, totalPages: 0 };
  }
}

async function getAllDocuments(db, limit = 100) {
  const asyncDb = promisifyDb(db);
  const safeLimit = Math.min(Math.max(parseInt(limit) || 100, 1), 200);
  try {
    return await asyncDb.all(
      `SELECT id, title, link, description, category, type, author, year, created_at, updated_at 
       FROM documents 
       ORDER BY created_at DESC
       LIMIT ?`,
      [safeLimit]
    );
  } catch (error) {
    console.error('❌ Error getting documents:', error);
    return [];
  }
}

async function getDocumentById(db, id) {
  const asyncDb = promisifyDb(db);
  try {
    return await asyncDb.get(
      `SELECT id, title, link, description, content, category, type, author, year, created_at, updated_at 
       FROM documents 
       WHERE id = ?`,
      [id]
    );
  } catch (error) {
    console.error('❌ Error getting document:', error);
    return null;
  }
}

async function getStatistics(db) {
  const asyncDb = promisifyDb(db);
  try {
    const result = await asyncDb.get(
      `SELECT 
        COUNT(*) as total,
        COUNT(DISTINCT link) as unique_links,
        MAX(created_at) as latest_added
       FROM documents`
    );

    return {
      total: parseInt(result.total || 0),
      unique_links: parseInt(result.unique_links || 0),
      latest_added: result.latest_added
    };
  } catch (error) {
    console.error('❌ Error getting statistics:', error);
    return { total: 0, unique_links: 0 };
  }
}

module.exports = {
  initConnection,
  initDatabase,
  insertSampleData,
  getExistingLinks,
  documentExists,
  insertDocuments,
  searchDocumentsWithFTS,
  getAllDocuments,
  getDocumentById,
  getStatistics,
  promisifyDb
};