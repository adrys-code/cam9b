// CI guard for pull requests: fails if the PR adds a migration whose version is not greater
// than the highest migration already on the base branch. Logic in scripts/migrationOrder.ts.
//   node scripts/check-migration-order.mjs origin/main
// Needs the base branch's history (actions/checkout with fetch-depth: 0).
import { execFileSync } from 'node:child_process';

import { findOutOfOrder, parseAdded, problemMessage } from './migrationOrder.ts';

const base = process.argv[2] ?? 'origin/main';
const dir = 'supabase/migrations';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });

// Versions already on the base branch (not the working tree, which holds the PR's own files).
const basePaths = git('ls-tree', '--name-only', `${base}:${dir}`)
  .split('\n')
  .filter(Boolean);
// --no-renames: a migration renumbered in the PR counts as added, not as a rename.
const added = parseAdded(git('diff', '--name-status', '--no-renames', '--diff-filter=A', `${base}...HEAD`, '--', dir));

const problems = findOutOfOrder(added, basePaths);
if (problems.length > 0) {
  console.error(problemMessage(problems));
  process.exit(1);
}
console.log(`Migration order OK (${added.length} new migration(s) after ${base}).`);
