const STOPWORDS = new Set([
  'pengaruh', 'analisis', 'studi', 'implementasi', 'efektivitas', 'hubungan',
  'peran', 'tinjauan', 'perspektif', 'terhadap', 'pada', 'dalam', 'untuk',
  'dengan', 'dari', 'yang', 'dan', 'di', 'ke', 'sebagai', 'tahun',
  'kabupaten', 'kota', 'banjarmasin', 'uin', 'antasari', 'iain', 'skripsi',
  'tesis', 'the', 'of', 'in', 'and', 'for', 'to', 'tentang', 'mengenai',
  'terkait', 'bagi', 'antara', 'menurut', 'adalah', 'ini', 'itu',
  'oleh', 'atau', 'dapat', 'penelitian', 'metode', 'metodologi', 'kalimantan',
  'selatan', 'tengah', 'timur', 'barat', 'utara', 'banjar', 'banjarbaru',
  'martapura', 'barito', 'kuala', 'tapin', 'hulu', 'sungai', 'tanah', 'laut',
  'bumbu', 'kotabaru', 'tabalong', 'balangan', 'indonesia', 'provinsi',
  'kecamatan', 'kelurahan', 'desa', 'kasus', 'berbasis', 'melalui', 'upaya',
  'peranan', 'strategi', 'sistem', 'pengembangan', 'pengelolaan', 'penerapan'
]);

function extractKeywords(title) {
  if (typeof title !== 'string') return [];

  const words = title
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/);

  return Array.from(new Set(words.filter(
    (word) => word.length >= 3 && !STOPWORDS.has(word)
  )));
}

function normalizeStringArray(value) {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)));
}

function calculateSimilarity(center, candidate) {
  const centerKeywords = new Set(extractKeywords(center.title));
  const candidateKeywords = new Set(extractKeywords(candidate.title));
  const sharedKeywords = Array.from(centerKeywords)
    .filter((keyword) => candidateKeywords.has(keyword))
    .sort();
  const keywordUnionSize = new Set([...centerKeywords, ...candidateKeywords]).size;
  const keywordRatio = keywordUnionSize ? sharedKeywords.length / keywordUnionSize : 0;
  const sharedKeywordCount = sharedKeywords.length;
  const keywordCountStrength = sharedKeywordCount === 1
    ? 0.45
    : sharedKeywordCount === 2
      ? 0.65
      : sharedKeywordCount >= 3
        ? Math.min(0.95, 0.85 + (sharedKeywordCount - 3) * 0.05)
        : 0;
  // Blend overlap count with Jaccard so one generic match is weaker than several.
  const titleSimilarity = keywordCountStrength * 0.75 + keywordRatio * 0.25;
  const titleScore = titleSimilarity * 0.7;

  const centerSubjects = normalizeStringArray(center.subjects);
  const candidateSubjects = new Set(normalizeStringArray(candidate.subjects));
  const sharedSubjects = centerSubjects.filter((subject) => candidateSubjects.has(subject));
  const subjectUnionSize = new Set([...centerSubjects, ...candidateSubjects]).size;
  const subjectRatio = subjectUnionSize ? sharedSubjects.length / subjectUnionSize : 0;

  const centerDepartment = typeof center.department === 'string'
    ? center.department.trim().toLowerCase()
    : '';
  const candidateDepartment = typeof candidate.department === 'string'
    ? candidate.department.trim().toLowerCase()
    : '';
  const hasTopicOverlap = sharedKeywordCount > 0 || sharedSubjects.length > 0;
  const departmentScore = hasTopicOverlap && centerDepartment && centerDepartment === candidateDepartment
    ? 0.1
    : 0;

  const totalScore = titleScore + subjectRatio * 0.2 + departmentScore;
  const similarityScore = Math.max(1, Math.min(99, Math.round(totalScore * 100)));

  return {
    totalScore,
    similarityScore,
    sharedKeywords,
    sharedSubjects
  };
}

function toGraphNode(document, isCenter, similarity) {
  const fullTitle = typeof document.title === 'string'
    ? document.title.replace(/\s+/g, ' ').trim()
    : '';
  const label = fullTitle.length > 45
    ? `${fullTitle.slice(0, 45).trimEnd()}...`
    : fullTitle;

  return {
    id: String(document.id),
    label,
    fullTitle,
    author: document.author,
    year: document.year,
    department: document.department,
    category: document.category,
    type: document.type,
    subjects: normalizeStringArray(document.subjects),
    link: document.link,
    isCenter,
    similarity
  };
}

module.exports = {
  extractKeywords,
  normalizeStringArray,
  calculateSimilarity,
  toGraphNode
};
