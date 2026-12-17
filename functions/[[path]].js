export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const rawPathname = url.pathname;

  // 1. GET / HEAD 이외의 메서드는 그대로 전달
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return env.ASSETS.fetch(request);
  }

  // 2. 루트 경로는 기본 정적 자산(index.html)으로 처리
  if (rawPathname === '/' || rawPathname === '') {
    return env.ASSETS.fetch(request);
  }

  // 3. 트레일링 슬래시 정규화 (예: /education/ -> /education)
  const pathname = rawPathname.length > 1
    ? rawPathname.replace(/\/+$/, '')
    : rawPathname;

  // 4. 확장자가 있는 정적 파일(.html, .css, .js, .png, .xml, .txt 등)은 그대로 전달
  const hasExtension = /\.[a-zA-Z0-9]+$/.test(rawPathname);
  if (hasExtension) {
    return env.ASSETS.fetch(request);
  }

  // 5. 새 사이트 고정 경로 목록 (확장자 없는 경로 + 대응 .html)
  const staticPaths = new Set([
    '/index', '/index.html',
    '/education', '/education.html',
    '/jobs', '/jobs.html',
    '/senior-startup', '/senior-startup.html',
    '/side-hustle', '/side-hustle.html',
    '/welfare', '/welfare.html',
    '/about', '/about.html',
    '/contact', '/contact.html',
    '/privacy', '/privacy.html',
    '/terms', '/terms.html',
    '/article', '/article.html',
    '/404', '/404.html'
  ]);

  // 6. 고정 경로 및 시스템/정적 자산 폴더는 그대로 통과
  if (
    staticPaths.has(pathname) ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/images') ||
    pathname.startsWith('/js') ||
    pathname.startsWith('/posts')
  ) {
    const targetUrl = pathname !== rawPathname
      ? new URL(pathname, url.origin).toString()
      : request.url;

    return env.ASSETS.fetch(
      new Request(targetUrl, {
        method: request.method,
        headers: request.headers
      })
    );
  }

  // 7. 1단 슬러그만 기사 경로로 간주 (깊은 경로는 정적 자산 또는 404로 처리)
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length !== 1) {
    return serveNotFound(env, url.origin, request);
  }

  const slug = decodeURIComponent(segments[0]);

  // 8. build.js가 미리 생성한 정적 기사 페이지(/{slug}/index.html) 우선 응답
  const staticPostUrl = new URL(`/${encodeURIComponent(slug)}/index.html`, url.origin);
  const staticPostRes = await env.ASSETS.fetch(
    new Request(staticPostUrl.toString(), {
      method: request.method,
      headers: request.headers
    })
  );

  if (staticPostRes.ok) {
    return staticPostRes;
  }

  // 9. 정적 파일이 없는 경우 fallback으로 /article.html 응답 (필요 시 404 전환 가능)
  const articleUrl = new URL('/article.html', url.origin);
  const articleRes = await env.ASSETS.fetch(
    new Request(articleUrl.toString(), {
      method: 'GET',
      headers: request.headers
    })
  );

  if (articleRes.ok) {
    const headers = new Headers(articleRes.headers);
    headers.set('X-Resolved-Slug', encodeURIComponent(slug));
    return new Response(request.method === 'HEAD' ? null : articleRes.body, {
      status: 200,
      statusText: 'OK',
      headers
    });
  }

  return serveNotFound(env, url.origin, request);
}

async function serveNotFound(env, origin, request) {
  const notFoundUrl = new URL('/404.html', origin);
  const notFoundRes = await env.ASSETS.fetch(
    new Request(notFoundUrl.toString(), {
      method: 'GET',
      headers: request.headers
    })
  );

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
