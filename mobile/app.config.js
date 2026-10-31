// The app's settings are all in app.json. EXPO_WEB_BASE (e.g. /m) is only for building this app for the web under a path
// of a website (askholybible.com/m/: tools/build-pages.js); the iOS and Android builds never set it.
module.exports = ({ config }) => (process.env.EXPO_WEB_BASE ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.EXPO_WEB_BASE } } : config);
