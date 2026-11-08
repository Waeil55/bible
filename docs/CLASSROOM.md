# The classroom (Sunday school classes), 8 November 2026

What a class or a meeting in the app can do now, how a teacher uses it, what was checked, and how much faster the
app and the Bible Helper got. Pictures are in `docs/classroom/`.

## What a teacher can do

Open a class (My Church → Classes & meetings → the class). The class page now has a **Studying now** card and a
grid of tools.

1. **Choose what the class studies.** Tap *Choose what the class studies* (or *Change*). Pick a Bible passage
   (book, chapter, from–to verses), an Agpeya hour, a day of the Synaxarium, or a chapter of a church book from the
   Library, and write a word to the class. Every student sees it on the class page and opens it with *Open the
   study*: the verses in their reading language, the Fathers' explanations of the chapter (with the pastor chips),
   and a tap on any verse opens that verse's own explanation. Setting a study puts a line in the class feed and
   notifies the students.
2. **Challenges (a live quiz).** *Challenges* → *New challenge*. Give it a title and a time per question, then add
   questions:
   - *From the class's study* or *From a Bible passage*: the app writes questions from the verses themselves,
     with no internet and no AI (complete the verse, which verse says it, which line is from the passage, which
     comes first, how many verses). *Other questions* gives another set.
   - *Write your own*: the question, up to four options, and which is right.
   - *AI questions*: five questions written by the Helper's AI from the chapter (only when the Helper's AI is on).
   Save, then *Start*. Students see *Get ready!*; *Show the question* opens it on every phone with a countdown;
   they answer; *Show the answer* colours the right one and shows the leaderboard; *Next question*; at the end,
   write a prize and a word to the class and *Announce the results*: the podium rises on everyone's phone, the
   winners are told about the prize, and the results go to the class feed. Points: 1000 for a right answer at once,
   down to 500 at the end of the time. The answers are checked on the server; the students' phones never hold the
   key.
3. **Exams.** *New exam*: the same questions, a length in minutes. *Start* opens it; each student sits it alone,
   hands it in once, and sees the result and the corrections. The teacher sees every student's result (with the time
   taken) and closes the exam.
4. **Flashcards.** *Flashcards* → *Add a card*: a verse, a question and answer, or a saint or feast; or add the
   study's verses or today's saints in one tap. Students review with spaced repetition: a card they know comes back
   in 1, 3, then more days; one they missed comes back in minutes. Reviewed cards earn points (5 each, 60 a day).
5. **Raised hands and the class chat.** A student taps *Raise your hand* (a question, with its text, or a wish to
   talk). The teacher sees the queue in order, with *Answer now* (the student sees "being answered"), *Write the
   answer*, *Reply in the chat* and *Done*. The chat is the class's own; students cannot post links.
6. **The class feed.** Lessons, the study, challenge and exam results, notable badges and the teacher's posts, each
   with like, love, amen and pray, comments and share.
7. **Leaderboard and badges.** Points from challenges, exams, flashcards and taking part; a streak of days with any
   activity in the class; twenty badges (first answer, winner, podium, perfect score, 3/7/30-day streaks, 50/200
   cards, passed, scholar, curious, voice of the class, friendly, commenter, study reader, 500/2,000/10,000 points).

Everything applies to meetings too, where every active member of the church takes part.

## Rules kept

No AI-written explanations (the study shows the stored Fathers' texts; the built-in question bank uses only the
verses' own words). Arabic and English are never mixed in one view (the UI language follows the app, the content
follows what the teacher typed). No notices echoing instructions. Nothing spoken by a computer. Dark mode unchanged.

## What was checked

- Backend: `firebase/test/functions-test.js` (a live challenge answered on time and scored, the late answer refused,
  one answer per question, ending with winners, badges, the prize notice and the feed line; an exam graded and handed
  in once; cards counted to 60 a day; the chat refusing a student's link and rate-limiting; hands, reactions,
  comments, the study and lessons reaching the feed and the notifications; a challenge going live notifying the
  students) and `units-test.js` (points and the progress/badge logic). `npm run test:functions`: 41 pass.
- Rules: `firebase/test/rules-test.js` — who may write a challenge, the key, cards, hands, chat, feed, reactions,
  comments; students never write scores, keys or progress. `npm test` in `firebase/`: 29 pass.
- App: `mobile/src/__tests__/classroom-test.ts` (the question bank in English and Arabic, spaced repetition);
  `npx jest`: 113 pass; `tsc` and `eslint` clean.
- In the browser against the emulators, at iPhone size, English light and Arabic dark: the pictures in
  `docs/classroom/`.

## Speed

Measured before and after, on this PC, on 8 November 2026.

### The Bible Helper (AI answers)

Live server (agape-bible-helper.onrender.com), before: first words after 5.4 s (English) and 6.8 s (Arabic),
whole answer 10.4 s and 12.1 s; a repeated question 0.4 s (the server's answer cache). The server spent 2.9–3.6 s
before writing began, most of it waiting for the AI to name the key verses.

Changes (`helper/server.js`, `lib/ai.js`):
- the wait for the AI's key verses is capped at 1.8 s (`KEY_VERSES_MS`); past it the answer starts from the open
  chapter and the explanations found;
- the first sentences go out as soon as one is complete (120+ characters), instead of after the whole first
  paragraph; every later paragraph still goes whole, so the citation check sees each quotation with its reference;
- plain-words answers (*Simple*) ask the model for no reasoning.

Same code run locally (the live server changes when `main` is pushed to Render):

| four questions, average | before | after |
|---|---|---|
| first words | 2.82 s | 2.44 s |
| whole answer | 5.93 s | 5.81 s |

### The app

The data files from Render are already fast (Cloudflare cache: 40–75 ms warm, 180–470 ms cold), so nothing was
changed there.

Firestore reads: every classroom screen used to read the class, the reader's membership and their enrollment again
(three requests) before its own data. `mobile/src/lib/cloud.ts` now remembers those documents (and the church, the
class code and the announcement) for 20 seconds, for the signed-in reader only, and forgets them all on any write
from the app, so what the reader changes shows at once. Measured in the browser against the emulators, a student
moving around a class in one sitting:

| step | before | after |
|---|---|---|
| class page, cold | 11 | 11 |
| open Flashcards | 4 | 1 |
| back to the class | 8 | 5 |
| open Leaderboard | 4 | 1 |
| back to the class | 8 | 5 |
| open Class feed | 11 | 7 |
| back to the class | 8 | 5 |
| open Challenges | 4 | 1 |
| **the seven moves** | **47** | **25** |

(Each count is Firestore requests; a cold page load also carries three baseline requests: the synced settings and
the owner's announcement.) Pages themselves drew in 2.3–3.9 s on the dev server at phone size, screens with a
tap in 5–6 s; the dev server is not the published build.

The web app is one script: 3.5 MB (0.86 MB compressed) with the classroom, against 2.9 MB (0.73 MB) in the
October build. It was measured, not changed: splitting it per screen would need Expo Router's async routes, which the
`/m/` base-path patch may not survive, so that is left for a separate piece of work. Phones keep it in the offline
worker's cache after the first visit, and the store apps carry it inside.
