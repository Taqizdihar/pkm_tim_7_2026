export const notificationOpenType = 'DEWI_SRI_NOTIFICATION_OPEN';
export const notificationTagPrefix = 'dewi-sri-';

const reminderCopy = {
  care_due: ['Dewi Sri · Waktunya merawat', 'Ada jadwal perawatan yang perlu Anda periksa.'],
  care_overdue: ['Dewi Sri · Pengingat perawatan', 'Ada kegiatan perawatan yang belum tercatat.'],
  care_concern: ['Dewi Sri · Perlu perhatian', 'Ada kondisi budidaya yang perlu Anda tinjau.'],
} as const;
type ReminderKind = keyof typeof reminderCopy;

export function isNotificationId(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9][0-9]{0,19}$/.test(value) &&
    (value.length < 20 || value <= '18446744073709551615');
}

export function notificationDestination(id: unknown) {
  return isNotificationId(id) ? '/?notification=' + id : '/?screen=beranda';
}

export function preparePushNotification(raw: string) {
  const neutral = {title: 'Dewi Sri', body: 'Buka Dewi Sri untuk melihat pengingat Anda.', tag: notificationTagPrefix + 'reminder'};
  if (raw.length > 1024 || new TextEncoder().encode(raw).length > 1024) return neutral;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return neutral; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return neutral;
  const payload = parsed as Record<string, unknown>;
  if (payload.version !== 1) return neutral;
  if (payload.type === 'test' && Object.keys(payload).length === 2) {
    return {title: 'Dewi Sri', body: 'Ini pesan uji dari Dewi Sri.', tag: notificationTagPrefix + 'test'};
  }
  const {kind, notificationId} = payload;
  if (payload.type !== 'care-reminder' || Object.keys(payload).length !== 4 ||
    typeof kind !== 'string' || !Object.hasOwn(reminderCopy, kind) || !isNotificationId(notificationId)) return neutral;
  const [title, body] = reminderCopy[kind as ReminderKind];
  return {title, body, tag: notificationTagPrefix + 'care-' + notificationId, notificationId};
}
