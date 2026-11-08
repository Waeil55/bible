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
| `suspended/{uid}` | auth uid | an account the owner suspended: `by`, `reason`, `at`. The rules and callables refuse new content from it at once, even with a sign-in it still holds | backend only |
| `users/{uid}` | auth uid | `displayName`, `photoURL`, `lang`, `preferredChurchId`, `createdAt` | the user (these fields); readable by them and the owner |
| `users/{uid}/saved/{postId}` | post id | `postId`, `churchId`, `savedAt` | the user |
| `users/{uid}/notifications/{id}` | random | `kind`, details, `read`, `createdAt`, `expireAt` (TTL 60 days) | backend; the user marks read or deletes |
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
