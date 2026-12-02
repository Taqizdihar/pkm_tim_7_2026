export type SkyPhase = 'morning' | 'daytime' | 'afternoon' | 'sunset' | 'night';

export const FALLBACK_DEVICE_TIMEZONE = 'Asia/Jakarta';

export function validateTimeZone(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[A-Za-z][A-Za-z0-9_+./-]*$/.test(value)) return null;
  try {
    return new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

export function detectDeviceTimeZone(readTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone): string {
  try {
    return validateTimeZone(readTimeZone()) || FALLBACK_DEVICE_TIMEZONE;
  } catch {
    return FALLBACK_DEVICE_TIMEZONE;
  }
}

export function resolveSkyPhase(hour: number, minute = 0): SkyPhase {
  const minutes = hour * 60 + minute;
  if (minutes >= 300 && minutes < 540) return 'morning';
  if (minutes >= 540 && minutes < 900) return 'daytime';
  if (minutes >= 900 && minutes < 1050) return 'afternoon';
  if (minutes >= 1050 && minutes < 1110) return 'sunset';
  return 'night';
}

const GREETINGS: Record<SkyPhase, string> = {
  morning: 'Selamat pagi',
  daytime: 'Selamat siang',
  afternoon: 'Selamat sore',
  sunset: 'Selamat sore',
  night: 'Selamat malam',
};

function localClock(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const part = (name: string) => Number(parts.find(item => item.type === name)?.value || 0);
  return { hour: part('hour'), minute: part('minute'), second: part('second') };
}

export interface DeviceEnvironment {
  timezone: string;
  phase: SkyPhase;
  dateLabel: string;
  greeting: string;
}

export function getDeviceEnvironment(date = new Date(), timezone = detectDeviceTimeZone()): DeviceEnvironment {
  const validTimezone = validateTimeZone(timezone) || FALLBACK_DEVICE_TIMEZONE;
  const { hour, minute } = localClock(date, validTimezone);
  const phase = resolveSkyPhase(hour, minute);
  return {
    timezone: validTimezone,
    phase,
    dateLabel: new Intl.DateTimeFormat('id-ID', {
      weekday: 'long', day: 'numeric', month: 'long', timeZone: validTimezone,
    }).format(date),
    greeting: GREETINGS[phase],
  };
}

export function nextEnvironmentRefresh(date: Date, timezone: string): number {
  const { hour, minute, second } = localClock(date, validateTimeZone(timezone) || FALLBACK_DEVICE_TIMEZONE);
  const secondsToday = hour * 3600 + minute * 60 + second;
  const nextBoundary = [300, 540, 900, 1050, 1110, 1440, 1740]
    .map(minutes => minutes * 60).find(seconds => seconds > secondsToday)!;
  // A single minute check also catches device timezone and wall-clock changes while visible.
  return Math.max(50, Math.min(60_000, (nextBoundary - secondsToday) * 1000 - date.getMilliseconds()));
}
