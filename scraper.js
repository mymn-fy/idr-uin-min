const axios = require('axios');
const cheerio = require('cheerio');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Validasi hostname ketat agar tidak bisa ditembus URL jebakan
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

// Normalisasi link EPrints agar seragam (menghapus /id/eprint/)
function normalizeEprintsLink(rawUrl) {
  return rawUrl.replace('/id/eprint/', '/');
}

/**
 * Scrape halaman web dan ekstrak data judul, link, dan deskripsi
 */
async function scrapePage(url) {
  try {
    if (!url || typeof url !== 'string' || !isUinUrl(url)) {
      throw new Error(`URL tidak valid atau bukan domain idr.uin-antasari.ac.id: ${url}`);
    }

    // Timeout dinaikkan ke 30 detik untuk halaman daftar yang besar
    const response = await axios.get(url, {
      timeout: 30000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    const $ = cheerio.load(response.data);
    const results = [];

    // 1. Halaman detail (Meta Tags EPrints)
    const eprintsType = $('meta[name="eprints.type"]').attr('content') || $('meta[name="DC.type"]').attr('content');
    
    if (eprintsType) {
      const docTitle = $('meta[name="eprints.title"]').attr('content') || $('meta[name="DC.title"]').attr('content') || $('h1').text().trim();
      const docAbstract = $('meta[name="eprints.abstract"]').attr('content') || $('meta[name="DC.description"]').attr('content') || '';
      const docAuthor = $('meta[name="eprints.creators_name"]').attr('content') || $('meta[name="DC.creator"]').attr('content') || '';
      const docDate = $('meta[name="eprints.date"]').attr('content') || $('meta[name="DC.date"]').attr('content') || '';
      const docYear = docDate ? docDate.substring(0, 4) : '';
      const cleanLink = normalizeEprintsLink(url);
      
      results.push({
        title: docTitle,
        link: cleanLink,
        description: docAbstract.slice(0, 200),
        type: 'Lainnya',
        author: docAuthor,
        year: docYear
      });
    }

    // 2. Halaman daftar kategori (diselaraskan dengan parser enrich-from-list.js)
    const listItems = $('.ep_view_content p, .ep_view_page p');
    
    if (listItems.length > 0) {
      listItems.each((_, element) => {
        const $element = $(element);
        const $link = $element.find('a').first();
        
        let link = $link.attr('href');
        if (!link) return;

        if (!link.startsWith('http')) {
          try {
            link = new URL(link, url).href;
          } catch {
            return;
          }
        }
        link = normalizeEprintsLink(link);

        let title = ($link.find('em').text() || $link.text())
          .trim()
          .replace(/^[\u201c\u201d"]+|[\u201c\u201d"]+$/g, '');

        $element.find('span').after(' ');
        const fullText = $element.text().replace(/\s+/g, ' ').trim();

        if (title && link) {
          // Ambil semua nama penulis dari span.person_name jika tersedia
          const authors = [];
          $element.find('span.person_name').each((_, span) => {
            authors.push($(span).text().trim());
          });

          let author = authors.length > 0 ? authors.join('; ') : '';
          if (!author && fullText.includes('(')) {
            author = fullText.split('(')[0].trim();
          }

          const yearMatch = fullText.match(/\((\d{4})\)/);
          const year = yearMatch ? yearMatch[1] : '';

          results.push({
            title: title,
            link: link,
            description: fullText.slice(0, 200),
            type: 'Lainnya',
            author: author || 'Penulis Tidak Diketahui',
            year: year
          });
        }
      });
    }

    // Filter ketat hanya hostname kampus
    const filtered = results.filter((item) => {
      return isUinUrl(item.link) && item.title.length > 2;
    });

    console.log(`✓ Berhasil scrape ${url} - ${filtered.length} items ditemukan`);
    return filtered;

  } catch (error) {
    console.error(`✗ Error scraping ${url}:`, error.message);
    return { error: true, message: error.message, url: url };
  }
}

/**
 * Scrape multiple pages dengan delay antar request
 */
async function scrapeMultiple(urls, delayMs = 1000) {
  const allResults = [];

  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    console.log(`Scraping [${i + 1}/${urls.length}]: ${url}`);
    
    const result = await scrapePage(url);
    
    if (!result.error) {
      allResults.push(...result);
    }

    if (i < urls.length - 1) {
      await delay(delayMs);
    }
  }

  return allResults;
}

/**
 * Crawl website otomatis dengan mengikuti link internal
 */
async function crawlWebsite(startUrl, maxPages = 20, delayMs = 1000) {
  const visited = new Set();
  const queued = new Set([normalizeEprintsLink(startUrl)]);
  const queue = [normalizeEprintsLink(startUrl)];
  const allResults = [];
  const extractedLinks = new Set();
  
  const limit = Math.min(maxPages, 20);
  console.log(`🚀 Mulai crawling dari: ${startUrl} (Max: ${limit} halaman)`);

  while (queue.length > 0 && visited.size < limit) {
    const currentUrl = queue.shift();
    
    let normalizedUrl;
    try {
      const urlObj = new URL(currentUrl);
      urlObj.hash = ''; 
      normalizedUrl = normalizeEprintsLink(urlObj.href);
    } catch {
      continue;
    }

    if (visited.has(normalizedUrl) || !isUinUrl(normalizedUrl)) {
      continue;
    }

    visited.add(normalizedUrl);
    console.log(`🕷️  Crawling [${visited.size}/${limit}]: ${normalizedUrl}`);

    if (visited.size > 1) {
      await delay(delayMs);
    }

    const pageResults = await scrapePage(normalizedUrl);

    if (!pageResults.error) {
      for (const item of pageResults) {
        let itemUrl;
        try {
          const iUrlObj = new URL(item.link);
          iUrlObj.hash = '';
          itemUrl = normalizeEprintsLink(iUrlObj.href);
        } catch {
          continue;
        }
        
        if (isUinUrl(itemUrl) && !visited.has(itemUrl) && !queued.has(itemUrl)) {
          queued.add(itemUrl);
          queue.push(itemUrl);
        }
        
        if (!extractedLinks.has(itemUrl)) {
          extractedLinks.add(itemUrl);
          allResults.push({ ...item, link: itemUrl });
        }
      }
    }
  }

  console.log(`✅ Crawl selesai! Mengunjungi ${visited.size} halaman dan menemukan ${allResults.length} data unik.`);
  return allResults;
}

module.exports = {
  scrapePage,
  scrapeMultiple,
  delay,
  crawlWebsite,
  normalizeEprintsLink
};