// Fails if the static web export has problems that only show up once deployed:
// - assets under a node_modules folder (wrangler skips them, so fonts 404 as HTML)
// - style arrays serialized into the HTML (crashes hydration on the client)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? 'dist';
const problems = [];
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
    }
  }
}
walk(root);
if (problems.length) {
  console.error(problems.slice(0, 20).join('\n'));
  process.exit(1);
}
console.log(`web export OK (${root})`);
