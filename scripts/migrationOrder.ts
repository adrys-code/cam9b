// Pure logic for scripts/check-migration-order.mjs (run by Node with type stripping, so keep
// to erasable TypeScript: no enums, namespaces or parameter properties).
//
// Supabase applies migrations in version order and refuses one that sorts before the latest
// already applied in production. A pull request that adds such a migration (e.g. 000006 when
// 000007 is already on main) passes every check and then fails the deploy, as PR #12 did.

export type OutOfOrder = { file: string; version: string; latest: string };

/** The numeric version prefix of a migration file (`<version>_<name>.sql`), or null. */
export function migrationVersion(path: string): string | null {
  const name = path.split('/').pop() ?? '';
  const match = /^(\d+)_.*\.sql$/.exec(name);
  return match ? match[1] : null;
}

/** Paths with status A from `git diff --name-status`. */
export function parseAdded(nameStatus: string): string[] {
  return nameStatus
    .split('\n')
    .map((line) => line.split('\t'))
    .filter(([status, path]) => status === 'A' && !!path)
    .map(([, path]) => path);
}

/** Added migrations whose version is not greater than the highest one on the base branch. */
export function findOutOfOrder(added: string[], basePaths: string[]): OutOfOrder[] {
  const baseVersions = basePaths.map(migrationVersion).filter((v): v is string => v !== null);
  if (baseVersions.length === 0) return [];
  const latest = baseVersions.reduce((a, b) => (BigInt(b) > BigInt(a) ? b : a));
  const problems: OutOfOrder[] = [];
  for (const file of added) {
    const version = migrationVersion(file);
    if (version !== null && BigInt(version) <= BigInt(latest)) problems.push({ file, version, latest });
  }
  return problems;
}

export function problemMessage(problems: OutOfOrder[]): string {
  const latest = problems[0]?.latest ?? '';
  return [
    'Migration order problem: these migrations sort before (or equal) the latest migration on the base branch,',
    `${latest}, which may already be applied in production. Supabase would refuse them on deploy.`,
    ...problems.map((p) => `  - ${p.file} (version ${p.version})`),
    `Renumber them (rename the files) to versions greater than ${latest}, keeping their relative order.`,
  ].join('\n');
}
