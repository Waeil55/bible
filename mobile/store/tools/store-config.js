// Writes mobile/store.config.json (EAS Metadata) from store/listing.json: the App Store listing in English and Arabic,
// the categories and the age-rating answers of store/README.md. Then, in mobile/: npx eas-cli@latest metadata:push
// Screenshots and App Privacy are not part of EAS Metadata: they are added in App Store Connect by hand, as is the
// App Review section (contact phone and the demo account, see README).
const fs = require('fs');
const path = require('path');

const MOBILE = path.join(__dirname, '..', '..');
const listing = JSON.parse(fs.readFileSync(path.join(MOBILE, 'store', 'listing.json'), 'utf8'));
const SITE = 'https://askholybible.com/';
const LOCALES = { en: 'en-US', ar: 'ar-SA' };

const info = {};
for (const [lang, locale] of Object.entries(LOCALES)) {
  const l = listing.appStore[lang];
  info[locale] = {
    title: l.name,
    subtitle: l.subtitle,
    description: l.description,
    keywords: l.keywords.split(',').map((k) => k.trim()).filter(Boolean),
    promoText: l.promotionalText,
    marketingUrl: SITE,
    supportUrl: SITE + 'support.html',
    privacyPolicyUrl: SITE + 'privacy.html',
  };
}

const config = {
  configVersion: 0,
  apple: {
    copyright: `${new Date().getFullYear()} Waeil M Mikhaeil`,
    categories: ['REFERENCE', 'BOOKS'],
    info,
    // README "Age rating": none of these. Apple's newer questions (user-generated content, messaging, AI) are answered
    // in App Store Connect itself.
    advisory: {
      alcoholTobaccoOrDrugUseOrReferences: 'NONE',
      contests: 'NONE',
      gamblingSimulated: 'NONE',
      horrorOrFearThemes: 'NONE',
      matureOrSuggestiveThemes: 'NONE',
      medicalOrTreatmentInformation: 'NONE',
      profanityOrCrudeHumor: 'NONE',
      sexualContentGraphicAndNudity: 'NONE',
      sexualContentOrNudity: 'NONE',
      violenceCartoonOrFantasy: 'NONE',
      violenceRealistic: 'NONE',
      violenceRealisticProlongedGraphicOrSadistic: 'NONE',
      gambling: false,
      unrestrictedWebAccess: false,
      kidsAgeBand: null,
      ageRatingOverride: 'NONE',
      koreaAgeRatingOverride: 'NONE',
    },
    // released by hand after Apple approves it
    release: { automaticRelease: false, phasedRelease: false },
  },
};

const out = path.join(MOBILE, 'store.config.json');
fs.writeFileSync(out, JSON.stringify(config, null, 2) + '\n');
for (const [locale, i] of Object.entries(info)) {
  const long = [['title', 30], ['subtitle', 30], ['promoText', 170], ['description', 4000]].filter(([k, n]) => i[k].length > n);
  console.log(`${locale}: title ${i.title.length}/30, subtitle ${i.subtitle.length}/30, promo ${i.promoText.length}/170, description ${i.description.length}/4000, ${i.keywords.length} keywords (${i.keywords.join(',').length}/100)${long.length ? '  TOO LONG: ' + long.map(([k]) => k).join(', ') : ''}`);
}
console.log('wrote', out);
