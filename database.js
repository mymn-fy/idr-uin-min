const { Pool } = require('pg');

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

function initConnection() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 1
  });
  console.log('✓ Supabase PostgreSQL connected');
  return pool;
}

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
        department TEXT,
        subjects TEXT[],
        type TEXT DEFAULT 'Lainnya',
        author TEXT,
        year TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `, []);
    
    await asyncDb.run(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS category TEXT`, []);
    await asyncDb.run(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS department TEXT`, []);
    await asyncDb.run(`ALTER TABLE documents ADD COLUMN IF NOT EXISTS subjects TEXT[]`, []);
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

async function insertSampleData(db) {
  const asyncDb = promisifyDb(db);
  
  const samples = [
    {
      title: 'Universitas Islam Negeri Antasari',
      link: 'https://idr.uin-antasari.ac.id',
      category: '',
      type: 'Lainnya',
      author: '',
      year: '',
      description: '',
      content: ''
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

async function getExistingLinks(db) {
  try {
    const res = await db.query('SELECT link FROM documents');
    return new Set(res.rows.map((row) => row.link));
  } catch (error) {
    console.error('❌ Error fetching existing links:', error);
    return new Set();
  }
}

async function getDocumentsMissingMetadata(db, limit = 20) {
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 25);
  const result = await db.query(
    `SELECT id, link, category, department, subjects
     FROM documents
     WHERE COALESCE(BTRIM(department), '') = ''
        OR subjects IS NULL
        OR cardinality(subjects) = 0
     ORDER BY created_at DESC NULLS LAST, id DESC
     LIMIT $1`,
    [safeLimit]
  );
  return result.rows;
}

async function updateDocumentMetadata(db, id, department, category, subjects) {
  const result = await db.query(
    `UPDATE documents
     SET department = COALESCE(NULLIF(BTRIM(department), ''), NULLIF(BTRIM($2), '')),
         category = CASE
           WHEN COALESCE(BTRIM(category), '') = '' AND NULLIF(BTRIM($3), '') IS NOT NULL THEN $3
           ELSE category
         END,
         subjects = CASE
           WHEN cardinality($4::TEXT[]) > 0 THEN $4::TEXT[]
           ELSE subjects
         END,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
       AND (
         COALESCE(BTRIM(department), '') = ''
         OR subjects IS NULL
         OR cardinality(subjects) = 0
       )
     RETURNING id`,
    [id, department || null, category || null, subjects]
  );
  return result.rowCount > 0;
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

        const existingDoc = await asyncDb.get(
          'SELECT id, type, category, author, year FROM documents WHERE link = ?', 
          [cleanLink]
        );

        if (existingDoc) {
          const isAuthorEmpty   = !existingDoc.author || existingDoc.author === '' || existingDoc.author === 'Penulis Tidak Diketahui';
          const isYearEmpty     = !existingDoc.year || existingDoc.year === '';
          const isCategoryEmpty = !existingDoc.category || existingDoc.category === '';
          const isTypeUpgrade   = existingDoc.type === 'Lainnya' && doc.type && doc.type !== 'Lainnya';

          const author   = isAuthorEmpty   ? (doc.author   || existingDoc.author)   : existingDoc.author;
          const year     = isYearEmpty     ? (doc.year     || existingDoc.year)     : existingDoc.year;
          const category = isCategoryEmpty ? (doc.category || existingDoc.category) : existingDoc.category;
          const type     = isTypeUpgrade   ? doc.type : existingDoc.type;

          const changed =
            author !== existingDoc.author ||
            year !== existingDoc.year ||
            category !== existingDoc.category ||
            type !== existingDoc.type;

          if (changed) {
            await asyncDb.run(
              `UPDATE documents SET author = ?, year = ?, category = ?, type = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
              [author, year, category, type, existingDoc.id]
            );
            results.updated++;
          } else {
            results.duplicates++;
          }
          continue;
        }

        await asyncDb.run(
          `INSERT INTO documents (title, link, description, content, category, type, author, year) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
          [doc.title, cleanLink, '', '', doc.category || '', doc.type || 'Lainnya', doc.author || '', doc.year || '']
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

async function searchDocumentsWithFTS(
  db, query, typeFilter, page = 1, limit = 10, categoryFilter = 'all', departmentFilter = 'all'
) {
  try {
    const safeLimit = Math.min(Math.max(parseInt(limit) || 10, 1), 50);
    const safePage = Math.max(parseInt(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;
    
    let params = [];
    let whereClauses = [];
    const cleanQuery = query ? query.trim() : '';

    if (cleanQuery !== '') {
      const words = cleanQuery
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w.replace(/[%_\\]/g, '\\$&'));

      const wordConditions = words.map((word) => {
        params.push(`%${word}%`);
        const idx = params.length;
        return `(title ILIKE $${idx} OR author ILIKE $${idx} OR category ILIKE $${idx})`;
      });

      whereClauses.push(`(${wordConditions.join(' AND ')})`);
    }

    if (typeFilter && typeFilter !== 'all') {
      params.push(typeFilter);
      whereClauses.push(`type = $${params.length}`);
    }

    const cleanCategory = typeof categoryFilter === 'string' ? categoryFilter.trim() : '';
    if (cleanCategory && cleanCategory.toLowerCase() !== 'all') {
      const escapedCategory = cleanCategory.replace(/[%_\\]/g, '\\$&');
      params.push(`%${escapedCategory}%`);
      whereClauses.push(`category ILIKE $${params.length}`);
    }

    const cleanDepartment = typeof departmentFilter === 'string' ? departmentFilter.trim() : '';
    if (cleanDepartment && cleanDepartment.toLowerCase() !== 'all') {
      params.push(cleanDepartment);
      whereClauses.push(`department = $${params.length}`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countSql = `SELECT COUNT(*) as total FROM documents ${whereSql}`;
    const countRes = await db.query(countSql, params);
    const total = parseInt(countRes.rows[0].total);

    const orderBy = `ORDER BY year DESC NULLS LAST, created_at DESC`;

    params.push(safeLimit, offset);
    const dataSql = `
      SELECT id, title, link, description, category, department, type, author, year, created_at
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
  getDocumentsMissingMetadata,
  updateDocumentMetadata,
  documentExists,
  insertDocuments,
  searchDocumentsWithFTS,
  getAllDocuments,
  getDocumentById,
  getStatistics,
  promisifyDb
};