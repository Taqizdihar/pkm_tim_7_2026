import { Router, type ErrorRequestHandler, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import type { Pool, PoolConnection } from 'mysql2/promise';
import { z } from 'zod';
import { HttpError } from '../../utils/http.js';
import type { MemberAuth } from '../member-auth/service.js';
import { locationInput, locationPreferencesInput, publicWeatherPreferences, readWeatherPreferences, searchInput, writeWeatherPreferences } from './location-repository.js';
import { WeatherRequestError, type WeatherService } from './service.js';

const empty = z.object({}).strict();

export function weatherRouter(pool: Pool, auth: MemberAuth, weather: WeatherService) {
  const router = Router();
  const user = (res: Response): string => res.locals.member.id;
  const mutate = (res: Response, action: (db: PoolConnection) => Promise<void>) => auth.mutate(user(res), res.locals.memberToken, async db => {
    await action(db);
    return publicWeatherPreferences(db, user(res), weather.enabled);
  });
  const limit = rateLimit({
    windowMs: 60000,
    limit: weather.rateLimit,
    keyGenerator: (_req, res) => user(res),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, error: { code: 'WEATHER_RATE_LIMIT', message: 'Terlalu banyak permintaan cuaca. Coba lagi sebentar.' } },
  });

  router.use((req, res, next) => {
    empty.parse(req.query);
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  router.get('/location', async (_req, res) => {
    res.json({ success: true, data: await publicWeatherPreferences(pool, user(res), weather.enabled) });
  });
  router.post('/location/search', limit, async (req, res) => {
    const { query, parentId } = searchInput.parse(req.body);
    res.json({ success: true, data: { results: await weather.search(query, parentId) } });
  });
  router.put('/location', limit, async (req, res) => {
    const input = locationInput.parse(req.body);
    const previous = await readWeatherPreferences(pool, user(res));
    const location = input.source === 'manual' ? await weather.manualLocation(input.locationId) : await weather.deviceLocation(input, input.label);
    const data = await mutate(res, async db => {
      const current = await readWeatherPreferences(db, user(res));
      if (JSON.stringify(previous.location) !== JSON.stringify(current.location)) {
        throw new HttpError(409, 'Lokasi cuaca sudah berubah. Buka pengaturan lokasi dan coba lagi.', 'WEATHER_LOCATION_CHANGED');
      }
      await writeWeatherPreferences(db, user(res), { weatherLocation: location, weatherOnboardingDismissed: true });
    });
    res.json({ success: true, data });
  });
  router.patch('/location', async (req, res) => {
    const input = locationPreferencesInput.parse(req.body);
    const data = await mutate(res, db => writeWeatherPreferences(db, user(res), {
      ...(input.onboardingDismissed !== undefined ? { weatherOnboardingDismissed: input.onboardingDismissed } : {}),
      ...(input.skyMode !== undefined ? { weatherSkyMode: input.skyMode } : {}),
    }));
    res.json({ success: true, data });
  });
  router.delete('/location', async (req, res) => {
    empty.parse(req.body ?? {});
    const data = await mutate(res, db => writeWeatherPreferences(db, user(res), { weatherLocation: null, weatherOnboardingDismissed: true }));
    res.json({ success: true, data });
  });
  const forecast = async (res: Response, refresh = false) => {
    const data = await weather.get(pool, user(res), refresh);
    if ('retryAfterSeconds' in data && data.retryAfterSeconds) res.set('Retry-After', String(data.retryAfterSeconds));
    res.json({ success: true, data });
  };
  router.get('/', limit, async (_req, res) => forecast(res));
  router.post('/refresh', limit, async (req, res) => {
    empty.parse(req.body ?? {});
    await forecast(res, true);
  });
  const retryHeader: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof WeatherRequestError && error.retryAfterSeconds) res.set('Retry-After', String(error.retryAfterSeconds));
    next(error);
  };
  router.use(retryHeader);
  return router;
}
