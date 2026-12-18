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
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 1) {
    let slug = segments[0];
    try {
      slug = decodeURIComponent(segments[0]);
    } catch {
      return env.ASSETS.fetch(new Request(new URL('/404.html', url.origin), request));
    }

    const postUrl = new URL(`/post/${encodeURIComponent(slug)}.html`, url.origin);
    const postRes = await env.ASSETS.fetch(new Request(postUrl, { method: request.method }));
    if (postRes.ok) return postRes;
  }

  const notFoundRes = await env.ASSETS.fetch(new Request(new URL('/404.html', url.origin), { method: 'GET' }));
  return new Response(request.method === 'HEAD' ? null : notFoundRes.body, {
    status: 404,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
