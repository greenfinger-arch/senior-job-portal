const GITHUB_REPO = "greenfinger-arch/senior-job-portal";
const GITHUB_BRANCH = "main";
const ITEMS_PER_PAGE = 9; // 페이지당 노출 기사 수

const CATEGORY_MAP = {
  "시니어 재취업": "jobs",
  "중장년 부업/N잡": "side-hustle",
  "교육/자격증": "education",
  "정부 지원금": "welfare",
  "시니어 창업": "senior-startup"
};

const REVERSE_CATEGORY_MAP = {
  "jobs": "시니어 재취업",
  "side-hustle": "중장년 부업/N잡",
  "education": "교육/자격증",
  "welfare": "정부 지원금",
  "senior-startup": "시니어 창업"
};

function buildArticleUrl(slug) {
  const clean = String(slug || "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/\.html$/i, "");
  const parts = clean.split("/");
  const safeSlug = parts[parts.length - 1];
  if (!safeSlug || safeSlug === "." || safeSlug === "..") return "/";
  return `/post/${encodeURIComponent(safeSlug)}.html`;
}

function parsePublishDate(rawValue) {
  if (!rawValue) return new Date(0);
  if (rawValue instanceof Date) return rawValue;
  const str = String(rawValue).trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0, 0);
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? new Date(0) : parsed;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

document.addEventListener("DOMContentLoaded", async () => {
  const menuToggle = document.getElementById('menuToggle');
  const mainNav = document.getElementById('mainNav');
  if (menuToggle && mainNav) {
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.addEventListener('click', () => {
      const isOpen = mainNav.classList.toggle('open');
      menuToggle.setAttribute('aria-expanded', String(isOpen));
    });
  }

  const grid = document.getElementById('articleGrid');
  const pillarArea = document.getElementById('pillarArea');
  const paginationEl = document.getElementById('paginationControls');
  if (!grid) return;

  let allItems = [];
  let currentPage = 1;
  let renderMode = 'dom'; // 'dom' | 'data'

  function getHeaderOffset() {
    const header = document.querySelector('.site-header');
    return header ? header.offsetHeight + 16 : 80;
  }

  function scrollToGridTop() {
    const target = document.getElementById('articleSection') || grid;
    const y = target.getBoundingClientRect().top + window.pageYOffset - getHeaderOffset();
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }

  function renderArticleCard(article, isFirstOnPage = false) {
    const url = buildArticleUrl(article.slug);
    const cleanTitle = String(article.title || '').replace(/^\[(?:기획\s*연재|연재|시리즈)[^\]]*\]\s*/, '');
    const seriesHtml = article.series
      ? `<span class="card-series-tag">${escapeHtml(article.series)}</span>`
      : '';
    const dateLabel = article.dateStr || article.date || '';
    const readingLabel = Number(article.readingTime) > 0 ? ` · 약 ${Number(article.readingTime)}분` : '';
    const imgAttrs = isFirstOnPage ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';

    return `
      <article class="info-card">
        <div class="card-image">
          <span class="badge badge-blue">${escapeHtml(article.category || '기타')}</span>
          <img src="${escapeHtml(article.thumbnail || '/images/logo.png')}" alt="${escapeHtml(cleanTitle)}" ${imgAttrs}>
        </div>
        <div class="card-body">
          ${seriesHtml}
          <h3 class="card-title">
            <a href="${escapeHtml(url)}">${escapeHtml(cleanTitle)}</a>
          </h3>
          <p class="card-text">${escapeHtml(article.summary || '')}</p>
          <div class="card-meta">
            <span>${escapeHtml(dateLabel)}${readingLabel}</span>
            <a href="${escapeHtml(url)}" class="read-more">자세히 보기 &rarr;</a>
          </div>
        </div>
      </article>
    `;
  }

  function getPageNumbers(current, total) {
    const pages = [];
    if (total <= 7) {
      for (let i = 1; i <= total; i++) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (current > 3) pages.push('...');
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (current < total - 2) pages.push('...');
    pages.push(total);
    return pages;
  }

  function renderPagination(totalItems) {
    if (!paginationEl) return;
    const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);

    if (totalPages <= 1) {
      paginationEl.innerHTML = '';
      paginationEl.style.display = 'none';
      return;
    }

    paginationEl.style.display = 'flex';
    const pageList = getPageNumbers(currentPage, totalPages);

    let html = `
      <button type="button" class="page-btn" data-page="${currentPage - 1}" ${currentPage === 1 ? 'disabled aria-disabled="true"' : ''} aria-label="이전 페이지">&laquo; 이전</button>
    `;

    pageList.forEach(item => {
      if (item === '...') {
        html += `<span class="page-ellipsis" aria-hidden="true">...</span>`;
      } else {
        const isActive = item === currentPage;
        html += `<button type="button" class="page-btn${isActive ? ' active' : ''}" data-page="${item}" ${isActive ? 'aria-current="page"' : ''}>${item}</button>`;
      }
    });

    html += `
      <button type="button" class="page-btn" data-page="${currentPage + 1}" ${currentPage === totalPages ? 'disabled aria-disabled="true"' : ''} aria-label="다음 페이지">다음 &raquo;</button>
    `;

    paginationEl.innerHTML = html;

    paginationEl.querySelectorAll('.page-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextPage = Number(btn.dataset.page);
        if (!nextPage || nextPage === currentPage || nextPage < 1 || nextPage > totalPages) return;
        currentPage = nextPage;
        applyPage(true);
      });
    });
  }

  function applyPage(shouldScroll = false) {
    const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
    const endIdx = startIdx + ITEMS_PER_PAGE;

    if (renderMode === 'dom') {
      allItems.forEach((card, idx) => {
        card.style.display = (idx >= startIdx && idx < endIdx) ? '' : 'none';
      });
    } else {
      const pageItems = allItems.slice(startIdx, endIdx);
      grid.innerHTML = pageItems.map((item, idx) => renderArticleCard(item, idx === 0)).join('');
    }

    renderPagination(allItems.length);
    if (shouldScroll) scrollToGridTop();
  }

  // 1. 정적 HTML 카드가 있으면 즉시 9개 단위로 제어
  const staticCards = Array.from(grid.querySelectorAll('article.info-card'));
  if (staticCards.length > 0) {
    renderMode = 'dom';
    allItems = staticCards;
    currentPage = 1;
    applyPage(false);
    return;
  }

  // 2. 정적 카드가 없는 경우 posts-data.json 우선 로딩
  const currentCategoryKey = (grid.dataset.category || '').trim();
  const targetKoreanCategory = REVERSE_CATEGORY_MAP[currentCategoryKey] || null;
  const now = new Date();

  try {
    const jsonRes = await fetch('/posts-data.json', { cache: 'no-store' });
    if (jsonRes.ok) {
      const posts = await jsonRes.json();
      if (Array.isArray(posts) && posts.length > 0) {
        const published = posts
          .map(item => ({ ...item, rawDate: parsePublishDate(item.dateStr || item.date) }))
          .filter(item => item.rawDate <= now)
          .sort((a, b) => b.rawDate - a.rawDate);

        const filtered = (currentCategoryKey && currentCategoryKey !== 'all')
          ? published.filter(item => {
              const cat = String(item.category || '').trim();
              const key = String(item.categoryKey || CATEGORY_MAP[cat] || '').trim();
              return key === currentCategoryKey || cat === targetKoreanCategory || cat === currentCategoryKey;
            })
          : published;

        if (filtered.length > 0) {
          const pillarArticle = currentCategoryKey === 'all'
            ? null
            : filtered.find(item => item.isPillar === true);
          const regularArticles = pillarArticle
            ? filtered.filter(item => item !== pillarArticle)
            : filtered;

          if (pillarArticle && pillarArea) {
            const pillarUrl = buildArticleUrl(pillarArticle.slug);
            pillarArea.innerHTML = `
              <article class="info-card pillar-card" style="margin-bottom: 32px; border: 1px solid var(--border-color); background: #ffffff;">
                <div class="card-image">
                  <span class="badge" style="background-color: var(--primary);">EXPERT INSIGHT</span>
                  <img src="${escapeHtml(pillarArticle.thumbnail || '/images/logo.png')}" alt="${escapeHtml(pillarArticle.title)}" loading="eager" fetchpriority="high">
                </div>
                <div class="card-body">
                  <h2 class="card-title" style="font-size: 1.4rem; font-weight: 800;">
                    <a href="${escapeHtml(pillarUrl)}">${escapeHtml(pillarArticle.title)}</a>
                  </h2>
                  <p class="card-text">${escapeHtml(pillarArticle.summary || '')}</p>
                  <div class="card-meta">
                    <span>${escapeHtml(pillarArticle.dateStr || '')}</span>
                    <a href="${escapeHtml(pillarUrl)}" class="read-more" style="font-weight: 700;">전체 가이드 읽기 &rarr;</a>
                  </div>
                </div>
              </article>
            `;
          } else if (pillarArea) {
            pillarArea.innerHTML = '';
          }

          renderMode = 'data';
          allItems = regularArticles;
          currentPage = 1;
          applyPage(false);
          return;
        }
      }
    }
  } catch (e) {
    console.warn('posts-data.json 폴백 실패, GitHub API로 전환:', e);
  }

  // 3. 최후 폴백: GitHub API
  if (typeof window.jsyaml === 'undefined') {
    grid.innerHTML = '<p style="grid-column: 1 / -1; color: var(--text-muted); padding: 40px 0; text-align: center;">등록된 기사가 곧 업데이트될 예정입니다.</p>';
    return;
  }

  try {
    const listUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/posts?ref=${GITHUB_BRANCH}`;
    const res = await fetch(listUrl);
    if (!res.ok) throw new Error(`포스트 목록을 불러올 수 없습니다. (HTTP ${res.status})`);
    const files = await res.json();
    const mdFiles = Array.isArray(files) ? files.filter(file => file.name && file.name.endsWith('.md')) : [];

    if (mdFiles.length === 0) {
      grid.innerHTML = '<p style="grid-column: 1 / -1; color: var(--text-muted); padding: 40px 0; text-align: center;">등록된 기사가 없습니다.</p>';
      if (pillarArea) pillarArea.innerHTML = '';
      if (paginationEl) paginationEl.style.display = 'none';
      return;
    }

    const articlePromises = mdFiles.map(async (file) => {
      const rawRes = await fetch(file.download_url);
      if (!rawRes.ok) return null;
      const text = await rawRes.text();
      const parts = text.split(/^---\s*$/m);
      const metadata = parts.length >= 3 ? (window.jsyaml.load(parts[1]) || {}) : {};
      const slug = String(metadata.slug || file.name.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/, '')).trim();
      const categoryName = String(metadata.category || '기타').trim();
      const catKey = String(CATEGORY_MAP[categoryName] || metadata.categoryKey || '').trim();
      const parsedDate = parsePublishDate(metadata.date);

      return {
        slug,
        title: metadata.title || slug,
        category: categoryName,
        categoryKey: catKey,
        dateStr: metadata.date ? String(metadata.date).substring(0, 10) : '',
        rawDate: parsedDate,
        summary: metadata.excerpt || metadata.summary || metadata.description || '',
        thumbnail: metadata.thumbnail || 'https://rework5060.com/images/logo.png',
        isPillar: metadata.is_pillar === true
      };
    });

    const publishedArticles = (await Promise.all(articlePromises))
      .filter(item => item && item.rawDate <= now)
      .sort((a, b) => b.rawDate - a.rawDate);

    const filteredArticles = (currentCategoryKey && currentCategoryKey !== 'all')
      ? publishedArticles.filter(item => {
          const itemCat = String(item.category).trim();
          const itemKey = String(item.categoryKey).trim();
          return itemKey === currentCategoryKey || itemCat === targetKoreanCategory || itemCat === currentCategoryKey;
        })
      : publishedArticles;

    if (filteredArticles.length === 0) {
      grid.innerHTML = '<p style="grid-column: 1 / -1; color: var(--text-muted); padding: 40px 0; text-align: center;">등록된 기사가 곧 업데이트될 예정입니다.</p>';
      if (pillarArea) pillarArea.innerHTML = '';
      if (paginationEl) paginationEl.style.display = 'none';
      return;
    }

    renderMode = 'data';
    allItems = filteredArticles;
    currentPage = 1;
    applyPage(false);
  } catch (err) {
    console.error("CMS 데이터 로딩 실패:", err);
    grid.innerHTML = '<p style="grid-column: 1 / -1; color: var(--text-muted); padding: 40px 0; text-align: center;">기사를 불러오는 중 오류가 발생했습니다.</p>';
  }
});
