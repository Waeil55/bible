// Runs the AI answers' check (lib/cite-check.js) on answers written the way an AI engine writes them, with the
// mistakes engines make: a wrong reference for a quoted verse, a verse that does not exist, a misquoted verse, a
// word added to a verse, a gloss in the other language. Prints what the reader would see.
//   node tools/helper-audit/check-citations.js [--md]
const check = require('../../lib/cite-check');
const src = require('../../lib/answer-source')();

const CASES = [
  ['en', 'quoted verse, wrong reference', 'He also said, “I am the light of the world” (John 6:12).'],
  ['en', 'verse that does not exist', 'Paul writes in Romans 8:99 that nothing can separate us from the love of God.'],
  ['en', 'misquoted verse', 'The Lord said, “Blessed are the meek, for they shall be fed with honey” (Matthew 5:5).'],
  ['en', 'quoted verse, wrong psalm', 'As it is written, “The Lord is my shepherd; I shall not want” (Psalm 24:1).'],
  ['en', 'a word added to a verse', 'He that sat upon the throne said, “Behold, I make all things new and glorious” (Revelation 21:5).'],
  ['en', 'another translation, right verse', '“For God so loved the world that He gave His only begotten Son, that whoever believes in Him should not perish but have everlasting life” (John 3:16).'],
  ['en', 'chapter that does not exist', 'In Revelation 23:4 we read of the new heaven and the new earth.'],
  ['en', 'Arabic in an English answer', 'The Church calls the Virgin Mary Theotokos (والدة الإله), the Mother of God.'],
  ['ar', 'quoted verse, wrong reference', 'وقال أيضًا: «أنا هو الراعي الصالح» (يو 3: 16).'],
  ['ar', 'verse that does not exist', 'كما هو مكتوب (رو 8: 70) لا شيء يفصلنا عن محبة الله.'],
  ['ar', 'right verse, right reference', '«طوبى للمساكين بالروح لأن لهم ملكوت السماوات» (مت 5: 3).'],
  ['ar', 'English in an Arabic answer', 'تدعو الكنيسة العذراء مريم والدة الإله (Theotokos) لأن الذي ولدته هو الله الكلمة المتجسد.'],
];

(async () => {
  const md = process.argv.includes('--md');
  if (md) console.log('| | Mistake | The engine wrote | The reader sees |\n|---|---|---|---|');
  let n = 0;
  for (const [L, what, text] of CASES) {
    const r = await check.check(text, L, src);
    n++;
    if (md) console.log(`| ${n} | ${what} (${L === 'ar' ? 'Arabic' : 'English'}) | ${text.replace(/\|/g, '\\|')} | ${r.text.replace(/\|/g, '\\|')} |`);
    else console.log(`\n${n}. ${what} [${L}]\n   wrote: ${text}\n   shown: ${r.text}\n   fixes: ${JSON.stringify(r.fixes)}`);
  }
})();
