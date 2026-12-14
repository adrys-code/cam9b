import { z } from 'zod';

// Same rules as the database (handle_join_request) and the profile phone field.
export const PHONE_RE = /^\+?[\d\s]{9,15}$/;
export const MOTIVATION_MAX = 1000;

/** The membership request fields, shared by /membership and the one-step join form. */
export const requestFieldsSchema = z.object({
  phone: z.string().trim().regex(PHONE_RE, { message: 'profile.errors.phone' }),
  isFederated: z.boolean(),
  motivation: z.string().trim().max(MOTIVATION_MAX, { message: 'membership.errors.motivationTooLong' }),
});

export type RequestFieldsInput = z.infer<typeof requestFieldsSchema>;
