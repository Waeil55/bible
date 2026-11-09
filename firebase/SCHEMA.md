# Firestore and Storage schema — the church network (Task1 §19–§21)

The Bible, commentaries, dictionary, library and AI stay where they are: static files plus the helper. Firestore holds
only **people and church data**. The rules are `firestore.rules` and `storage.rules`; the trusted backend is
`functions/src`; tests are in `test/`. Decisions referenced as Dn are in `../DECISIONS-Task1.md`.

## Rules that hold everywhere

- **No role lives in a document the user can write.** The owner is a custom claim (`owner: true`, set by `claimOwner`
  for confirmed emails in `OWNER_EMAILS`); church roles live in `memberships`, written by the backend — except a
  reader's own join request (pending, or active in an open church).
- **Every church resource carries `churchId`**, and access is decided from the reader's membership read on the
  server, never from what the app sends.
- **Counts are the backend's** (reactions, comments, members, teachers); the app cannot write them.
- **Invitations, roles, church status, the YouTube channel, comments and moderation are backend actions**, logged in
  `auditEvents` / `moderationActions`.
- **AI questions are not stored.**

## Collections

| Collection | Key | Fields | Who writes |
|---|---|---|---|
| `config/platform` | — | switches and limits (`aiEnabled`, `uploadsEnabled`, `youtubeSyncEnabled`, `safeSearch`, `inviteTtlHours`, `pastorInvitesPerDay`, `pastorInvitesTotal`, `teacherInvitesPerDay`, `pastorInvitedChurchNeedsApproval`, `autoHideReports`, `commentCooldownSeconds`, `commentsPerDay`, `storyHours`, `killSwitchAt`) | backend (`setPlatformConfig`, `budgetGuard`); anyone reads |
| `config/owners`, `config/youtube`, `config/billing` | — | owner uids and `removed` (addresses that may not claim the role again); quota units used today; last budget message | backend only |
| `config/announcement` | — | the owner's message to everyone: `en`, `ar`, `until`, `by`, `at` | backend writes; anyone reads |
| `config/frozen` | — | exists only while the emergency stop is on (`networkFrozen` in `config/platform`); the rules refuse new content while it exists | backend only |
| `private/globalAI` | — | owner-selected AI provider, its API key and update time | backend only; never readable from an app or browser |
| `suspended/{uid}` | auth uid | an account the owner suspended: `by`, `reason`, `at`. The rules and callables refuse new content from it at once, even with a sign-in it still holds | backend only |
| `users/{uid}` | auth uid | `displayName`, `photoURL`, `lang`, `preferredChurchId`, `createdAt` | the user (these fields); readable by them and the owner |
| `users/{uid}/saved/{postId}` | post id | `postId`, `churchId`, `savedAt` | the user |
| `users/{uid}/notifications/{id}` | random | `kind`, details, `read`, `createdAt`, `expireAt` (TTL 60 days) | backend; the user marks read or deletes |
| `users/{uid}/devices/{deviceId}` | from the token | `token`, `type` (expo · fcm), `platform` (ios · android), `lang`, `updatedAt` | the user, for their own phones; the backend sends each new notification to them (`onNoticeCreated`) and deletes dead ones |
| `userData/{uid}` | auth uid | `json` (synced app settings, bookmarks, plans; the settings include the people the reader blocked, `prefs.blocked`), `updatedAt` | the user only |
| `churches/{churchId}` | random | `name`, `nameLower`, `searchTokens[]`, `about`, `city`, `country`, `language`, `website`, `contact`, `logoURL`, `coverURL`, `joinPolicy` (open · approval), `status` (pending · active · suspended), `statusReason`, `verifiedUntil`, `pastorUid`, `pastorName`, `needsPastor`, `invitedBy`, `youtubeChannelId`, `youtubeRequest`, `isLive`, `live`, `upcoming`, `memberCount`, `teacherCount`, `lastPostAt`, `createdAt` | backend; the pastor edits `about`, `logoURL`, `coverURL`, `joinPolicy`, `city`, `country`, `language`, `website`, `contact` |
| `churchPrivate/{churchId}` | church id | verification evidence, notes | backend; the owner and that pastor read |
| `memberships/{churchId}_{uid}` | composite | `churchId`, `uid`, `role` (pastor · teacher · member), `status` (pending · active · banned), `displayName`, `createdAt`, `updatedAt` | backend; a reader creates their own join request and may leave (not a pastor, not when banned) |
| `invitations/{id}` | random | `kind`, `email`, `churchId`, `churchName`, `invitedBy`, `inviterName`, `inviterIsOwner`, `tokenHash`, `status` (pending · used · revoked), `createdAt`, `expiresAt`, `usedBy`, `usedAt`, `churchId` (created), `revokedBy`, `revokedAt` | backend only; the inviter and the owner read |
| `churchRequests/{id}` | random | church details, `contact`, `uid`, `email`, `status` (pending · approved · declined), `churchId`, `note` | backend (`requestChurch`, `reviewChurchRequest`); the requester and the owner read |
| `posts/{postId}` | random | `churchId`, `churchName`, `authorId`, `authorName`, `authorRole`, `kind` (post · announcement · story · video), `visibility` (public · members · teachers), `text`, `attachments[]` (`name`, `status`, `path`, `thumb`, `w`, `h`), `video` (`youtubeId`, `isShort`), `verse` (`ref`, `text`), `status` (visible · hidden · removed), `churchOk`, `createdAt`, `expiresAt` (stories), `reactionCount`, `reactions`, `commentCount` | an active pastor/teacher of the church (announcements: pastor); counts and attachment results: backend |
| `posts/{postId}/comments/{id}` | random | `authorId`, `authorName`, `authorRole`, `text`, `parentId` (one level of replies), `status`, `createdAt` | backend (`addComment`); the author deletes; the pastor hides |
| `posts/{postId}/reactions/{uid}` | uid | `kind` (amen · pray · heart · like), `createdAt` | the member (one per person by the key) |
| `videos/{videoId}` | YouTube id | `churchId`, `churchName`, `churchOk`, `title`, `thumb`, `isShort`, `publishedAt`, `liveStatus` (none · upcoming · live · ended), `scheduledStart`, `actualStart`, `actualEnd`, `duration`, `available` | backend (`syncYouTube`) |
| `classes/{classId}` | random | `churchId`, `churchName`, `teacherId`, `teacherName`, `title`, `description`, `schedule`, `kind` (class · meeting; none = an older class, counted as a class), `status` (active · archived), `churchOk`, `memberCount`, `createdAt`; `access` (open · approval) is still accepted from older app versions and decides nothing | an active pastor/teacher of the church opens one as its teacher (a class: a Sunday school class whose students join with a code; a meeting: open to every member of the church); its teacher or the pastor edits, closes, deletes; the kind never changes; `memberCount` and `churchOk`: backend. Anyone reads active classes of active churches |
| `classes/{classId}/secret/code` | fixed | `code` (4–6 digits), `length`, `churchId`, `updatedBy`, `updatedAt` | backend (`newClassCode`); read only by the class's own teacher and the church's pastor |
| `classCodes/{churchId}_{code}` | composite | `classId`, `churchId`, `createdAt` | backend only: the lookup from a code to its class; one document per code makes each code unique in its church |
| `classes/{classId}/enrollments/{uid}` | uid | `uid`, `churchId`, `displayName`, `status` (pending · active), `via` (code), `createdAt` | backend (`joinClass`: the right code, from an active member of the church; wrong tries limited per person); older classes may still hold pending requests, which the teacher or the pastor admits; the teacher or the pastor removes; the reader leaves; leaving or being banned from the church removes them (backend). Meetings have no enrollments |
| `classes/{classId}/lessons/{id}` | random | `title`, `body`, `youtubeId`, `authorId`, `authorName`, `createdAt` | the class's teacher or the pastor; read by those admitted (active enrollment and active church membership) or, in a meeting, by every active member of the church; also the teacher, the pastor and the owner. Each new lesson of a class notifies its students (backend); a meeting's topics notify nobody |
| `classes/{classId}.study` | field | `kind` (bible · agpeya · saint · book), `book`, `chapter`, `from`, `to`, `hour`, `m`, `d`, `bookId`, `n`, `lang`, `title`, `note`, `setAt`, `by` | what the class studies now (the classroom, `functions/src/classroom.js`): its teacher or the pastor sets it; a new study goes to the class feed and tells the students (backend) |
| `classes/{classId}/challenges/{id}` | random | `title`, `mode` (live · exam), `status` (draft · live · ended), `questions[]` (`q`, `options[]`, `verse`, `why`: never the answers), `current` (the question open; -1 none; -2-i question i closed), `questionAt`, `seconds`, `minutes`, `openUntil`, `showAnswers`, `reveal[]` (the right answers shown so far), `source`, `createdBy`, `createdByName`, `createdAt`; backend adds `endedAt`, `winners[]`, `participants`, `prize`, `message` | a live quiz or an exam: the teacher or the pastor writes and runs it (never ends it: `endChallenge`); read by the class |
| `classes/{classId}/challenges/{id}/secret/key` | fixed | `answers[]` | the answer key: the class's leaders write and read it; the backend grades with it |
| `classes/{classId}/challenges/{id}/answers/{uid}` | uid | `uid`, `name`, `answers` (q → `choice`, `right`, `points`, `ms`), `score`, `right`, `count`, `total`, `durationMs`, `submittedAt`, `updatedAt` | backend only (`answerChallenge`: one answer per open question, 1000 points at once down to 500 at the end of the time; `submitExam`: handed in once, 100 a right answer); read by the class (the leaderboard) |
| `classes/{classId}/cards/{id}` | random | `kind` (verse · qa · saint), `front`, `back`, `ref`, `createdBy`, `createdAt` | flashcards: the teacher or the pastor; read by the class. What each student has learnt stays on their phone; the cards reviewed are reported through `classActivity` |
| `classes/{classId}/progress/{uid}` | uid | `uid`, `classId`, `name`, `points`, `streak`, `lastDay`, `badges[]`, `counts` (answers, right, perfect, podiums, wins, exams, passed, scholar, cards, hands, chats, reactions, comments, studies), `updatedAt` | backend only (every activity bumps it: points, the streak of days with any activity, badges earned once); read by the class (the leaderboard) |
| `classes/{classId}/hands/{uid}` | uid | `uid`, `name`, `kind` (question · chat), `text`, `status` (raised · answering · done), `raisedAt`, `answer`, `answeredAt` | a raised hand: the student raises and lowers their own; the teacher or the pastor marks it being answered or done and may write the answer. A raised hand tells the teacher (backend) |
| `classes/{classId}/chat/{id}` | random | `uid`, `name`, `role` (student · teacher · pastor), `text`, `replyTo`, `createdAt` | backend only (`sendClassMessage`: no links from students, rate limits); read by the class; the writer or a leader deletes |
| `classes/{classId}/feed/{id}` | random or `lesson_{id}`, `study_{setAt}`, `challenge_{id}`, `exam_{id}`, `badge_{uid}_{badge}` | `kind` (post · lesson · study · challenge · exam · badge), `refId`, `title`, `text`, `by`, `byName`, `createdAt`, `reactionCount`, `commentCount`, `reactions` (like · love · amen · pray), `data` (winners, participants, prize; the study) | the class feed: a post by the teacher or the pastor; the other kinds by the backend; read by the class; counts: backend |
| `classes/{classId}/feed/{id}/reactions/{uid}` | uid | `kind` (like · love · amen · pray), `name`, `createdAt` | the member (one per person) |
| `classes/{classId}/feed/{id}/comments/{id}` | random | `uid`, `name`, `text`, `createdAt` | the member; the writer or a leader deletes |
| `reports/{id}` | random | `reporterId`, `target`, `category`, `note`, `createdAt`; backend adds `churchId`, `status`, `resolution` | any signed-in reader; the owner and that church's pastor read |
| `auditEvents`, `moderationActions`, `rate/{uid}` | random / uid | append-only logs; rate-limit buckets (`classCodeTries`: the times of a person's recent class-code tries) | backend only (the owner reads `auditEvents`) |

## Who can read a post (and its photos)

- `public`: anyone, while the post is visible and its church active (`churchOk`, kept by the backend).
- `members`: active members, teachers and the pastor of that church.
- `teachers`: the church's active pastor and teachers.
- `hidden`: its author and the church's pastor. `removed`: the owner only.
- Stories expire after 24 hours and are deleted hourly with their photos.

## Storage

| Path | Who writes | Who reads |
|---|---|---|
| `uploads/{church}/{uploader}/{post}/{name}` | the uploader, an active pastor/teacher, for their own post; images ≤ 15 MB | nobody (the backend processes and deletes it) |
| `media/{church}/{post}/{name}.webp`, `_t.webp` | backend | exactly as the post is readable |
| `churchAssets/{church}/logo·cover` | that church's pastor; images ≤ 3 MB | anyone |

## Indexes

`firestore.indexes.json` lists one index per query the apps and backend run (feeds, Discover, church search, live
churches, members, invitations, requests, reports, videos, story expiry), plus the TTL on notifications and a
collection-group index for a deleted account's comments.
