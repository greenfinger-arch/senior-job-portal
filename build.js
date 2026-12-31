const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { marked } = require('marked');

const SITE_URL = 'https://rework5060.com';
const SITE_NAME = '시니어내일포럼';
const ROOT_DIR = __dirname;
const POSTS_DIR = path.join(ROOT_DIR, 'posts');
const POST_OUT_DIR = path.join(ROOT_DIR, 'post');
const HOME_CARD_LIMIT = 12;

const CATEGORY_MAP = {
  '시니어 재취업': 'jobs',
  '중장년 부업/N잡': 'side-hustle',
  '교육/자격증': 'education',
  '정부 지원금': 'welfare',
  '시니어 창업': 'senior-startup'
};

const CATEGORY_PAGES = [
  'jobs.html',
  'side-hustle.html',
  'education.html',
  'welfare.html',
  'senior-startup.html'
];

const POLICY_PAGES = [
  'about.html',
  'contact.html',
  'privacy.html',
  'terms.html'
];

marked.setOptions({ gfm: true, breaks: true });

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: raw.trim() };
  }
  const parsed = yaml.load(match[1]);
  const meta = parsed && typeof parsed === 'object' ? parsed : {};
  const body = (match[2] || '').trim();
  return { meta, body };
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function getSafeSlug(slug = '') {
  const clean = String(slug)
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.html$/i, '');
  const base = path.basename(clean);
  if (!base || base === '.' || base === '..') return '';
  return base;
}

// post/<slug>.html 형태의 단일 HTML 파일 경로 생성
function buildArticleUrl(slug) {
  const safeSlug = getSafeSlug(slug);
  if (!safeSlug) return '/';
  return `/post/${encodeURIComponent(safeSlug)}.html`;
}

function extractSeriesName(title = '') {
  const clean = String(title || '').trim();
  if (!clean) return '';

  const match = clean.match(
    /^\[(?:기획\s*연재|연재|시리즈)[^\]]*\]\s*(.+?)(?:\s+시즌\s*\d+|\s*\d+\s*(?:부|편|강|회|장)|\s*[.:]\s*[①-⑳]|\s*[-–—]\s*\d+\s*(?:부|편|회)|$)/
  );
  return match && match[1] ? match[1].trim() : '';
}

function parsePublishDate(rawValue) {
  if (!rawValue) return new Date(0);
  if (rawValue instanceof Date) {
    return Number.isNaN(rawValue.getTime()) ? new Date(0) : rawValue;
  }

  const str = String(rawValue).trim();
  const dateOnlyMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    return new Date(year, month, day, 0, 0, 0, 0);
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? new Date(0) : parsed;
}

function formatDateStr(rawValue, parsedDate) {
  if (!rawValue) return '';
  if (rawValue instanceof Date && !Number.isNaN(rawValue.getTime())) {
    return rawValue.toISOString().slice(0, 10);
  }
  const str = String(rawValue).trim();
  const dateOnlyMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (dateOnlyMatch) return dateOnlyMatch[1];
  return parsedDate.getTime() > 0 ? parsedDate.toISOString().slice(0, 10) : '';
}

function cleanMarkdownFormatting(html) {
  if (!html) return '';
  return html
    .replace(/\*\s*["'“‘]\s*\*\*(.*?)\*\*\s*["'”’]\s*\*/g, '<em>"$1"</em>')
    .replace(/(["'“‘])\s*\*\*(.*?)\*\*\s*(["'”’])/g, '$1<strong>$2</strong>$3')
    .replace(/\*\*\s*(["'“‘].*?["'”’])\s*\*\*/g, '<strong>$1</strong>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
}

function normalizeTablesForMobile(html = '') {
  if (!html) return '';

  // 1) blockquote 안에 table이 포함된 경우 콜아웃 박스로 분리
  let out = String(html).replace(
    /<blockquote>\s*(?:<(?:h[1-6]|p)[^>]*>[\s\S]*?<\/(?:h[1-6]|p)>\s*)?(<table[\s\S]*?<\/table>)\s*<\/blockquote>/gi,
    (fullMatch, tableHtml) => {
      const headingMatch = fullMatch.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i);
      const headingHtml = headingMatch ? `<h4>${headingMatch[1]}</h4>` : '';
      return `<div class="callout-table-box">${headingHtml}<div class="table-wrap" role="region" tabindex="0">${tableHtml}</div></div>`;
    }
  );

  // 2) 일반 table도 .table-wrap으로 감싸기 (이미 감싼 경우 제외)
  out = out.replace(
    /(<div class="table-wrap"[^>]*>\s*)?<table([\s\S]*?)<\/table>(\s*<\/div>)?/gi,
    (match, openWrap, tableInner, closeWrap) => {
      if (openWrap && closeWrap) return match;
      return `<div class="table-wrap" role="region" tabindex="0"><table${tableInner}</table></div>`;
    }
  );

  return out;
}

function calculateReadingTime(text) {
  const cleanText = String(text || '').replace(/<[^>]*>?/gm, '');
  const minutes = Math.ceil(cleanText.length / 200);
  return minutes < 1 ? 1 : minutes;
}

function normalizeThumbnail(thumb) {
  if (!thumb) return `${SITE_URL}/images/logo.png`;
  if (thumb.startsWith('http://') || thumb.startsWith('https://')) return thumb;
  return `${SITE_URL}${thumb.startsWith('/') ? '' : '/'}${thumb}`;
}

function renderPillarHtml(pillarArticle) {
  if (!pillarArticle) return '';
  const thumb = escapeHtml(normalizeThumbnail(pillarArticle.thumbnail));
  const title = escapeHtml(pillarArticle.title);
  const summary = escapeHtml(pillarArticle.summary);
  const dateStr = escapeHtml(pillarArticle.dateStr);
  const readingTime = pillarArticle.readingTime || calculateReadingTime(pillarArticle.body || pillarArticle.summary || '');
  const url = buildArticleUrl(pillarArticle.slug);

  return `
    <article class="info-card pillar-card" style="margin-bottom: 32px; border: 1px solid var(--border-color); background: #ffffff;">
      <div class="card-image">
        <span class="badge" style="background-color: var(--primary);">EXPERT INSIGHT</span>
        <img src="${thumb}" alt="${title}" loading="eager" fetchpriority="high">
      </div>
      <div class="card-body">
        <h2 class="card-title" style="font-size: 1.4rem; font-weight: 800;">
          <a href="${url}">${title}</a>
        </h2>
        <p class="card-text">${summary}</p>
        <div class="card-meta">
          <span>${dateStr} · 약 ${readingTime}분</span>
          <a href="${url}" class="read-more" style="font-weight: 700;">전체 가이드 읽기 &rarr;</a>
        </div>
      </div>
    </article>
  `.trim();
}

function renderCardsHtml(articles, options = {}) {
  const { eagerFirst = false } = options;
  if (!articles.length) {
    return '<p style="grid-column: 1 / -1; color: var(--text-muted); padding: 40px 0; text-align: center;">등록된 기사가 곧 업데이트될 예정입니다.</p>';
  }

  return articles.map((article, idx) => {
    const thumb = escapeHtml(normalizeThumbnail(article.thumbnail));
    const cleanTitle = escapeHtml(
      article.title.replace(/^\[(?:기획\s*연재|연재|시리즈)[^\]]*\]\s*/, '')
    );
    const seriesTag = article.series
      ? `<span class="card-series-tag">${escapeHtml(article.series)}</span>`
      : '';
    const category = escapeHtml(article.category);
    const summary = escapeHtml(article.summary);
    const dateStr = escapeHtml(article.dateStr);
    const readingTime = article.readingTime || calculateReadingTime(article.body || article.summary || '');
    const url = buildArticleUrl(article.slug);
    const loadingAttr = eagerFirst && idx === 0 ? 'eager' : 'lazy';
    const fetchPriorityAttr = eagerFirst && idx === 0 ? ' fetchpriority="high"' : '';

    return `
      <article class="info-card">
        <div class="card-image">
          <span class="badge badge-blue">${category}</span>
          <img src="${thumb}" alt="${cleanTitle}" loading="${loadingAttr}"${fetchPriorityAttr}>
        </div>
        <div class="card-body">
          ${seriesTag}
          <h3 class="card-title">
            <a href="${url}">${cleanTitle}</a>
          </h3>
          <p class="card-text">${summary}</p>
          <div class="card-meta">
            <span>${dateStr} · 약 ${readingTime}분</span>
            <a href="${url}" class="read-more">자세히 보기 &rarr;</a>
          </div>
        </div>
      </article>
    `.trim();
  }).join('\n');
}

function selectRelatedArticles(currentArticle, allArticles, limit = 3) {
  const others = allArticles.filter(a => a.slug !== currentArticle.slug);
  const scored = others
    .map(item => {
      let score = 0;
      if (currentArticle.series && item.series === currentArticle.series) score += 10;
      if (item.category === currentArticle.category) score += 5;
      return { item, score };
    })
    .sort((a, b) => (b.score - a.score) || (b.item.rawDate - a.item.rawDate));

  return scored.slice(0, limit).map(s => s.item);
}

function renderRelatedSectionHtml(relatedArticles) {
  if (!relatedArticles.length) return '';
  return `
    <section class="related-articles" aria-label="관련 가이드">
      <h2>함께 읽으면 좋은 가이드</h2>
      <div class="card-grid">
        ${renderCardsHtml(relatedArticles)}
      </div>
    </section>
  `.trim();
}

function injectIntoSlot(htmlContent, id, innerHtml) {
  const openTagRegex = new RegExp(`<([a-zA-Z0-9]+)\\b[^>]*\\bid=["']${id}["'][^>]*>`, 'i');
  const openMatch = openTagRegex.exec(htmlContent);
  if (!openMatch) return htmlContent;

  const tagName = openMatch[1];
  const contentStart = openMatch.index + openMatch[0].length;
  const tagScanner = new RegExp(`<(\\/)?${tagName}\\b[^>]*>`, 'gi');
  tagScanner.lastIndex = contentStart;

  let depth = 1;
  let match;
  while ((match = tagScanner.exec(htmlContent)) !== null) {
    if (match[1]) {
      depth -= 1;
      if (depth === 0) {
        return (
          htmlContent.slice(0, contentStart) +
          `\n${innerHtml}\n` +
          htmlContent.slice(match.index)
        );
      }
    } else if (!match[0].endsWith('/>')) {
      depth += 1;
    }
  }
  return htmlContent;
}

function stripInlineJsonLd(html = '') {
  return String(html).replace(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi,
    ''
  );
}

function buildArticlePage(templateHtml, article, allArticles = []) {
  const canonicalUrl = `${SITE_URL}${buildArticleUrl(article.slug)}`;
  const fullTitle = `${article.title} - ${SITE_NAME}`;
  const description = article.summary || article.title;
  const ogImage = normalizeThumbnail(article.thumbnail);
  const categoryName = article.category || '기타';
  const categoryUrl = article.categoryKey
    ? `${SITE_URL}/${article.categoryKey}.html`
    : `${SITE_URL}/`;

  let htmlBody = marked.parse(article.body);
  htmlBody = stripInlineJsonLd(htmlBody);
  htmlBody = cleanMarkdownFormatting(htmlBody);
  htmlBody = normalizeTablesForMobile(htmlBody);
  htmlBody = htmlBody.replace(/<img(?![^>]*loading=)/g, '<img loading="lazy"');

  const readingTime = article.readingTime || calculateReadingTime(article.body);
  const relatedArticles = selectRelatedArticles(article, allArticles, 3);
  const relatedHtml = renderRelatedSectionHtml(relatedArticles);

  const articleMainHtml = `
    <div data-slug="${escapeHtml(article.slug)}">
      <article class="article-header">
        <span class="article-category">${escapeHtml(categoryName)}</span>
        <h1 class="article-title">${escapeHtml(article.title)}</h1>
        <div class="article-meta-info">
          <span>발행일: ${escapeHtml(article.dateStr)}</span>
          <span>•</span>
          <span>${SITE_NAME} 편집국</span>
          <span>•</span>
          <span>소요 시간 약 ${readingTime}분</span>
        </div>
      </article>
      ${article.thumbnail ? `<img src="${escapeHtml(normalizeThumbnail(article.thumbnail))}" class="article-thumb" alt="${escapeHtml(article.title)}">` : ''}
      <div class="article-body">
        ${htmlBody}
      </div>
      ${relatedHtml}
    </div>
  `.trim();

  const jsonLd = safeJsonLd({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'NewsArticle',
        headline: article.title,
        description,
        image: article.thumbnail ? [ogImage] : [],
        datePublished: article.dateStr,
        dateModified: article.dateStr,
        author: {
          '@type': 'Organization',
          name: SITE_NAME,
          url: SITE_URL
        },
        publisher: {
          '@type': 'Organization',
          name: SITE_NAME,
          url: SITE_URL
        }
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '홈', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: categoryName, item: categoryUrl },
          { '@type': 'ListItem', position: 3, name: article.title, item: canonicalUrl }
        ]
      }
    ]
  });

  const seoHeadTags = `
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${canonicalUrl}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="${SITE_NAME}">
  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">
  <meta property="og:url" content="${canonicalUrl}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(article.title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(ogImage)}">
  <script type="application/ld+json">${jsonLd}</script>
  `.trim();

  let out = templateHtml.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapeHtml(fullTitle)}</title>`);
  out = out.replace(/<\/head>/i, () => `${seoHeadTags}\n</head>`);
  out = injectIntoSlot(out, 'articleContent', articleMainHtml);
  return out;
}

function buildSitemap(publishedArticles) {
  const staticUrls = [
    { loc: `${SITE_URL}/`, priority: '1.0' },
    ...CATEGORY_PAGES.map(page => ({ loc: `${SITE_URL}/${page}`, priority: '0.8' })),
    ...POLICY_PAGES.map(page => ({ loc: `${SITE_URL}/${page}`, priority: '0.5' }))
  ];

  const postUrls = publishedArticles.map(a => ({
    loc: `${SITE_URL}${buildArticleUrl(a.slug)}`,
    lastmod: a.dateStr || new Date().toISOString().slice(0, 10),
    priority: '0.7'
  }));

  const xmlEntries = [
    ...staticUrls.map(u => `  <url>\n    <loc>${u.loc}</loc>\n    <priority>${u.priority}</priority>\n  </url>`),
    ...postUrls.map(u => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`)
  ].join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlEntries}\n</urlset>\n`;
}

function run() {
  if (!fs.existsSync(POSTS_DIR)) {
    console.error('posts 폴더를 찾을 수 없습니다:', POSTS_DIR);
    process.exit(1);
  }

  const now = new Date();
  const files = fs.readdirSync(POSTS_DIR).filter(f => f.endsWith('.md'));

  const published = files
    .map(file => {
      const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
      const { meta, body } = parseFrontmatter(raw);
      if (meta.draft === true || String(meta.draft).toLowerCase() === 'true') {
        return null;
      }

      const rawDate = parsePublishDate(meta.date);
      const rawSlug = String(
        meta.slug || file.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/i, '')
      ).trim();
      const slug = getSafeSlug(rawSlug);
      if (!slug) return null;

      const title = String(meta.title || slug).trim();
      const category = String(meta.category || '기타').trim();
      const categoryKey = String(CATEGORY_MAP[category] || meta.categoryKey || '').trim();
      const series = String(meta.series || extractSeriesName(title) || '').trim();
      const readingTime = calculateReadingTime(body);

      return {
        file,
        slug,
        title,
        series,
        category,
        categoryKey,
        summary: String(meta.excerpt || meta.summary || meta.description || '').trim(),
        thumbnail: String(meta.thumbnail || '').trim(),
        isPillar: meta.is_pillar === true,
        featured: meta.featured === true || meta.recommended === true,
        readingTime,
        rawDate,
        dateStr: formatDateStr(meta.date, rawDate),
        body
      };
    })
    .filter(item => item && item.rawDate <= now)
    .sort((a, b) => b.rawDate - a.rawDate);

  const listPages = ['index.html', ...CATEGORY_PAGES];
  for (const pageName of listPages) {
    const pagePath = path.join(ROOT_DIR, pageName);
    if (!fs.existsSync(pagePath)) continue;

    let html = fs.readFileSync(pagePath, 'utf8');
    const gridMatch = html.match(/id=["']articleGrid["'][^>]*data-category=["']([^"']+)["']/);
    const catFilter = gridMatch ? gridMatch[1] : 'all';

    const filtered = (!catFilter || catFilter === 'all')
      ? published
      : published.filter(item => item.categoryKey === catFilter || CATEGORY_MAP[item.category] === catFilter);

    const pillar = filtered.find(item => item.isPillar === true) || null;
    const regular = filtered.filter(item => item !== pillar);

    if (pageName === 'index.html') {
      html = injectIntoSlot(html, 'pillarArea', '');
      html = injectIntoSlot(
        html,
        'articleGrid',
        renderCardsHtml(filtered.slice(0, HOME_CARD_LIMIT), { eagerFirst: true })
      );
    } else {
      html = injectIntoSlot(html, 'pillarArea', renderPillarHtml(pillar));
      html = injectIntoSlot(html, 'articleGrid', renderCardsHtml(regular, { eagerFirst: true }));
    }
    fs.writeFileSync(pagePath, html, 'utf8');
  }

  // 기사별 폴더 생성 대신 post/<slug>.html 단일 파일로 저장
  const templatePath = path.join(ROOT_DIR, 'article.html');
  if (fs.existsSync(templatePath)) {
    const templateHtml = fs.readFileSync(templatePath, 'utf8');
    fs.mkdirSync(POST_OUT_DIR, { recursive: true });

    for (const article of published) {
      const outFilePath = path.join(POST_OUT_DIR, `${article.slug}.html`);
      fs.writeFileSync(outFilePath, buildArticlePage(templateHtml, article, published), 'utf8');
    }
  }

  const lightIndex = published.map(({ body, file, rawDate, ...rest }) => rest);
  fs.writeFileSync(
    path.join(ROOT_DIR, 'posts-data.json'),
    JSON.stringify(lightIndex, null, 2),
    'utf8'
  );

  fs.writeFileSync(path.join(ROOT_DIR, 'sitemap.xml'), buildSitemap(published), 'utf8');
  console.log(`빌드 완료: 발행 글 ${published.length}개 처리, 홈 정적 카드 ${HOME_CARD_LIMIT}개 반영, post/*.html 저장 및 sitemap.xml 갱신됨.`);
}

run();
