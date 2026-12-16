// Cloudflare's uploader (wrangler) skips any folder named node_modules, and Expo puts
// font assets under dist/assets/node_modules. Move them and rewrite the references.
import { existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { injectAppMeta, injectShareMeta } from './share-meta.mjs';

const root = process.argv[2] ?? 'dist';
const from = join(root, 'assets', 'node_modules');
if (existsSync(from)) renameSync(from, join(root, 'assets', 'vendor'));

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(html|js|css|json)$/.test(name)) {
      const text = readFileSync(p, 'utf8');
      let fixed = text.replaceAll('/assets/node_modules/', '/assets/vendor/');
      if (name.endsWith('.html')) fixed = injectAppMeta(injectShareMeta(fixed));
      if (fixed !== text) writeFileSync(p, fixed);
    }
  }
}
walk(root);
