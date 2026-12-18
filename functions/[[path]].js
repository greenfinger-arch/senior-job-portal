export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const rawPathname = url.pathname;

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return env.ASSETS.fetch(request);
  }

  if (rawPathname === '/' || rawPathname === '') {
    return env.ASSETS.fetch(request);
  }

  // 확장자가 있는 정적 파일(.html, .css, .js, .png, .xml, .txt 등)은 그대로 전달
  if (/\.[a-zA-Z0-9]+$/.test(rawPathname)) {
    return env.ASSETS.fetch(request);
  }

  const pathname = rawPathname.length > 1
    ? rawPathname.replace(/\/+$/, '')
    : rawPathname;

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

  if (
    staticPaths.has(pathname) ||
    pathname.startsWith('/post/') ||
    pathname.startsWith('/posts/') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/images') ||
    pathname.startsWith('/js')
  ) {
    // 확장자 없는 카테고리/고정 경로는 대응 .html로 안전하게 연결
    const assetPath = staticPaths.has(pathname) && !pathname.endsWith('.html')
      ? `${pathname}.html`
      : pathname;

    const targetUrl = new URL(assetPath, url.origin).toString();
    return env.ASSETS.fetch(
      new Request(targetUrl, {
        method: request.method,
        headers: request.headers
      })
    );
  }

  const segments = pathname.split('/').filter(Boolean);
  if (segments.length !== 1) {
    return serveNotFound(env, url.origin, request);
  }

  let slug = segments[0];
  try {
    slug = decodeURIComponent(segments[0]);
  } catch {
    return serveNotFound(env, url.origin, request);
  }

  // 현재 빌드 산출물인 /post/{slug}.html 우선 조회
  const postFileUrl = new URL(`/post/${encodeURIComponent(slug)}.html`, url.origin);
  const postRes = await env.ASSETS.fetch(
    new Request(postFileUrl.toString(), {
      method: request.method,
      headers: request.headers
    })
  );
  if (postRes.ok) {
    return postRes;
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
