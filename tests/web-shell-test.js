// The page around the phone app (tools/web-shell.js): no dark strip around a light app, and an installed app fills the
// screen. Chrome cannot reproduce iOS 26's short layout, so the height rule's parts are checked here by what they say.
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const { themeColours, earlyColours, fitCheck, shellHead } = require('../tools/web-shell');

const themes = themeColours();
const head = shellHead({ base: '/m/', title: 'Ask Holy Bible', launchWidth: 200 });

/** Runs the early script on a phone in the given mode with the given saved settings, and says what it painted. */
function paint({ saved, phoneDark }) {
  const props = {};
  const style = { setProperty: (k, v) => { props[k] = v; } };
  const meta = { setAttribute: (k, v) => { props[k] = v; } };
  vm.runInNewContext(earlyColours(themes), {
    localStorage: { getItem: (k) => (k === 'agape.prefs' ? saved : null) },
    matchMedia: () => ({ matches: Boolean(phoneDark) }),
    document: { documentElement: { style }, querySelector: () => meta },
  });
  return { shell: props['--shell'], status: props.content, scheme: style.colorScheme };
}

const c = themes.colours;

test('the themes are read from the app', () => {
  const appThemeNames = [...fs.readFileSync(path.join(__dirname, '..', 'mobile', 'src', 'lib', 'theme.ts'), 'utf8').matchAll(/name: '(\w+)', dark: (?:true|false), bg:/g)]
    .map(([, name]) => name)
    .sort();
  assert.deepStrictEqual(Object.keys(c).sort(), appThemeNames);
  assert.strictEqual(themes.first, 'classic');
});

test('a phone in dark mode does not darken the page around a light app', () => {
  const r = paint({ saved: JSON.stringify({ theme: 'classic' }), phoneDark: true });
  assert.deepStrictEqual(r, { shell: c.classic, status: c.classic, scheme: 'light' });
  assert.strictEqual(paint({ saved: JSON.stringify({ theme: 'light' }), phoneDark: true }).shell, c.light);
});

test('a new reader gets the first theme whatever the phone is set to', () => {
  assert.strictEqual(paint({ saved: null, phoneDark: true }).shell, c.classic);
  assert.strictEqual(paint({ saved: '{not json', phoneDark: true }).shell, c.classic);
  assert.strictEqual(paint({ saved: JSON.stringify({ theme: 'gone' }), phoneDark: true }).shell, c.classic);
});

test('the dark theme and the follow-the-phone theme are dark only when they should be', () => {
  assert.deepStrictEqual(paint({ saved: JSON.stringify({ theme: 'dark' }), phoneDark: false }), { shell: c.dark, status: c.dark, scheme: 'dark' });
  assert.deepStrictEqual(paint({ saved: JSON.stringify({ theme: 'system' }), phoneDark: true }), { shell: c.dark, status: c.dark, scheme: 'dark' });
  assert.deepStrictEqual(paint({ saved: JSON.stringify({ theme: 'system' }), phoneDark: false }), { shell: c.light, status: c.light, scheme: 'light' });
});

test('nothing in the page follows the phone by itself', () => {
  assert.doesNotMatch(head, /media="\(prefers-color-scheme/);
  assert.doesNotMatch(head, /@media \(prefers-color-scheme/);
  assert.strictEqual(head.match(/name="theme-color"/g).length, 2, 'one tag, and the script that sets it');
});

test('an installed app fills the screen, and a browser tab is left alone', () => {
  const rule = head.match(/@media \(display-mode: standalone\) \{\s*html:not\(\.short-screen\) \{ height: ([^;]+); \}\s*\}/);
  assert.ok(rule, 'the height rule is for installed apps only');
  assert.strictEqual(rule[1], 'min(100lvh, calc(100% + env(safe-area-inset-top)))');
  assert.strictEqual(head.match(/height:/g).length, 1, 'no other height');
});

/** Runs the self-check on a page of this height where fixed elements reach this far, and says if the rule was dropped. */
function check({ page, reach, event = 'load' }) {
  const on = {};
  const added = [];
  const body = { appendChild: () => {}, removeChild: () => {} };
  vm.runInNewContext(fitCheck(), {
    addEventListener: (name, fn) => { on[name] = fn; },
    setTimeout: (fn) => fn(),
    document: {
      body,
      documentElement: { getBoundingClientRect: () => ({ height: page }), classList: { add: (c) => added.push(c) } },
      createElement: () => ({ style: {}, getBoundingClientRect: () => ({ height: reach }) }),
    },
  });
  assert.deepStrictEqual(Object.keys(on).sort(), ['load', 'orientationchange'], 'not on resize: the keyboard can fire that');
  on[event]();
  return added.includes('short-screen');
}

test('the height rule stays when iOS reaches the bottom, and goes when the tab bar would be cut off', () => {
  assert.strictEqual(check({ page: 852, reach: 852 }), false, 'the fix worked');
  assert.strictEqual(check({ page: 793, reach: 793 }), false, 'an opaque status bar');
  assert.strictEqual(check({ page: 852, reach: 793 }), true, 'iOS stopped short: back to the short page');
  assert.strictEqual(check({ page: 852, reach: 793, event: 'orientationchange' }), true, 'also after the phone turns');
});

test('new icons do not get the status bar that makes iOS lay the app out short', () => {
  assert.doesNotMatch(head, /apple-mobile-web-app-status-bar-style/);
  assert.doesNotMatch(head, /black-translucent/);
});
