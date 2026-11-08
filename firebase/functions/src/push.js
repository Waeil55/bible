// Push notifications: a notice written to someone's inbox (users/{uid}/notifications, see notify() in common.js) also
// goes to their phones, when they turned it on there. Each phone is one document in users/{uid}/devices, written by
// the app: an iPhone gives an Expo push token (Expo's push service holds the Apple key, kept by EAS), an Android phone
// gives a Firebase Cloud Messaging token, sent to here through Firebase's own messaging. Nothing else about the person
// is sent: the text says what happened, and opening it shows the rest in the app.
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { db } = require('./common');

const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
const CHANNEL = 'church';
// Reactions are counted once a day in the inbox; a buzz for each would only be noise.
const QUIET = new Set(['reactions', 'classReactions']);

const ROLE = { en: { pastor: 'pastor', teacher: 'teacher', member: 'member' }, ar: { pastor: 'كاهن', teacher: 'خادم', member: 'عضو' } };
const PLACE = { en: ['first', 'second', 'third'], ar: ['الأول', 'الثاني', 'الثالث'] };
const APP = { en: 'Ask Holy Bible', ar: 'الكتاب المقدس' };

// The inbox's own sentences (mobile/src/lib/i18n-church.ts and i18n-classroom.ts), so the phone and the app agree.
const TEXT = {
  en: {
    announcement: '{text}',
    comment: '{name} commented on your post', reply: '{name} replied to your comment',
    invitation: '{name} invited you to be a {role}. Open the link they sent you.', invitationAccepted: '{name} accepted your invitation.',
    membershipApproved: 'Your membership was approved.', roleChanged: 'Your role in the church is now: {role}.', churchApproved: 'Your church was approved.',
    churchDeclined: 'Your church request was not approved. {note}', churchSuspended: 'Your church was suspended: {note}',
    channelRequest: 'A church asks to connect a YouTube channel.', urgentReport: 'An urgent report needs your review.',
    budget: 'Spending reached the budget ({cost} of {budget}). Paid features were switched off.',
    classRequest: '{name} asks to join {cls}', classApproved: 'You were accepted into {cls}', lesson: 'New lesson in {cls}: {title}', classJoined: '{name} joined {cls}',
    classStudy: 'New study in {cls}: {title}', classHand: '{name} raised a hand in {cls}', classBadge: 'You earned a new badge',
    classPrize: 'You came {place} in {title}!', classComment: '{name} commented in the class feed',
    classChallenge: 'A challenge starts now in {cls}: {title}', classExam: 'An exam is open in {cls}: {title}', classExamDone: '{name} handed in {title}: {r} of {n}',
    other: 'New notification',
  },
  ar: {
    announcement: '{text}',
    comment: '{name} علّق على منشورك', reply: '{name} ردّ على تعليقك',
    invitation: '{name} دعاك لتكون {role}. افتح الرابط الذي أرسله لك.', invitationAccepted: '{name} قبل دعوتك.',
    membershipApproved: 'تمت الموافقة على عضويتك.', roleChanged: 'أصبح دورك في الكنيسة: {role}.', churchApproved: 'تمت الموافقة على كنيستك.',
    churchDeclined: 'لم تتم الموافقة على طلب الكنيسة. {note}', churchSuspended: 'أُوقفت كنيستك مؤقتًا: {note}',
    channelRequest: 'كنيسة تطلب ربط قناة يوتيوب.', urgentReport: 'بلاغ عاجل يحتاج إلى مراجعتك.',
    budget: 'بلغت التكلفة الحد ({cost} من {budget}). أُوقفت الميزات المدفوعة.',
    classRequest: '{name} يطلب الانضمام إلى {cls}', classApproved: 'تم قبولك في {cls}', lesson: 'درس جديد في {cls}: {title}', classJoined: '{name} انضم إلى {cls}',
    classStudy: 'درس جديد في {cls}: {title}', classHand: '{name} رفع يده في {cls}', classBadge: 'نلت وسامًا جديدًا',
    classPrize: 'فزت بالمركز {place} في {title}!', classComment: '{name} علّق في أخبار الفصل',
    classChallenge: 'تحدٍّ يبدأ الآن في {cls}: {title}', classExam: 'امتحان مفتوح في {cls}: {title}', classExamDone: '{name} سلّم امتحان {title}: {r} من {n}',
    other: 'إشعار جديد',
  },
};

const clip = (s, n) => {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};

/** The title and text a phone shows for one notice, in the phone's language. */
function pushText(n, lang) {
  const L = lang === 'ar' ? 'ar' : 'en';
  const fill = {
    name: clip(n.name || n.inviterName, 60), cls: clip(n.className, 80), title: clip(n.title, 100), note: clip(n.note, 120),
    role: ROLE[L][n.role] || ROLE[L].member, place: PLACE[L][Math.min(Math.max((n.place || 1) - 1, 0), 2)],
    r: n.right ?? 0, n: n.total ?? 0, cost: n.cost ?? '', budget: n.budget ?? '', text: clip(n.text, 180),
  };
  let body = (TEXT[L][n.kind] || TEXT[L].other).replace(/\{(\w+)\}/g, (_, k) => String(fill[k] ?? '')).trim();
  // an announcement says who sends it: the pastor or one of the church's teachers
  if (n.kind === 'announcement' && fill.name && body) body = clip(`${fill.name}: ${body}`, 220);
  const title = clip(n.kind === 'announcement' ? n.churchName : n.className || n.churchName, 60) || APP[L];
  return { title, body: body || TEXT[L].other };
}

/** What the app needs to open the right page when the notice is tapped (the same fields the inbox opens from). */
function pushData(n, id) {
  const out = { nid: id, kind: String(n.kind || '') };
  for (const k of ['postId', 'churchId', 'classId', 'challengeId', 'itemId']) if (n[k]) out[k] = String(n[k]);
  return out;
}

const isExpo = (token) => /^Expo(nent)?PushToken\[[^\]]+\]$/.test(token);

/**
 * Sends one notice to every phone of one person and forgets the phones that are gone (app removed, notifications
 * reset). fcmSend is Firebase's messaging (replaced in the tests); fetch reaches Expo's push service.
 */
async function deliver(uid, id, n, { fcmSend = (m) => getMessaging().send(m) } = {}) {
  if (!uid || QUIET.has(n.kind)) return { sent: 0 };
  const devices = await db.collection(`users/${uid}/devices`).limit(10).get();
  if (devices.empty) return { sent: 0 };
  const data = pushData(n, id);
  const gone = [];
  const expo = [];
  let sent = 0;
  for (const d of devices.docs) {
    const token = String(d.get('token') || '');
    const { title, body } = pushText(n, d.get('lang'));
    if (d.get('type') === 'expo' && isExpo(token)) {
      expo.push({ ref: d.ref, message: { to: token, title, body, data, sound: 'default', channelId: CHANNEL } });
    } else if (d.get('type') === 'fcm' && token) {
      // A data message: the app's notification service shows it (expo-notifications reads title, message, body and
      // channelId) and hands the tap to the app, whether it is open, in the background or closed.
      try {
        await fcmSend({ token, data: { title, message: body, body: JSON.stringify(data), channelId: CHANNEL, sound: 'default' }, android: { priority: 'high', ttl: 86_400_000 } });
        sent++;
      } catch (e) {
        if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(String(e.code || e.message))) gone.push(d.ref);
      }
    } else {
      gone.push(d.ref);
    }
  }
  if (expo.length) {
    try {
      const r = await fetch(EXPO_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(expo.map((x) => x.message)),
      });
      const tickets = (await r.json().catch(() => ({}))).data || [];
      tickets.forEach((t, i) => {
        if (t && t.status === 'ok') sent++;
        else if (t && t.details && t.details.error === 'DeviceNotRegistered') gone.push(expo[i].ref);
      });
    } catch (e) {
      console.warn('push: Expo push service not reached', String(e && e.message));
    }
  }
  await Promise.all(gone.map((ref) => ref.delete().catch(() => undefined)));
  return { sent, forgotten: gone.length };
}

exports.onNoticeCreated = onDocumentCreated('users/{uid}/notifications/{id}', async (event) => {
  await deliver(event.params.uid, event.params.id, event.data.data());
});

exports._test = { pushText, pushData, deliver, isExpo };
