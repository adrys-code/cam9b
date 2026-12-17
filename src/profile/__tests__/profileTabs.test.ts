import { initialTab, profileTabs } from '../profileTabs';

it('socis get Quota; everyone gets Comandes; Avisos only with push on this device or as admin', () => {
  expect(profileTabs('member', { push: true })).toEqual(['fitxa', 'quota', 'comandes', 'avisos', 'compte']);
  expect(profileTabs('member', { push: false })).toEqual(['fitxa', 'quota', 'comandes', 'compte']);
  expect(profileTabs('admin', { push: false })).toEqual(['fitxa', 'quota', 'comandes', 'avisos', 'compte']);
  expect(profileTabs('user', { push: true })).toEqual(['fitxa', 'comandes', 'avisos', 'compte']);
  expect(profileTabs('user', { push: false })).toEqual(['fitxa', 'comandes', 'compte']);
  // No year open in Tresoreria: nothing to pay, no Quota tab.
  expect(profileTabs('member', { push: false, fee: false })).toEqual(['fitxa', 'comandes', 'compte']);
});

it('opens ?tab= when allowed, else Quota after a payment, else the first tab', () => {
  const member = profileTabs('member', { push: true });
  expect(initialTab(member, 'avisos', undefined)).toBe('avisos');
  expect(initialTab(member, 'comandes', undefined)).toBe('comandes');
  expect(initialTab(member, undefined, 'ok')).toBe('quota');
  expect(initialTab(member, 'nope', 'cancel')).toBe('quota');
  expect(initialTab(member, undefined, undefined)).toBe('fitxa');
  const user = profileTabs('user', { push: false });
  expect(initialTab(user, 'quota', 'ok')).toBe('fitxa');
  expect(initialTab(user, ['compte'], undefined)).toBe('fitxa');
});
