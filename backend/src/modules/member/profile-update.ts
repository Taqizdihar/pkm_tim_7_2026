import { z } from 'zod';
import { identity } from '../member-auth/validation.js';
import { HttpError } from '../../utils/http.js';
import { rows, type DB } from './shared.js';

export const profileUpdate = identity.pick({ name: true, phone_number: true, username: true })
  .partial()
  .extend({
    region: z.string().trim().max(160).optional(),
    careFocus: z.array(z.enum(['tanaman', 'ikan', 'ayam'])).min(1).max(3).optional(),
  })
  .strict();

export function avatarProfileUpdate(fields: unknown) {
  const { profile } = z.object({ profile: z.string().optional() }).strict().parse(fields);
  if (profile === undefined) return {};
  let changes: unknown;
  try { changes = JSON.parse(profile); }
  catch { throw new HttpError(422, 'Data profil tidak valid.'); }
  return profileUpdate.parse(changes);
}

export async function updateProfile(db: DB, userId: string, changes: z.infer<typeof profileUpdate>) {
  const { name, phone_number, username, region, careFocus } = changes;
  if (phone_number === null || username === null) {
    const [current] = await rows(db, 'SELECT email,phone_number,username FROM users WHERE id=?', [userId]);
    const nextPhone = phone_number === undefined ? current.phone_number : phone_number;
    const nextUsername = username === undefined ? current.username : username;
    if (!(current.email || nextPhone || nextUsername)) {
      throw new HttpError(422, 'Sisakan setidaknya satu nomor HP, username, atau email untuk masuk.', 'IDENTIFIER_REQUIRED');
    }
  }

  const identityChanges = Object.entries({ name, phone_number, username })
    .filter((entry): entry is [string, string | null] => entry[1] !== undefined);
  if (identityChanges.length) {
    const assignments = identityChanges.map(([column]) => `${column}=?`).join(', ');
    try {
      await db.execute(`UPDATE users SET ${assignments} WHERE id=?`, [...identityChanges.map(([, value]) => value), userId]);
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new HttpError(409, 'Nomor HP atau username sudah dipakai akun lain.', 'IDENTIFIER_CONFLICT');
      }
      throw error;
    }
  }

  if (region !== undefined) await db.execute('UPDATE user_preferences SET region=? WHERE user_id=?', [region, userId]);
  if (careFocus !== undefined) await db.execute('UPDATE user_preferences SET care_focus_json=? WHERE user_id=?', [JSON.stringify(careFocus), userId]);
}
