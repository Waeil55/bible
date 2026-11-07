// What surrounds the app when it runs in a browser or from a home screen: the page behind it and its launch screen
// (tools/build-pages.js puts this in the head of the app's page). Two rules keep a dark strip from showing around the
// app, at the bottom or anywhere else:
//
// 1. The page behind the app has the app's own colour. The app follows its theme setting (lib/store.ts), not the phone's
//    light or dark mode, so this page must not follow the phone either. Whatever the app leaves uncovered shows this
//    colour, and so does the top of the screen. It is set before anything is drawn, and iOS takes its colours from that
//    first moment. After that, lib/webShell.ts keeps it the same as the app.
//
// 2. An installed app's page is as tall as the screen. An icon added while the site asked for the `black-translucent`
//    status bar keeps that setting for good (the site asked until 2026-10-31). iOS 26 lays out such an app one status
//    bar short of the screen and draws nothing below that line, not even fixed elements, until the page itself reaches
//    the bottom (WebKit bugs 301108 and 316008). The status bar's height is the top inset, so 100% + the inset is the
//    whole screen. 100lvh caps it, because once the page reaches the bottom 100% is already the whole screen. The cap
//    also keeps the page from growing where iOS has fixed this. An opaque status bar has no inset, so nothing changes.
//    Should a version of iOS not reach the bottom even then, the app's foot and tab bar would be cut off at that line,
//    which is worse than a strip. So the page checks itself (fitCheck) and goes back to the short height: the tab bar
//    stays whole, and rule 1 gives the strip the page's own colour.
//
// New icons get an opaque status bar: no `apple-mobile-web-app-status-bar-style` here. Do not add `black-translucent`.
const fs = require('fs');
const path = require('path');

const LIB = path.join(__dirname, '..', 'mobile', 'src', 'lib');

/** Each theme's page colour (lib/theme.ts), and the theme a new reader starts with (lib/store.ts). */
function themeColours() {
  const colours = {};
  for (const m of fs.readFileSync(path.join(LIB, 'theme.ts'), 'utf8').matchAll(/name: '(\w+)', dark: (?:true|false), bg: '(#[0-9a-fA-F]{6})'/g)) colours[m[1]] = m[2];
  const first = fs.readFileSync(path.join(LIB, 'store.ts'), 'utf8').match(/prefs: \{[^}]*?\btheme: '(\w+)'/);
  if (!colours.light || !colours.dark || !first || !colours[first[1]]) throw new Error('the themes changed: see tools/web-shell.js');
  return { colours, first: first[1] };
}

/** Runs before anything is drawn. Its reading of the saved theme is the same as useTheme() in lib/hooks.ts. */
function earlyColours({ colours, first }) {
  return `(function () {
  var colours = ${JSON.stringify(colours)}, first = ${JSON.stringify(first)}, theme = first;
  try { theme = JSON.parse(localStorage.getItem('agape.prefs')).theme || first; } catch (e) {}
  if (theme === 'system') theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  if (!colours[theme]) theme = first;
  var root = document.documentElement;
  root.style.setProperty('--shell', colours[theme]);
  root.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').setAttribute('content', colours[theme]);
})();`;
}

/**
 * Runs once the page has loaded, and after the phone turns: if the page is taller than what fixed elements can reach
 * (a fixed probe, because innerHeight can read the whole screen while they stop short), the height rule did not work.
 * Not on resize: the keyboard can fire that, and the rule would stay off after it closes.
 */
function fitCheck() {
  return `(function () {
  function check() {
    var root = document.documentElement, probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;bottom:0;width:0;visibility:hidden';
    document.body.appendChild(probe);
    var reach = probe.getBoundingClientRect().height, page = root.getBoundingClientRect().height;
    document.body.removeChild(probe);
    if (page - reach > 1) root.classList.add('short-screen');
  }
  function soon() { setTimeout(check, 1500); }
  addEventListener('load', soon);
  addEventListener('orientationchange', soon);
})();`;
}

/** The tags for the end of the head. */
function shellHead({ base, title, launchWidth }) {
  const themes = themeColours();
  const start = themes.colours[themes.first];
  return `<meta name="theme-color" content="${start}">
<link rel="manifest" href="${base}manifest.webmanifest">
<link rel="apple-touch-icon" href="${base}icons/icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${title}">
<script>
${earlyColours(themes)}
${fitCheck()}
</script>
<style>
html, body { background: var(--shell, ${start}); overscroll-behavior-x: none; }
#launch { position: fixed; inset: 0; z-index: 9999; background: var(--shell, ${start}) url(${base}icons/splash.png) center / ${launchWidth}px no-repeat; transition: opacity .25s; }
@media (display-mode: standalone) {
  html:not(.short-screen) { height: min(100lvh, calc(100% + env(safe-area-inset-top))); }
}
</style>`;
}

module.exports = { themeColours, earlyColours, fitCheck, shellHead };
