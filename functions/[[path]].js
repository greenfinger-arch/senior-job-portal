export async function onRequest(context) {
  const { request, env, params } = context;
  const url = new URL(request.url);
  const rawPath = url.pathname;

  // 루트 경로는 기본 정적 자산(index.html)으로 처리
  if (rawPath === '/' || rawPath === '') {
    return env.ASSETS.fetch(request);
  }

  // 트레일링 슬래시 제거 (루트 제외)
  const normalizedPath = rawPath.length > 1 && rawPath.endsWith('/')
    ? rawPath.slice(0, -1)
    : rawPath;

  const segments = normalizedPath.split('/').filter(Boolean);

  // 1단 슬러그가 아니거나 파일 확장자가 포함된 요청은 기본 정적 자산으로 위임
  if (segments.length !== 1 || /\.[a-zA-Z0-9]+$/.test(normalizedPath)) {
    return env.ASSETS.fetch(request);
  }

  const slug = decodeURIComponent(segments[0]);

  // 예약된 섹션/시스템 경로는 정적 자산으로 위임
  const reservedSlugs = new Set([
    'admin',
    'api',
    'images',
    'js',
    'css',
    'posts',
    'jobs',
    'finance',
    'welfare',
    'health',
    'about',
    'privacy',
    'terms',
    'article',
    '404'
  ]);

  if (reservedSlugs.has(slug.toLowerCase())) {
    return env.ASSETS.fetch(request);
  }

  // 1. 사전 빌드된 정적 포스트(/{slug}/index.html) 우선 확인
  const staticPostUrl = new URL(`/${encodeURIComponent(slug)}/index.html`, url.origin);
  const staticPostRes = await env.ASSETS.fetch(new Request(staticPostUrl.toString(), {
    method: request.method,
    headers: request.headers
  }));

  if (staticPostRes.ok) {
    return staticPostRes;
  }

  // 2. 정적 포스트가 없으면 동적 아티클 뷰어(/article.html) 폴백 시도
  const articleUrl = new URL('/article.html', url.origin);
  const articleRes = await env.ASSETS.fetch(new Request(articleUrl.toString(), {
    method: 'GET',
    headers: request.headers
  }));

  if (articleRes.ok) {
    const headers = new Headers(articleRes.headers);
    headers.set('X-Resolved-Slug', encodeURIComponent(slug));
    return new Response(request.method === 'HEAD' ? null : articleRes.body, {
      status: 200,
      statusText: 'OK',
      headers
    });
  }

  // 3. 최종 404 페이지 반환
  const notFoundUrl = new URL('/404.html', url.origin);
  const notFoundRes = await env.ASSETS.fetch(new Request(notFoundUrl.toString(), {
    method: 'GET',
    headers: request.headers
  }));

  if (notFoundRes.ok) {
    const headers = new Headers(notFoundRes.headers);
    headers.set('Cache-Control', 'no-store');
    return new Response(request.method === 'HEAD' ? null : notFoundRes.body, {
      status: 404,
      statusText: 'Not Found',
      headers
    });
  }

  return new Response('Not Found', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
