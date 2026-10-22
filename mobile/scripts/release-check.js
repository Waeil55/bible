// Is the app ready to send to the App Store and Google Play? Checks what the stores ask for and writes
// store/LISTING.md, the listing texts ready to paste. Run: npm run release-check  (exit 1 while something must be fixed)
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const json = (p) => JSON.parse(read(p));
const results = [];
const ok = (msg) => results.push(['✓', msg]);
const warn = (msg) => results.push(['!', msg]);
const fail = (msg) => results.push(['✗', msg]);
const check = (cond, good, bad, soft = false) => (cond ? ok(good) : soft ? warn(bad) : fail(bad));

// ---------- PNG size and transparency ----------
function png(file) {
  const b = fs.readFileSync(file);
  if (b.toString('latin1', 1, 4) !== 'PNG') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: b[25] === 4 || b[25] === 6 };
}

// ---------- app config ----------
const app = json('app.json').expo;
check(/^\d+\.\d+\.\d+$/.test(app.version), `version ${app.version}`, 'expo.version must be like 1.0.0');
check(app.ios && app.ios.bundleIdentifier === 'org.agapecare.bible', 'iOS bundle id org.agapecare.bible', 'ios.bundleIdentifier missing');
check(app.android && app.android.package === 'org.agapecare.bible', 'Android package org.agapecare.bible', 'android.package missing');
check(app.extra && app.extra.eas && app.extra.eas.projectId, 'EAS project linked', 'run: npx eas-cli@latest init');
check(app.ios && app.ios.privacyManifests && app.ios.privacyManifests.NSPrivacyAccessedAPITypes, 'iOS privacy manifest', 'ios.privacyManifests missing');
check(app.ios && app.ios.config && app.ios.config.usesNonExemptEncryption === false, 'export compliance answered (no non-exempt encryption)', 'ios.config.usesNonExemptEncryption should be false');
const plugin = (name) => (app.plugins || []).find((p) => (Array.isArray(p) ? p[0] : p) === name);
const audio = plugin('expo-audio');
check(Array.isArray(audio) && audio[1].microphonePermission === false && audio[1].recordAudioAndroid === false, 'no microphone permission', 'expo-audio must have microphonePermission: false and recordAudioAndroid: false');
const blocked = (app.android && app.android.blockedPermissions) || [];
check(['android.permission.READ_MEDIA_IMAGES', 'android.permission.READ_MEDIA_VIDEO'].every((p) => blocked.includes(p)), 'no photo/video reading permission on Android (Play policy)', 'block READ_MEDIA_IMAGES / READ_MEDIA_VIDEO in android.blockedPermissions');
const eas = fs.existsSync(path.join(ROOT, 'eas.json')) ? json('eas.json') : null;
check(eas && eas.build && eas.build.production, 'eas.json production profile', 'eas.json with a production profile is missing');

// ---------- icon ----------
const icon = png(path.join(ROOT, 'assets/images/icon.png'));
check(icon && icon.w === 1024 && icon.h === 1024 && !icon.alpha, 'app icon 1024 x 1024, no transparency', 'assets/images/icon.png must be 1024 x 1024 without transparency');

// ---------- privacy, support, contact ----------
const privacy = json('src/lib/privacy.json');
check(privacy.contact && !/example\.(com|org)$/.test(privacy.contact), `contact email ${privacy.contact}`, `set the real contact email in src/lib/privacy.json ("contact"), then npm run web-pages (now: ${privacy.contact})`);
const strings = read('src/lib/i18n.ts');
check(!/README|mobile\//.test(strings.replace(/^\s*\/\/.*$/gm, '')), 'no developer notes in the app texts', 'src/lib/i18n.ts shows developer notes (README / mobile/) to readers');
const { pages, OUT } = require('./make-web-pages');
for (const [name, html] of Object.entries(pages)) {
  const file = path.join(OUT, name);
  check(fs.existsSync(file) && fs.readFileSync(file, 'utf8') === html, `public/${name} is up to date`, `public/${name} is out of date: npm run web-pages`);
}
const links = json('store/links.json');
check(links.appStore, 'App Store address in store/links.json', 'after creating the app in App Store Connect, put its address (https://apps.apple.com/app/id…) in store/links.json "appStore", then npm run web-pages and push', true);

// ---------- listing texts ----------
const listing = json('store/listing.json');
const LIMITS = {
  appStore: { name: 30, subtitle: 30, promotionalText: 170, keywords: 100, description: 4000 },
  googlePlay: { title: 30, shortDescription: 80 },
};
for (const [store, fields] of Object.entries(LIMITS)) {
  for (const lang of ['en', 'ar']) {
    for (const [field, max] of Object.entries(fields)) {
      const v = listing[store][lang][field] || '';
      check(v && [...v].length <= max, `${store} ${lang} ${field}: ${[...v].length}/${max}`, `${store} ${lang} ${field}: ${[...v].length}/${max} (empty or too long)`);
    }
  }
}
for (const lang of ['en', 'ar']) {
  const kw = listing.appStore[lang].keywords.split(',');
  check(kw.every((k) => k === k.trim() && k), `appStore ${lang} keywords: no spaces after commas`, `appStore ${lang} keywords: remove spaces around commas`);
}

// ---------- pictures ----------
const SHOTS = {
  'iphone-6.9': { size: [[1320, 2868], [1290, 2796]], min: 1, max: 10 },
  'ipad-13': { size: [[2064, 2752], [2048, 2732]], min: 1, max: 10 },
  'android-phone': { size: [[1080, 1920]], min: 2, max: 8 },
};
for (const [dev, rule] of Object.entries(SHOTS)) {
  for (const lang of ['en', 'ar']) {
    const dir = path.join(ROOT, 'store/screenshots', dev, lang);
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.png')) : [];
    // the stores want flattened pictures: Google Play takes JPEG or 24-bit PNG only
    const bad = files.filter((f) => { const p = png(path.join(dir, f)); return !p || p.alpha || !rule.size.some(([w, h]) => p.w === w && p.h === h); });
    check(files.length >= rule.min && files.length <= rule.max && !bad.length, `screenshots ${dev} ${lang}: ${files.length}`, `screenshots ${dev} ${lang}: ${files.length} (need ${rule.min}-${rule.max}${bad.length ? '; wrong size or transparent: ' + bad.join(', ') : ''})`);
  }
}
const fg = fs.existsSync(path.join(ROOT, 'store/graphics/feature-graphic.png')) && png(path.join(ROOT, 'store/graphics/feature-graphic.png'));
check(fg && fg.w === 1024 && fg.h === 500 && !fg.alpha, 'Google Play feature graphic 1024 x 500', 'store/graphics/feature-graphic.png (1024 x 500) is missing');
const pi = fs.existsSync(path.join(ROOT, 'store/graphics/play-icon-512.png')) && png(path.join(ROOT, 'store/graphics/play-icon-512.png'));
check(pi && pi.w === 512 && pi.h === 512, 'Google Play icon 512 x 512', 'store/graphics/play-icon-512.png (512 x 512) is missing');

// ---------- store/LISTING.md ----------
const a = listing.appStore;
const g = listing.googlePlay;
const block = (s) => '```text\n' + s + '\n```';
const md = `# Store listing texts

Made by \`npm run release-check\` from \`store/listing.json\`. Edit that file, not this one.

${['en', 'ar'].map((l) => `## ${l === 'en' ? 'English' : 'Arabic (العربية)'}

### App Store Connect

**Name** (${[...a[l].name].length}/30)
${block(a[l].name)}
**Subtitle** (${[...a[l].subtitle].length}/30)
${block(a[l].subtitle)}
**Promotional text** (${[...a[l].promotionalText].length}/170)
${block(a[l].promotionalText)}
**Keywords** (${[...a[l].keywords].length}/100)
${block(a[l].keywords)}
**Description** (${[...a[l].description].length}/4000)
${block(a[l].description)}

### Google Play Console

**App name** (${[...g[l].title].length}/30)
${block(g[l].title)}
**Short description** (${[...g[l].shortDescription].length}/80)
${block(g[l].shortDescription)}
**Full description**: the App Store description above.
`).join('\n')}`;
fs.writeFileSync(path.join(ROOT, 'store/LISTING.md'), md);

// ---------- report ----------
for (const [mark, msg] of results) console.log(`${mark} ${msg}`);
const failed = results.filter((r) => r[0] === '✗').length;
const warned = results.filter((r) => r[0] === '!').length;
console.log(`\n${failed ? `${failed} to fix` : 'ready'}${warned ? `, ${warned} to do after creating the store listings` : ''} · wrote store/LISTING.md`);
process.exit(failed ? 1 : 0);
