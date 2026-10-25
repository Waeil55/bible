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
    const res = await fetch(helperUrl.toString(), init);
    const resHeaders = new Headers(res.headers);
    resHeaders.set('Access-Control-Allow-Origin', '*');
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
