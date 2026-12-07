import { z } from 'zod';
import type { PoolConnection } from 'mysql2/promise';
import { timezoneInput } from '../care-planning/validation.js';
import { careNotes, rows, type DB } from '../member/shared.js';
import type { Coordinates, WeatherLocation, WeatherLocationResult } from './types.js';
import { isAdm4, isAdministrativeParentId, isAdministrativeVillageId } from './provider.js';

const coordinateFields = {
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
};
const locationLabel = z.string().trim().max(120).regex(/^[^\p{Cc}]*$/u);
const locationId = z.string().max(24).refine(value => /^[1-9]\d{0,14}$/.test(value) || isAdministrativeVillageId(value));
const countryCode = z.string().regex(/^[A-Z]{2}$/);
const storedLocation = z.object({
  version: z.literal(1),
  source: z.enum(['manual', 'device']),
  label: z.string().trim().min(1).max(320).regex(/^[^\p{Cc}]+$/u),
  timezone: timezoneInput,
  countryCode: countryCode.nullable(),
  confirmedAt: z.iso.datetime(),
  adm4: z.custom<string>(isAdm4).optional().catch(undefined),
  ...coordinateFields,
}).strict().refine(location => location.source !== 'manual' || location.countryCode !== null);

export const locationInput = z.discriminatedUnion('source', [
  z.object({ source: z.literal('manual'), locationId }).strict(),
  z.object({ source: z.literal('device'), ...coordinateFields, label: locationLabel.optional(), confirmed: z.literal(true) }).strict(),
]);
export const searchInput = z.object({
  query: z.string().trim().max(100).regex(/^[^\p{Cc}]*$/u),
  parentId: z.string().max(16).refine(isAdministrativeParentId).optional(),
}).strict().refine(({ query, parentId }) => query.length >= 2 || !!parentId && query.length === 0);
export const locationPreferencesInput = z.object({
  onboardingDismissed: z.boolean().optional(),
  skyMode: z.enum(['device', 'garden']).optional(),
}).strict().refine(value => value.onboardingDismissed !== undefined || value.skyMode !== undefined);

export function roundWeatherCoordinates({ latitude, longitude }: Coordinates): Coordinates {
  return { latitude: Number(latitude.toFixed(2)), longitude: Number(longitude.toFixed(2)) };
}

export async function readWeatherPreferences(db: DB, user: string) {
  const [record] = await rows(db, 'SELECT preferences_json FROM user_preferences WHERE user_id=?', [user]);
  const settings = careNotes(record?.preferences_json);
  const parsed = storedLocation.safeParse(settings.weatherLocation);
  const location = parsed.success ? { ...parsed.data, ...roundWeatherCoordinates(parsed.data) } : null;
  return {
    location,
    onboardingDismissed: settings.weatherOnboardingDismissed === true,
    skyMode: settings.weatherSkyMode === 'device' ? 'device' as const : 'garden' as const,
  };
}

export async function publicWeatherPreferences(db: DB, user: string, enabled: boolean): Promise<WeatherLocationResult> {
  const { location, ...preferences } = await readWeatherPreferences(db, user);
  if (!location) return { enabled, ...preferences, location: null };
  const { latitude: _latitude, longitude: _longitude, adm4: _adm4, ...summary } = location;
  return { enabled, ...preferences, location: summary };
}

const preferenceObject = "IF(JSON_TYPE(preferences_json)='OBJECT',preferences_json,JSON_OBJECT())";
type WeatherPreferences = { weatherOnboardingDismissed?: boolean; weatherSkyMode?: WeatherLocationResult['skyMode'] };

export async function writeWeatherPreferences(db: PoolConnection, user: string,
  changes: WeatherPreferences & { weatherLocation?: WeatherLocation | null }) {
  await db.execute('INSERT INTO user_preferences (user_id) VALUES (?) ON DUPLICATE KEY UPDATE user_id=user_id', [user]);
  const { weatherLocation, ...settings } = changes;
  const updates: Record<string, unknown> = weatherLocation ? { ...settings, weatherLocation } : settings;
  const pairs = Object.entries(updates);
  const expression = weatherLocation === null ? `JSON_REMOVE(${preferenceObject},'$.weatherLocation')` : preferenceObject;
  const sqlValue = pairs.length ? `JSON_SET(${expression},${pairs.map(() => '?,CAST(? AS JSON)').join(',')})` : expression;
  const parameters = pairs.flatMap(([key, value]) => [`$.${key}`, JSON.stringify(value)]);
  await db.execute(`UPDATE user_preferences SET preferences_json=${sqlValue} WHERE user_id=?`, [...parameters, user]);
}
