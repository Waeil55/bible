// Writes the website pages the app stores ask for, from the app's own texts:
//   ../public/privacy.html  the privacy policy (src/lib/privacy.json, the same text as the app's Privacy screen)
//   ../public/support.html  help and contact (the App Store's "Support URL")
//   ../public/app.html      the QR codes on shared verse pictures land here and go on to the right store
//   ../public/invite.html   church invitation links (Task1 §10) land here and open the invitation in the app
//                           (store/links.json: put the App Store address in "appStore" once Apple gives the app its number)
// Run: npm run web-pages (then push, and Render publishes them).
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, '..', 'public');
const privacy = require('../src/lib/privacy.json');
const links = require('../store/links.json');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mail = (s) => esc(s).replace(/\{contact\}/g, `<a href="mailto:${esc(privacy.contact)}">${esc(privacy.contact)}</a>`);

const SUPPORT = {
  en: {
    title: 'Help and support',
    intro: 'Ask Holy Bible: the Holy Bible in Arabic and English with the explanations of Coptic Orthodox pastors for every chapter and verse, the daily readings, the Synaxarium, the Agpeya, hymns and sermons.',
    sections: [
      { h: 'Reading without internet', p: ['Every chapter you open is kept on your phone. To keep the whole Bible at once: Settings, then Download the whole Bible.'] },
      { h: 'Languages', p: ['Settings has separate choices for the app language, the Bible reading language and the explanations language (Arabic or English).'] },
      { h: 'The Bible Helper', p: ['The helper answers from the stored explanations and names the source of every point. AI-written answers are sent to our helper server only if you allow it; you can turn them on or off in Settings, under AI-written answers.'] },
      { h: 'Your data', p: ['Bookmarks, highlights, notes and your reading plan are kept on your phone. Settings can clear the offline copy, and deleting the app removes everything. If you use an account, Profile, then Delete account, removes it and everything synced to it.'] },
      // The stores ask for a page where an account can be deleted without the app (Google Play's "Delete account URL").
      {
        id: 'delete-account',
        h: 'Delete your Ask Holy Bible account',
        p: [
          'In the app: Profile, then Delete account. The account is deleted at once.',
          'Without the app: write to {contact} from the email address of your account and ask us to delete it. We delete it within 7 days and reply when it is done.',
          'Deleting the account erases your profile, your synced bookmarks, highlights, notes, plan and history, your saved posts, your notifications and your church memberships, and takes you out of your classes. Comments you wrote stay in their conversations under the name "Former member", and your reactions stay in the totals without your name. Copies can remain in our encrypted backups for up to 14 days, then they are gone.',
        ],
      },
      { h: 'Report a mistake or ask a question', p: ['Write to {contact}. Please name the book, chapter and verse, or the page, and say which phone you use.'] },
    ],
  },
  ar: {
    title: 'المساعدة والدعم',
    intro: 'Ask Holy Bible (الكتاب المقدس): الكتاب المقدس بالعربية والإنجليزية مع تفاسير آباء الكنيسة القبطية الأرثوذكسية لكل أصحاح وآية، والقراءات اليومية والسنكسار والأجبية والألحان والعظات.',
    sections: [
      { h: 'القراءة بدون إنترنت', p: ['كل أصحاح تفتحه يُحفظ على هاتفك. ولحفظ الكتاب المقدس كله مرة واحدة: الإعدادات، ثم تحميل الكتاب المقدس كاملًا.'] },
      { h: 'اللغات', p: ['في الإعدادات اختيارات منفصلة للغة التطبيق ولغة قراءة الكتاب المقدس ولغة التفاسير (العربية أو الإنجليزية).'] },
      { h: 'مساعد الكتاب المقدس', p: ['يجيب المساعد من التفاسير المحفوظة ويذكر مصدر كل نقطة. ولا تُرسل الأسئلة إلى خادم المساعد ليكتب الذكاء الاصطناعي الإجابة إلا إذا سمحت بذلك، ويمكنك تشغيل ذلك أو إيقافه من الإعدادات في «إجابات يكتبها الذكاء الاصطناعي».'] },
      { h: 'بياناتك', p: ['العلامات والتظليلات والملاحظات وخطة القراءة محفوظة على هاتفك. يمكن حذف النسخة المحفوظة من الإعدادات، وحذف التطبيق يحذف كل شيء. وإذا كان لديك حساب، فمن الملف الشخصي ثم حذف الحساب يُحذف الحساب وكل ما تمت مزامنته معه.'] },
      {
        id: 'delete-account-ar',
        h: 'حذف حسابك في Ask Holy Bible',
        p: [
          'من داخل التطبيق: الملف الشخصي، ثم حذف الحساب. ويُحذف الحساب فورًا.',
          'بدون التطبيق: راسلنا على {contact} من البريد المسجل به حسابك واطلب حذفه. نحذفه خلال 7 أيام ونرد عليك عند الانتهاء.',
          'يمحو حذف الحساب ملفك الشخصي وما تمت مزامنته من علامات وتظليلات وملاحظات وخطة وسجل، ومنشوراتك المحفوظة وإشعاراتك وعضويتك في الكنائس، ويخرجك من فصولك. تبقى التعليقات التي كتبتها في مكانها باسم «عضو سابق»، وتبقى تفاعلاتك ضمن الأعداد بدون اسمك. وقد تبقى نسخ في نسخنا الاحتياطية المشفّرة حتى 14 يومًا، ثم تُحذف.',
        ],
      },
      { h: 'الإبلاغ عن خطأ أو طرح سؤال', p: ['راسلنا على {contact}. اذكر السفر والأصحاح والآية أو الصفحة، ونوع هاتفك.'] },
    ],
  },
};

function page({ title, body, lang = 'en', head = '' }) {
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Ask Holy Bible</title>
<link rel="icon" type="image/png" sizes="32x32" href="icons/holy-bible-32.png">
<link rel="stylesheet" href="fonts/fonts.css">
${head}<style>
:root { --ink: #2b1d0e; --soft: #5b4a36; --paper: #f3e7cf; --panel: #fbf6ec; --edge: #e2d3b6; --accent: #7a2e12; color-scheme: light; }
@media (prefers-color-scheme: dark) { :root { --ink: #e8dcc4; --soft: #c9b998; --paper: #1e1812; --panel: #171310; --edge: #332a20; --accent: #e0a458; color-scheme: dark; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 17px/1.65 "Crimson Pro", Georgia, serif; }
main { max-width: 760px; margin: 0 auto; padding: 28px 16px 64px; }
header { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
header img { width: 48px; height: 48px; border-radius: 11px; }
header b { font-size: 20px; }
nav { margin: 8px 0 20px; font: 15px "Cairo", system-ui, sans-serif; }
nav a { margin-inline-end: 14px; }
a { color: var(--accent); }
section { background: var(--panel); border: 1px solid var(--edge); border-radius: 16px; padding: 18px 20px; margin: 18px 0; }
section[dir="rtl"] { font-family: "Amiri", "Noto Naskh Arabic", serif; font-size: 19px; }
h1 { font-size: 28px; margin: 0 0 4px; }
h2 { font-size: 20px; margin: 22px 0 4px; color: var(--accent); }
p { margin: 6px 0; }
.muted { color: var(--soft); font-size: 15px; }
.stores { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 14px; }
.stores a { display: inline-block; padding: 12px 18px; border-radius: 12px; background: var(--ink); color: var(--paper); text-decoration: none; font: 600 16px "Cairo", system-ui, sans-serif; }
.stores span { padding: 12px 18px; border-radius: 12px; border: 1px dashed var(--edge); color: var(--soft); font: 16px "Cairo", system-ui, sans-serif; }
</style>
</head>
<body>
<main>
<header><img src="icons/holy-bible-192.png" alt=""><b>Ask Holy Bible · الكتاب المقدس</b></header>
<nav><a href="./">Website · الموقع</a><a href="support.html">Support · الدعم</a><a href="privacy.html">Privacy · الخصوصية</a></nav>
${body}
</main>
</body>
</html>
`;
}

function doc(d, lang) {
  const rtl = lang === 'ar';
  const parts = [`<section dir="${rtl ? 'rtl' : 'ltr'}" lang="${lang}">`, `<h1>${esc(d.title)}</h1>`];
  if (d.updated) parts.push(`<p class="muted">${esc(d.updated)}</p>`);
  parts.push(`<p>${mail(d.intro)}</p>`);
  for (const s of d.sections) {
    parts.push(s.id ? `<h2 id="${esc(s.id)}">${esc(s.h)}</h2>` : `<h2>${esc(s.h)}</h2>`);
    for (const p of s.p) parts.push(`<p>${mail(p)}</p>`);
  }
  parts.push('</section>');
  return parts.join('\n');
}

const pages = {};
const write = (name, html) => {
  pages[name] = html;
};

write('privacy.html', page({ title: 'Privacy Policy', body: doc(privacy.en, 'en') + '\n' + doc(privacy.ar, 'ar') }));
write('support.html', page({ title: 'Help and support', body: doc(SUPPORT.en, 'en') + '\n' + doc(SUPPORT.ar, 'ar') + `\n<p class="muted">${mail('Contact: {contact}')}</p>` }));

// the QR codes on shared pictures: app.html?ios / app.html?android (or the phone's own store when neither is given)
const storeButton = (url, label) => (url ? `<a href="${esc(url)}">${esc(label)}</a>` : `<span>${esc(label)} · soon · قريبًا</span>`);
write('app.html', page({
  title: 'Get the app',
  head: `<script>
(function () {
  var stores = ${JSON.stringify({ ios: links.appStore || '', android: links.googlePlay || '' })};
  var q = location.search.slice(1);
  var ua = navigator.userAgent || '';
  var want = /^(ios|android)$/.test(q) ? q : /android/i.test(ua) ? 'android' : /iphone|ipad|ipod|macintosh.*mobile/i.test(ua) ? 'ios' : '';
  if (want && stores[want]) location.replace(stores[want]);
})();
</script>
`,
  body: `<section dir="ltr" lang="en">
<h1>Get the Holy Bible app</h1>
<p>The Holy Bible in Arabic and English with the explanations of Coptic Orthodox pastors, the daily readings, the Synaxarium and the Agpeya.</p>
<div class="stores">${storeButton(links.appStore, 'App Store')}${storeButton(links.googlePlay, 'Google Play')}<a href="./">Website</a></div>
</section>
<section dir="rtl" lang="ar">
<h1>حمّل تطبيق الكتاب المقدس</h1>
<p>الكتاب المقدس بالعربية والإنجليزية مع تفاسير آباء الكنيسة القبطية الأرثوذكسية، والقراءات اليومية والسنكسار والأجبية.</p>
<div class="stores">${storeButton(links.appStore, 'App Store')}${storeButton(links.googlePlay, 'Google Play')}<a href="./">الموقع</a></div>
</section>`,
}));

// Church invitation links (Task1 §10): invite.html#i=…&t=… opens the invitation in the app. The id and token travel
// after "#", which browsers never send to any server, and this page only hands them to the app on this phone.
write('invite.html', page({
  title: 'Church invitation',
  head: `<meta name="referrer" content="no-referrer">
<script>
(function () {
  var m = location.hash.match(/i=([A-Za-z0-9]{10,40})&t=([A-Za-z0-9_-]{20,100})/);
  window.__inviteLink = m ? 'askholybible://invite?i=' + m[1] + '&t=' + m[2] : '';
  document.addEventListener('DOMContentLoaded', function () {
    var ok = Boolean(window.__inviteLink);
    document.querySelectorAll('[data-open]').forEach(function (a) { if (ok) a.href = window.__inviteLink; else a.style.display = 'none'; });
    document.querySelectorAll('[data-bad]').forEach(function (p) { p.style.display = ok ? 'none' : 'block'; });
    if (ok && /android|iphone|ipad|ipod/i.test(navigator.userAgent || '')) location.href = window.__inviteLink;
  });
})();
</script>
`,
  body: `<section dir="ltr" lang="en">
<h1>You are invited to Ask Holy Bible</h1>
<p>A pastor invited you to lead your church, or to serve in theirs as a pastor or a teacher, on Ask Holy Bible. The invitation works once, for 24 hours, and only for the email address it was sent to.</p>
<p data-bad style="display:none"><b>This link is incomplete.</b> Ask the person who invited you to send it again.</p>
<ol><li>Install the app (below), and sign in with the invited email.</li><li>Confirm your email address (the app sends the message).</li><li>Come back to this page and press <b>Open in the app</b>.</li></ol>
<div class="stores"><a data-open href="#">Open in the app</a>${storeButton(links.appStore, 'App Store')}${storeButton(links.googlePlay, 'Google Play')}</div>
</section>
<section dir="rtl" lang="ar">
<h1>أنت مدعو إلى Ask Holy Bible</h1>
<p>دعاك كاهن لتقود كنيستك، أو لتخدم في كنيسته كاهنًا أو خادمًا، على Ask Holy Bible. الدعوة تصلح مرة واحدة، لمدة 24 ساعة، وللبريد الذي أُرسلت إليه فقط.</p>
<p data-bad style="display:none"><b>هذا الرابط ناقص.</b> اطلب من صاحب الدعوة أن يرسله مرة أخرى.</p>
<ol><li>ثبّت التطبيق (بالأسفل) وسجّل الدخول بالبريد المدعو.</li><li>أكّد بريدك (يرسل التطبيق الرسالة).</li><li>عد إلى هذه الصفحة واضغط <b>افتح في التطبيق</b>.</li></ol>
<div class="stores"><a data-open href="#">افتح في التطبيق</a>${storeButton(links.appStore, 'App Store')}${storeButton(links.googlePlay, 'Google Play')}</div>
</section>`,
}));

// scripts/release-check.js compares these with the published files
module.exports = { pages, OUT };
if (require.main === module) {
  for (const [name, html] of Object.entries(pages)) {
    fs.writeFileSync(path.join(OUT, name), html);
    console.log('wrote', path.relative(path.join(ROOT, '..'), path.join(OUT, name)));
  }
}
