# Bible Helper: answering the question that was asked

Audit and rework of the "Ask Bible" / Bible Helper answers, 2026-10-21. The user asked that the Helper "answer the
questions correctly and exactly, not just pull data from explanations".

## Results

| Questions | Before: ✓ / ◐ / ✗ | After: ✓ / ◐ / ✗ |
|---|---|---|
| The 30 audit questions (Arabic and English) | 5 / 11 / 14 | **25 / 4 / 1** |
| 16 more, written with the 30 | 3 / 5 / 8 | **15 / 1 / 0** |
| 12 fresh, written after the work, run once | — | 6 / 1 / 5 |

✓ the opening of the answer answers the question correctly; ◐ partly, or the answer is there but not first;
✗ wrong or not answered. These are the built-in answers (no key), which most readers get. Every verdict was read by
a person; the automatic check (expected words in the first 400 letters) went from 9/30 to 25/30 and from 7/16 to 15/16.

The fresh set is the honest measure for questions the engine was never tuned on: about half are answered right
first. What it still misses are facts that no sentence in the stored texts states in the question's own words
(John the Baptist's father, Moses' age at his death, where Christ was crucified). With a free Gemini key the
answer is written by the model from the same evidence and then checked, which is the way to cover those.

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

## Known limits

- The built-in engine matches words, not meaning: a fact that no sentence states with the question's words is missed
  (the 5 ✗ of the fresh set), and "How many days was Jesus in the tomb?" gets an honest "can't find" (the verses say
  "the third day" or "three days and three nights in the heart of the earth", never "tomb").
- On the static site the first question in a language downloads the Bible text for that language (4.7 MB, about
  1.3 MB compressed), kept by the service worker afterwards.
- Some English verse explanations are indexed by outline headings only; then the Helper looks for the verse's words in
  the whole chapter of that pastor.

## Run it again

```
node tools/helper-audit/run.js --set=dev        # the 30 questions (also --set=heldout, --set=fresh, --engine=gemini)
node tools/helper-audit/check-citations.js      # the AI answers' check on typical mistakes
node tools/helper-audit/report.js               # the tables below, from the saved answers and verdicts.json
```

## The 30 questions

| | Before | After |
|---|---|---|
| ✓ answered correctly in the opening | 5 | 25 |
| ◐ partly, or not first | 11 | 4 |
| ✗ wrong or not answered | 14 | 1 |
| automatic check: expected words in the first 400 letters | 9/30 | 25/30 |

| # | Question | Kind | Before (built-in) | After (built-in) | Opening of the answer now |
|---|---|---|---|---|---|
| 1 | Who wrote the Epistle to the Hebrews? | book fact | ◐ Fr. Malaty's section on the writer, but the opening only says the theologians' views are summarized | ✓ St. Paul is the writer (Fr. Malaty, introduction) | However, after the fourth century, it was agreed that St. Paul is the writer. In the East, it was mostly agreed from the beginning that St. Paul is th… |
| 2 | من كاتب الرسالة إلى العبرانيين؟ | book fact | ✗ 1 Peter's introduction (a scholar's view on style), with English words in the Arabic | ✓ بولس الرسول (Church Encyclopedia, introduction) | بولس الرسول، ولم يذكر اسمه لئلا يرفض المسيحيون من أصل يهودي قراءتها، نظرا لضيقهم منه بسبب تبشيره الأمم وظنهم أنه يحارب الهيكل اليهودي والناموس الذي ار… |
| 3 | How many days was Jesus in the tomb? | fact | ✗ a passage about Joseph's tomb | ✗ says it cannot find a direct answer; the nearest passages shown are off the point | I can't find a direct answer to this in the stored texts. The nearest I found: John 11:17 — “Then when Jesus came, he found that he had lain in the gr… |
| 4 | كم يومًا صام السيد المسيح في البرية؟ | fact | ◐ Luke 4 passage on the fast; no number in the opening | ✓ 40 days, in bold (Fr. Fekry, Luke 4) | سبق هذه الآيات أن الروح إقتاد يسوع 40 يوما في البرية ليحارب إبليس، وكان يسوع خلالها صائما، وانتصر على إبليس بزهده في كل ملذات العالم فهذه أسلحة إبليس،… |
| 5 | Where was Jesus born? | fact | ✗ John 3 on the new birth | ✓ Bethlehem, in bold (Matthew 2:1) | Matthew 2:1-2 — “Now when Jesus was born in Bethlehem of Judaea in the days of Herod the king, behold, there came wise men from the east to Jerusalem,… |
| 6 | من هو ملكي صادق؟ | who/what | ◐ Hebrews 7 passage comparing Christ and Melchizedek; not who he was | ✓ the dictionary: king of Salem and priest of God Most High; Genesis 14:18 | ملكي صادق: ملكي صادق هو اسم سامي معناه "ملك البر" وهو ملك شاليم أي أورشليم ( تك 14:18-20 ) وكاهن الله العلي أخرج خبزا وخمرا لإبراهيم في وادي شوي وأخذ … |
| 7 | Who was the first king of Israel? | fact | ✗ Pul, the first king of Assyria | ✓ Saul, in bold (Fr. Malaty, 1 Kings introduction) | God commanded the prophet Samuel to anoint Saul the first king over Israel; then to anoint David a king in his place, on account of he that “he was a … |
| 8 | كم عدد تلاميذ السيد المسيح؟ | fact | ✗ Luke 12 passage; no number | ✓ the twelve, in bold (John 6:67) | يوحنا 6: 67 — «فقال يسوع للاثني عشر ألعلكم انتم ايضا تريدون ان تمضوا.» من قاموس الكتاب المقدس: فلما ظهر المسيح لم يعرفوه، بل عثروا فسقطوا في ضلال مبين… |
| 9 | Who baptized Jesus? | fact | ◐ Matthew 3: people baptized by John; Jesus' baptism not stated | ✓ John, in bold (Matthew 3:13) | Matthew 3:13 — “Then cometh Jesus from Galilee to Jordan unto John, to be baptized of him.” From the explanations: That voice, leading to the Lord Chr… |
| 10 | ما هي أول معجزة صنعها السيد المسيح؟ | fact | ✓ Fr. Fekry: the first miracle was water into wine | ✓ water into wine (Fr. Fekry, John 2) | ونلاحظ أن أول معجزة صنعها المسيح تحويل الماء إلى خمر وآخر آية صنعها هي تحويل الخمر إلى دمه. (القمص أنطونيوس فكري، يوحنا 2) من كتب الكنيسة: وحتى إن كان… |
| 11 | How old was Abraham when Isaac was born? | fact | ✗ Romans 9 passage on election | ✓ an hundred years, in bold (Genesis 21:5) | Genesis 21:5 — “And Abraham was an hundred years old, when his son Isaac was born unto him.” |
| 12 | من الذي أنكر المسيح ثلاث مرات؟ | fact | ◐ Mark 14 asks why Peter denied three times | ✓ Peter, in bold (Fr. Malaty, John 21), then Matthew 26:75 | مع أن القديس بطرس قد أنكر السيد المسيح ثلاث مرات، لكنه إذ قدم دموع التوبة شعر بدالة حب وصداقة لن يقدر الزمن أن ينزعها. (القمص تادرس يعقوب ملطي، يوحنا … |
| 13 | What are the fruits of the Spirit? | fact | ✗ Joshua 16: the tribe of Ephraim | ✓ Galatians 5:22-23, the whole list | Galatians 5:22-23 — “But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith, Meekness, temperance: against such t… |
| 14 | كم سنة عاش متوشالح؟ | fact | ◐ the quotation of Genesis 5 includes 969 but opens with Enoch | ✓ 969 years, in bold (Genesis 5:27) | التكوين 5: 27 — «فكانت كل ايام متوشالح تسع مئة وتسعا وستين سنة ومات» من التفسير: قيل في سفر التكوين: "عاش أخنوخ خمسا وستين سنة وولد متوشالح، وسار أخنو… |
| 15 | Who betrayed Jesus? | fact | ◐ Mark 14 on Gethsemane; Judas further on | ✓ Judas (the dictionary), then John 18:5 | Judas: The evil of his nature probably gradually unfolded itself till “Satan entered into him” ( John 13:27 ), and he betrayed our Lord (18:3). (Easto… |
| 16 | Explain John 3:16 | verse | ◐ the verse, then the explanation of verse 14 (the bronze serpent) | ✓ the verse, then "not because of weakness … but because God loved the world" | John 3:16 — “For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting l… |
| 17 | ما معنى «في البدء كان الكلمة» (يو 1: 1)؟ | verse | ◐ the verse, then the verses of the section quoted again | ✓ the verse, then "in the beginning" before creation: the Word is eternal | يوحنا 1: 1 — «في البدء كان الكلمة والكلمة كان عند الله وكان الكلمة الله.» " في البدء": بدأ سفر التكوين بعبارة "في البدء خلق الله"، أي أنه يتكلم عن بدا… |
| 18 | What does "I am the bread of life" mean? | verse | ✗ John 6 on the miracle of the loaves; not the saying | ✓ John 6:35, then Fr. Malaty: not bodily bread; the life given through His holy Body | John 6:35 — “And Jesus said unto them, I am the bread of life: he that cometh to me shall never hunger; and he that believeth on me shall never thirst… |
| 19 | اشرح متى 5: 3 «طوبى للمساكين بالروح» | verse | ✓ poverty in spirit is the life of humility | ✓ the verse, then humility is the entrance to the Kingdom | متى 5: 3 — «طوبى للمساكين بالروح. لان لهم ملكوت السموات.» إن كان الكبرياء هو أساس كل سقطة فينا، فإن التواضع أو مسكنة الروح هو مدخلنا للملكوت: " طوبى ل… |
| 20 | What is Romans 8 about? | chapter | ✗ Acts 22 | ✓ title and parts of the chapter (Fr. Malaty) | Romans 8 — The law of the Spirit and the righteousness of the Lord Jesus Christ Its parts: 1. The Lord Jesus Christ and the Law of the Spirit 2. The R… |
| 21 | ما موضوع الأصحاح الخامس عشر من إنجيل لوقا؟ | chapter | ✗ Luke 3 ("the fifteenth year of Tiberius") | ✓ the three parables, with their verses (Church Encyclopedia) | لوقا 15 — أمثال الخروف الضال والدرهم المفقود والابن الضال وأقسامه: 1. مثل الخروف الضال (ع1-7) 2. مثل الدرهم المفقود (ع8-10) 3. مثل الابن الضال (ع11-32… |
| 22 | Why do Coptic Orthodox Christians fast on Wednesdays and Fridays? | Coptic practice | ✗ Job's commemoration on Wednesday of Holy Week | ◐ the days of the betrayal and of the burial (a note in the Didache); Friday as the Crucifixion not said | The reasons for fasting on Wednesday and Friday are given in Apostolic Constitutions (the days of betrayal and of burial). (The Didache, The Teaching … |
| 23 | لماذا نصلي الأجبية سبع مرات في اليوم؟ | Coptic practice | ✓ David prayed seven times a day; the Church arranged the seven hours | ✓ "seven times a day do I praise thee" (Ps 119:164), the Church's order of the hours | وقد رتبت الكنيسة الصلوات السبع اليومية، كما هو مدون في الأجبية بإرشاد إلهي حسب قول المرنم "سبع مرات في النهار سبحتك على أحكام عدلك" (مز164:119). (الأن… |
| 24 | What does the Church teach about the Eucharist in John 6? | doctrine | ✗ James 3 on teaching | ◐ St. Augustine in Fr. Malaty: the sanctified food is body and blood; right, but the sentence is broken by the edition’s line breaks | This is what we learned that the food sanctified by the prayer which is His words; this food that enlivens our; body and blood through transmutation f… |
| 25 | لماذا تعمد الكنيسة الأطفال؟ | Coptic practice | ✓ Fr. Fekry: infant baptism, all have sinned (Rom 3:12) | ✓ the Church received from the Apostles the tradition of baptizing little children, because of the stain of sin in everyone | كذلك من أجل هذا السبب الكنيسة قد تسلمت هذا التقليد من الرسل أن تمنح المعمودية حتى لأولئك الأطفال الصغار. لأن الذين أسلم لهم أسرار الأسرار الإلهية (1كو… |
| 26 | Why is the Virgin Mary called Theotokos? | doctrine | ✗ Luke 1, St. Cyril praising the Virgin; not why Theotokos | ◐ St. John Cassian: she is Theotokos, Mother of God, not only Mother of Christ; the reason (her Son is God) is the chapter's title, not the opening | And so you say, O heretic, whoever you may be, who deny that God was born of the Virgin, that Mary the Mother of our Lord Jesus Christ ought not to be… |
| 27 | ما معنى الثالوث القدوس؟ | doctrine | ◐ Jude's introduction mentions the Father, Son and Holy Spirit in practical life | ◐ praying to each Person of the Holy Trinity (Pope Shenouda); not a definition | إن توجيه الصلاة إلى كل أقنوم من الأقاليم الثلاثة للثالوث القدوس هو تعليم تقدمة لنا صلوات الأجبية. ونتعلمه أيضا من القداس الإلهي ومن صلوات طقسية أيضا. … |
| 28 | What is the blasphemy against the Holy Spirit? | doctrine | ◐ Matthew 12: the Pharisees blasphemed; the sin not explained in the opening | ✓ obstinate rejection of the Gospel, unpardonable (the dictionary), Mark 3:29 | Blasphemy against the Holy Ghost ( Matt. 12:31, 32; Mark 3:28, 29; Luke 12:10 ) is regarded by some as a continued and obstinate rejection of the gosp… |
| 29 | لماذا تجسد ابن الله؟ | doctrine | ✓ Fr. Fekry: the Son became incarnate to restore the image | ✓ to restore the image as God willed it, and gather believers into one Body (Fr. Fekry, Colossians 1) | وتجسد ابن الله ليعيد الصورة كما أرادها الله، وليتمجد اسم الله. وكان أن تجسد المسيح ليجمع من قبلوه في جسد واحد هو رأسه، وهذا الجسد أي الكنيسة تقدم الخض… |
| 30 | Who wrote the book of Revelation, and where was he when he wrote it? | book fact | ✗ the difficulty of the Book of Revelation | ✓ St. John the Evangelist; Patmos, in exile (1:9); about A.D. 95 | The early Church unanimously agreed that the writer of the Book is St. John the Evangelist (Fr. Tadros Y. Malaty, Revelation — introduction) In a smal… |

## 16 more questions

Written with the 30 and run before the change; run again midway, and the general faults they showed were fixed, so they are not a clean test.

| | Before | After |
|---|---|---|
| ✓ answered correctly in the opening | 3 | 15 |
| ◐ partly, or not first | 5 | 1 |
| ✗ wrong or not answered | 8 | 0 |
| automatic check: expected words in the first 400 letters | 7/16 | 15/16 |

| # | Question | Kind | Before (built-in) | After (built-in) | Opening of the answer now |
|---|---|---|---|---|---|
| 101 | Who was Moses' brother? | fact | ✗ Deuteronomy 33 blessings | ✓ Aaron, born three years before his brother Moses (the dictionary) | Aaron: He was born in Egypt three years before his brother Moses, and a number of years after his sister Miriam (2:1, 4; 7:7). (Easton's Bible Diction… |
| 102 | أين ولد السيد المسيح؟ | fact | ✗ Mark 9, Christ takes a child | ✓ بيت لحم, in bold (Matthew 2:1) | متى 2: 1 — «ولما ولد يسوع في بيت لحم اليهودية في ايام هيرودس الملك اذا مجوس من المشرق قد جاءوا الى اورشليم» من التفسير: لقد خيم الصليب على ولادة المسي… |
| 103 | How many days did it rain in the flood? | fact | ◐ Genesis 7: "the figure 40 refers to the days of our life" | ✓ forty days and forty nights (Genesis 7:12) | Genesis 7:12 — “And the rain was upon the earth forty days and forty nights.” Genesis 7:17 — “And the flood was forty days upon the earth; and the wat… |
| 104 | من هو كاتب سفر أعمال الرسل؟ | book fact | ✓ Fr. Lamey: St. Luke wrote the Gospel and Acts | ✓ St. Luke (Church Encyclopedia, introduction) | هو القديس لوقا ولكن لتواضعه لم يشير إلى نفسه كثيرا، ولم يختمه مثل باقي الأسفار بآمين، لأن السنكسار يأتي بعهده وهو تاريخ الكنيسة الممتد بعد سفر الأعمال… |
| 105 | Who was thrown into the lions' den? | fact | ✓ the lions' den where Daniel was thrown | ✓ Daniel, in bold | Some remnants of the lions’ den, where Daniel was thrown, were found with this inscription: “This is the place where the wild beasts kill those who do… |
| 106 | كم عدد أسباط إسرائيل؟ | fact | ◐ 1 Chronicles 7, the tribes listed; no number | ✓ twelve, in bold (Joshua 3:12), and the dictionary | يشوع 3: 12 — «فالآن انتخبوا اثني عشر رجلا من اسباط اسرائيل رجلا واحدا من كل سبط.» من قاموس الكتاب المقدس: ومن نسل كل منهم نشأت أسباط إسرائيل الإثنى عش… |
| 107 | What is the meaning of Emmanuel? | who/what | ✗ 2 Kings 16, Ahaz | ✓ God with us (the dictionary), Matthew 1:23 | Emmanuel: God with us, Matt. 1:23 ). (Easton's Bible Dictionary) Matthew 1:23 — “Behold, a virgin shall be with child, and shall bring forth a son, an… |
| 108 | اشرح يوحنا 14: 6 | verse | ✓ the verse and Fr. Malaty's explanation | ✓ the verse, then Fr. Malaty: He is the way, the truth and the life | يوحنا 14: 6 — «قال له يسوع انا هو الطريق والحق والحياة. ليس احد يأتي الى الآب الا بي.» هو الطريق، نؤمن به فنثبت فيه وهو فينا لينطلق بنا إلى حضن الآب، … |
| 109 | Who was the mother of John the Baptist? | fact | ◐ Luke 7, John leaped in his mother's womb; her name not given | ✓ Elisabeth (the dictionary) | Elisabeth: God her oath, the mother of John the Baptist ( Luke 1:5 ). She was a descendant of Aaron. (Easton's Bible Dictionary: Elisabeth) |
| 110 | من هو نيقوديموس؟ | who/what | ◐ John 3 introduction about Nicodemus' visit | ✓ a Pharisee, a member of the Sanhedrin (the dictionary), John 3:1 | نِيقُودِيمُوس: اسم يوناني معناه "المنتصر على الشعب" وهو فريسي وعضو في السنهدريم، وكان واحدا من رؤساء اليهود، جاء إلى المسيح في الليل (حتى لا يراه أحد)… |
| 111 | What is 1 Corinthians 13 about? | chapter | ✗ 2 Corinthians' introduction | ✓ a praise of love, and its parts (Fr. Malaty) | 1 Corinthians 13 — A praise of love Its parts: 1. Love controls all spiritual gifts 2. How exalted is love! This chapter is considered as the most ama… |
| 112 | لماذا نرسم علامة الصليب؟ | Coptic practice | ◐ "let us sign the cross…" (how, not why) | ◐ St. Cyril: sign the cross boldly on everything (how and when, the why only implied) | لنرسم علامة الصليب ختمنا بشجاعة، بأصابعنا على جباهنا وعلى كل شيء: على الخبز الذي نأكله، وعلى الكأس التي نشربها، في دخولنا وفي خروجنا، قبل النوم وعندما… |
| 113 | Why do Orthodox Christians ask the saints to intercede for them? | Coptic practice | ✗ Genesis 18, Abraham's intercession | ✓ it rests on belief in the life to come and the communion of heaven and earth (Pope Shenouda) | (a) Asking the intercession of the saints implies belief in the life to come; belief that the departed are still living and have their work to perform… |
| 114 | كم سنة تاه بنو إسرائيل في البرية؟ | fact | ✗ Deuteronomy 1: they stayed in Kadesh many days | ✓ forty years, in bold (the dictionary), Numbers 32:13 | وقد تاه بنو إسرائيل في البرية أربعين سنة. وجرب المسيح أربعين يوما. (قاموس الكتاب المقدس: العَدد \| الأعداد \| الأرقام في الكتاب المقدس) العدد 32: 13 —… |
| 115 | Who killed Goliath? | fact | ✗ David becomes Saul's son-in-law | ✓ David, in bold (the dictionary), 1 Samuel 21:9 | Elah: (1.) Valley of, where the Israelites were encamped when David killed Goliath ( 1 Sam. 17:2, 19 ). It was near Shochoh of Judah and Azekah (17:1)… |
| 116 | ما معنى كلمة الإنجيل؟ | who/what | ✗ Mark 1, "repent and believe the Gospel" | ✓ from the Greek "good news" (the dictionary) | الإِنْجيل: من اللفظ اليوناني أونجليون ومعناه "خبر طيب" وقد أوجز الإنجيل في ( يو 3: 16 ) في أن الله أرسل ابنه الوحيد لخلاص المؤمنين. والنقط الرئيسية في… |

## 12 fresh questions

Written after the work was finished and run once; nothing was changed after.

✓ 6, ◐ 1, ✗ 5 of 12; automatic check 6/12.

| # | Question | Kind | Answer (built-in) | Opening of the answer |
|---|---|---|---|---|
| 201 | Who was the father of John the Baptist? | fact | ✗ Mark 6:14, Herod hears of John; Zacharias not named | Mark 6:14 — “And king Herod heard of him ; (for his name was spread abroad:) and he said, That John the Baptist was risen from the dead, and therefore… |
| 202 | How many sons did Jacob have? | fact | ✗ Genesis 34:25, two of the sons of Jacob | Genesis 34:25 — “And it came to pass on the third day, when they were sore, that two of the sons of Jacob, Simeon and Levi, Dinah’s brethren, took eac… |
| 203 | Where did Jesus turn water into wine? | fact | ✓ Cana of Galilee (John 4:46) | John 4:46 — “So Jesus came again into Cana of Galilee, where he made the water wine. And there was a certain nobleman, whose son was sick at Capernaum… |
| 204 | Who wrote the Epistle of James? | book fact | ◐ three men called James (Fr. Malaty, introduction); which one wrote it is not said first | In the New Testament, there were three persons called James. James the son of Zebedee: (Matthew10: 2), one of the twelve disciples and the brother of … |
| 205 | What is Psalm 23 about? | chapter | ✓ the psalm of the Shepherd, and its parts (Fr. Malaty) | Psalms 23 — Psalm 23 Its parts: 1. PSALM OF THE SHEPHERD Or PSALM OF THE PARACLETE 2. A praise of trust 3. A royal liturgical psalm 4. Its relationshi… |
| 206 | Why did Jesus weep at the tomb of Lazarus? | doctrine | ✗ a note from a Church history on Adoptionism | p. 579.) and Agobard of Felix the Adoptionist that he held ‘Our Lord Jesus Christ according to the flesh truly to have been ignorant of the sepulchre … |
| 207 | من هي أم صموئيل النبي؟ | fact | ✓ حنة, wife of Elkanah (the dictionary) | حَنَّة زوجة ألقانة: اسم عبري معناه "حنان", "حنون", "نعمة". إحدى زوجتي ألقانة كانت محبوبة لدى زوجها, ولذلك تعرضت لمضايقات ضرتها. ولما كانت عاقرا نذرت أ… |
| 208 | كم كان عمر موسى عندما مات؟ | fact | ✗ he was 40 when he left Pharaoh’s house; 120 (Deut 34:7) not found | عندما بلغ 40 سنة من العمر كان قد حصل جانبا من المعرفة وأتقن كل أسرار الكهنوت وعرف الناس والكهنة بابن ابنة فرعون ولو عاش في ذلك المنصب لبلغ أعلى رتبة ب… |
| 209 | أين صلب السيد المسيح؟ | fact | ✗ a passage on the Jews in North Africa | وفى أثناء الشتات استوطن الكثيرون من اليهود شمالي أفريقية، وقد هربت مريم ويوسف بالصبي يسوع إلى مصر ( مت 2: 13-21 )، كما أن الرجل الذي سخروه لحمل صليب ا… |
| 210 | من هو كاتب سفر الرؤيا؟ | book fact | ✓ يوحنا الحبيب (Church Encyclopedia, introduction) | هو يوحنا الحبيب تلميذ المسيح، أحد الإثنى عشر تلميذا بدليل: إجماع القديسين والمؤرخين في القرون الأولى. (الموسوعة الكنسية، رؤيا يوحنا — مقدمة السفر) |
| 211 | ما معنى كلمة هللويا؟ | who/what | ✓ a Hebrew phrase meaning "praise Yah" (the dictionary) | هلِّلُويا: كلمة الليلويا عبارة عبرانية معناها "سبحو يهوه " عبارة للتسبيح والحمد للرب، كانت توضع في مطلع المزامير والأغاني أو في خاتمها. ومن المزامير ا… |
| 212 | لماذا نصوم الصوم الكبير أربعين يوما؟ | Coptic practice | ✓ it is "our Lord’s fast": our Lord Jesus Christ fasted it (forty days) | للصوم الأربعيني الكبير مكانة خاصة في كنيستنا، فهو أقدس أيام السنة، ونقول عنه إنه صوم سيدي، لأن سيدنا يسوع المسيح قد صامه، لذا فهو من الأصوام الهامة في… |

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
