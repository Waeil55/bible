// The app for phones and tablets on askholybible.com (/m/: the iOS and Android app built for the web, by
// tools/build-pages.js). Its files are served as they are; any other address under /m/ is a screen of the app opened
// by its address (/m/verse/John/3/16, /m/bible …): the app's page, which then shows that screen.
export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (context.request.method === 'GET' && !/\.[a-z0-9]+$/i.test(url.pathname)) {
    return context.env.ASSETS.fetch(new Request(new URL('/m/', url), context.request));
  }
  return context.next();
}
