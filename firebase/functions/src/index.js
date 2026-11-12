// Ask Holy Bible — trusted backend (Firebase Cloud Functions, 2nd gen = Cloud Run; 0–2 instances each, CLAUDE.md).
// See firebase/SCHEMA.md for the data, firebase/firestore.rules for what the apps may do directly, and
// docs/ARCHITECTURE.md for how the pieces fit.
const pick = (mod) => Object.fromEntries(Object.entries(mod).filter(([k]) => !k.startsWith('_')));

Object.assign(
  exports,
  pick(require('./invitations')),
  pick(require('./churches')),
  pick(require('./owner')),
  pick(require('./ai-config')),
  pick(require('./service-keys')),
  pick(require('./social')),
  pick(require('./classes')),
  pick(require('./classroom')),
  pick(require('./media')),
  pick(require('./youtube')),
  pick(require('./maintenance')),
  pick(require('./push')),
);
