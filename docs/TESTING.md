# Testing the whole Bible and the new study tools (7 November 2026)

What was tested before publishing the study tools, the free library and the second version: the whole Bible in the
app, the new pages by script in two browser engines, and TestSprite's AI tests. Everything ran against the app as it
would be published (`npm run build:pages`), with the data that is not live yet answered from this PC's `data/` folder.

## The whole Bible

| Check | How | Result |
|---|---|---|
| Every verse of the data | `tests/whole-bible-test.js` (root `npm test`): 73 books, 1,326 chapters, 35,513 verses, and the 28 other versions | passes. It found two Arabic verses carrying marks from the source (1 Tim 6:21, 3 John 1:14), now fixed |
| Every chapter in the app, Arabic | opened all 1,326 chapters one after another with the app's own Next arrow, in Chromium at phone size: title, first verse, number of verses, last verse reached by scrolling | **1,326 of 1,326 right** |
| Every chapter in the app, English | the same | 1,324 of 1,326 on the first run. The two others (1 Samuel 6, 2 Corinthians 4) turned late while this PC was at 100%, and were right when walked again |
| A verse with no words in a version | Deuterocanon verses missing in one language | were shown as "—" (307 in English, 39 in Arabic); the reader now leaves them out |
| Every chapter in WebKit (Safari's engine), Arabic and English | 8 November, on the live askholybible.com/m/ after publishing: the same walk with the app's Next arrow, four runs side by side | **1,326 of 1,326 right in Arabic and 1,326 of 1,326 in English** |
| Every chapter again, Chromium, Arabic and English | 11 November, on the live askholybible.com/m/ after the 1.0.1 work (library, sharing, owner AI) | **1,326 of 1,326 right in English**. Arabic: 1,206 right in the first run, and the 120 chapters (120–239) of a batch whose page did not open in time while this PC was cleaning its disk were all right when walked again: **1,326 of 1,326** |

WebKit is the engine of Safari on iPhone. On 7 November the PC was too busy for a full walk in it, so it walked eight
stretches across the joins between books first (29 of 29 chapters right in each language); the whole walk ran the next
day once the PC was free. A first try "failed" because the walker tapped the end-of-chapter Next button while it was
below the screen; it now taps only the arrow the browser says is under the finger. A real iPhone is still the final word.

## The new pages, by script

`walk-study.js` (in the session's scratchpad) opens the study page (references, words, topics, versions) in English and
Arabic, word study, topics, the verse sheet, the second version and the free library, and checks the words on the
screen, that nothing scrolls sideways and that there are no errors.

| Engine | Result |
|---|---|
| Chromium (Android, desktop) | 61 checks passed |
| WebKit (iPhone Safari) | 61 checks passed |

It found and led to fixes for: an Arabic reference range reading backwards ("21-5:19"); "the first N places" shown
when the list was complete; the Deuterocanon asking for study files that do not exist.

## TestSprite

TestSprite wrote 27 test cases from the app's description (`testsprite_tests/`, not in git) and ran them in its cloud
browsers against this PC's build through its tunnel. Every case passed in its last run:

**11 November, on the live askholybible.com/m/:** the same 27 cases, run here with Python Playwright (the TestSprite
cloud connection was not available), each one starting as a returning reader (the one-time Welcome screen done; the
Welcome screen itself was tested separately: Arabic chosen, Start reading, app in Arabic, not shown again after a
reload). **27 of 27 passed.** Three recorded steps were brought up to date with today's screens: a "Try again" tap that
was only recorded because the local test server once failed is made only when that button is shown; opening a word from
verse study first taps the new Words tab; and "Close" closes the sheet on top when one sheet is open over another.

| Case | Result |
|---|---|
| TC001 study John 3:16 and follow a cross-reference | passed |
| TC002, TC003 next and previous chapter | passed |
| TC004 choose a chapter from contents | passed |
| TC005, TC007, TC015, TC018, TC022, TC027 second version: show, keep across chapters, take away, keep after leaving, switch, none by default | passed (after fixes below) |
| TC006 open the original word from verse study | passed |
| TC008 Continue from Home, TC009 Bible from Home | passed |
| TC010 word search, TC014 Strong's number search, TC026 translated-as chip | passed |
| TC011 compare versions | passed |
| TC012 topics of a verse, TC013 topic search, TC017 topic reference into scripture, TC021 topics from Home, TC023 suggested topic | passed |
| TC016 reach the end of a chapter | passed |
| TC019 word study from Home | passed |
| TC020 free book and why it is free, TC024 library from Home, TC025 read a library chapter | passed |

What TestSprite found in the app, now fixed:
- the Translations page still said the Bible is read "in one language at a time"; it now offers the second version too;
- the version being read could be chosen as the second one, which showed nothing; it is now left out of that list, and
  the list says so.

What failed because of the test setup, not the app: blank pages and "Failed to fetch" while 25 cloud browsers loaded
the app at once from this busy PC through the tunnel. The local server now compresses (the app is 0.8 MB instead of
4 MB) and answers on both `127.0.0.1` and `::1` (`localhost` meant IPv6 to the tunnel). Those cases passed when run again.

TestSprite's own process stopped three times on this PC ("ECOMPROMISED": the lock on its log file missed its heartbeat
while the processor was at 100%); those runs still used credits. Of the free plan's 51.5 credits, 14 are left.

## To run again

- Root `npm test`; in `mobile/`: `npx jest`, `npx tsc --noEmit`, `npx eslint src`, `npm run release-check`.
- TestSprite: `testsprite_tests/tmp/config.json` points at `http://localhost:8799/m/`. Serve the build there, then ask
  for `testsprite_generate_code_and_execute` with the case numbers. Each case costs half a credit.
