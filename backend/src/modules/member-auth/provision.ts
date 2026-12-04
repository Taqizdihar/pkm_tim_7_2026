import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { HttpError } from '../../utils/http.js';

interface NewMember {
  name: string;
  phone_number: string | null;
  username: string | null;
  email: string | null;
  status: 'active';
  must_change_password: boolean;
  created_by: string | null;
}

export async function provisionMember(db: PoolConnection, member: NewMember, passwordHash: string) {
  const [roles] = await db.execute<RowDataPacket[]>("SELECT id FROM roles WHERE code='member'");
  if (!roles.length) throw new HttpError(503, 'Pendaftaran anggota belum siap. Hubungi pengelola KWT.', 'SCHEMA_NOT_READY');
  const [result] = await db.execute<ResultSetHeader>(`INSERT INTO users
    (name,phone_number,username,email,password_hash,status,must_change_password,created_by,password_changed_at,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,
  [member.name, member.phone_number, member.username, member.email, passwordHash, member.status, member.must_change_password, member.created_by]);
  const userId = String(result.insertId);
  await db.execute('INSERT INTO user_roles (user_id,role_id) VALUES (?,?)', [userId, roles[0].id]);
  await db.execute('INSERT INTO user_preferences (user_id,care_focus_json) VALUES (?,?)', [userId, '["tanaman"]']);
  return userId;
}
