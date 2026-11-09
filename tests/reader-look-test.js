// The reader's look, by what its files say: the parchment is the picture in assets/, its burnt foot stays off the screen,
// and Bible text has one font wherever it shows.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const app = (f) => fs.readFileSync(path.join(ROOT, 'mobile', 'src', f), 'utf8');

test('the parchment is the picture in assets/, unchanged', () => {
  const copy = fs.readFileSync(path.join(ROOT, 'mobile', 'assets', 'images', 'parchment.png'));
  assert.ok(copy.equals(fs.readFileSync(path.join(ROOT, 'assets', 'background.png'))));
});

test('the burnt foot of the parchment stays below the screen', () => {
  assert.match(app('components/Parchment.tsx'), /height: '108\.7%'/);
});

test('only the classic theme reads on parchment', () => {
  assert.match(app('lib/look.ts'), /base\.name === 'classic' && !bg \? 'parchment' : 'plain'/);
  assert.match(app('components/Reading.tsx'), /if \(look\.paper === 'parchment'\) return <Parchment \/>/);
});

for (const f of ['app/(tabs)/index.tsx', 'app/memorize.tsx', 'app/search.tsx', 'app/settings.tsx', 'app/verses.tsx', 'app/verse/[book]/[chapter]/[verse].tsx', 'components/ShareCard.tsx', 'components/VerseSheet.tsx']) {
  test(`Bible text in ${f} has the Bible font`, () => {
    assert.doesNotMatch(app(f), /Amiri_400Regular/);
    if (f === 'app/verse/[book]/[chapter]/[verse].tsx') {
      assert.match(app(f), /lookFont\(look, readLang === 'ar', 'bible'\)/);
    } else {
      assert.match(app(f), /bibleFont\(/);
    }
  });
}

test('the Bible font is loaded before the first page shows', () => {
  const font = app('lib/theme.ts').match(/arabic \? '(\w+)'/)[1];
  assert.match(app('app/_layout.tsx'), new RegExp(`useFonts\\(\\{[^}]*${font}`));
});

test('the Synaxarium, which is not Bible text, keeps its font', () => {
  assert.strictEqual(app('app/readings.tsx').match(/Amiri_400Regular/g).length, 1);
});

test('the first page shows every part of the app', () => {
  const all = app('components/AllContents.tsx');
  for (const part of ["'/bible'", "'/agpeya'", "tab: 'syn'", "'/readings'", "'/listen'", "'/ask'", "'/library'", "'/dictionary'", "'/plan'", "'/memorize'", "'/quiz'", "'/search'", "'/saved'", "'/chats'", "'/offline'", "'/church'", "'/churches'", "'/classes'", "'/notifications'", "'/explain/[book]/[chapter]'"]) {
    assert.ok(all.includes(part), `${part} is missing`);
  }
});

test('in a browser chapters turn with no scrolling list: on an iPhone that list ran through the Bible by itself', () => {
  assert.match(app('app/(tabs)/bible.tsx'), /Platform\.OS === 'web'\s+\? <ChapterSwiper /);
  const swiper = app('components/ChapterSwiper.tsx').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(swiper, /FlatList|ScrollView|pagingEnabled|scrollSnap|scroll-snap/);
  assert.match(swiper, /touch-action: pan-y/);
  assert.match(swiper, /\[index - 1, index, index \+ 1\]/);
});
