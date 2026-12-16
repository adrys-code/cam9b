import { ADMIN_RECIPIENT_COLUMNS, adminChannels } from '../adminNotices';

it('reads the two admin settings with the recipient', () => {
  expect(ADMIN_RECIPIENT_COLUMNS).toBe('id, language, admin_push_enabled, admin_email_enabled');
});

it('sends by push and email unless the admin turned that one off', () => {
  expect(adminChannels({ admin_push_enabled: true, admin_email_enabled: true })).toEqual({ push: true, email: true });
  expect(adminChannels({ admin_push_enabled: false, admin_email_enabled: true })).toEqual({ push: false, email: true });
  expect(adminChannels({ admin_push_enabled: true, admin_email_enabled: false })).toEqual({ push: true, email: false });
});

it('keeps sending when the setting is missing (older rows, partial selects)', () => {
  expect(adminChannels({})).toEqual({ push: true, email: true });
  expect(adminChannels({ admin_push_enabled: null, admin_email_enabled: null })).toEqual({ push: true, email: true });
});
