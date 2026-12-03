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
    '/jobs', '/jobs.html',
    '/side-hustle', '/side-hustle.html',
    '/education', '/education.html',
    '/welfare', '/welfare.html',
    '/senior-startup', '/senior-startup.html',
    '/index.html',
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
  const staticPostUrl = new URL(`${cleanSlug}/index.html`, url.origin);
  const staticPostRes = await env.ASSETS.fetch(staticPostUrl.toString());

  if (staticPostRes.ok) {
    return staticPostRes;
  }

  const articleUrl = new URL('/article.html', url.origin);
  return env.ASSETS.fetch(articleUrl.toString());
}
