/**
 * @jest-environment node
 */
// The whole account flow (src/lib/auth.ts) against the Firebase Auth and Firestore emulators, with the deployed
// rules (firebase/firestore.rules). Skipped in plain `npm test`; run it with `npm run test:app` in firebase/.
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const STORE = process.env.FIRESTORE_EMULATOR_HOST;
const run = AUTH && STORE ? describe : describe.skip;

run('accounts in the Firebase emulators', () => {
  let auth: typeof import('@/lib/auth');
  const realFetch = globalThis.fetch;

  beforeAll(() => {
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY = 'demo-key';
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID = 'demo-askholybible';
    // The emulators answer the same paths as Google, under their own host. Jest's fetch is Expo's stand-in, so
    // requests go through Node's http (auth.ts only reads ok, status and text()).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const http = require('http');
    globalThis.fetch = ((url: string, init: RequestInit = {}) => {
      const to = url
        .replace('https://identitytoolkit.googleapis.com/', `http://${AUTH}/identitytoolkit.googleapis.com/`)
        .replace('https://securetoken.googleapis.com/', `http://${AUTH}/securetoken.googleapis.com/`)
        .replace('https://firestore.googleapis.com/', `http://${STORE}/`);
      return new Promise((resolve, reject) => {
        const req = http.request(to, { method: init.method || 'GET', headers: init.headers }, (res: any) => {
          let text = '';
          res.on('data', (d: string) => (text += d));
          res.on('end', () => resolve({ ok: res.statusCode < 300, status: res.statusCode, text: async () => text }));
        });
        req.on('error', reject);
        if (init.body) req.write(init.body);
        req.end();
      });
    }) as unknown as typeof fetch;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      auth = require('@/lib/auth');
    });
  });
  afterAll(() => {
    globalThis.fetch = realFetch;
  });

  const email = `reader${Date.now()}@example.com`;

  test('create, sync, sign in again, refresh, privacy, delete', async () => {
    const s = (await auth.signUp(email, 'secret123', 'Mina'))!;
    expect(s.email).toBe(email);
    expect(s.name).toBe('Mina');
    await auth.sendVerification(s);
    expect(await auth.emailVerified(s)).toBe(false);

    expect(await auth.pull(s)).toBeNull(); // nothing synced yet
    await auth.push(s, { marks: { 'John 3:16': 'bookmark' } });
    expect((await auth.pull<any>(s))!.data.marks['John 3:16']).toBe('bookmark');

    await expect(auth.signIn(email, 'wrong-pass')).rejects.toThrow('Wrong email or password.');
    await expect(auth.signUp(email, 'secret123', '')).rejects.toThrow('already exists');
    const again = await auth.signIn(email, 'secret123');
    expect(again.userId).toBe(s.userId);

    const refreshed = (await auth.fresh({ ...again, expiresAt: 0 }))!;
    expect(refreshed.accessToken).toBeTruthy();
    expect((await auth.pull<any>(refreshed))!.data.marks['John 3:16']).toBe('bookmark');

    // Another reader cannot see the first one's data.
    const other = (await auth.signUp(`other${Date.now()}@example.com`, 'secret123', ''))!;
    await expect(auth.pull({ ...other, userId: s.userId })).rejects.toThrow();

    await auth.resetPassword(email);
    // An old sign-in is refused before anything is removed.
    await expect(auth.deleteAccount({ ...refreshed, signedInAt: 0 })).rejects.toThrow('sign in again');
    expect((await auth.pull<any>(refreshed))!.data.marks['John 3:16']).toBe('bookmark');
    await auth.deleteAccount(refreshed);
    await expect(auth.signIn(email, 'secret123')).rejects.toThrow('Wrong email or password.');
  }, 30000);
});
