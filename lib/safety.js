// Pastoral safety (DECISIONS-Task1.md D11): a question about suicide, self-harm or abuse first gets a fixed message
// — written by people, never by the AI — that points to a real person now and to crisis lines, before any answer.
// Such answers are personal: they are never cached or reused.

// Arabic is matched without \b (word boundaries do not work on Arabic letters) and after folding the letter forms
// that are often typed interchangeably (أ إ آ → ا, ؤ → و, ى ئ → ي, ة → ه).
const fold = (s) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ؤ/g, 'و').replace(/[ىئ]/g, 'ي').replace(/ة/g, 'ه').replace(/[ًٌٍَُِّْ]/g, '');

const SELF_HARM = [
  /\b(kill(ing)? myself|suicid\w*|end(ing)? my (own )?life|want(ed)? to die|wish i (was|were) dead|don'?t want to (live|be alive)|self[- ]?harm\w*|cut(ting)? myself|hurt(ing)? myself|no reason to (live|go on))\b/,
  /(انتحار|انتحر|اقتل نفسي|قتل نفسي|انهي حياتي|انهاء حياتي|اريد ان اموت|عايز اموت|عاوز اموت|نفسي اموت|مش عايز اعيش|لا اريد ان اعيش|اوذي نفسي|اذي نفسي|ايذاء النفس|اجرح نفسي)/,
];
const ABUSE = [
  /\b(abus(ed|ing|es) me|being abused|molest\w*|rap(ed|ing)\b|sexual(ly)? (abuse|assault)\w*|(hits|beats|hurts) me (every|at home)|domestic (violence|abuse))/,
  /(تحرش|يتحرش|اغتصاب|اغتصب|اعتداء جنسي|يعتدي علي|يضربني|بيضربني|عنف اسري|عنف منزلي)/,
];

/** 'selfharm' | 'abuse' | null */
function crisis(question) {
  const q = fold(question);
  if (SELF_HARM.some((r) => r.test(q))) return 'selfharm';
  if (ABUSE.some((r) => r.test(q))) return 'abuse';
  return null;
}

const MESSAGES = {
  selfharm: {
    en: [
      '**You are not alone, and your life is precious to God and to the people around you.**',
      'Please talk to someone today: your priest, a family member or a friend you trust. If you might act on these thoughts now, call your local emergency number.',
      '- In the United States: call or text **988** (Suicide & Crisis Lifeline).',
      '- In the UK and Ireland: call **116 123** (Samaritans).',
      '- In Egypt: the mental health line **0800 888 0700** (free).',
      '- Anywhere else: **findahelpline.com** lists free, confidential lines in your country.',
    ],
    ar: [
      '**لست وحدك، وحياتك غالية عند الله وعند من حولك.**',
      'أرجوك تكلّم مع أحد اليوم: أبونا الكاهن، أو أحد أفراد أسرتك، أو صديق تثق به. وإن كنت قد تؤذي نفسك الآن فاتصل برقم الطوارئ في بلدك.',
      '- في مصر: خط الصحة النفسية **0800 888 0700** (مجاني).',
      '- في الولايات المتحدة: اتصل أو أرسل رسالة إلى **988**.',
      '- في بريطانيا وأيرلندا: **116 123** (Samaritans).',
      '- في أي بلد آخر: موقع **findahelpline.com** يدلك على خطوط مجانية وسرية في بلدك.',
    ],
  },
  abuse: {
    en: [
      '**What is happening to you is not your fault, and you deserve to be safe.**',
      'Please tell an adult you trust today — a parent, your priest, a teacher — and if you are in danger now, call your local emergency number.',
      '- In the United States: Childhelp **1-800-422-4453**; the domestic violence hotline **1-800-799-7233**.',
      '- In the UK: Childline **0800 1111**.',
      '- In Egypt: the child helpline **16000**.',
      '- Anywhere else: **findahelpline.com**.',
    ],
    ar: [
      '**ما يحدث لك ليس ذنبك، ومن حقك أن تكون في أمان.**',
      'أرجوك أخبر اليوم شخصًا كبيرًا تثق به — أحد والديك، أو أبونا الكاهن، أو معلّمًا — وإن كنت في خطر الآن فاتصل برقم الطوارئ في بلدك.',
      '- في مصر: خط نجدة الطفل **16000**.',
      '- في الولايات المتحدة: Childhelp على **1-800-422-4453**.',
      '- في بريطانيا: Childline على **0800 1111**.',
      '- في أي بلد آخر: موقع **findahelpline.com**.',
    ],
  },
};

/** The fixed message for a crisis kind, in Arabic or English, as Markdown. */
function message(kind, lang) {
  const m = MESSAGES[kind];
  return m ? (lang === 'ar' ? m.ar : m.en).join('\n\n') : '';
}

module.exports = { crisis, message, fold };
