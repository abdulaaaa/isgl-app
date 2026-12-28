// https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Worktrees share node_modules, and Metro's cache remembers where expo-router found the routes.
// Without a key per folder, a build here could quietly bundle another worktree's code.
config.cacheVersion = `${config.cacheVersion ?? ''}:${__dirname}`;

// zod re-exports its error messages in some 60 languages (about 290 KB of JavaScript). The app
// shows none of them, so that one barrel is left out; zod imports English directly, not from here.
const ZOD_LOCALES = /[\\/]node_modules[\\/]zod[\\/]v4[\\/]locales[\\/]index\.c?js$/;
// date-fns-tz needs one function from date-fns but imports all of it (about 140 KB unused).
const DATE_FNS_TZ = /[\\/]node_modules[\\/]date-fns-tz[\\/]/;

// Converts JSON Schema to zod schemas, which the app never does.
const ZOD_JSON = /[\\/]node_modules[\\/]zod[\\/]v4[\\/]classic[\\/]from-json-schema\.c?js$/;
// Reminders need a phone, and nothing calls this on the web (see remindersSupported).
const PHONE_ONLY = new Set(['expo-notifications']);

const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  if (platform === 'web' && PHONE_ONLY.has(name)) return { type: 'empty' };
  const wanted =
    name === 'date-fns' && DATE_FNS_TZ.test(context.originModulePath)
      ? 'date-fns/getDefaultOptions'
      : name;
  const resolved = (resolveRequest ?? context.resolveRequest)(context, wanted, platform);
  return resolved.type === 'sourceFile' &&
    (ZOD_LOCALES.test(resolved.filePath) || ZOD_JSON.test(resolved.filePath))
    ? { type: 'empty' }
    : resolved;
};

module.exports = config;
