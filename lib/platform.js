// The platform's switches (Firestore config/platform, readable by anyone): the owner's console and the budget guard
// (firebase/functions/src/maintenance.js) turn the paid AI off with aiEnabled: false. Read at most once a minute.
// When it cannot be read, the last known value stays (on by default), so a Firestore hiccup never stops answers.
// Only used where FIREBASE_PROJECT_ID is set (the helper on Render); everywhere else the AI is simply on.
let state = { at: 0, aiEnabled: true };

async function aiEnabled() {
  const project = process.env.FIREBASE_PROJECT_ID;
  if (!project) return true;
  if (Date.now() - state.at < 60_000) return state.aiEnabled;
  state = { ...state, at: Date.now() };
  try {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(project)}/databases/(default)/documents/config/platform`, { signal: AbortSignal.timeout(3000) });
    if (r.status === 404) state.aiEnabled = true;
    else if (r.ok) {
      const f = ((await r.json()).fields || {}).aiEnabled;
      state.aiEnabled = !(f && f.booleanValue === false);
    }
  } catch {
    /* keep the last known value */
  }
  return state.aiEnabled;
}

/** For tests: forget the cached value. */
function reset() {
  state = { at: 0, aiEnabled: true };
}

module.exports = { aiEnabled, reset };
