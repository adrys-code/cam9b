import { findOutOfOrder, migrationVersion, parseAdded, problemMessage } from '../migrationOrder.ts';

const base = [
  'supabase/migrations/20261214000001_base.sql',
  'supabase/migrations/20261214000005_seed_rocobloc.sql',
  'supabase/migrations/20261214000007_rsvp_fix.sql',
];

describe('migrationVersion', () => {
  it('reads the numeric prefix of a migration file', () => {
    expect(migrationVersion('supabase/migrations/20261214000007_rsvp_fix.sql')).toBe('20261214000007');
    expect(migrationVersion('20261214000010_x.sql')).toBe('20261214000010');
  });
  it('ignores files that are not migrations', () => {
    expect(migrationVersion('supabase/migrations/README.md')).toBeNull();
    expect(migrationVersion('supabase/migrations/.gitkeep')).toBeNull();
  });
});

describe('parseAdded', () => {
  it('keeps only added paths from git diff --name-status', () => {
    const out = 'A\tsupabase/migrations/20261214000011_a.sql\nM\tsupabase/migrations/20261214000001_base.sql\n\n';
    expect(parseAdded(out)).toEqual(['supabase/migrations/20261214000011_a.sql']);
  });
});

describe('findOutOfOrder', () => {
  it('passes migrations numbered after everything on the base branch', () => {
    expect(findOutOfOrder(['supabase/migrations/20261214000008_new.sql'], base)).toEqual([]);
  });

  it('flags a migration that sorts before one already on the base branch (the PR #12 failure)', () => {
    expect(findOutOfOrder(['supabase/migrations/20261214000006_outings.sql'], base)).toEqual([
      { file: 'supabase/migrations/20261214000006_outings.sql', version: '20261214000006', latest: '20261214000007' },
    ]);
  });

  it('flags a version equal to the latest one on the base branch', () => {
    expect(findOutOfOrder(['supabase/migrations/20261214000007_other.sql'], base)).toHaveLength(1);
  });

  it('compares versions of different lengths numerically', () => {
    expect(findOutOfOrder(['supabase/migrations/9_old.sql'], base)).toHaveLength(1);
    expect(findOutOfOrder(['supabase/migrations/202612140000070_new.sql'], base)).toEqual([]);
  });

  it('passes anything when the base branch has no migrations yet', () => {
    expect(findOutOfOrder(['supabase/migrations/20261214000001_base.sql'], [])).toEqual([]);
  });

  it('ignores added files that are not migrations', () => {
    expect(findOutOfOrder(['supabase/migrations/README.md'], base)).toEqual([]);
  });
});

describe('problemMessage', () => {
  it('names the file and tells how to renumber it', () => {
    const msg = problemMessage([{ file: 'supabase/migrations/20261214000006_outings.sql', version: '20261214000006', latest: '20261214000007' }]);
    expect(msg).toContain('20261214000006_outings.sql');
    expect(msg).toContain('20261214000007');
    expect(msg).toMatch(/renumber|rename/i);
  });
});
