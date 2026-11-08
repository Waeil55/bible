// Backend pieces run directly against the Firestore emulator: the YouTube sync (YouTube itself replaced by recorded
// answers: live, upcoming and ended streams, a deleted video, an exhausted quota, no API key) and the spending guard.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'demo-askholybible';
const fnRequire = require('module').createRequire(path.join(__dirname, '..', 'functions', 'package.json'));
const { _test: yt } = fnRequire('./src/youtube.js');
const { db } = fnRequire('./src/common.js');
const { budgetGuard } = fnRequire('./src/maintenance.js');

const CH = 'UCabcdefghijklmnopqrstuv';
const entry = (id, title, link = `https://www.youtube.com/watch?v=${id}`) =>
  `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><link rel="alternate" href="${link}"/><published>2026-10-20T10:00:00+00:00</published></entry>`;
const FEED = `<feed>${entry('liveVideo01', 'Sunday Liturgy &amp; Sermon')}${entry('upcoming001', 'Vespers')}${entry('oldVideo001', 'Bible study')}${entry('shortVid001', 'A verse', 'https://www.youtube.com/shorts/shortVid001')}</feed>`;

let calls;
function fakeYouTube({ feed = FEED, api = {}, apiStatus = 200 } = {}) {
  calls = { feed: 0, api: 0 };
  global.fetch = async (url) => {
    if (url.includes('/feeds/videos.xml')) { calls.feed++; return new Response(feed, { status: 200 }); }
    if (url.includes('/youtube/v3/videos')) {
      calls.api++;
      if (apiStatus !== 200) return new Response(JSON.stringify({ error: { errors: [{ reason: 'quotaExceeded' }], message: 'quota exceeded' } }), { status: apiStatus });
      const ids = new URL(url).searchParams.get('id').split(',');
      return new Response(JSON.stringify({ items: ids.filter((id) => api[id]).map((id) => ({ id, ...api[id] })) }), { status: 200 });
    }
    throw new Error(`unexpected request ${url}`);
  };
}
const live = { snippet: { liveBroadcastContent: 'live' }, liveStreamingDetails: { actualStartTime: '2026-10-28T08:00:00Z' } };
const upcoming = { snippet: { liveBroadcastContent: 'upcoming' }, liveStreamingDetails: { scheduledStartTime: '2026-10-29T17:00:00Z' } };
const plain = { snippet: { liveBroadcastContent: 'none' }, contentDetails: { duration: 'PT45M' } };

beforeEach(async () => {
  await db.recursiveDelete(db.collection('videos'));
  await db.recursiveDelete(db.collection('config'));
  await db.doc('churches/C1').set({ name: 'St. Mary', status: 'active', youtubeChannelId: CH });
  process.env.YOUTUBE_API_KEY = 'test-key';
});
const church = () => db.doc('churches/C1').get();

test('the feed is read: titles decoded, Shorts recognised', () => {
  const v = yt.parseFeed(FEED);
  assert.equal(v.length, 4);
  assert.equal(v[0].title, 'Sunday Liturgy & Sermon');
  assert.equal(v.find((x) => x.videoId === 'shortVid001').isShort, true);
});

test('live and upcoming streams appear on the church; a later run with nothing new asks the API only about them', async () => {
  fakeYouTube({ api: { liveVideo01: live, upcoming001: upcoming, oldVideo001: plain, shortVid001: plain } });
  await yt.syncChurch(await church());
  const c = (await church()).data();
  assert.equal(c.isLive, true);
  assert.equal(c.live.videoId, 'liveVideo01');
  assert.equal(c.upcoming.videoId, 'upcoming001');
  assert.equal((await db.doc('videos/oldVideo001').get()).get('duration'), 'PT45M');
  assert.equal(calls.api, 1);

  // The stream ends; the recording stays available as a normal video.
  const ended = { snippet: { liveBroadcastContent: 'none' }, liveStreamingDetails: { actualStartTime: '2026-10-28T08:00:00Z', actualEndTime: '2026-10-28T10:00:00Z' } };
  fakeYouTube({ api: { liveVideo01: ended, upcoming001: upcoming } });
  await yt.syncChurch(await church());
  const after = (await church()).data();
  assert.equal(after.isLive, false);
  assert.equal(after.live, null);
  assert.equal((await db.doc('videos/liveVideo01').get()).get('liveStatus'), 'ended');
  assert.equal((await db.doc('config/youtube').get()).get('units'), 2);
});

test('a stream deleted or made private stops being shown', async () => {
  fakeYouTube({ api: { liveVideo01: live, upcoming001: upcoming, oldVideo001: plain, shortVid001: plain } });
  await yt.syncChurch(await church());
  fakeYouTube({ api: { liveVideo01: live } }); // upcoming001 no longer returned
  await yt.syncChurch(await church());
  const v = (await db.doc('videos/upcoming001').get()).data();
  assert.equal(v.available, false);
  assert.equal((await church()).get('upcoming'), null);
});

test('an exhausted quota is remembered and the API is not asked again that day; the feed still works', async () => {
  fakeYouTube({ apiStatus: 403 });
  await yt.syncChurch(await church());
  assert.ok((await db.doc('config/youtube').get()).get('quotaExceededAt'));
  assert.equal((await db.collection('videos').get()).size, 4);
  fakeYouTube({ api: { liveVideo01: live } });
  await yt.syncChurch(await church());
  assert.equal(calls.api, 0);
  assert.equal(calls.feed, 1);
});

test('without an API key only the free feed is used', async () => {
  delete process.env.YOUTUBE_API_KEY;
  fakeYouTube();
  await yt.syncChurch(await church());
  assert.equal(calls.api, 0);
  assert.equal((await db.collection('videos').get()).size, 4);
  assert.equal((await church()).get('isLive'), false);
});

test('the spending guard switches paid features off when the budget is reached, and only then', async () => {
  const publish = (json) => budgetGuard.run({ data: { message: { json } } });
  await publish({ costAmount: 20, budgetAmount: 50, currencyCode: 'USD' });
  assert.equal((await db.doc('config/platform').get()).exists, false);
  assert.equal((await db.doc('config/billing').get()).get('cost'), 20);
  await publish({ costAmount: 51, budgetAmount: 50, currencyCode: 'USD' });
  const cfg = (await db.doc('config/platform').get()).data();
  assert.equal(cfg.uploadsEnabled, false);
  assert.equal(cfg.aiEnabled, false);
  assert.equal(cfg.youtubeSyncEnabled, false);
  assert.ok(cfg.killSwitchAt);
});

// ---------- the classroom's progress (points, streak, badges), a pure function ----------
const { _applyBump: applyBump, _pointsFor: pointsFor } = fnRequire('./src/classroom.js');
test('challenge points: 1000 at once, down to 500 at the end of the time, none for a wrong answer', () => {
  assert.equal(pointsFor(true, 0, 20000), 1000);
  assert.equal(pointsFor(true, 10000, 20000), 750);
  assert.equal(pointsFor(true, 20000, 20000), 500);
  assert.equal(pointsFor(true, 25000, 20000), 500);
  assert.equal(pointsFor(false, 0, 20000), 0);
});
test('progress: points and counts add up, the streak follows the days, badges are earned once', () => {
  const day = (s) => Date.parse(s + 'T12:00:00Z');
  let r = applyBump(null, { points: 700, counts: { answers: 1, right: 1 } }, day('2026-11-08'));
  assert.equal(r.next.points, 700);
  assert.equal(r.next.streak, 1);
  assert.deepEqual(r.newBadges, ['first_answer', 'points500']);
  // the same day again: the same streak, no badge twice
  r = applyBump(r.next, { points: 10, counts: { studies: 1 } }, day('2026-11-08'));
  assert.equal(r.next.streak, 1);
  assert.deepEqual(r.newBadges, []);
  // the next day, and the one after: the streak grows and its badge comes at three
  r = applyBump(r.next, { counts: { cards: 10 } }, day('2026-11-09'));
  r = applyBump(r.next, { counts: { cards: 10 } }, day('2026-11-10'));
  assert.equal(r.next.streak, 3);
  assert.ok(r.newBadges.includes('streak3'));
  assert.equal(r.next.counts.cards, 20);
  // a gap: back to one, but the badges earned stay
  r = applyBump(r.next, { counts: { chats: 1 } }, day('2026-11-20'));
  assert.equal(r.next.streak, 1);
  assert.ok(r.next.badges.includes('streak3'));
  // the winner's badges
  r = applyBump(r.next, { points: 300, counts: { wins: 1, podiums: 1 } }, day('2026-11-20'));
  assert.ok(r.newBadges.includes('winner') && r.newBadges.includes('podium'));
});

// ---------- push notifications (functions/src/push.js): Expo's service and Firebase messaging replaced ----------
const { _test: push } = fnRequire('./src/push.js');

test('push texts: the inbox sentence in the phone\'s language, the church or class as the title', () => {
  const a = push.pushText({ kind: 'announcement', churchName: 'St. Mark', text: 'Liturgy  at\n7 tomorrow' }, 'en');
  assert.deepEqual(a, { title: 'St. Mark', body: 'Liturgy at 7 tomorrow' });
  const c = push.pushText({ kind: 'classChallenge', className: 'Grade 5', title: 'Genesis quiz' }, 'ar');
  assert.deepEqual(c, { title: 'Grade 5', body: 'تحدٍّ يبدأ الآن في Grade 5: Genesis quiz' });
  assert.equal(push.pushText({ kind: 'roleChanged', role: 'teacher' }, 'ar').body, 'أصبح دورك في الكنيسة: خادم.');
  assert.equal(push.pushText({ kind: 'classPrize', place: 2, title: 'Exodus' }, 'en').body, 'You came second in Exodus!');
  assert.deepEqual(push.pushText({ kind: 'somethingNew' }, 'en'), { title: 'Ask Holy Bible', body: 'New notification' });
  assert.ok(push.pushText({ kind: 'announcement', churchName: 'X', text: 'a'.repeat(500) }, 'en').body.length <= 180);
  // an announcement says who sends it (a pastor or a teacher)
  assert.deepEqual(push.pushText({ kind: 'announcement', churchName: 'St. Mark', name: 'Tom', text: 'Bring your Bibles' }, 'en'), { title: 'St. Mark', body: 'Tom: Bring your Bibles' });
  assert.equal(push.pushText({ kind: 'announcement', churchName: 'مار مرقس', name: 'أبونا مينا', text: 'القداس الساعة 7' }, 'ar').body, 'أبونا مينا: القداس الساعة 7');
  assert.ok(push.pushText({ kind: 'announcement', name: 'n'.repeat(80), text: 'a'.repeat(500) }, 'en').body.length <= 220);
  assert.deepEqual(push.pushData({ kind: 'lesson', classId: 'k1', churchId: 'c1', className: 'not sent', title: 'not sent' }, 'n1'), { nid: 'n1', kind: 'lesson', churchId: 'c1', classId: 'k1' });
});

test('push delivery: iPhones through Expo, Android through Firebase, reactions stay quiet, dead phones are forgotten', async () => {
  const uid = 'pushUser';
  await db.recursiveDelete(db.collection(`users/${uid}/devices`));
  const put = (id, d) => db.doc(`users/${uid}/devices/${id}`).set({ platform: 'ios', lang: 'en', updatedAt: new Date(), ...d });
  await put('iphone', { token: 'ExponentPushToken[live]', type: 'expo', lang: 'ar' });
  await put('oldIphone', { token: 'ExponentPushToken[gone]', type: 'expo' });
  await put('android', { token: 'fcm-live', type: 'fcm', platform: 'android' });
  await put('oldAndroid', { token: 'fcm-gone', type: 'fcm', platform: 'android' });
  await put('junk', { token: 'not a token', type: 'expo' });
  const expoSent = [];
  global.fetch = async (url, init) => {
    assert.equal(url, 'https://exp.host/--/api/v2/push/send');
    const msgs = JSON.parse(init.body);
    expoSent.push(...msgs);
    return new Response(JSON.stringify({ data: msgs.map((m) => (m.to.includes('gone') ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: 'x' })) }), { status: 200 });
  };
  const fcmSent = [];
  const fcmSend = async (m) => {
    if (m.token === 'fcm-gone') throw Object.assign(new Error('gone'), { code: 'messaging/registration-token-not-registered' });
    fcmSent.push(m);
    return 'id';
  };
  const n = { kind: 'lesson', className: 'Grade 5', title: 'Moses', classId: 'k1', churchId: 'c1' };
  const r = await push.deliver(uid, 'n1', n, { fcmSend });
  assert.deepEqual(r, { sent: 2, forgotten: 3 });
  assert.equal(expoSent.length, 2);
  const live = expoSent.find((m) => m.to === 'ExponentPushToken[live]');
  assert.equal(live.title, 'Grade 5');
  assert.equal(live.body, 'درس جديد في Grade 5: Moses');
  assert.deepEqual(live.data, { nid: 'n1', kind: 'lesson', churchId: 'c1', classId: 'k1' });
  assert.equal(live.channelId, 'church');
  assert.equal(fcmSent.length, 1);
  assert.equal(fcmSent[0].data.message, 'New lesson in Grade 5: Moses');
  assert.equal(fcmSent[0].data.channelId, 'church');
  assert.deepEqual(JSON.parse(fcmSent[0].data.body), { nid: 'n1', kind: 'lesson', churchId: 'c1', classId: 'k1' });
  assert.equal(fcmSent[0].android.priority, 'high');
  const left = (await db.collection(`users/${uid}/devices`).get()).docs.map((d) => d.id).sort();
  assert.deepEqual(left, ['android', 'iphone']);
  // reactions are only counted in the inbox
  expoSent.length = 0; fcmSent.length = 0;
  assert.deepEqual(await push.deliver(uid, 'n2', { kind: 'reactions', count: 3 }, { fcmSend }), { sent: 0 });
  assert.equal(expoSent.length + fcmSent.length, 0);
  // Expo's service out of reach: nothing is forgotten, nothing breaks
  global.fetch = async () => { throw new Error('offline'); };
  const r2 = await push.deliver(uid, 'n3', n, { fcmSend });
  assert.deepEqual(r2, { sent: 1, forgotten: 0 });
  assert.equal((await db.collection(`users/${uid}/devices`).get()).size, 2);
  // someone without phones costs one read
  assert.deepEqual(await push.deliver('nobody', 'n4', n, { fcmSend }), { sent: 0 });
});
