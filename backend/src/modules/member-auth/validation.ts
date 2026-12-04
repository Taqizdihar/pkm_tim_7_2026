import { z } from 'zod';
import { memberPhonePattern, normalizePhone } from './phone.js';

export { normalizePhone } from './phone.js';

export const id = z.string().regex(/^[1-9][0-9]{0,19}$/).refine(value=>/^[1-9][0-9]{0,19}$/.test(value)&&BigInt(value)<=18446744073709551615n,'ID tidak valid.');
export const password = z.string().min(6, 'Gunakan sedikitnya 6 karakter.').max(200);
const phone = z.string().transform(normalizePhone).pipe(z.string().regex(memberPhonePattern));
const email = z.string().trim().toLowerCase().email().max(191);
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(v => v === '' || v == null ? null : v, schema.nullable());
export const identity = z.object({
  name: z.string().trim().min(1).max(100),
  phone_number: optional(phone),
  username: optional(z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9._-]{2,49}$/)),
  email: optional(email),
  status: z.enum(['active', 'disabled']).default('active'),
});
export const hasIdentifier = (v: z.infer<typeof identity>) => Boolean(v.phone_number || v.username || v.email);
export const memberInput = identity.strict().refine(hasIdentifier, 'Isi nomor HP, username, atau email.');
export const credential = z.object({ password, confirm_password: password, must_change_password: z.boolean().default(true) })
  .strict().refine(v => v.password === v.confirm_password, 'Konfirmasi kata sandi tidak sama.');
export const createInput = identity.extend({ status: z.literal('active').default('active'), password, confirm_password: password, must_change_password: z.boolean().default(true) })
  .strict().refine(hasIdentifier, 'Isi nomor HP, username, atau email.')
  .refine(v => v.password === v.confirm_password, 'Konfirmasi kata sandi tidak sama.');
export const registrationInput = z.object({
  name: identity.shape.name,
  phone_number: z.string().max(40).pipe(phone),
  email: z.preprocess(value => typeof value === 'string' ? value.trim() || null : value ?? null, email.nullable()),
  password: z.string().min(8).max(200),
  confirm_password: z.string().min(8).max(200),
}).strict().refine(value => value.password === value.confirm_password, { path: ['confirm_password'] });

export type RegistrationInput = z.infer<typeof registrationInput>;
export function loginIdentifier(value: string) {
  const text = value.trim().toLowerCase();
  if (text.includes('@')) return { column: 'email', value: text } as const;
  if (/^[+0-9]/.test(text)) return { column: 'phone_number', value: normalizePhone(text) } as const;
  return { column: 'username', value: text } as const;
}
