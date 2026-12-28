// Guards the web app's first download. Run after `expo export -p web`:
//   node scripts/check-web-bundle.js [dist]
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { gzipSync } = require('node:zlib');

const MAX_INITIAL_KB = 640;
const dist = process.argv[2] ?? 'dist';
const html = readFileSync(join(dist, 'index.html'), 'utf8');
// Page scripts that preload-web.js asks for early are part of the first download too.
const scripts = [
  ...html.matchAll(/<script[^>]+src="([^"]+)"/g),
  ...html.matchAll(/<link rel="preload" as="script" href="([^"]+)"/g),
].map((m) => m[1]);
if (scripts.length === 0) throw new Error(`No scripts found in ${dist}/index.html`);

const problems = [];
let total = 0;
for (const src of scripts) {
  const code = readFileSync(join(dist, src), 'utf8');
  total += gzipSync(code).length;
  // Skia, CanvasKit and Reanimated must stay in the chunk that loads after the first paint.
  for (const mark of ['CanvasKitInit', 'JsiSk', '[Reanimated]']) {
    if (code.includes(mark)) problems.push(`${src} contains ${mark}`);
  }
}
const kb = Math.round(total / 1024);
if (kb > MAX_INITIAL_KB) problems.push(`first download is ${kb} KB, over ${MAX_INITIAL_KB} KB`);
if (problems.length > 0) {
  console.error(`Web bundle check failed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Web bundle OK: ${kb} KB gzipped before the first paint, no Skia or Reanimated.`);
