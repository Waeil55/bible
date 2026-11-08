# Design audit: is Agape Bible the best modern Bible app yet?

Date: 7 November 2026. Screens measured at iPhone size (390 × 844) on the web app and on the Expo app's web build.
Pictures are in `docs/design-audit/` (`before-*` and `after-*`).

## The honest answer

**Not yet, but close.** The app already does several things the leaders do (glass bars, a floating tab bar, sheets that slide up,
a Today card, skeleton loading, a full-screen player) and a few things they do not (parchment reading, Coptic pastors' explanations,
Agpeya, Synaxarium, human recordings only). What held it back was the **reading page itself**: the text was laid out one verse per
line with wide gaps, so a chapter read like a list instead of a book. The web app also had **no home page** (it opened straight on a
chapter), its reader bar carried **six buttons**, and the web and the phone app had drifted apart (different default Arabic font, different first page).

Scores are out of 10, compared with YouVersion, Dwell, Literal Word, Logos mobile and Hallow. "Before" is this morning; "after" is this branch.

| Area | Before | After | What changed |
|---|---|---|---|
| Typography and reading rhythm | 5 | 8 | Verses now flow as paragraphs (poetry books keep their lines), tighter line spacing, smaller lighter verse numbers, Noto Naskh for Arabic Bible text on the web as in the app |
| Spacing and hierarchy | 6 | 8 | Chapter heading lighter, explanation headings calmer, pastors as chips instead of a cramped segmented control |
| Steps to reach a chapter | 7 | 8 | Home → Continue (one tap back to the exact verse); Books sheet unchanged (2 taps) |
| Dark mode | 8 | 8 | Kept: near-black brown with the faint gold lattice; unchanged by request |
| Motion and feedback | 8 | 8 | Already good (tab capsule, push/pop, chapter cross-fade, haptics); unchanged |
| iOS-native feel | 7 | 8 | Reader bar down from six buttons to four; Home tab as on the phone app |
| Arabic right-to-left polish | 8 | 8 | Already mirrored everywhere; flow mode checked in Arabic |
| Empty and loading states | 7 | 7 | Skeletons and empty pictures already exist; unchanged |
| Accessibility (44-pt targets, contrast, text size) | 7 | 7 | Targets already 44 pt; text size slider exists; not tied to the phone's own text size yet |
| **Overall** | **6.8** | **7.9** | |

## What was already strong (keep)

- The three looks (parchment, white, dark) and the dark look's gold lattice.
- The floating tab bar with its sliding capsule, the large titles that fold into the bar, the push/pop page motion.
- The verse action sheet (explain, ask, copy, bookmark, note, dictionary words, highlight colours).
- The Agpeya hour cards with "the prayer for this hour" lit, and the Today card.
- The full-screen "now playing" with the verse being read.
- Skeleton loading outlines and the illustrated empty states.

## What was dated or inconsistent (fixed on this branch)

1. **One verse per line with 2-line gaps** (`before-reader-ar-classic`, `before-reader-en-classic`). Every leading app flows prose
   as paragraphs and keeps verse-per-line only for poetry. Fixed: paragraph flow by default, a "Verses / Paragraphs" switch in Aa,
   poetry (Psalms, Proverbs, Song, Lamentations, Job) stays line by line.
2. **No home page on the web.** The phone app opens on Today with Continue; the web opened on the chapter. Fixed: a Home tab
   (Continue reading, verse of the day, today's hour/Gospel/saint, everything in the app as tiles). Synaxarium moved from the tab bar into
   Home and More.
3. **Six buttons in the reader bar** (`before-reader-ar-classic`). Fixed: four. Day/night is in Aa (Look), and "I read" (auto-scroll)
   is a switch in Aa; both still work exactly as before.
4. **Different Arabic Bible font on web and phone.** The phone app uses Noto Naskh Arabic Medium for Bible text; the web defaulted to Amiri.
   Fixed on the web (headings keep Amiri; the font list in Settings is unchanged, a saved choice is kept).
5. **Pastors as a cut-off segmented control** in the explanation sheet (`before-explain-ar`: "القم…"). Fixed: a row of chips that scrolls.
6. **Shouting headings in the explanation** (big gold capitals with dashed rules). Fixed: smaller, no rules, more space.

## What remains (not done here)

- Native `<select>` pickers for Agpeya contents, readings contents and the Synaxarium month/day still look like web controls; an iOS-style picker sheet would be better.
- Text size is a slider in Settings; it does not follow the phone's own Dynamic Type.
- Paragraph flow is web-only. The phone app draws one row per verse (it needs that to return to the exact verse), so a paragraph mode there is a separate piece of work.
- Real paragraph breaks need paragraph markers in the Bible data; the current breaks are by sentence and length.
- Store screenshots still show the old look.
- Nothing here was checked on a real iPhone; this PC has no simulator.

## Before and after, at phone size

| Screen | Before | After |
|---|---|---|
| Home (new; the web opened on a chapter before) | ![](design-audit/before-more-ar.jpg) *(the old Today card lived under More)* | ![](design-audit/after-home-ar.jpg) |
| Home, dark | ![](design-audit/before-more-en-dark.jpg) | ![](design-audit/after-home-en-dark.jpg) |
| Reader, Arabic, parchment | ![](design-audit/before-reader-ar-classic.jpg) | ![](design-audit/after-reader-ar-classic.jpg) |
| Reader, English, parchment | ![](design-audit/before-reader-en-classic.jpg) | ![](design-audit/after-reader-en-classic.jpg) |
| Reader, English, dark | ![](design-audit/before-reader-en-dark.jpg) | ![](design-audit/after-reader-en-dark.jpg) |
| Reader, English, white | ![](design-audit/before-reader-en-light.jpg) | ![](design-audit/after-reader-en-light.jpg) |
| Psalms (poetry keeps its lines), dark | ![](design-audit/before-reader-ar-dark.jpg) | ![](design-audit/after-reader-ar-dark.jpg) |
| Explanation sheet, Arabic | ![](design-audit/before-explain-ar.jpg) | ![](design-audit/after-explain-ar.jpg) |
| Explanation sheet, English, dark | ![](design-audit/before-explain-en-dark.jpg) | ![](design-audit/after-explain-en-dark.jpg) |
| Aa sheet | ![](design-audit/before-aa-sheet-en.jpg) | ![](design-audit/after-aa-sheet-en.jpg) |
| Verse actions | ![](design-audit/before-verse-sheet-ar.jpg) | ![](design-audit/after-verse-sheet-ar.jpg) |
| Listening (the verse being read is lit) | ![](design-audit/before-player-ar.jpg) | ![](design-audit/after-player-ar.jpg) |
| More | ![](design-audit/before-more-ar.jpg) | ![](design-audit/after-more-ar.jpg) |

Unchanged screens for reference: `before-agpeya-ar`, `before-agpeya-hour-en`, `before-synax-ar`, `before-readings-en`, `before-search-en`, `before-settings-ar`, `before-helper-ar`, `before-helper-en-dark`, `before-books-sheet-ar`, `before-chapters-sheet-en`.
The phone app's own Home, for comparison: `expo-home-ar.jpg`.

## How the pictures were taken

Headless Edge driven by puppeteer-core (installed in the session scratchpad, not in the repo), `page.setViewport` 390 × 844 at 2× with
touch, the app's `localStorage` seeded (`agape-bible`, `agape-settings`, `agape-welcome=1`) before the first paint, then a few clicks.
Safe-area insets could not be emulated, so the bars sit at the very top and bottom here; on a phone they move down and up by the insets.
