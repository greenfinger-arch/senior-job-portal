const GITHUB_REPO = "greenfinger-arch/senior-job-portal";
const GITHUB_BRANCH = "main";
const ITEMS_PER_PAGE = 9; // 페이지당 노출 기사 수

// 한글 카테고리명과 HTML data-category 키값 매핑
const CATEGORY_MAP = {
  "시니어 재취업": "jobs",
  "중장년 부업/N잡": "side-hustle",
  "교육/자격증": "education",
  "정부 지원금": "welfare",
  "시니어 창업": "senior-startup"
};

// 키값으로 한글 카테고리명을 찾는 역매핑
const REVERSE_CATEGORY_MAP = {
  "jobs": "시니어 재취업",
  "side-hustle": "중장년 부업/N잡",
  "education": "교육/자격증",
  "welfare": "정부 지원금",
  "senior-startup": "시니어 창업"
};

// build.js와 동일한 기사 URL 생성 규칙 (/post/<slug>.html)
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

// build.js와 동일한 발행일 파싱 기준 (YYYY-MM-DD → 로컬 00:00:00)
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
  // 1. 모바일 메뉴 토글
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

  // 페이지네이션 공통 상태 및 컨트롤 함수
  let allItems = [];
  let currentPage = 1;
  let renderMode = 'dom'; // 'dom' (정적 카드 토글) | 'data' (JS 배열 렌더링)

  function getHeaderOffset() {
    const header = document.querySelector('.site-header');
    return header ? header.offsetHeight + 16 : 80;
  }

  function scrollToGridTop() {
    const target = document.getElementById('articleSection') || grid;
    const y = target.getBoundingClientRect().top + window.pageYOffset - getHeaderOffset();
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }

  function renderArticleCard(article) {
    const url = buildArticleUrl(article.slug);
    return `
      <article class="info-card">
        <div class="card-image">
          <span class="badge badge-blue">${escapeHtml(article.category)}</span>
          <img src="${escapeHtml(article.thumbnail)}" alt="${escapeHtml(article.title)}" loading="lazy">
        </div>
        <div class="card-body">
          <h3 class="card-title">
            <a href="${escapeHtml(url)}">${escapeHtml(article.title)}</a>
          </h3>
          <p class="card-text">${escapeHtml(article.summary)}</p>
          <div class="card-meta">
            <span>${escapeHtml(article.date)}</span>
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
      grid.innerHTML = pageItems.map(renderArticleCard).join('');
    }

    renderPagination(allItems.length);
    if (shouldScroll) scrollToGridTop();
  }

  // 2. build.js로 생성된 정적 HTML 카드가 이미 존재하면 즉시 9개씩 표시
  const staticCards = Array.from(grid.querySelectorAll('article.info-card'));
  if (staticCards.length > 0) {
    renderMode = 'dom';
    allItems = staticCards;
    currentPage = 1;
    applyPage(false);
    // 정적 SSG 카드가 이미 렌더링된 상태이므로 불필요한 GitHub API 재호출을 건너뜀
    return;
  }

  // 3. 정적 카드가 없는 경우에만 GitHub API 기반 동적 로딩 (폴백)
  const currentCategoryKey = (grid.dataset.category || '').trim();
  const targetKoreanCategory = REVERSE_CATEGORY_MAP[currentCategoryKey] || null;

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

    const now = new Date();

    const articlePromises = mdFiles.map(async (file) => {
      const rawRes = await fetch(file.download_url);
      if (!rawRes.ok) return null;
      const text = await rawRes.text();
      const parts = text.split(/^---\s*$/m);

      let metadata = {};
      if (parts.length >= 3) {
        metadata = window.jsyaml.load(parts[1]) || {};
      }

      let slug = metadata.slug;
      if (!slug) {
        slug = file.name.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/, '');
      }

      const categoryName = String(metadata.category || '기타').trim();
      const catKey = String(CATEGORY_MAP[categoryName] || metadata.categoryKey || '').trim();
      const parsedDate = parsePublishDate(metadata.date);

      return {
        slug: String(slug).trim(),
        title: metadata.title || slug,
        category: categoryName,
        categoryKey: catKey,
        date: metadata.date ? String(metadata.date).substring(0, 10) : '',
        rawDate: parsedDate,
        summary: metadata.excerpt || metadata.summary || metadata.description || '',
        thumbnail: metadata.thumbnail || 'https://rework5060.com/images/logo.png',
        isPillar: metadata.is_pillar === true
      };
    });

    const articles = (await Promise.all(articlePromises)).filter(Boolean);
    const publishedArticles = articles.filter(item => item.rawDate <= now);
    publishedArticles.sort((a, b) => b.rawDate - a.rawDate);

    const filteredArticles = (currentCategoryKey && currentCategoryKey !== 'all')
      ? publishedArticles.filter(item => {
          const itemCat = String(item.category).trim();
          const itemKey = String(item.categoryKey).trim();
          return (
            itemKey === currentCategoryKey ||
            itemCat === targetKoreanCategory ||
            itemCat === currentCategoryKey
          );
        })
      : publishedArticles;

    if (filteredArticles.length === 0) {
      grid.innerHTML = '<p style="grid-column: 1 / -1; color: var(--text-muted); padding: 40px 0; text-align: center;">등록된 기사가 곧 업데이트될 예정입니다.</p>';
      if (pillarArea) pillarArea.innerHTML = '';
      if (paginationEl) paginationEl.style.display = 'none';
      return;
    }

    const pillarArticle = filteredArticles.find(item => item.isPillar === true);
    const regularArticles = filteredArticles.filter(item => item !== pillarArticle);

    if (pillarArticle && pillarArea) {
      const pillarUrl = buildArticleUrl(pillarArticle.slug);
      pillarArea.innerHTML = `
        <article class="info-card pillar-card" style="margin-bottom: 32px; border: 1px solid var(--border-color); background: #ffffff;">
          <div class="card-image">
            <span class="badge" style="background-color: var(--primary);">EXPERT INSIGHT</span>
            <img src="${escapeHtml(pillarArticle.thumbnail)}" alt="${escapeHtml(pillarArticle.title)}" loading="lazy">
          </div>
          <div class="card-body">
            <h2 class="card-title" style="font-size: 1.4rem; font-weight: 800;">
              <a href="${escapeHtml(pillarUrl)}">${escapeHtml(pillarArticle.title)}</a>
            </h2>
            <p class="card-text">${escapeHtml(pillarArticle.summary)}</p>
            <div class="card-meta">
              <span>${escapeHtml(pillarArticle.date)}</span>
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

  } catch (err) {
    console.error("CMS 데이터 로딩 실패:", err);
    grid.innerHTML = '<p style="grid-column: 1 / -1; color: var(--text-muted); padding: 40px 0; text-align: center;">기사를 불러오는 중 오류가 발생했습니다.</p>';
  }
});
