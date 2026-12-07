import type { Coordinates, WeatherForecast, WeatherLocationCandidate } from './types.js';

export type ProviderLocation = WeatherLocationCandidate & Coordinates;

export interface WeatherLocationResolver {
  search(query: string, country: string, limit: number): Promise<ProviderLocation[]>;
  findLocation(locationId: string, country: string): Promise<ProviderLocation | null>;
}

export interface WeatherProvider extends WeatherLocationResolver {
  readonly id: 'open-meteo';
  forecast(coordinates: Coordinates, days: number): Promise<WeatherForecast>;
}

export interface BmkgProvider {
  forecast(adm4: string, time: number): Promise<WeatherForecast>;
}

export const isAdm4 = (value: unknown): value is string => typeof value === 'string' && /^\d{2}\.\d{2}\.\d{2}\.\d{4}$/.test(value);
export const isAdministrativeParentId = (value: string) => /^big:\d{2}\.\d{2}(?:\.\d{2})?$/.test(value);
export const isAdministrativeVillageId = (value: string) => value.startsWith('big:') && isAdm4(value.slice(4));

export class WeatherProviderError extends Error {
  constructor(public readonly status?: number, public readonly retryAfterSeconds?: number) {
    super('Weather provider request failed.');
  }
}
