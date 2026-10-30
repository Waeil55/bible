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

    // Comments, a reply, a reaction, saving.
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

    // The member is told about the reply; the pastor about the comment.
    const until = async (check: () => Promise<boolean>) => { for (let i = 0; i < 60 && !(await check()); i++) await new Promise((r) => setTimeout(r, 250)); };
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

    // Classes: the pastor opens one; the member asks to join, is admitted, and only then reads the lessons.
    await expect(church.createClass(churchId, 'x', { title: 'Mine', description: '', schedule: '', access: 'open' })).rejects.toThrow();
    as(pastor);
    const classId = await church.createClass(churchId, `St. Mark ${stamp}`, { title: 'Sunday school', description: 'Juniors', schedule: 'Fridays 10', access: 'approval' });
    await church.addLesson(classId, { title: 'Lesson 1', body: 'Read John 1', youtube: 'https://youtu.be/dQw4w9WgXcQ' });
    as(member);
    expect((await church.churchClasses(churchId, await church.myMembership(churchId))).map((d) => d.id)).toContain(classId);
    const k = (await church.getClass(classId))!.data;
    expect(await church.enroll(classId, k)).toBe('pending');
    await expect(church.lessons(classId)).rejects.toThrow();
    as(pastor);
    expect((await church.enrollments(classId, 'pending')).map((d) => d.id)).toContain(member.userId);
    expect((await church.churchClasses(churchId, await church.myMembership(churchId))).map((d) => d.id)).toContain(classId);
    await church.admit(classId, member.userId);
    as(member);
    expect(await church.myEnrollment(classId)).toMatchObject({ status: 'active' });
    const ls = await church.lessons(classId);
    expect(ls[0].data).toMatchObject({ title: 'Lesson 1', youtubeId: 'dQw4w9WgXcQ' });
    await until(async () => (await church.notifications()).some((n) => n.data.kind === 'classApproved'));
    as(pastor);
    await church.updateClass(classId, { status: 'archived' });
    as(member);
    await expect(church.lessons(classId)).rejects.toThrow();
    await church.unenroll(classId);
    expect(await church.myEnrollment(classId)).toBeNull();
  }, 120_000);
});
