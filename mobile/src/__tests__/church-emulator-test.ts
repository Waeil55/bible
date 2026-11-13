/**
 * @jest-environment node
 */
// The app's church code (src/lib/church.ts, src/lib/cloud.ts) against the Firebase emulators with the real rules
// and backend functions: owner → invitation → pastor's church → posts → a member joins, is approved, comments,
// reacts and saves → Discover for a guest → a report reaches the pastor. Skipped in plain `npm test`; run it with
// `npm run test:app` in firebase/.
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const STORE = process.env.FIRESTORE_EMULATOR_HOST;
const FUNCS = '127.0.0.1:5095';
const PROJECT = 'demo-askholybible';
const run = AUTH && STORE ? describe : describe.skip;

run('the church network from the app, in the emulators', () => {
  let church: typeof import('@/lib/church');
  let auth: typeof import('@/lib/auth');
  let store: typeof import('@/lib/store');
  let cloud: typeof import('@/lib/cloud');
  const realFetch = globalThis.fetch;

  beforeAll(() => {
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY = 'demo-key';
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID = PROJECT;
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET = `${PROJECT}.appspot.com`;
    // The app's modules first: loading them installs Expo's own fetch, which is then replaced below.
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      church = require('@/lib/church');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      auth = require('@/lib/auth');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      store = require('@/lib/store');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      cloud = require('@/lib/cloud');
    });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const http = require('http');
    // Google's addresses → the emulators (Jest's own fetch is Expo's stand-in, so Node's http carries the requests).
    globalThis.fetch = ((url: string, init: RequestInit = {}) => {
      const to = url
        .replace('https://identitytoolkit.googleapis.com/', `http://${AUTH}/identitytoolkit.googleapis.com/`)
        .replace('https://securetoken.googleapis.com/', `http://${AUTH}/securetoken.googleapis.com/`)
        .replace('https://firestore.googleapis.com/', `http://${STORE}/`)
        .replace(`https://us-central1-${PROJECT}.cloudfunctions.net/`, `http://${FUNCS}/${PROJECT}/us-central1/`);
      return new Promise((resolve, reject) => {
        const req = http.request(to, { method: init.method || 'GET', headers: init.headers }, (res: any) => {
          let text = '';
          res.on('data', (d: string) => (text += d));
          res.on('end', () => resolve({ ok: res.statusCode < 300, status: res.statusCode, text: async () => text, json: async () => JSON.parse(text) }));
        });
        req.on('error', reject);
        if (init.body) req.write(init.body);
        req.end();
      });
    }) as unknown as typeof fetch;
  });
  afterAll(() => {
    globalThis.fetch = realFetch;
  });

  /** An account in the auth emulator with a confirmed email (set through the emulator's admin access). */
  async function account(email: string, name: string) {
    await auth.signUp(email, 'secret123', name).catch(() => undefined);
    const s = await auth.signIn(email, 'secret123');
    await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
      method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ localId: s.userId, emailVerified: true }),
    });
    return auth.signIn(email, 'secret123');
  }
  const as = (s: import('@/lib/auth').Session | null) => store.setState({ session: s });
  const stamp = Date.now().toString(36);

  test('owner, invitation, church, posts, members, comments, reactions, saved posts, Discover, reports', async () => {
    // The owner (OWNER_EMAILS in functions/.env.demo-askholybible) activates their role.
    as(await account('owner@example.com', 'Owner'));
    await church.claimOwner();
    expect(church.isOwner()).toBe(true);

    // A pastor is invited and creates their church.
    const pastorEmail = `pastor.${stamp}@example.com`;
    const inv = await church.createInvitation('pastor', pastorEmail);
    const link = church.parseInviteLink(inv.link)!;
    expect(link).toBeTruthy();
    const pastor = await account(pastorEmail, 'Abouna Mina');
    as(pastor);
    expect(church.isOwner()).toBe(false);
    const preview = await church.previewInvitation(link.id, link.token);
    expect(preview).toMatchObject({ kind: 'pastor', state: 'valid', forYou: true, emailVerified: true });
    const { churchId, churchStatus } = await church.redeemInvitation(link.id, link.token, { name: `St. Mark ${stamp}`, city: 'Cairo', country: 'Egypt', language: 'ar', about: 'Welcome' });
    expect(churchStatus).toBe('active');
    await expect(church.redeemInvitation(link.id, link.token, { name: 'Again', city: '', country: '', language: 'ar', about: '' })).rejects.toThrow();

    // The pastor posts for everyone and for members only, and sets the church to need approval.
    const pub = await church.publish({ churchId, churchName: `St. Mark ${stamp}`, role: 'pastor', kind: 'announcement', visibility: 'public', text: 'Liturgy at 8', photos: [], verse: { ref: 'John 3:16', text: 'For God so loved the world' } });
    const priv = await church.publish({ churchId, churchName: `St. Mark ${stamp}`, role: 'pastor', kind: 'post', visibility: 'members', text: 'Members meeting', photos: [] });
    await church.publish({ churchId, churchName: `St. Mark ${stamp}`, role: 'pastor', kind: 'story', visibility: 'public', text: 'Today', photos: [] });

    // A guest finds the church and sees only the public post.
    as(null);
    const found = await church.listChurches({ search: 'mark' });
    expect(found.map((d) => d.id)).toContain(churchId);
    const guestFeed = await church.churchFeed(churchId, null);
    expect(guestFeed.map((d) => d.id)).toEqual(expect.arrayContaining([pub]));
    expect(guestFeed.map((d) => d.id)).not.toContain(priv);
    expect((await church.discoverPosts()).map((d) => d.id)).toContain(pub);
    expect(await church.getPost(priv)).toBeNull();

    // A reader joins (waiting for approval), the pastor approves, the member sees the members' post.
    const member = await account(`member.${stamp}@example.com`, 'Mary');
    as(member);
    const ch = (await church.getChurch(churchId))!.data;
    expect(await church.join(churchId, ch)).toBe('pending');
    expect((await church.churchFeed(churchId, await church.myMembership(churchId))).map((d) => d.id)).not.toContain(priv);
    as(pastor);
    const waiting = await church.members(churchId, 'pending');
    expect(waiting.map((d) => d.data.uid)).toContain(member.userId);
    await church.setMember(churchId, member.userId, 'approve');
    as(member);
    const m = await church.myMembership(churchId);
    expect(m).toMatchObject({ status: 'active', role: 'member' });
    expect((await church.churchFeed(churchId, m)).map((d) => d.id)).toContain(priv);

    // A teacher can block or unblock ordinary members, but cannot use the pastor's other membership tools.
    as(pastor);
    const teacherInvite = await church.createInvitation('teacher', `teacher.${stamp}@example.com`, churchId);
    const teacherLink = church.parseInviteLink(teacherInvite.link)!;
    const teacher = await account(`teacher.${stamp}@example.com`, 'Teacher Anna');
    as(teacher);
    await church.redeemInvitation(teacherLink.id, teacherLink.token);
    expect(await church.myMembership(churchId)).toMatchObject({ status: 'active', role: 'teacher' });
    expect((await church.members(churchId)).map((d) => d.data.uid)).toContain(member.userId);
    await church.setMember(churchId, member.userId, 'ban');
    expect(await church.myMembership(churchId)).toMatchObject({ status: 'active', role: 'teacher' });
    await expect(church.setMember(churchId, member.userId, 'remove')).rejects.toThrow();
    await expect(church.setMember(churchId, pastor.userId, 'ban')).rejects.toThrow();
    as(member);
    expect(await church.myMembership(churchId)).toMatchObject({ status: 'banned', role: 'member' });
    await expect(church.addComment(pub, 'I am blocked')).rejects.toThrow();
    as(teacher);
    await church.setMember(churchId, member.userId, 'unban');
    as(member);
    expect(await church.myMembership(churchId)).toMatchObject({ status: 'active', role: 'member' });

    // A pastor blocking and restoring a teacher must preserve the teacher's role.
    as(pastor);
    await church.setMember(churchId, teacher.userId, 'ban');
    expect((await church.members(churchId, 'banned')).find((d) => d.data.uid === teacher.userId)?.data).toMatchObject({ role: 'teacher', status: 'banned' });
    await church.setMember(churchId, teacher.userId, 'unban');
    expect((await church.members(churchId)).find((d) => d.data.uid === teacher.userId)?.data).toMatchObject({ role: 'teacher', status: 'active' });

    // Comments, a reply, a reaction, saving.
    as(member);
    const { id: commentId } = await church.addComment(pub, 'Amen');
    await church.react(pub, 'amen');
    expect(await church.myReaction(pub)).toBe('amen');
    await church.save(pub, churchId, true);
    expect(await church.isSaved(pub)).toBe(true);
    expect((await church.savedPosts()).map((x) => x.id)).toContain(pub);
    await expect(church.addComment(pub, 'see https://spam.example')).rejects.toThrow();
    as(pastor);
    await church.addComment(pub, 'Thank you, Mary', commentId);
    const thread = await church.comments(pub);
    expect(thread.find((x) => x.data.parentId === commentId)?.data.authorRole).toBe('pastor');

    // The member is told about the reply; the pastor about the comment. Firestore triggers can run many seconds late
    // on a busy emulator (seen: the comment trigger ran after the old 15-second wait), so wait up to a minute.
    const until = async (check: () => Promise<boolean>) => { for (let i = 0; i < 240 && !(await check()); i++) await new Promise((r) => setTimeout(r, 250)); };
    await until(async () => (await church.notifications()).some((n) => n.data.kind === 'comment'));
    expect((await church.notifications()).some((n) => n.data.kind === 'comment')).toBe(true);
    as(member);
    await until(async () => (await church.notifications()).some((n) => n.data.kind === 'reply'));
    const notes = await church.notifications();
    expect(notes.some((n) => n.data.kind === 'reply')).toBe(true);
    expect(notes.some((n) => n.data.kind === 'membershipApproved')).toBe(true);
    await church.markRead(notes[0].id);

    // A report reaches the pastor of that church (and the backend fills in which church).
    await church.report(`posts/${pub}`, 'spam', 'test');
    as(pastor);
    await until(async () => (await church.churchReports(churchId)).length > 0);
    expect((await church.churchReports(churchId)).length).toBe(1);

    // The member cannot manage the church or post into it.
    as(member);
    await expect(church.setMember(churchId, pastor.userId, 'ban')).rejects.toThrow();
    await expect(church.publish({ churchId, churchName: 'x', role: 'member', kind: 'post', visibility: 'public', text: 'mine', photos: [] })).rejects.toThrow();
    await expect(church.updateChurch(churchId, { about: 'taken over' })).rejects.toThrow();

    // Classes and meetings. A member opens neither; the pastor opens a Sunday school class (its code comes with it)
    // and a meeting.
    await expect(church.createClass(churchId, 'x', { title: 'Mine', kind: 'meeting' })).rejects.toThrow();
    as(pastor);
    const made = await church.createClass(churchId, `St. Mark ${stamp}`, { title: 'Sunday school', description: 'Juniors', schedule: 'Fridays 10', kind: 'class' }, 4);
    const classId = made.id;
    expect(made.code).toMatch(/^\d{4}$/);
    expect(await church.classCode(classId)).toMatchObject({ code: made.code, length: 4 });
    const code = (await church.newClassCode(classId, 6)).code;
    expect(code).toMatch(/^\d{6}$/);
    await church.addLesson(classId, { title: 'Lesson 1', body: 'Read John 1', youtube: 'https://youtu.be/dQw4w9WgXcQ' });
    const meeting = await church.createClass(churchId, `St. Mark ${stamp}`, { title: 'Youth meeting', schedule: 'Saturdays 6', kind: 'meeting' });
    expect(meeting.code).toBeNull();
    await church.addLesson(meeting.id, { title: 'Topic 1', body: 'Prayer' });

    // The member sees both; reads the meeting's topics at once; the class's lessons only after joining with its code.
    as(member);
    const list = await church.churchClasses(churchId, await church.myMembership(churchId));
    expect(list.map((d) => d.id)).toEqual(expect.arrayContaining([classId, meeting.id]));
    expect(church.classKind(list.find((d) => d.id === meeting.id)!.data)).toBe('meeting');
    expect((await church.lessons(meeting.id))[0].data.title).toBe('Topic 1');
    await expect(church.lessons(classId)).rejects.toThrow();
    expect(await church.classCode(classId)).toBeNull(); // refused: only its teacher and the pastor read it
    const wrong = code.replace(/^./, (d) => String((Number(d) + 1) % 10));
    await expect(church.joinClass(churchId, wrong)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(church.validCode('٤٨٢٩')).toBe(true);
    const joined = await church.joinClass(churchId, code.replace(/\d/g, (d) => String.fromCharCode(0x660 + Number(d))));
    expect(joined).toMatchObject({ classId, already: false });
    expect(await church.myEnrollment(classId)).toMatchObject({ status: 'active', via: 'code' });
    expect((await church.myClasses(churchId)).get(classId)).toBe('active');
    const ls = await church.lessons(classId);
    expect(ls[0].data).toMatchObject({ title: 'Lesson 1', youtubeId: 'dQw4w9WgXcQ' });

    // The pastor sees the student and closes the class; its lessons close with it.
    as(pastor);
    expect((await church.enrollments(classId, 'active')).map((d) => d.id)).toContain(member.userId);
    await until(async () => (await church.notifications()).some((n) => n.data.kind === 'classJoined'));
    expect((await church.notifications()).some((n) => n.data.kind === 'classJoined' && n.data.classId === classId)).toBe(true);
    await church.updateClass(classId, { status: 'archived' });
    as(member);
    await expect(church.lessons(classId)).rejects.toThrow();
    await church.unenroll(classId);
    expect(await church.myEnrollment(classId)).toBeNull();
  }, 300_000); // about 40 backend calls: more than two minutes on a busy PC (2026-11-13)

  test('the owner finds a person, acts on them, reads the log, and speaks to everyone', async () => {
    const reader = await account(`reader${stamp}@example.com`, 'Findable Reader');
    as(await account('owner@example.com', 'Owner'));
    await church.claimOwner();
    const found = await church.ownerPeople('findable');
    expect(found.people.map((p) => p.uid)).toContain(reader.userId);
    expect((await church.ownerPerson(reader.userId)).email).toBe(reader.email);
    await church.ownerAccount(reader.userId, 'suspend', { reason: 'Test' });
    expect((await church.ownerPerson(reader.userId))).toMatchObject({ suspended: true, suspendedReason: 'Test' });
    await church.ownerAccount(reader.userId, 'restore');
    expect((await church.ownerPerson(reader.userId)).suspended).toBe(false);
    const log = await church.auditLog(undefined, 5);
    expect(log.map((l) => l.data.event)).toContain('account.restore');
    const older = await church.auditLog(log[log.length - 1].data.at, 5);
    expect(older[0].data.at).toBeLessThanOrEqual(log[log.length - 1].data.at);
    expect((await church.allChurches('active')).length).toBeGreaterThan(0);
    await church.setAnnouncement({ en: 'Hello everyone', ar: 'سلام للجميع', days: 2 });
    as(null); // a guest reads it too
    expect(await church.currentAnnouncement()).toMatchObject({ en: 'Hello everyone', ar: 'سلام للجميع' });
    as(await account('owner@example.com', 'Owner'));
    await church.setAnnouncement({ clear: true });
    expect(await church.currentAnnouncement()).toBeNull();
    await expect(church.ownerPeople('')).resolves.toBeTruthy();
    as(reader);
    await expect(church.ownerPeople('')).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
  }, 120_000);

  // What a pastor met on 2026-11-13: the sign-in token keeps "email not confirmed" until it is renewed (the app renews
  // it only when it runs out, up to an hour later), so confirming and coming straight back did not help.
  test('a pastor who confirms the email after signing in: the old token still says no, a fresh one accepts', async () => {
    as(await account('owner@example.com', 'Owner'));
    await church.claimOwner();
    const email = `late.${stamp}@example.com`;
    const link = church.parseInviteLink((await church.createInvitation('pastor', email)).link)!;
    const s = (await auth.signUp(email, 'secret123', 'Abouna Late'))!;
    as(s);
    expect(await church.previewInvitation(link.id, link.token)).toMatchObject({ forYou: true, emailVerified: false });
    // the pastor opens the confirmation link (here through the emulator's admin access)
    await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
      method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ localId: s.userId, emailVerified: true }),
    });
    const details = { name: `St. Late ${stamp}`, city: '', country: '', language: 'ar', about: '' };
    expect(await church.previewInvitation(link.id, link.token)).toMatchObject({ emailVerified: false });
    await expect(church.redeemInvitation(link.id, link.token, details)).rejects.toThrow(/Confirm your email/);
    // what the invitation screen does now: a fresh token first
    await cloud.idToken(true, true);
    expect(await church.previewInvitation(link.id, link.token)).toMatchObject({ forYou: true, emailVerified: true });
    expect((await church.redeemInvitation(link.id, link.token, details)).role).toBe('pastor');
  }, 120_000);
});
