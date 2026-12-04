export const memberPhonePattern = /^08[0-9]{8,11}$/;

export function normalizePhone(value: string) {
  const clean = value.trim().replace(/[ -]/g, '');
  return clean.startsWith('+62') ? `0${clean.slice(3)}` : clean.startsWith('62') ? `0${clean.slice(2)}` : clean;
}
