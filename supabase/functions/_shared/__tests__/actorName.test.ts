import { actorFirstName } from '../actorName';

describe('actorFirstName', () => {
  it('is the first word of the full name, trimmed', () => {
    expect(actorFirstName('  Adrian   Garcia Puig ', 'a@b.cat')).toBe('Adrian');
    expect(actorFirstName('Maria', null)).toBe('Maria');
  });

  it('falls back to the part of the email before the @', () => {
    expect(actorFirstName('', 'adrian.g@example.com')).toBe('adrian.g');
    expect(actorFirstName('   ', ' pep@x.cat ')).toBe('pep');
    expect(actorFirstName(null, 'pep@x.cat')).toBe('pep');
  });

  it('never shows a whole email address, even when it was stored as the name', () => {
    expect(actorFirstName('pep@x.cat', null)).toBe('pep');
  });

  it('is empty when there is nothing to show', () => {
    expect(actorFirstName(null, null)).toBe('');
    expect(actorFirstName(undefined, '@x.cat')).toBe('');
    expect(actorFirstName('', '')).toBe('');
  });
});
