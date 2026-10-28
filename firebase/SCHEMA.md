# Firestore schema — churches, members, posts (Task1 §19–§21)

The Bible, commentaries, dictionary, library and AI stay where they are: static files plus the helper. Firestore holds only **people and church data**.

## Rules that hold everywhere

- **No role lives in a document the user can write.**
  - The platform owner is a custom claim (`owner: true`), set only by a server.
  - Church roles live in `memberships`, which only trusted backend code writes — except a member's own *join request*.
- **Every church document carries `churchId`.** Access is decided from the membership for that church.
- **Nothing is hard-deleted by clients.** Content is hidden (`status: 'hidden'`). Removal is a backend action, logged in `auditEvents`.
- **Invitations, verification, role changes and moderation are backend-only.** Clients can't read or write `invitations`, `auditEvents` or `moderationActions` at all.

## Collections

| Collection | Key | Fields | Who writes |
|---|---|---|---|
| `users/{uid}` | auth uid | `displayName`, `photoURL`, `lang`, `createdAt` | the user (these fields only) |
| `churches/{churchId}` | random | `name`, `city`, `country`, `tradition`, `about`, `logoURL`, `status` (pending · active · suspended · lapsed), `verifiedUntil`, `invitedBy`, `youtubeChannelId`, `joinPolicy` (open · approval · code), `createdAt` | backend; the pastor may edit `about`, `logoURL`, `joinPolicy` |
| `memberships/{churchId}_{uid}` | composite | `churchId`, `uid`, `role` (pastor · teacher · member), `status` (pending · active · banned), `createdAt` | backend; a user may create **their own** `member` + `pending` request |
| `invitations/{id}` | random | `email`, `tokenHash`, `invitedBy`, `churchId?`, `kind` (pastor · teacher), `expiresAt`, `usedAt`, `revokedAt` | backend only (single-use redemption inside a transaction) |
| `posts/{postId}` | random | `churchId`, `authorId`, `visibility` (public · members · teachers), `text`, `attachments[]` (photo paths, YouTube ids, Bible refs), `status` (visible · hidden), `createdAt` | an active pastor or teacher of that church |
| `posts/{postId}/comments/{id}` | random | `authorId`, `text`, `status`, `createdAt` | an active member who can see the post |
| `posts/{postId}/reactions/{uid}` | uid | `kind`, `createdAt` | the member (one reaction per person, enforced by the key) |
| `reports/{id}` | random | `reporterId`, `target` (path), `category`, `note`, `createdAt` | any signed-in user; only the owner reads them |
| `auditEvents`, `moderationActions` | random | append-only log | backend only |

Counts (likes, comments) are derived by backend triggers and never written by clients.

AI questions are **not stored**. Only aggregate counters are kept (Task1 §25, privacy).

## Who can read posts

- **`public`:** anyone, as long as the church is `active`.
- **`members`:** active members of that church.
- **`teachers`:** the church's active pastor and teachers.
- **`hidden` posts:** only the author and the church's pastor.
