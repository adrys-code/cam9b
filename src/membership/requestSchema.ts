import { z } from 'zod';

// Same rules as the database (handle_join_request) and the profile phone field.
export const PHONE_RE = /^\+?[\d\s]{9,15}$/;
export const MOTIVATION_MAX = 1000;

/** The membership request fields, shared by /membership and the one-step join form (the club's
 * form itself, with the licence, is MemberFormFields: it needs a session, see memberForm.ts). */
export const requestFieldsSchema = z.object({
  phone: z.string().trim().regex(PHONE_RE, { message: 'profile.errors.phone' }),
  motivation: z.string().trim().max(MOTIVATION_MAX, { message: 'membership.errors.motivationTooLong' }),
});

export type RequestFieldsInput = z.infer<typeof requestFieldsSchema>;
