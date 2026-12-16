// Fails if the static web export has problems that only show up once deployed:
// - assets under a node_modules folder (wrangler skips them, so fonts 404 as HTML)
// - style arrays serialized into the HTML (crashes hydration on the client)
// - a dynamic route page (e.g. events/[id].html) without a Cloudflare rewrite in _redirects
//   (a hard refresh on /events/<uuid> would otherwise 404)
// - a page without its JS bundles or react-native-web styles (renders as bare text)
// - a page without a <title> or an og:image (link previews would show no image)
// - a page without the web app manifest, or the manifest / service worker / icons missing
//   (the site could not be installed on iPhone or Mac, or push would not work)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = process.argv[2] ?? 'dist';
const problems = [];
const dynamicPages = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name === 'node_modules') problems.push(`folder not uploaded by Cloudflare: ${p}`);
      walk(p);
    } else if (/\.(html|js|css)$/.test(name)) {
      const text = readFileSync(p, 'utf8');
      if (text.includes('/node_modules/') && /assets\/node_modules\//.test(text)) problems.push(`references assets/node_modules: ${p}`);
      if (name.endsWith('.html') && /style="0:/.test(text)) problems.push(`style array rendered into HTML: ${p}`);
      if (name.endsWith('.html') && !(/<script[^>]+src="\/_expo\/static\/js\//.test(text) && /id="react-native-stylesheet"/.test(text))) problems.push(`missing JS bundles or styles: ${p}`);
      if (name.endsWith('.html') && !(/<title>[^<]+<\/title>/.test(text) && /property="og:image" content="https:\/\//.test(text))) problems.push(`missing <title> or og:image: ${p}`);
      if (name.endsWith('.html') && !/<link rel="manifest" href="\/manifest.webmanifest"\/>/.test(text)) problems.push(`missing web app manifest link: ${p}`);
      if (name.endsWith('.html') && /\[[^\]]+\]/.test(p)) dynamicPages.push(relative(root, p).split(sep).join('/'));
    }
  }
}
walk(root);
for (const file of ['manifest.webmanifest', 'sw.js', '_headers', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png']) {
  if (!existsSync(join(root, file))) problems.push(`missing from the export: ${file}`);
}

// Expected rule for events/[id]/edit.html: "/events/:id/edit /events/[id]/edit 200".
export function expectedRewrite(page) {
  const target = '/' + page.replace(/\.html$/, '');
  return `${target.replace(/\[([^\]]+)\]/g, ':$1')} ${target} 200`;
}
const redirectsFile = join(root, '_redirects');
const rules = existsSync(redirectsFile)
  ? readFileSync(redirectsFile, 'utf8').split('\n').map((l) => l.trim().split(/\s+/).join(' '))
  : [];
for (const page of dynamicPages) {
  const rule = expectedRewrite(page);
  if (!rules.includes(rule)) problems.push(`missing Cloudflare rewrite in _redirects: ${rule}`);
}
if (problems.length) {
  console.error(problems.slice(0, 20).join('\n'));
  process.exit(1);
}
console.log(`web export OK (${root})`);
