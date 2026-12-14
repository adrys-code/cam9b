// expo-router's Link writes web styles straight onto the <a>: a style array there crashes the
// page on the client ("Failed to set an indexed property [0] on 'CSSStyleDeclaration'"), and it
// only shows once data-driven cards render, so the static export check can't see it.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (name === '__tests__') return [];
    if (statSync(p).isDirectory()) return sources(p);
    return p.endsWith('.tsx') ? [p] : [];
  });
}

it('never passes a style array to a Link or to the child of <Link asChild>', () => {
  const offenders: string[] = [];
  for (const file of sources(join(__dirname, '..', '..'))) {
    const text = readFileSync(file, 'utf8');
    // <Link ... style={[ ... >   or   <Link ... asChild>\n  <Child ... style={[
    const linkTag = /<Link\b[^>]*\bstyle=\{\[/g;
    const asChild = /<Link\b[^>]*\basChild[^>]*>\s*<\w+\b[^>]*\bstyle=\{\[/g;
    for (const re of [linkTag, asChild]) {
      for (const m of text.matchAll(re)) offenders.push(`${file}: ${m[0].slice(0, 80).replace(/\s+/g, ' ')}`);
    }
  }
  expect(offenders).toEqual([]);
});
