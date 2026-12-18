export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const rawPathname = url.pathname;

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return env.ASSETS.fetch(request);
  }

  // 정적 파일·폴더·기사 HTML은 가공 없이 그대로 ASSETS로 전달
  if (
    rawPathname === '/' ||
    /\.[a-zA-Z0-9]+$/.test(rawPathname) ||
    rawPathname.startsWith('/post/') ||
    rawPathname.startsWith('/posts/') ||
    rawPathname.startsWith('/images/') ||
    rawPathname.startsWith('/js/') ||
    rawPathname.startsWith('/admin')
  ) {
    return env.ASSETS.fetch(request);
  }

  const pathname = rawPathname.replace(/\/+$/, '') || '/';

  // 확장자 없는 카테고리·고정 페이지는 대응 .html로 연결
  const pageRoutes = new Set([
    '/jobs',
    '/side-hustle',
    '/education',
    '/welfare',
    '/senior-startup',
    '/about',
    '/contact',
    '/privacy',
    '/terms',
    '/article',
    '/404'
  ]);

  if (pageRoutes.has(pathname)) {
    const pageUrl = new URL(`${pathname}.html`, url.origin);
    const pageRes = await env.ASSETS.fetch(new Request(pageUrl.toString(), { method: request.method }));
    if (pageRes.ok) return pageRes;
  }

  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 1) {
    let slug = segments[0];
    try {
      slug = decodeURIComponent(segments[0]);
    } catch {
      return serve404(env, url.origin, request.method);
    }

    const postUrl = new URL(`/post/${encodeURIComponent(slug)}.html`, url.origin);
    const postRes = await env.ASSETS.fetch(new Request(postUrl.toString(), { method: request.method }));
    if (postRes.ok) return postRes;
  }

  return serve404(env, url.origin, request.method);
}

async function serve404(env, origin, method) {
  const notFoundRes = await env.ASSETS.fetch(new Request(new URL('/404.html', origin).toString(), { method: 'GET' }));
  return new Response(method === 'HEAD' ? null : notFoundRes.body, {
    status: 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}
