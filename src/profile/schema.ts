import { z } from 'zod';

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
export function isValidIsoDate(value: string): boolean {
  if (!isoDate.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export const profileSchema = z
  .object({
    fullName: z.string().trim().min(1, { message: 'auth.errors.nameRequired' }),
    phone: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\+?[\d\s]{9,15}$/.test(v), { message: 'profile.errors.phone' }),
    language: z.enum(['ca', 'es']),
    isFederated: z.boolean(),
    licenceNumber: z.string().trim(),
    licenceExpiresOn: z.string().trim(),
  })
  .refine((v) => !v.isFederated || isValidIsoDate(v.licenceExpiresOn), {
    message: 'profile.errors.licenceDate',
    path: ['licenceExpiresOn'],
  });

export type ProfileInput = z.infer<typeof profileSchema>;
