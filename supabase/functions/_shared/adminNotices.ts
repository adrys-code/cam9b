// Pure: how an admin wants the notices they get as an admin (profiles.admin_push_enabled /
// admin_email_enabled, set in their profile). Only for admin notices: personal ones always go out.

/** The columns to select for admin recipients. */
export const ADMIN_RECIPIENT_COLUMNS = 'id, language, admin_push_enabled, admin_email_enabled';

/** Push and email are on unless the admin turned them off. */
export function adminChannels(row: { admin_push_enabled?: boolean | null; admin_email_enabled?: boolean | null }) {
  return { push: row.admin_push_enabled !== false, email: row.admin_email_enabled !== false };
}
