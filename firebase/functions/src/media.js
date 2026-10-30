// Photo processing (Task1 §16, D8). An original lands in uploads/{church}/{uploader}/{post}/{name}; this function
// checks that it really is an image (whatever its name or type claim), turns it upright, removes its metadata (GPS
// location included), makes a 1600 px picture and a 480 px thumbnail in WebP, asks SafeSearch whether it is
// appropriate, attaches the result to the post and deletes the original.
const { onObjectFinalized } = require('firebase-functions/v2/storage');
const { getStorage } = require('firebase-admin/storage');
const { applicationDefault } = require('firebase-admin/app');
const { db, config, audit } = require('./common');

const MAX_PIXELS = 40_000_000;
const UPLOAD = /^uploads\/([A-Za-z0-9_-]{1,64})\/([A-Za-z0-9_-]{1,128})\/([A-Za-z0-9_-]{1,64})\/([A-Za-z0-9_-]{1,40})\.(jpg|jpeg|png|webp|heic|heif)$/;

/** SafeSearch on the thumbnail: 'ok', 'blocked' (likely adult, violent or racy) or 'review' (the check failed). */
async function safeSearch(bytes) {
  if (process.env.FUNCTIONS_EMULATOR === 'true' || process.env.SAFESEARCH === 'off') return 'ok';
  try {
    const { access_token: token } = await applicationDefault().getAccessToken();
    const r = await fetch('https://vision.googleapis.com/v1/images:annotate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ image: { content: bytes.toString('base64') }, features: [{ type: 'SAFE_SEARCH_DETECTION' }] }] }),
    });
    if (!r.ok) return 'review';
    const s = ((await r.json()).responses || [{}])[0].safeSearchAnnotation;
    if (!s) return 'review';
    const bad = (v) => v === 'LIKELY' || v === 'VERY_LIKELY';
    return bad(s.adult) || bad(s.violence) || bad(s.racy) ? 'blocked' : 'ok';
  } catch {
    return 'review';
  }
}

// Two photos at a time per instance: each can take a few hundred MB while it is resized.
// It runs where the bucket is (us-east1); a Storage trigger cannot listen to a bucket in another region.
exports.onUploadFinalized = onObjectFinalized({ region: 'us-east1', memory: '1GiB', timeoutSeconds: 120, cpu: 1, concurrency: 2 }, async (event) => {
  const path = event.data.name || '';
  const m = path.match(UPLOAD);
  if (!m) return;
  const [, churchId, uid, postId, name] = m;
  const bucket = getStorage().bucket(event.data.bucket);
  const original = bucket.file(path);
  const drop = () => original.delete().catch(() => undefined);

  const postRef = db.doc(`posts/${postId}`);
  const post = await postRef.get();
  // Uploads are only accepted for a post the uploader already created in that church (storage.rules checks this too).
  if (!post.exists || post.get('authorId') !== uid || post.get('churchId') !== churchId) return drop();
  const cfg = await config();
  if (!cfg.uploadsEnabled) return drop();

  const sharp = require('sharp');
  let full;
  let thumb;
  let meta;
  try {
    const [bytes] = await original.download();
    meta = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).metadata();
    if (!meta.width || !meta.height) throw new Error('not an image');
    // .rotate() applies the camera orientation; WebP output carries no EXIF/GPS unless asked to keep it.
    full = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    thumb = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).rotate().resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true }).webp({ quality: 72 }).toBuffer({ resolveWithObject: true });
  } catch {
    await setAttachment(postRef, name, { status: 'failed' });
    return drop();
  }

  // With SafeSearch switched off (config), photos still go out only as their post allows; reports and the pastor remain.
  const verdict = cfg.safeSearch ? await safeSearch(thumb.data) : 'ok';
  const base = `media/${churchId}/${postId}/${name}`;
  const opts = (buf) => ({ contentType: 'image/webp', resumable: false, metadata: { cacheControl: 'private, max-age=86400' } });
  await bucket.file(`${base}.webp`).save(full.data, opts(full));
  await bucket.file(`${base}_t.webp`).save(thumb.data, opts(thumb));
  await drop();

  const status = verdict === 'blocked' ? 'blocked' : verdict === 'review' ? 'review' : 'ready';
  await setAttachment(postRef, name, { status, path: `${base}.webp`, thumb: `${base}_t.webp`, w: full.info.width, h: full.info.height });
  if (status === 'blocked') {
    await postRef.update({ status: 'hidden', hiddenBy: 'safesearch' });
    await db.collection('reports').add({ reporterId: 'system', target: `posts/${postId}`, category: 'abuse', note: 'SafeSearch flagged a photo', createdAt: new Date() });
    await audit('media.blocked', null, { postId, churchId, uploader: uid });
  }
});

/** Updates one attachment (matched by its name) in the post's list, in a transaction. */
async function setAttachment(postRef, name, patch) {
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(postRef);
    if (!snap.exists) return;
    const list = (snap.get('attachments') || []).map((a) => (a && a.name === name ? { ...a, ...patch } : a));
    tx.update(postRef, { attachments: list });
  });
}
