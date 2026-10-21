# Bible Helper: answering the question that was asked

Audit and rework of the "Ask Bible" / Bible Helper answers, 2026-10-21. The user asked that the Helper "answer the
questions correctly and exactly, not just pull data from explanations".

## Results

| Questions | Before: ✓ / ◐ / ✗ | First pass: ✓ / ◐ / ✗ | Second pass: ✓ / ◐ / ✗ | Third pass: ✓ / ◐ / ✗ |
|---|---|---|---|---|
| The 30 audit questions (Arabic and English) | 5 / 11 / 14 | 25 / 4 / 1 | 29 / 1 / 0 | **29 / 1 / 0** |
| 16 more, written with the 30 | 3 / 5 / 8 | 15 / 1 / 0 | 16 / 0 / 0 | **16 / 0 / 0** |
| 12 fresh, written after the first pass | — | 6 / 1 / 5 (run once: a clean test) | 11 / 1 / 0 (worked on: not a clean test) | **11 / 1 / 0** |
| 12 more unseen, written before the second pass | — | — | 8 / 1 / 3 (run once: a clean test) | 11 / 1 / 0 (worked on: not a clean test) |
| 12 more unseen, written before the third pass, run once at its end | — | — | — | **8 / 1 / 3** |

✓ the opening of the answer answers the question correctly; ◐ partly, or the answer is there but not first;
✗ wrong or not answered. These are the built-in answers (no key), which most readers get. Every verdict was read by
a person; the automatic check (expected words in the first 400 letters) is in the tables below.

The unseen sets are the honest measure for questions the engine was never tuned on: after the first pass about half
of the fresh questions were answered right first (6 of 12); after the second pass, two thirds of a new unseen set
(8 of 12); after the third pass, two thirds again (8 of 12 of a third unseen set). Each pass worked on the general
causes behind the misses of the sets before it, so its numbers on those sets show that the misses are fixed and
nothing else broke, not how it does on new questions. The unseen sets' misses are of new kinds each time (see "Third
pass"): the built-in engine matches words, and each new set finds a question whose answer is said in other words.
With a free Gemini key the answer is written by the model from the same evidence and then checked.

## What changed

**Without a key (built-in answers, `lib/answer.js`, `lib/question.js`).** The question is read first: its language,
what it asks for (who / where / when / how many / how old / why / what / explain), the verse, chapter or book it
names (Arabic ordinals too: "الأصحاح الخامس عشر من إنجيل لوقا"). Then it is answered from the right place:

- a verse: the verse, then the sentence of the pastors' explanation that speaks of it;
- a chapter: its title and parts as the pastor sets them out ("Romans 8 — The law of the Spirit …");
- a book: who wrote it, where, when, to whom (the introductions; the Bible dictionary's article when none has it),
  or how many chapters (the app's own book list);
- who / what is X: the Bible dictionary's entry, and a verse that names it;
- a fact or a teaching: the best sentence from the Bible text, the dictionary, the pastors' explanations and the
  church books (Library: Pope Shenouda III's books, the Fathers). For a number or a name, the answer most of the good
  sentences agree on wins, and it is shown in bold inside the sentence that gives it.

The answer sentence comes first, then where it comes from; one language only; and when nothing answers it the Helper
says so plainly ("I can't find a direct answer to this in the stored texts") and shows the nearest passages.

**With a key (Gemini from Settings, or a server key; `lib/ai.js`, `lib/cite-check.js`).**
- The prompt now asks for the answer itself in the first sentence (the name, the number, the reason), facts from
  Scripture with the verse, teaching from the Coptic Fathers and pastors in the sources, verses quoted only as given,
  one language only.
- The engine also gets the built-in answer as a draft and the passages it weighed (verses, dictionary, church books),
  and the Bible text only in the answer's language.
- Every paragraph is checked before the reader sees it: each reference is looked up in the Bible text; a reference
  that does not exist is taken out (or put right when the quoted words are another verse), a misquoted verse is
  replaced by the verse's own words, and words in the other language are removed. Results on typical mistakes are
  in the last table below.
- Not run live: there is no Gemini, OpenAI or Claude key on this computer (the `.env` names `ANTHROPIC_API_KEY` but
  it is empty). The prompt and the check were run with a stand-in engine. To run the audit live with a key:
  `GEMINI_API_KEY=… node tools/helper-audit/run.js --engine=gemini --set=dev`.

**Both places.** The same code answers on the Node server and on the static site (GitHub Pages): `lib/answer.js` reads
through a source (`lib/answer-source.js` on the server, `tools/static/static-api.js` in the browser). The static build
also writes the dictionary's word index (`api/dictionary-index/`, 4.7 MB) and the Library's index now holds its
chapter titles. Checked in the browser on the static build. Bundling fix: `tools/build-static.js` inserted the lib
code with `String.replace`, which reads `` $` `` in the code as a pattern; it now inserts it as it is.

**Interface.** Only the Helper's source buttons: they now also show a verse ("Matthew 2:1", opens it), a dictionary
entry (opens it) and a church book (`public/pages.js` "Ask Bible", `public/app.js` chat).

**A free AI in the browser.** Not practical today. Chrome's built-in model (Gemini Nano) is desktop Chrome only, needs
a large download and a strong computer, and its supported languages do not include Arabic; a model run in the page
(WebLLM / transformers.js, about 1 GB for a 1.5B model) is too big and slow for phones, weak in Arabic, and would
make up answers, the opposite of what was asked. The built-in answers plus the optional free Gemini key remain the
way.

## Second pass

The remaining misses (fresh 201, 202, 206, 208, 209; the 30's 3, 22, 26, 27; the 16's 112) came from a few general
causes, each fixed for every question, not for one (`lib/question.js`, `lib/answer.js`, commit bd2f0a69). The 12 new
unseen questions were written and committed first (e99f0f6a) and run once at the end.

| Cause | What the Helper does now | Fixed |
|---|---|---|
| A word of the question dropped, or a question word counted as content | "father" is kept (it was a stop word for "the Fathers"; "Father Tadros" is still a title); "عمر" / "age" in "how old", "عندما", and "called" in "why is X called Y" are the question's own words, not words the answer must hold | 201, 208, 26 |
| Other forms of a word not found | verbs whose past is another word (weep / wept, die / died, cast …; "died" stemmed to "dy"); "رسم الصليب" is "رشم الصليب"; "the fourth and sixth days" holds "fourth day" | 206, 112, 22 |
| The wrong number won the vote | "two of the sons of Jacob" is a part, not how many; "the sons of Jacob were twelve" counts the sons; a number in another clause than the subject is not said of it ("when Jesus came, he found that he had lain in the grave four days": Lazarus); a number must be said of what the question asks happened ("after six days Jesus taketh Peter" is not about the tomb); the numbers of references do not count | 202, 3, 208 |
| A place not seen as a place | "a place called Golgotha", "الموضع الذي يدعى جمجمة", "يقال له بالعبرانية جلجثة"; a sentence with no place in it does not answer "where"; a dictionary entry's own name counts only where its sentence says it | 209 |
| The answer said of something the text is about, not in it | the dictionary entry's own subject stands by every word of its sentences ("His father, Zacharias" in the entry on John the Baptist); a verse's "he" counts as the person named in the verses just before, when it names no one else ("he was buried, and … rose again the third day") | 201, 209, 3 |
| The lead not the sentence that says it best | among the sentences that give the agreed answer: the one that says it of the thing asked, the number it gives first, the dictionary's entry on that very person | 202; keeps 103 and 109 right |
| "Why did …" about something the Bible tells | the verse that tells it is found with the verses around it (names anywhere in the chapter), and the reason is taken from the pastors' explanation of that verse ("Jesus wept", John 11:35) | 206 |
| Weak reasons and false definitions | "because / on account of / لأن / لكي" count over "so / to show / حتى", two reasons over one; a heading written as a sentence is not an answer; "X is …" is a definition only when X opens the sentence (past "Holy Ghost" and a list of references), and a dictionary definition counts as much as a pastor's; "الثالوث القدوس" finds the entry "الثالوث الأقدس" | 22, 26, 27; keeps 28 right |
| Sentences cut wrongly | a sentence ends after a quotation that ends it; footnote tails ("p. 579.) and …") and sentences broken by the titles of the Fathers' works are left out | 206, 22 |

What it cost: nothing on the three sets (no answer that was right became wrong; the answers whose opening changed are
listed in the tables with their verdicts), and the built-in answer is as fast or faster on the server (the 30: median
611 → 436 ms per question; the per-word verse matches are now reused instead of searched again). On the static site
the same code answers the same way (checked in the browser on the static build with the new bundle: 201, 202, 206,
208, 209, 3, 27, 22); `node --check` passes on the bundled `static-api.js`.

The unseen set's misses, read but not worked on (they stay as they are in the table below):
- 301 "Who was the wife of Abraham?": "Milcah, the wife of Nahor, Abraham's brother" won; the Bible says "Sarah his
  wife", which is not read as "the wife of Abraham", and the dictionary's entry on Sarah ("the wife … of Abraham") was
  not among the entries read.
- 303 "Where did Moses receive the Ten Commandments?": the place (Sinai) is in the verse after the one that names the
  Ten Commandments (Exodus 34:28-29), and "receive" is not a word the Bible uses there ("gave"); a sentence about the
  ten plagues (Egypt) won.
- 311 "Why do Copts face east when they pray?": "Copts" is weighed as a word the answer must hold (unlike "Coptic" and
  "Christians"), so a sentence about another Coptic tradition won over Pope Shenouda's "We pray facing toward the East
  because the East has become a symbol …".
- 309 "Explain Matthew 11:28": the verse, then Fr. Malaty on the verses before it.

## Third pass

The second unseen set's misses (301, 303, 309, 311) came from general causes, fixed for every question
(`lib/question.js`, `lib/answer.js`, commit 2ee1a90f). 12 new unseen questions were written and committed first
(93048465) and run once at the end: 8 / 1 / 3. Two of them (401, 402) are relation questions like 301, written to
see whether that fix carries over (it does, in both languages).

| Cause | What the Helper does now | Fixed |
|---|---|---|
| A word of the question's frame counted as content | "Copts" / "Copt" are frame words like "Coptic" and "Christians" | 311 |
| Other forms of a word not found | a short word's "e" before -ing / -ed ("face" in "facing"); KJV and modern spelling ("labour" / "labor"); what one receives the other gives ("receive" finds "gave unto Moses") | 311, 309, 303 |
| "Whose" not read | "his" / "thy" / the Arabic ending on the question's word stand for the name before them ("Abraham buried Sarah his wife", "سارة امرأته"); "the R of X" also as "X's R" (not "David his father"); not when another name follows "R of" ("Milcah, the wife of Nahor, Abraham's brother"); a name by X alone ("Jethro, Moses' father in law"), or a place by the subject of "where" alone, is said of something else | 301 |
| A place in the next verse | "mount Sinai" / "جبل سيناء" is a place; a verse that says "there" and names no place is read with the verse by it that does (Exodus 34:28-29) | 303 |
| A verse's explanation taken from the verses before it | in a section on several verses, the explanation follows the place where the pastor quotes the verse again | 309; Fr. Fekry's part of 108 now on its verse |

What it cost: no right answer became wrong on the four earlier sets (only 101's and 108's later parts changed, both
for the better); speed unchanged; `node --check` passes on the bundled `static-api.js` (not re-checked in the browser).
Tried and left out: entry lengths in the dictionary's index (the shorter entry first among those holding the same
words) put entries that mention the words in passing first (Elhanan for Goliath, Rufus for the crucifixion); five
right answers became wrong.

The third unseen set's misses, read but not worked on: 403 "Where was Paul converted?" (Troas, from the dictionary's
entry on Luke, "converted by Paul"); 404 "كم يوما ظهر المسيح لتلاميذه بعد القيامة؟" ("the third day"; Acts 1:3 says
"أربعين يوما" with other words); 408 "To whom was the Epistle to the Galatians written?" (the epistle's purpose);
412 "Why was Jesus baptized?" (a note on the Epiphany). Also seen while testing: Arabic names whose dictionary headword
carries a description ("سارة امرأة إبراهيم") are not known as names, so "من هي امرأة إبراهيم؟" is still wrong.

## Known limits

- The built-in engine matches words, not meaning: a fact that no sentence states with the question's words, or that
  is split over two verses, is missed (301, 303 of the unseen set).
- On the static site the first question in a language downloads the Bible text for that language (4.7 MB, about
  1.3 MB compressed), kept by the service worker afterwards.
- Some English verse explanations are indexed by outline headings only; then the Helper looks for the verse's words in
  the whole chapter of that pastor. Fr. Malaty's English John is one file for chapters 9-14, so a verse number is
  found in several chapters: the "why did …" answers read only the place that speaks of the question.
- 24 ("What does the Church teach about the Eucharist in John 6?") is still ◐: the right sentence is broken by the
  edition's footnotes.

## Run it again

```
node tools/helper-audit/run.js --set=dev        # the 30 questions (also --set=heldout, --set=fresh, --set=fresh2, --set=fresh3, --engine=gemini)
node tools/helper-audit/run.js --set=fresh3 --out=tools/helper-audit/pass3-builtin-fresh3.json   # the saved answers the tables read
node tools/helper-audit/check-citations.js      # the AI answers' check on typical mistakes
node tools/helper-audit/report.js               # the tables below, from the saved answers and verdicts.json
```

## The 30 questions

| | Before | First pass | Second pass | Third pass |
|---|---|---|---|---|
| ✓ answered correctly in the opening | 5 | 25 | 29 | 29 |
| ◐ partly, or not first | 11 | 4 | 1 | 1 |
| ✗ wrong or not answered | 14 | 1 | 0 | 0 |
| automatic check: expected words in the first 400 letters | 9/30 | 25/30 | 27/30 | 27/30 |

| # | Question | Kind | Before | First pass | Second pass | Third pass | Opening of the answer now |
|---|---|---|---|---|---|---|---|
| 1 | Who wrote the Epistle to the Hebrews? | book fact | ◐ Fr. Malaty's section on the writer, but the opening only says the theologians' views are summarized | ✓ St. Paul is the writer (Fr. Malaty, introduction) | ✓ St. Paul is the writer (Fr. Malaty, introduction) | ✓ St. Paul is the writer (Fr. Malaty, introduction) | However, after the fourth century, it was agreed that St. Paul is the writer. In the East, it was mostly agreed from the beginning that St. Paul is th… |
| 2 | من كاتب الرسالة إلى العبرانيين؟ | book fact | ✗ 1 Peter's introduction (a scholar's view on style), with English words in the Arabic | ✓ بولس الرسول (Church Encyclopedia, introduction) | ✓ بولس الرسول (Church Encyclopedia, introduction) | ✓ بولس الرسول (Church Encyclopedia, introduction) | بولس الرسول، ولم يذكر اسمه لئلا يرفض المسيحيون من أصل يهودي قراءتها، نظرا لضيقهم منه بسبب تبشيره الأمم وظنهم أنه يحارب الهيكل اليهودي والناموس الذي ار… |
| 3 | How many days was Jesus in the tomb? | fact | ✗ a passage about Joseph's tomb | ✗ says it cannot find a direct answer; the nearest passages shown are off the point | ✓ three days and three nights in the heart of the earth, in bold (Matthew 12:40) | ✓ three days and three nights in the heart of the earth, in bold (Matthew 12:40) | Matthew 12:40 — “For as Jonas was three days and three nights in the whale’s belly; so shall the Son of man be three days and three nights in the hear… |
| 4 | كم يومًا صام السيد المسيح في البرية؟ | fact | ◐ Luke 4 passage on the fast; no number in the opening | ✓ 40 days, in bold (Fr. Fekry, Luke 4) | ✓ unchanged opening (40 days, Fr. Fekry); the unrelated dictionary note after it is gone | ✓ unchanged opening (40 days, Fr. Fekry); the unrelated dictionary note after it is gone | سبق هذه الآيات أن الروح إقتاد يسوع 40 يوما في البرية ليحارب إبليس، وكان يسوع خلالها صائما، وانتصر على إبليس بزهده في كل ملذات العالم فهذه أسلحة إبليس،… |
| 5 | Where was Jesus born? | fact | ✗ John 3 on the new birth | ✓ Bethlehem, in bold (Matthew 2:1) | ✓ Bethlehem, in bold (Matthew 2:1) | ✓ Bethlehem, in bold (Matthew 2:1) | Matthew 2:1-2 — “Now when Jesus was born in Bethlehem of Judaea in the days of Herod the king, behold, there came wise men from the east to Jerusalem,… |
| 6 | من هو ملكي صادق؟ | who/what | ◐ Hebrews 7 passage comparing Christ and Melchizedek; not who he was | ✓ the dictionary: king of Salem and priest of God Most High; Genesis 14:18 | ✓ the dictionary: king of Salem and priest of God Most High; Genesis 14:18 | ✓ the dictionary: king of Salem and priest of God Most High; Genesis 14:18 | ملكي صادق: ملكي صادق هو اسم سامي معناه "ملك البر" وهو ملك شاليم أي أورشليم ( تك 14:18-20 ) وكاهن الله العلي أخرج خبزا وخمرا لإبراهيم في وادي شوي وأخذ … |
| 7 | Who was the first king of Israel? | fact | ✗ Pul, the first king of Assyria | ✓ Saul, in bold (Fr. Malaty, 1 Kings introduction) | ✓ Saul, in bold (Fr. Malaty, 1 Kings introduction) | ✓ Saul, in bold (Fr. Malaty, 1 Kings introduction) | God commanded the prophet Samuel to anoint Saul the first king over Israel; then to anoint David a king in his place, on account of he that “he was a … |
| 8 | كم عدد تلاميذ السيد المسيح؟ | fact | ✗ Luke 12 passage; no number | ✓ the twelve, in bold (John 6:67) | ✓ the twelve, in bold (John 6:67), then Matthew 11:1 | ✓ the twelve, in bold (John 6:67), then Matthew 11:1 | يوحنا 6: 67 — «فقال يسوع للاثني عشر ألعلكم انتم ايضا تريدون ان تمضوا.» متى 11: 1 — «ولما اكمل يسوع أمره لتلاميذه الاثني عشر انصرف من هناك ليعلّم ويكرز… |
| 9 | Who baptized Jesus? | fact | ◐ Matthew 3: people baptized by John; Jesus' baptism not stated | ✓ John, in bold (Matthew 3:13) | ✓ John, in bold (Matthew 3:13) | ✓ John, in bold (Matthew 3:13) | Matthew 3:13 — “Then cometh Jesus from Galilee to Jordan unto John, to be baptized of him.” From the explanations: That voice, leading to the Lord Chr… |
| 10 | ما هي أول معجزة صنعها السيد المسيح؟ | fact | ✓ Fr. Fekry: the first miracle was water into wine | ✓ water into wine (Fr. Fekry, John 2) | ✓ water into wine (Fr. Fekry, John 2) | ✓ water into wine (Fr. Fekry, John 2) | ونلاحظ أن أول معجزة صنعها المسيح تحويل الماء إلى خمر وآخر آية صنعها هي تحويل الخمر إلى دمه. (القمص أنطونيوس فكري، يوحنا 2) من كتب الكنيسة: وحتى إن كان… |
| 11 | How old was Abraham when Isaac was born? | fact | ✗ Romans 9 passage on election | ✓ an hundred years, in bold (Genesis 21:5) | ✓ an hundred years, in bold (Genesis 21:5) | ✓ an hundred years, in bold (Genesis 21:5) | Genesis 21:5 — “And Abraham was an hundred years old, when his son Isaac was born unto him.” |
| 12 | من الذي أنكر المسيح ثلاث مرات؟ | fact | ◐ Mark 14 asks why Peter denied three times | ✓ Peter, in bold (Fr. Malaty, John 21), then Matthew 26:75 | ✓ Peter, in bold (Fr. Malaty, John 21), then Matthew 26:75 | ✓ Peter, in bold (Fr. Malaty, John 21), then Matthew 26:75 | مع أن القديس بطرس قد أنكر السيد المسيح ثلاث مرات، لكنه إذ قدم دموع التوبة شعر بدالة حب وصداقة لن يقدر الزمن أن ينزعها. (القمص تادرس يعقوب ملطي، يوحنا … |
| 13 | What are the fruits of the Spirit? | fact | ✗ Joshua 16: the tribe of Ephraim | ✓ Galatians 5:22-23, the whole list | ✓ Galatians 5:22-23, the whole list | ✓ Galatians 5:22-23, the whole list | Galatians 5:22-23 — “But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith, Meekness, temperance: against such t… |
| 14 | كم سنة عاش متوشالح؟ | fact | ◐ the quotation of Genesis 5 includes 969 but opens with Enoch | ✓ 969 years, in bold (Genesis 5:27) | ✓ 969 years, in bold (Genesis 5:27) | ✓ 969 years, in bold (Genesis 5:27) | التكوين 5: 27 — «فكانت كل ايام متوشالح تسع مئة وتسعا وستين سنة ومات» من التفسير: قيل في سفر التكوين: "عاش أخنوخ خمسا وستين سنة وولد متوشالح، وسار أخنو… |
| 15 | Who betrayed Jesus? | fact | ◐ Mark 14 on Gethsemane; Judas further on | ✓ Judas (the dictionary), then John 18:5 | ✓ Judas (the dictionary), then John 18:5 | ✓ Judas (the dictionary), then John 18:5 | Judas: The evil of his nature probably gradually unfolded itself till “Satan entered into him” ( John 13:27 ), and he betrayed our Lord (18:3). (Easto… |
| 16 | Explain John 3:16 | verse | ◐ the verse, then the explanation of verse 14 (the bronze serpent) | ✓ the verse, then "not because of weakness … but because God loved the world" | ✓ the verse, then "not because of weakness … but because God loved the world" | ✓ the verse, then "not because of weakness … but because God loved the world" | John 3:16 — “For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting l… |
| 17 | ما معنى «في البدء كان الكلمة» (يو 1: 1)؟ | verse | ◐ the verse, then the verses of the section quoted again | ✓ the verse, then "in the beginning" before creation: the Word is eternal | ✓ the verse, then "in the beginning" before creation: the Word is eternal | ✓ the verse, then "in the beginning" before creation: the Word is eternal | يوحنا 1: 1 — «في البدء كان الكلمة والكلمة كان عند الله وكان الكلمة الله.» " في البدء": بدأ سفر التكوين بعبارة "في البدء خلق الله"، أي أنه يتكلم عن بدا… |
| 18 | What does "I am the bread of life" mean? | verse | ✗ John 6 on the miracle of the loaves; not the saying | ✓ John 6:35, then Fr. Malaty: not bodily bread; the life given through His holy Body | ✓ John 6:35, then Fr. Malaty: Christ declares His divinity, whoever comes to Him will never hunger; not corporeal bread | ✓ John 6:35, then Fr. Malaty: Christ declares His divinity, whoever comes to Him will never hunger; not corporeal bread | John 6:35 — “And Jesus said unto them, I am the bread of life: he that cometh to me shall never hunger; and he that believeth on me shall never thirst… |
| 19 | اشرح متى 5: 3 «طوبى للمساكين بالروح» | verse | ✓ poverty in spirit is the life of humility | ✓ the verse, then humility is the entrance to the Kingdom | ✓ the verse, then humility is the entrance to the Kingdom | ✓ the verse, then humility is the entrance to the Kingdom | متى 5: 3 — «طوبى للمساكين بالروح. لان لهم ملكوت السموات.» إن كان الكبرياء هو أساس كل سقطة فينا، فإن التواضع أو مسكنة الروح هو مدخلنا للملكوت: " طوبى ل… |
| 20 | What is Romans 8 about? | chapter | ✗ Acts 22 | ✓ title and parts of the chapter (Fr. Malaty) | ✓ title and parts of the chapter (Fr. Malaty) | ✓ title and parts of the chapter (Fr. Malaty) | Romans 8 — The law of the Spirit and the righteousness of the Lord Jesus Christ Its parts: 1. The Lord Jesus Christ and the Law of the Spirit 2. The R… |
| 21 | ما موضوع الأصحاح الخامس عشر من إنجيل لوقا؟ | chapter | ✗ Luke 3 ("the fifteenth year of Tiberius") | ✓ the three parables, with their verses (Church Encyclopedia) | ✓ the three parables, with their verses (Church Encyclopedia) | ✓ the three parables, with their verses (Church Encyclopedia) | لوقا 15 — أمثال الخروف الضال والدرهم المفقود والابن الضال وأقسامه: 1. مثل الخروف الضال (ع1-7) 2. مثل الدرهم المفقود (ع8-10) 3. مثل الابن الضال (ع11-32… |
| 22 | Why do Coptic Orthodox Christians fast on Wednesdays and Fridays? | Coptic practice | ✗ Job's commemoration on Wednesday of Holy Week | ◐ the days of the betrayal and of the burial (a note in the Didache); Friday as the Crucifixion not said | ✓ the fourth and sixth days: the former on account of His being betrayed, the latter of His passion (Apostolic Constitutions) | ✓ the fourth and sixth days: the former on account of His being betrayed, the latter of His passion (Apostolic Constitutions) | But He commanded us to fast on the fourth and sixth days of the week; the former on account of His being betrayed, and the latter on account of His pa… |
| 23 | لماذا نصلي الأجبية سبع مرات في اليوم؟ | Coptic practice | ✓ David prayed seven times a day; the Church arranged the seven hours | ✓ "seven times a day do I praise thee" (Ps 119:164), the Church's order of the hours | ✓ "seven times a day do I praise thee" (Ps 119:164), the Church's order of the hours | ✓ "seven times a day do I praise thee" (Ps 119:164), the Church's order of the hours | وقد رتبت الكنيسة الصلوات السبع اليومية، كما هو مدون في الأجبية بإرشاد إلهي حسب قول المرنم "سبع مرات في النهار سبحتك على أحكام عدلك" (مز164:119). (الأن… |
| 24 | What does the Church teach about the Eucharist in John 6? | doctrine | ✗ James 3 on teaching | ◐ St. Augustine in Fr. Malaty: the sanctified food is body and blood; right, but the sentence is broken by the edition’s line breaks | ◐ St. Augustine in Fr. Malaty: the sanctified food is body and blood; right, but the sentence is broken by the edition’s line breaks | ◐ St. Augustine in Fr. Malaty: the sanctified food is body and blood; right, but the sentence is broken by the edition’s line breaks | This is what we learned that the food sanctified by the prayer which is His words; this food that enlivens our; body and blood through transmutation f… |
| 25 | لماذا تعمد الكنيسة الأطفال؟ | Coptic practice | ✓ Fr. Fekry: infant baptism, all have sinned (Rom 3:12) | ✓ the Church received from the Apostles the tradition of baptizing little children, because of the stain of sin in everyone | ✓ the reason: baptism is given for the remission of sins, so by the Church’s tradition also to infants (Anba Raphael, quoting Origen) | ✓ the reason: baptism is given for the remission of sins, so by the Church’s tradition also to infants (Anba Raphael, quoting Origen) | إلى هذه الأشياء يمكن أن يضاف السبب الذي من أجله هي مطلوبة (المعمودية)، لأن معمودية الكنيسة تعطى من أجل مغفرة الخطايا، أنه، حسب تقليد الكنيسة، أن المعم… |
| 26 | Why is the Virgin Mary called Theotokos? | doctrine | ✗ Luke 1, St. Cyril praising the Virgin; not why Theotokos | ◐ St. John Cassian: she is Theotokos, Mother of God, not only Mother of Christ; the reason (her Son is God) is the chapter's title, not the opening | ✓ since Christ is God, the Virgin is the Mother of God (Pope Shenouda, Comparative Theology) | ✓ since Christ is God, the Virgin is the Mother of God (Pope Shenouda, Comparative Theology) | Since Christ is God (1John.1); (Rom.9: 5); (John.20: 28), therefore the Virgin is the Mother of God. Since Christ is the Lord, according to Elizabeth'… |
| 27 | ما معنى الثالوث القدوس؟ | doctrine | ◐ Jude's introduction mentions the Father, Son and Holy Spirit in practical life | ◐ praying to each Person of the Holy Trinity (Pope Shenouda); not a definition | ✓ the dictionary: the Creed, one God, the Father, the Son and the Holy Spirit, one essence | ✓ the dictionary: the Creed, one God, the Father, the Son and the Holy Spirit, one essence | الثَّالُوث الأَقْدَس: عرف قانون الإيمان هذه العقيدة بالقول "نؤمن باله واحد الآب والابن والروح القدس اله واحد جوهر واحد متساوين في القدرة والمجد". في ط… |
| 28 | What is the blasphemy against the Holy Spirit? | doctrine | ◐ Matthew 12: the Pharisees blasphemed; the sin not explained in the opening | ✓ obstinate rejection of the Gospel, unpardonable (the dictionary), Mark 3:29 | ✓ obstinate rejection of the Gospel, unpardonable (the dictionary), Mark 3:29 | ✓ obstinate rejection of the Gospel, unpardonable (the dictionary), Mark 3:29 | Blasphemy against the Holy Ghost ( Matt. 12:31, 32; Mark 3:28, 29; Luke 12:10 ) is regarded by some as a continued and obstinate rejection of the gosp… |
| 29 | لماذا تجسد ابن الله؟ | doctrine | ✓ Fr. Fekry: the Son became incarnate to restore the image | ✓ to restore the image as God willed it, and gather believers into one Body (Fr. Fekry, Colossians 1) | ✓ to restore the image as God willed it, and gather believers into one Body (Fr. Fekry, Colossians 1) | ✓ to restore the image as God willed it, and gather believers into one Body (Fr. Fekry, Colossians 1) | وتجسد ابن الله ليعيد الصورة كما أرادها الله، وليتمجد اسم الله. وكان أن تجسد المسيح ليجمع من قبلوه في جسد واحد هو رأسه، وهذا الجسد أي الكنيسة تقدم الخض… |
| 30 | Who wrote the book of Revelation, and where was he when he wrote it? | book fact | ✗ the difficulty of the Book of Revelation | ✓ St. John the Evangelist; Patmos, in exile (1:9); about A.D. 95 | ✓ St. John the Evangelist; Patmos, in exile (1:9); about A.D. 95 | ✓ St. John the Evangelist; Patmos, in exile (1:9); about A.D. 95 | The early Church unanimously agreed that the writer of the Book is St. John the Evangelist (Fr. Tadros Y. Malaty, Revelation — introduction) In a smal… |

## 16 more questions

Written with the 30 and run before the first pass; run again midway, and the general faults they showed were fixed, so they are not a clean test.

| | Before | First pass | Second pass | Third pass |
|---|---|---|---|---|
| ✓ answered correctly in the opening | 3 | 15 | 16 | 16 |
| ◐ partly, or not first | 5 | 1 | 0 | 0 |
| ✗ wrong or not answered | 8 | 0 | 0 | 0 |
| automatic check: expected words in the first 400 letters | 7/16 | 15/16 | 15/16 | 15/16 |

| # | Question | Kind | Before | First pass | Second pass | Third pass | Opening of the answer now |
|---|---|---|---|---|---|---|---|
| 101 | Who was Moses' brother? | fact | ✗ Deuteronomy 33 blessings | ✓ Aaron, born three years before his brother Moses (the dictionary) | ✓ Aaron, born three years before his brother Moses (the dictionary) | ✓ Aaron, born three years before his brother Moses (the dictionary), then Leviticus 16:2 (“Speak unto Aaron thy brother”) | Aaron: He was born in Egypt three years before his brother Moses, and a number of years after his sister Miriam (2:1, 4; 7:7). (Easton's Bible Diction… |
| 102 | أين ولد السيد المسيح؟ | fact | ✗ Mark 9, Christ takes a child | ✓ بيت لحم, in bold (Matthew 2:1) | ✓ بيت لحم, in bold (Matthew 2:1); another sentence of Fr. Malaty after it | ✓ بيت لحم, in bold (Matthew 2:1); another sentence of Fr. Malaty after it | متى 2: 1 — «ولما ولد يسوع في بيت لحم اليهودية في ايام هيرودس الملك اذا مجوس من المشرق قد جاءوا الى اورشليم» من التفسير: أعلن جمهور الأنبياء ولادة المس… |
| 103 | How many days did it rain in the flood? | fact | ◐ Genesis 7: "the figure 40 refers to the days of our life" | ✓ forty days and forty nights (Genesis 7:12) | ✓ forty days and forty nights, in bold (Genesis 7:12) | ✓ forty days and forty nights, in bold (Genesis 7:12) | Genesis 7:12 — “And the rain was upon the earth forty days and forty nights.” |
| 104 | من هو كاتب سفر أعمال الرسل؟ | book fact | ✓ Fr. Lamey: St. Luke wrote the Gospel and Acts | ✓ St. Luke (Church Encyclopedia, introduction) | ✓ St. Luke (Church Encyclopedia, introduction) | ✓ St. Luke (Church Encyclopedia, introduction) | هو القديس لوقا ولكن لتواضعه لم يشير إلى نفسه كثيرا، ولم يختمه مثل باقي الأسفار بآمين، لأن السنكسار يأتي بعهده وهو تاريخ الكنيسة الممتد بعد سفر الأعمال… |
| 105 | Who was thrown into the lions' den? | fact | ✓ the lions' den where Daniel was thrown | ✓ Daniel, in bold | ✓ Daniel, in bold (Daniel 6:16), then Fr. Malaty on Daniel 6 | ✓ Daniel, in bold (Daniel 6:16), then Fr. Malaty on Daniel 6 | Daniel 6:16 — “Then the king commanded, and they brought Daniel, and cast him into the den of lions. Now the king spake and said unto Daniel, Thy God … |
| 106 | كم عدد أسباط إسرائيل؟ | fact | ◐ 1 Chronicles 7, the tribes listed; no number | ✓ twelve, in bold (Joshua 3:12), and the dictionary | ✓ twelve, in bold (Joshua 3:12), then Joshua 4:4 | ✓ twelve, in bold (Joshua 3:12), then Joshua 4:4 | يشوع 3: 12 — «فالآن انتخبوا اثني عشر رجلا من اسباط اسرائيل رجلا واحدا من كل سبط.» يشوع 4: 4 — «فدعا يشوع الاثني عشر رجلا الذين عيّنهم من بني اسرائيل ر… |
| 107 | What is the meaning of Emmanuel? | who/what | ✗ 2 Kings 16, Ahaz | ✓ God with us (the dictionary), Matthew 1:23 | ✓ God with us (the dictionary), Matthew 1:23 | ✓ God with us (the dictionary), Matthew 1:23 | Emmanuel: God with us, Matt. 1:23 ). (Easton's Bible Dictionary) Matthew 1:23 — “Behold, a virgin shall be with child, and shall bring forth a son, an… |
| 108 | اشرح يوحنا 14: 6 | verse | ✓ the verse and Fr. Malaty's explanation | ✓ the verse, then Fr. Malaty: He is the way, the truth and the life | ✓ the verse, then Fr. Malaty: He is the way, the truth and the life | ✓ the verse, then Fr. Malaty: He is the way, the truth and the life; Fr. Fekry’s part after it is now on this verse (it quoted another) | يوحنا 14: 6 — «قال له يسوع انا هو الطريق والحق والحياة. ليس احد يأتي الى الآب الا بي.» هو الطريق، نؤمن به فنثبت فيه وهو فينا لينطلق بنا إلى حضن الآب، … |
| 109 | Who was the mother of John the Baptist? | fact | ◐ Luke 7, John leaped in his mother's womb; her name not given | ✓ Elisabeth (the dictionary) | ✓ Elisabeth (the dictionary) | ✓ Elisabeth (the dictionary) | Elisabeth: God her oath, the mother of John the Baptist ( Luke 1:5 ). She was a descendant of Aaron. (Easton's Bible Dictionary: Elisabeth) |
| 110 | من هو نيقوديموس؟ | who/what | ◐ John 3 introduction about Nicodemus' visit | ✓ a Pharisee, a member of the Sanhedrin (the dictionary), John 3:1 | ✓ a Pharisee, a member of the Sanhedrin (the dictionary), John 3:1 | ✓ a Pharisee, a member of the Sanhedrin (the dictionary), John 3:1 | نِيقُودِيمُوس: اسم يوناني معناه "المنتصر على الشعب" وهو فريسي وعضو في السنهدريم، وكان واحدا من رؤساء اليهود، جاء إلى المسيح في الليل (حتى لا يراه أحد)… |
| 111 | What is 1 Corinthians 13 about? | chapter | ✗ 2 Corinthians' introduction | ✓ a praise of love, and its parts (Fr. Malaty) | ✓ a praise of love, and its parts (Fr. Malaty) | ✓ a praise of love, and its parts (Fr. Malaty) | 1 Corinthians 13 — A praise of love Its parts: 1. Love controls all spiritual gifts 2. How exalted is love! This chapter is considered as the most ama… |
| 112 | لماذا نرسم علامة الصليب؟ | Coptic practice | ◐ "let us sign the cross…" (how, not why) | ◐ St. Cyril: sign the cross boldly on everything (how and when, the why only implied) | ✓ the body is signed with the cross that the soul may be strengthened (Fr. Malaty quoting Tertullian), then the early Christians’ use of it | ✓ the body is signed with the cross that the soul may be strengthened (Fr. Malaty quoting Tertullian), then the early Christians’ use of it | الجسد يرشم بعلامة (الصليب) لكي تتقوى النفس. الجسد يظلل بوضع الأيدي لكي تستنير النفس بالروح (القدس)!]. (القمص تادرس يعقوب ملطي، العدد 19) من كتب الكنيس… |
| 113 | Why do Orthodox Christians ask the saints to intercede for them? | Coptic practice | ✗ Genesis 18, Abraham's intercession | ✓ it rests on belief in the life to come and the communion of heaven and earth (Pope Shenouda) | ✓ it rests on belief in the life to come and the communion of heaven and earth (Pope Shenouda) | ✓ it rests on belief in the life to come and the communion of heaven and earth (Pope Shenouda) | (a) Asking the intercession of the saints implies belief in the life to come; belief that the departed are still living and have their work to perform… |
| 114 | كم سنة تاه بنو إسرائيل في البرية؟ | fact | ✗ Deuteronomy 1: they stayed in Kadesh many days | ✓ forty years, in bold (the dictionary), Numbers 32:13 | ✓ forty years, in bold (the dictionary), Numbers 32:13 | ✓ forty years, in bold (the dictionary), Numbers 32:13 | وقد تاه بنو إسرائيل في البرية أربعين سنة. وجرب المسيح أربعين يوما. (قاموس الكتاب المقدس: العَدد \| الأعداد \| الأرقام في الكتاب المقدس) العدد 32: 13 —… |
| 115 | Who killed Goliath? | fact | ✗ David becomes Saul's son-in-law | ✓ David, in bold (the dictionary), 1 Samuel 21:9 | ✓ David, in bold (the dictionary), 1 Samuel 21:9 | ✓ David, in bold (the dictionary), 1 Samuel 21:9 | Elah: (1.) Valley of, where the Israelites were encamped when David killed Goliath ( 1 Sam. 17:2, 19 ). It was near Shochoh of Judah and Azekah (17:1)… |
| 116 | ما معنى كلمة الإنجيل؟ | who/what | ✗ Mark 1, "repent and believe the Gospel" | ✓ from the Greek "good news" (the dictionary) | ✓ from the Greek "good news" (the dictionary) | ✓ from the Greek "good news" (the dictionary) | الإِنْجيل: من اللفظ اليوناني أونجليون ومعناه "خبر طيب" وقد أوجز الإنجيل في ( يو 3: 16 ) في أن الله أرسل ابنه الوحيد لخلاص المؤمنين. والنقط الرئيسية في… |

## 12 fresh questions

Written after the first pass and run once then (the "First pass" column, a clean test). The second pass worked on their misses, so its column is not a clean test.

| | First pass | Second pass | Third pass |
|---|---|---|---|
| ✓ answered correctly in the opening | 6 | 11 | 11 |
| ◐ partly, or not first | 1 | 1 | 1 |
| ✗ wrong or not answered | 5 | 0 | 0 |
| automatic check: expected words in the first 400 letters | 6/12 | 11/12 | 11/12 |

| # | Question | Kind | First pass | Second pass | Third pass | Opening of the answer now |
|---|---|---|---|---|---|---|
| 201 | Who was the father of John the Baptist? | fact | ✗ Mark 6:14, Herod hears of John; Zacharias not named | ✓ Zacharias, in bold (the dictionary’s entry on John the Baptist) | ✓ Zacharias, in bold (the dictionary’s entry on John the Baptist) | John the Baptist: His father, Zacharias, was a priest of the course of Abia ( 1 Chr. 24:10 ), and his mother, Elisabeth, was of the daughters of Aaron… |
| 202 | How many sons did Jacob have? | fact | ✗ Genesis 34:25, two of the sons of Jacob | ✓ twelve, in bold (Genesis 35:22: “the sons of Jacob were twelve”) | ✓ twelve, in bold (Genesis 35:22: “the sons of Jacob were twelve”) | Genesis 35:22-24 — “And it came to pass, when Israel dwelt in that land, that Reuben went and lay with Bilhah his father’s concubine: and Israel heard… |
| 203 | Where did Jesus turn water into wine? | fact | ✓ Cana of Galilee (John 4:46) | ✓ Cana of Galilee (John 4:46) | ✓ Cana of Galilee (John 4:46) | John 4:46 — “So Jesus came again into Cana of Galilee, where he made the water wine. And there was a certain nobleman, whose son was sick at Capernaum… |
| 204 | Who wrote the Epistle of James? | book fact | ◐ three men called James (Fr. Malaty, introduction); which one wrote it is not said first | ◐ three men called James (Fr. Malaty, introduction); which one wrote it is not said first | ◐ three men called James (Fr. Malaty, introduction); which one wrote it is not said first | In the New Testament, there were three persons called James. James the son of Zebedee: (Matthew10: 2), one of the twelve disciples and the brother of … |
| 205 | What is Psalm 23 about? | chapter | ✓ the psalm of the Shepherd, and its parts (Fr. Malaty) | ✓ the psalm of the Shepherd, and its parts (Fr. Malaty) | ✓ the psalm of the Shepherd, and its parts (Fr. Malaty) | Psalms 23 — Psalm 23 Its parts: 1. PSALM OF THE SHEPHERD Or PSALM OF THE PARACLETE 2. A praise of trust 3. A royal liturgical psalm 4. Its relationshi… |
| 206 | Why did Jesus weep at the tomb of Lazarus? | doctrine | ✗ a note from a Church history on Adoptionism | ✓ His tears were a testimony of how much He loved Lazarus (Fr. Malaty on John 11:35) | ✓ His tears were a testimony of how much He loved Lazarus (Fr. Malaty on John 11:35) | The crowds saw in the Lord’s tears a living testimony of how much the loved Lazarus. St. John Chrysostom observes that every thing the Lord did was in… |
| 207 | من هي أم صموئيل النبي؟ | fact | ✓ حنة, wife of Elkanah (the dictionary) | ✓ حنة, wife of Elkanah (the dictionary) | ✓ حنة, wife of Elkanah (the dictionary) | حَنَّة زوجة ألقانة: اسم عبري معناه "حنان", "حنون", "نعمة". إحدى زوجتي ألقانة كانت محبوبة لدى زوجها, ولذلك تعرضت لمضايقات ضرتها. ولما كانت عاقرا نذرت أ… |
| 208 | كم كان عمر موسى عندما مات؟ | fact | ✗ he was 40 when he left Pharaoh’s house; 120 (Deut 34:7) not found | ✓ 120 years, in bold (Deuteronomy 34:7) | ✓ 120 years, in bold (Deuteronomy 34:7) | التثنية 34: 7 — «وكان موسى ابن مئة وعشرين سنة حين مات ولم تكلّ عينه ولا ذهبت نضارته» |
| 209 | أين صلب السيد المسيح؟ | fact | ✗ a passage on the Jews in North Africa | ✓ the place called Golgotha / جمجمة, in bold (Luke 23:33), then John 19:17 | ✓ the place called Golgotha / جمجمة, in bold (Luke 23:33), then John 19:17 | لوقا 23: 33 — «ولما مضوا به الى الموضع الذي يدعى جمجمة صلبوه هناك مع المذنبين واحدا عن يمينه والآخر عن يساره.» يوحنا 19: 17 — «فخرج وهو حامل صليبه الى… |
| 210 | من هو كاتب سفر الرؤيا؟ | book fact | ✓ يوحنا الحبيب (Church Encyclopedia, introduction) | ✓ يوحنا الحبيب (Church Encyclopedia, introduction) | ✓ يوحنا الحبيب (Church Encyclopedia, introduction) | هو يوحنا الحبيب تلميذ المسيح، أحد الإثنى عشر تلميذا بدليل: إجماع القديسين والمؤرخين في القرون الأولى. (الموسوعة الكنسية، رؤيا يوحنا — مقدمة السفر) |
| 211 | ما معنى كلمة هللويا؟ | who/what | ✓ a Hebrew phrase meaning "praise Yah" (the dictionary) | ✓ a Hebrew phrase meaning "praise Yah" (the dictionary) | ✓ a Hebrew phrase meaning "praise Yah" (the dictionary) | هلِّلُويا: كلمة الليلويا عبارة عبرانية معناها "سبحو يهوه " عبارة للتسبيح والحمد للرب، كانت توضع في مطلع المزامير والأغاني أو في خاتمها. ومن المزامير ا… |
| 212 | لماذا نصوم الصوم الكبير أربعين يوما؟ | Coptic practice | ✓ it is "our Lord’s fast": our Lord Jesus Christ fasted it (forty days) | ✓ it is "our Lord’s fast": our Lord Jesus Christ fasted it (forty days) | ✓ it is "our Lord’s fast": our Lord Jesus Christ fasted it (forty days) | للصوم الأربعيني الكبير مكانة خاصة في كنيستنا، فهو أقدس أيام السنة، ونقول عنه إنه صوم سيدي، لأن سيدنا يسوع المسيح قد صامه، لذا فهو من الأصوام الهامة في… |

## 12 more unseen questions (second set)

Written before the second pass changed anything (commit e99f0f6a), and run once when it was done (the "Second pass" column, a clean test). The third pass worked on their misses, so its column is not a clean test.

| | Second pass | Third pass |
|---|---|---|
| ✓ answered correctly in the opening | 8 | 11 |
| ◐ partly, or not first | 1 | 1 |
| ✗ wrong or not answered | 3 | 0 |
| automatic check: expected words in the first 400 letters | 9/12 | 11/12 |

| # | Question | Kind | Second pass | Third pass | Opening of the answer now |
|---|---|---|---|---|---|
| 301 | Who was the wife of Abraham? | fact | ✗ Milcah, the wife of Nahor (Genesis 24:15); Sarah not given: “Sarah his wife” is not read as “the wife of Abraham” | ✓ Sarah, in bold (Genesis 20:2: “Abraham said of Sarah his wife”), then Genesis 49:31 | Genesis 20:2 — “And Abraham said of Sarah his wife, She is my sister: and Abimelech king of Gerar sent, and took Sarah.” From the explanations: Abraha… |
| 302 | كم سنة ملك داود؟ | fact | ✓ forty years, in bold (1 Kings 2:11), then 2 Samuel 5:4 | ✓ forty years, in bold (1 Kings 2:11), then 2 Samuel 5:4 | الملوك الأول 2: 11 — «وكان الزمان الذي ملك فيه داود على اسرائيل اربعين سنة. في حبرون ملك سبع سنين وفي اورشليم ملك ثلاثا وثلاثين سنة.» صموئيل الثاني 5:… |
| 303 | Where did Moses receive the Ten Commandments? | fact | ✗ Egypt, from a sentence on the ten plagues; Sinai is in the verse after the one that names the Ten Commandments | ✓ Sinai, in bold (Exodus 34:28-29: the ten commandments written there, then “Moses came down from mount Sinai with the two tables”) | Exodus 34:28-29 — “And he was there with the LORD forty days and forty nights; he did neither eat bread, nor drink water. And he wrote upon the tables… |
| 304 | كم يوما كان يونان في بطن الحوت؟ | fact | ✓ three days and three nights, in bold (Matthew 12:40), then Pope Shenouda on Jonah 2 | ✓ three days and three nights, in bold (Matthew 12:40), then Pope Shenouda on Jonah 2 | متى 12: 40 — «لانه كما كان يونان في بطن الحوت ثلاثة ايام وثلاث ليال هكذا يكون ابن الانسان في قلب الارض ثلاثة ايام وثلاث ليال» من التفسير: كان يونان في… |
| 305 | How many loaves did Jesus use to feed the five thousand? | fact | ✓ five barley loaves, in bold (the dictionary, John 6:9) | ✓ five barley loaves, in bold (the dictionary, John 6:9) | Our Lord fed five thousand with “five barley loaves and two small fishes” ( John 6:9 ). (Easton's Bible Dictionary: Barley) From the explanations: Aft… |
| 306 | ما معنى اسم بطرس؟ | who/what | ✓ the dictionary: a Hebrew name meaning “rock” or “stone”; Cephas | ✓ the dictionary: a Hebrew name meaning “rock” or “stone”; Cephas | القديس الشهيد بُطْرُس الرسول: اسم عبري معناه "صخرة" أو "حجر" وكان هذا الرسول يسمى أولا سمعان واسم أبيه يونا ( مت 16: 17 ) واسم أخيه أندراوس، واسم مدين… |
| 307 | Where was the Epistle to the Philippians written? | book fact | ✓ in bonds in Rome, about A.D. 62 (the dictionary’s article on the epistle) | ✓ in bonds in Rome, about A.D. 62 (the dictionary’s article on the epistle) | Was written by Paul during the two years when he was “in bonds” in Rome ( Phil. 1:7-13 ), probably early in the year A.D. 62 or in the end of 61. (Eas… |
| 308 | ما موضوع المزمور 51؟ | chapter | ✓ the accepted repentance, and its parts; written when Nathan came to David (Church Encyclopedia) | ✓ the accepted repentance, and its parts; written when Nathan came to David (Church Encyclopedia) | المزامير 51 — التوبة المقبولة وأقسامه: 1. اعتراف وطلب الرحمة (ع1-9) 2. التجديد والخدمة (ع10-13) 3. الاتضاع والتسبيح (ع14-17) 4. العبادة المقبولة (ع18،… |
| 309 | Explain Matthew 11:28 | verse | ◐ the verse, then Fr. Malaty on the verses before it (the proud are heavy with their ego); not the rest He gives | ✓ the verse, then Fr. Malaty on this verse: St. Ambrose on the Lord’s call to those who labour to come to their rest, out of His tenderness | Matthew 11:28 — “Come unto me, all ye that labour and are heavy laden, and I will give you rest.” St. Ambrosios comments on the Lord Jesus’ call to th… |
| 310 | لماذا بكى بطرس بكاءً مرًا؟ | fact | ✓ Christ looked at him with the reproach of love; Peter felt his weakness and ingratitude in denying Him (Church Encyclopedia, Luke 22:62) | ✓ Christ looked at him with the reproach of love; Peter felt his weakness and ingratitude in denying Him (Church Encyclopedia, Luke 22:62) | نظر بعتاب الحب لينبهه إلى الخطية التي سقط فيها ليتوب، ولم يحتمل بطرس محبة المسيح المشعة عليه من عينيه فخرج خارج البيت وبكى بكاء شديدا، شاعرا بضعفه وجح… |
| 311 | Why do Copts face east when they pray? | Coptic practice | ✗ an unrelated Coptic tradition (blessing a new house); “Copts” is weighed as a word the answer must hold | ◐ Pope Shenouda: “We pray facing toward the East because the East has become a symbol to us …”; the reason in general only, what the East stands for (light, Paradise, the Second Coming) is not in the answer | We pray facing toward the East because the East has become a symbol to us since it directs our hearts to many precious contemplation. (H.H. Pope Sheno… |
| 312 | ما هو سر الميرون؟ | Coptic practice | ✓ the sacrament in which we receive the indwelling of the Holy Spirit, as by the laying on of the apostles’ hands (Pope Shenouda) | ✓ the sacrament in which we receive the indwelling of the Holy Spirit, as by the laying on of the apostles’ hands (Pope Shenouda) | وهنا ننال سكنى الروح القدس فينا في سر الميرون: وكان المؤمنون في بداية العصر الرسولي ينالون الروح القدس بوضع أيدي الرسل: (البابا شنوده الثالث، الروح ال… |

## 12 more unseen questions (third set)

Written before the third pass changed anything (commit 93048465), and run once when it was done; nothing was changed after.

✓ 8, ◐ 1, ✗ 3 of 12; automatic check 9/12.

| # | Question | Kind | Answer (built-in) | Opening of the answer |
|---|---|---|---|---|
| 401 | Who was the husband of Ruth? | fact | ✓ Boaz (the dictionary: “the husband of Ruth”) | Boaz: (1.) The husband of Ruth, a wealthy Bethlehemite. By the “levirate law” the duty devolved on him of marrying Ruth the Moabitess ( Ruth 4:1-13 ).… |
| 402 | من هي زوجة إسحق؟ | fact | ✓ رفقة, in bold (Fr. Fekry, Genesis 24), then Genesis 25:20 (Isaac took Rebekah to wife) | وإرسال كبير بيت إبراهيم لإحضار رفقة زوجة لإسحق من مدينة ناحور بحاران فيشير إلى عمل الروح القدس الذي اجتذب الأمم من أرضهم الشريرة (عبادتهم للأوثان) ليق… |
| 403 | Where was Paul converted? | fact | ✗ Troas: Luke was “converted by Paul” there (the dictionary’s entry on Luke); not Paul’s own conversion on the way to Damascus | Luke: It is probable that he was a physician in Troas, and was there converted by Paul, to whom he attached himself. (Easton's Bible Dictionary: Luke)… |
| 404 | كم يوما ظهر المسيح لتلاميذه بعد القيامة؟ | fact | ✗ “the third day” (Matthew 16:21, the Passion foretold); not the forty days of Acts 1:3 | متى 16: 21 — «من ذلك الوقت ابتدأ يسوع يظهر لتلاميذه انه ينبغي ان يذهب الى اورشليم ويتألم كثيرا من الشيوخ ورؤساء الكهنة والكتبة ويقتل وفي اليوم الثالث … |
| 405 | Who was Barnabas? | who/what | ✓ the dictionary: son of consolation, Joses, a Levite of Cyprus; Acts 4:36 | Barnabas: Son of consolation, the surname of Joses, a Levite ( Acts 4:36 ). His name stands first on the list of prophets and teachers of the church a… |
| 406 | من هو زكا؟ | who/what | ✓ the dictionary: a rich Jew of Jericho, chief of the tax collectors (Luke 19) | زَكَّا العَشَّار، رَئِيس الْعَشَّارِين: ربما كان اسم عبري اختصارا " زكريا " ( لو 19: 1-10 )، وهو رجل من أغنياء اليهود في أريحا ورئيس لجباة الضرائب هنا… |
| 407 | من كاتب سفر الخروج؟ | book fact | ✓ Moses the prophet (Church Encyclopedia, introduction) | أ - كاتبه هو موسى النبي بدليل: أسلوبه: هو نفس أسلوب سفر التكوين وامتداد له، إذ يبدأ بواو العطف "وهذه أسماء..." (الموسوعة الكنسية، الخروج — مقدمة السفر… |
| 408 | To whom was the Epistle to the Galatians written? | book fact | ◐ the dictionary’s article on the epistle: its purpose (recalling the Galatians to the gospel); “the churches of Galatia” (Galatians 1:2) is not said | This epistle was written for the purpose of counteracting this Judaizing tendency, and of recalling the Galatians to the simplicity of the gospel, and… |
| 409 | What is Isaiah 53 about? | chapter | ✓ the crucified Christ, and its parts: the cross as mystery, as shame, as redemption (Fr. Malaty) | Isaiah 53 — The crucified Christ Its parts: 1. The cross as an exalted mystery 2. The cross as shame and disgrace 3. The cross as redemption and salva… |
| 410 | اشرح يوحنا 11: 25 | verse | ✓ the verse, then the Church Encyclopedia: the resurrection is in Him now; whoever believes in Him lives (eternal life) | يوحنا 11: 25 — «قال لها يسوع انا هو القيامة والحياة. من آمن بي ولو مات فسيحيا.» والقيامة ممكنة في أي وقت بحسب مشيئته وقدرته، وليست في اليوم الأخير فقط… |
| 411 | لماذا نصوم صوم نينوى؟ | Coptic practice | ✓ the fast of Nineveh is the fast of repentance (Pope Shenouda, Jonah 4), then Jonah 3:5 | نحن الآن نتذكر صوم نينوى، ونعتبره صوم التوبة. فليتنا نتوب بأية طريقة، سواء طريقة أهل نينوى، أو طريقة ركاب السفينة أو طريقة يونان. (البابا شنوده الثالث… |
| 412 | Why was Jesus baptized? | doctrine | ✗ a note on the feast of the Epiphany (St. Gregory of Nyssa); not why He was baptized | That is, for the Festival of the Epiphany or Theophany, when the Eastern Church commemorates especially the Baptism of our Lord. (St. Gregory of Nyssa… |

## The AI answers' check, on typical mistakes

| | Mistake | The engine wrote | The reader sees |
|---|---|---|---|
| 1 | quoted verse, wrong reference (English) | He also said, “I am the light of the world” (John 6:12). | He also said, “I am the light of the world” (John 8:12). |
| 2 | verse that does not exist (English) | Paul writes in Romans 8:99 that nothing can separate us from the love of God. | Paul writes in Romans 8 that nothing can separate us from the love of God. |
| 3 | misquoted verse (English) | The Lord said, “Blessed are the meek, for they shall be fed with honey” (Matthew 5:5). | The Lord said, “Blessed are the meek: for they shall inherit the earth” (Matthew 5:5). |
| 4 | quoted verse, wrong psalm (English) | As it is written, “The Lord is my shepherd; I shall not want” (Psalm 24:1). | As it is written, “The Lord is my shepherd; I shall not want” (Psalms 23:1). |
| 5 | a word added to a verse (English) | He that sat upon the throne said, “Behold, I make all things new and glorious” (Revelation 21:5). | He that sat upon the throne said, “And he that sat upon the throne said, Behold, I make all things new. And he said unto me, Write: for these words are true and faithful” (Revelation 21:5). |
| 6 | another translation, right verse (English) | “For God so loved the world that He gave His only begotten Son, that whoever believes in Him should not perish but have everlasting life” (John 3:16). | “For God so loved the world that He gave His only begotten Son, that whoever believes in Him should not perish but have everlasting life” (John 3:16). |
| 7 | chapter that does not exist (English) | In Revelation 23:4 we read of the new heaven and the new earth. | In Revelation we read of the new heaven and the new earth. |
| 8 | Arabic in an English answer (English) | The Church calls the Virgin Mary Theotokos (والدة الإله), the Mother of God. | The Church calls the Virgin Mary Theotokos, the Mother of God. |
| 9 | quoted verse, wrong reference (Arabic) | وقال أيضًا: «أنا هو الراعي الصالح» (يو 3: 16). | وقال أيضًا: «أنا هو الراعي الصالح» (يوحنا 10: 11). |
| 10 | verse that does not exist (Arabic) | كما هو مكتوب (رو 8: 70) لا شيء يفصلنا عن محبة الله. | كما هو مكتوب (رومية 8) لا شيء يفصلنا عن محبة الله. |
| 11 | right verse, right reference (Arabic) | «طوبى للمساكين بالروح لأن لهم ملكوت السماوات» (مت 5: 3). | «طوبى للمساكين بالروح لأن لهم ملكوت السماوات» (مت 5: 3). |
| 12 | English in an Arabic answer (Arabic) | تدعو الكنيسة العذراء مريم والدة الإله (Theotokos) لأن الذي ولدته هو الله الكلمة المتجسد. | تدعو الكنيسة العذراء مريم والدة الإله لأن الذي ولدته هو الله الكلمة المتجسد. |
