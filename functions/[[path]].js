export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return env.ASSETS.fetch(request);
  }

  const hasExtension = /\.[a-zA-Z0-9]+$/.test(pathname);

  const staticPaths = [
    '/',
    '/index.html',
    '/jobs', '/jobs.html',
    '/side-hustle', '/side-hustle.html',
    '/education', '/education.html',
    '/welfare', '/welfare.html',
    '/senior-startup', '/senior-startup.html',
    '/about', '/about.html',
    '/contact', '/contact.html',
    '/privacy', '/privacy.html',
    '/terms', '/terms.html',
    '/article.html',
    '/404.html'
  ];

  if (
    staticPaths.includes(pathname) ||
    hasExtension ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/images') ||
    pathname.startsWith('/js')
  ) {
    return env.ASSETS.fetch(request);
  }

  const cleanSlug = pathname.replace(/\/+$/, '');
  if (cleanSlug) {
    const staticPostUrl = new URL(`${cleanSlug}/index.html`, url.origin);
    const staticPostRes = await env.ASSETS.fetch(staticPostUrl.toString());
    if (staticPostRes.ok) {
      return staticPostRes;
    }
  }

  // 정적 포스트가 없는 경로는 /404.html 반환 (없을 시 /article.html fallback)
  const notFoundUrl = new URL('/404.html', url.origin);
  const notFoundRes = await env.ASSETS.fetch(notFoundUrl.toString());
  if (notFoundRes.ok) {
    return new Response(notFoundRes.body, {
      status: 404,
      statusText: 'Not Found',
      headers: notFoundRes.headers
    });
  }

  const articleUrl = new URL('/article.html', url.origin);
  return env.ASSETS.fetch(articleUrl.toString());
}
