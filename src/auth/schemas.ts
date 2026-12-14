import { z } from 'zod';

import { requestFieldsSchema } from '@/membership/requestSchema';

const email = z.string().trim().toLowerCase().pipe(z.email({ message: 'auth.errors.invalidEmail' }));
const newPassword = z.string().min(8, { message: 'auth.errors.passwordTooShort' });

export const registerSchema = z.object({
  fullName: z.string().trim().min(1, { message: 'auth.errors.nameRequired' }),
  email,
  password: newPassword,
});

/** "Vull ser soci" for visitors: account + membership request in one form. */
export const joinSchema = registerSchema.extend(requestFieldsSchema.shape);

export const loginSchema = z.object({
  email,
  password: z.string().min(1, { message: 'auth.errors.passwordRequired' }),
});

export const forgotSchema = z.object({ email });

export const resetSchema = z
  .object({ password: newPassword, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'auth.errors.passwordsDontMatch', path: ['confirm'] });

export type RegisterInput = z.infer<typeof registerSchema>;
export type JoinInput = z.infer<typeof joinSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotInput = z.infer<typeof forgotSchema>;
export type ResetInput = z.infer<typeof resetSchema>;
