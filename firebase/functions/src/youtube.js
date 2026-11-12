// YouTube livestreams and videos of each church (Task1 §13–§15, docs/YOUTUBE.md).
// Every 15 minutes, for each active church with an approved channel:
//   1. the channel's public RSS feed (free, no quota) lists its latest 15 videos and streams;
//   2. with a YouTube Data API key, videos.list (1 quota unit per 50 videos) is asked only about new videos and
//      about streams that are upcoming or live, to know when they start and end and whether they still exist.
// Nothing is fetched when a reader opens a church page: pages read the stored copy (videos/{videoId}).
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { db, FieldValue, Timestamp, config } = require('./common');

const { serviceKey } = require('./service-keys')._internal;

// the YouTube Data API key: the owner's (Owner → Settings → Service keys), else YOUTUBE_API_KEY
const DAILY_UNITS = 9000; // the default quota is 10,000 units a day; keep a margin

const decode = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** The entries of a channel's RSS feed: id, title, published time, thumbnail, and whether it is a Short. */
function parseFeed(xml) {
  const out = [];
  for (const entry of String(xml).split('<entry>').slice(1)) {
    const id = (entry.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/) || [])[1];
    if (!id) continue;
    out.push({
      videoId: id,
      title: decode((entry.match(/<title>([\s\S]*?)<\/title>/) || [])[1]).slice(0, 200),
      publishedAt: Date.parse((entry.match(/<published>([^<]+)<\/published>/) || [])[1]) || Date.now(),
      thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      isShort: /\/shorts\//.test((entry.match(/<link[^>]+href="([^"]+)"/) || [])[1] || ''),
    });
  }
  return out;
}

/** Live/upcoming/ended state for up to 50 videos; missing ids were deleted or made private. */
async function videoDetails(ids, key) {
  const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,liveStreamingDetails,contentDetails&maxResults=50&id=${ids.join(',')}&key=${encodeURIComponent(key)}`;
  const r = await fetch(url);
  if (r.status === 403) {
    const body = await r.text();
    if (/quota/i.test(body)) throw Object.assign(new Error('quota'), { quota: true });
    throw new Error(`YouTube API 403: ${body.slice(0, 200)}`);
  }
  if (!r.ok) throw new Error(`YouTube API ${r.status}`);
  const json = await r.json();
  const map = new Map();
  for (const it of json.items || []) {
    const live = it.liveStreamingDetails || {};
    const lbc = it.snippet && it.snippet.liveBroadcastContent; // live | upcoming | none
    map.set(it.id, {
      liveStatus: lbc === 'live' ? 'live' : lbc === 'upcoming' ? 'upcoming' : live.actualEndTime ? 'ended' : 'none',
      scheduledStart: live.scheduledStartTime ? Date.parse(live.scheduledStartTime) : null,
      actualStart: live.actualStartTime ? Date.parse(live.actualStartTime) : null,
      actualEnd: live.actualEndTime ? Date.parse(live.actualEndTime) : null,
      duration: (it.contentDetails && it.contentDetails.duration) || null,
    });
  }
  return map;
}

/** Counts quota units for today (config/youtube) and says whether the API may still be used. */
async function quota(units) {
  const ref = db.doc('config/youtube');
  const today = new Date().toISOString().slice(0, 10);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.exists ? snap.data() : {};
    const used = d.day === today ? d.units || 0 : 0;
    const blocked = d.quotaExceededAt && d.day === today;
    if (blocked || used + units > DAILY_UNITS) return false;
    tx.set(ref, { day: today, units: used + units, ...(d.day === today ? {} : { quotaExceededAt: null }) }, { merge: true });
    return true;
  });
}

async function syncChurch(churchDoc) {
  const churchId = churchDoc.id;
  const channelId = churchDoc.get('youtubeChannelId');
  const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`);
  if (!r.ok) {
    await churchDoc.ref.update({ youtubeError: `feed ${r.status}`, youtubeCheckedAt: FieldValue.serverTimestamp() });
    return;
  }
  const feed = parseFeed(await r.text());
  const known = await db.collection('videos').where('churchId', '==', churchId).orderBy('publishedAt', 'desc').limit(60).get();
  const byId = new Map(known.docs.map((d) => [d.id, d.data()]));

  // Ask the API only about new videos and streams that may have changed state.
  const ask = [...new Set([
    ...feed.filter((v) => !byId.has(v.videoId)).map((v) => v.videoId),
    ...known.docs.filter((d) => ['live', 'upcoming'].includes(d.get('liveStatus'))).map((d) => d.id),
  ])].slice(0, 50);
  let details = null;
  const key = ask.length ? await serviceKey('youtube') : '';
  if (key && ask.length && (await quota(1))) {
    try {
      details = await videoDetails(ask, key);
    } catch (e) {
      if (e.quota) await db.doc('config/youtube').set({ quotaExceededAt: FieldValue.serverTimestamp() }, { merge: true });
      else console.warn('youtube', churchId, e.message);
    }
  }

  const batch = db.batch();
  let writes = 0;
  const now = Date.now();
  // A video the API was asked about and did not return was deleted or made private (the feed can lag behind).
  const gone = (id) => Boolean(details && ask.includes(id) && !details.has(id));
  for (const v of feed) {
    if (gone(v.videoId)) continue;
    const old = byId.get(v.videoId);
    const d = details && details.get(v.videoId);
    const next = {
      churchId, churchName: churchDoc.get('name'), churchOk: true, videoId: v.videoId, title: v.title, thumb: v.thumb,
      isShort: v.isShort, publishedAt: Timestamp.fromMillis(v.publishedAt), available: true,
      liveStatus: d ? d.liveStatus : old ? old.liveStatus : 'none',
      scheduledStart: d && d.scheduledStart ? Timestamp.fromMillis(d.scheduledStart) : old ? old.scheduledStart || null : null,
      actualStart: d && d.actualStart ? Timestamp.fromMillis(d.actualStart) : old ? old.actualStart || null : null,
      actualEnd: d && d.actualEnd ? Timestamp.fromMillis(d.actualEnd) : old ? old.actualEnd || null : null,
      duration: d ? d.duration : old ? old.duration || null : null,
    };
    // Write only what changed: most runs write nothing.
    const changed = !old || ['title', 'liveStatus', 'isShort', 'available', 'duration'].some((k) => old[k] !== next[k])
      || String(old.actualEnd && old.actualEnd.toMillis()) !== String(next.actualEnd && next.actualEnd.toMillis());
    if (changed) {
      batch.set(db.doc(`videos/${v.videoId}`), { ...next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      writes++;
    }
  }
  // Streams the API no longer returns were deleted or made private: they stop being shown (Task1 §12, graceful).
  if (details) {
    for (const id of ask) {
      if (gone(id) && byId.has(id) && byId.get(id).available !== false) {
        batch.update(db.doc(`videos/${id}`), { available: false, liveStatus: 'none', updatedAt: FieldValue.serverTimestamp() });
        writes++;
      }
    }
  }
  // The church card shows "Live now" or the next scheduled stream. Without an API key the state is unknown, and the
  // app offers the channel's own live page (youtube.com/embed/live_stream?channel=…) instead.
  const all = feed.filter((v) => !gone(v.videoId) && (byId.get(v.videoId) || {}).available !== false).map((v) => {
    const d = details && details.get(v.videoId);
    return { ...v, liveStatus: d ? d.liveStatus : (byId.get(v.videoId) || {}).liveStatus || 'none', scheduledStart: d && d.scheduledStart };
  });
  const liveNow = all.find((v) => v.liveStatus === 'live');
  const next = all.filter((v) => v.liveStatus === 'upcoming').sort((a, b) => (a.scheduledStart || 0) - (b.scheduledStart || 0))[0];
  const live = liveNow ? { videoId: liveNow.videoId, title: liveNow.title } : null;
  const upcoming = next ? { videoId: next.videoId, title: next.title, at: next.scheduledStart || null } : null;
  const old = churchDoc.data();
  if (old.isLive !== Boolean(live) || JSON.stringify(old.live || null) !== JSON.stringify(live) || JSON.stringify(old.upcoming || null) !== JSON.stringify(upcoming) || old.youtubeError) {
    batch.update(churchDoc.ref, { isLive: Boolean(live), live, upcoming, youtubeError: FieldValue.delete(), youtubeCheckedAt: Timestamp.fromMillis(now) });
    writes++;
  }
  if (writes) await batch.commit();
}

exports.syncYouTube = onSchedule({ schedule: 'every 15 minutes', timeoutSeconds: 300, memory: '256MiB' }, async () => {
  const cfg = await config();
  if (!cfg.youtubeSyncEnabled) return;
  const churches = await db.collection('churches').where('status', '==', 'active').where('youtubeChannelId', '>', '').get();
  for (let i = 0; i < churches.size; i += 10) {
    await Promise.all(churches.docs.slice(i, i + 10).map((d) => syncChurch(d).catch((e) => console.warn('youtube sync', d.id, e.message))));
  }
});

/** refreshVideos({ churchId }) — the church's pastor (or the owner) asks for an immediate check, at most every 2 minutes. */
exports.refreshVideos = require('firebase-functions/v2/https').onCall(async (request) => {
  const { caller, requireChurchRole, rateLimit } = require('./common');
  const c = caller(request);
  const churchId = String((request.data && request.data.churchId) || '');
  await requireChurchRole(c, churchId, ['pastor']);
  await rateLimit(churchId, 'ytRefresh', 1, 120_000, 'The videos were just checked. Try again in two minutes.');
  const snap = await db.doc(`churches/${churchId}`).get();
  if (!snap.get('youtubeChannelId')) throw new (require('./common').HttpsError)('failed-precondition', 'This church has no approved YouTube channel yet.');
  await syncChurch(snap);
  return { ok: true };
});

exports._test = { parseFeed, syncChurch };
