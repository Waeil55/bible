export async function onRequest(context) {
  const url = new URL(context.request.url);
  const p = url.pathname;

  // 1. Route /api/ask to the live AI Helper server
  if (p === '/api/ask') {
    const helperUrl = new URL('/api/ask', 'https://agape-bible-helper.onrender.com');
    const init = {
      method: context.request.method,
      headers: new Headers(context.request.headers),
    };
    init.headers.set('Host', 'agape-bible-helper.onrender.com');
    if (context.request.method !== 'GET' && context.request.method !== 'HEAD') {
      init.body = context.request.body;
    }
    // Only the site's own pages may ask (the same list as the helper's ASK_ORIGINS); "*" here would let any
    // website spend the paid AI through this proxy.
    const origin = context.request.headers.get('Origin');
    const allowed = ['https://askholybible.com', 'https://www.askholybible.com', 'https://askholybible.pages.dev', 'https://agape-bible.onrender.com'];
    if (origin && !allowed.includes(origin)) return new Response('Forbidden', { status: 403 });
    // The visitor's own address, so the helper's per-device limit counts each visitor rather than this proxy.
    // It travels with PROXY_KEY (a secret set on both Pages and the helper), so nobody else can claim an address.
    const ip = context.request.headers.get('CF-Connecting-IP');
    init.headers.delete('X-Visitor-IP');
    init.headers.delete('X-Proxy-Key');
    if (ip && context.env && context.env.PROXY_KEY) {
      init.headers.set('X-Visitor-IP', ip);
      init.headers.set('X-Proxy-Key', context.env.PROXY_KEY);
    }
    const res = await fetch(helperUrl.toString(), init);
    const resHeaders = new Headers(res.headers);
    resHeaders.delete('Access-Control-Allow-Origin');
    if (origin) { resHeaders.set('Access-Control-Allow-Origin', origin); resHeaders.set('Vary', 'Origin'); }
    return new Response(res.body, { status: res.status, headers: resHeaders });
  }

  // 2. Route other /api/* requests to Render static files
  let targetPath = p;
  if (!targetPath.endsWith('.json')) {
    targetPath += '.json';
  }
  const targetUrl = new URL(targetPath + url.search, 'https://agape-bible.onrender.com');
  const res = await fetch(targetUrl.toString());
  const resHeaders = new Headers(res.headers);
  resHeaders.set('Access-Control-Allow-Origin', '*');
  resHeaders.set('Content-Type', res.headers.get('content-type') || 'application/json');

  return new Response(res.body, {
    status: res.status,
    headers: resHeaders,
  });
}
