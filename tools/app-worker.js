// The offline worker of the app for phones and tablets on askholybible.com (tools/static/app-sw.js), made for one build
// of the app: tools/build-pages.js puts registerScript() in the app's page, then calls appWorker() once that page is
// final. The worker's version is a hash of every file it keeps, so each build that changes anything gets a new worker,
// which keeps the new files and drops the old copy.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TEMPLATE = path.join(__dirname, 'static', 'app-sw.js');
const API = path.join(__dirname, '..', 'mobile', 'src', 'lib', 'api.ts');
// the worker itself, and Expo's notes on the build, which the app never reads
const LEAVE = new Set(['sw.js', 'metadata.json']);

/** lib/api.ts's rule for the data files whose content can change, so the worker treats each file as the phone app does. */
function changesRule() {
  const m = fs.readFileSync(API, 'utf8').match(/const changes = \(rel: string\) => (\/.+\/)\.test\(rel\);/);
  if (!m) throw new Error('lib/api.ts changed: see changesRule in tools/app-worker.js');
  if (!(Function(`return ${m[1]}`)() instanceof RegExp)) throw new Error(`not a rule: ${m[1]}`);
  return m[1];
}

/** Every file of the build, as paths under its folder; the app's page (index.html) is '' (it is opened as /m/). */
function buildFiles(dir) {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  return walk(dir)
    .map((f) => path.relative(dir, f).split(path.sep).join('/'))
    .filter((f) => !LEAVE.has(f))
    .map((f) => (f === 'index.html' ? '' : f))
    .sort();
}

/** The worker's code for these files. navWait and dataWait: how long the network may take before what is kept is shown. */
function workerSource({ base, files, version, changes, navWait = 4000, dataWait = 5000 }) {
  const values = {
    __VERSION__: JSON.stringify(version), __BASE__: JSON.stringify(base), __FILES__: JSON.stringify(files),
    __CHANGES__: changes, __NAV_WAIT__: String(navWait), __DATA_WAIT__: String(dataWait),
  };
  let s = fs.readFileSync(TEMPLATE, 'utf8');
  for (const [k, v] of Object.entries(values)) {
    const parts = s.split(k);
    if (parts.length !== 2) throw new Error(`${k} should be in tools/static/app-sw.js once`);
    s = parts.join(v);
  }
  return s;
}

/** For the app's page: registers the worker once the app has loaded, so it never slows the first start. */
function registerScript(base) {
  return `<script>
// the offline worker (tools/static/app-sw.js): the app opens with no connection, and so does whatever was read before
if ('serviceWorker' in navigator) addEventListener('load', function () {
  navigator.serviceWorker.register('${base}sw.js', { scope: '${base}', updateViaCache: 'none' }).catch(function () {});
});
</script>`;
}

/** Writes the worker for the app built in dir (served at base). Returns its version and how many files it keeps. */
function appWorker(dir, base) {
  if (!fs.readFileSync(path.join(dir, 'index.html'), 'utf8').includes(`register('${base}sw.js'`)) throw new Error('the app page does not register the worker: see registerScript in tools/app-worker.js');
  const files = buildFiles(dir);
  const changes = changesRule();
  const hash = crypto.createHash('sha256').update(fs.readFileSync(TEMPLATE)).update(changes);
  for (const f of files) hash.update(`\0${f}\0`).update(fs.readFileSync(path.join(dir, f || 'index.html')));
  const version = hash.digest('hex').slice(0, 12);
  fs.writeFileSync(path.join(dir, 'sw.js'), workerSource({ base, files, version, changes }));
  return { version, files: files.length };
}

module.exports = { changesRule, buildFiles, workerSource, registerScript, appWorker };
