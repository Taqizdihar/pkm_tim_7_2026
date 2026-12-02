import type { Coordinates, WeatherForecast, WeatherLocationCandidate } from './types.js';

export type ProviderLocation = WeatherLocationCandidate & Coordinates;

export interface WeatherProvider {
  readonly id: WeatherForecast['provider'];
  forecast(coordinates: Coordinates, days: number): Promise<WeatherForecast>;
  search(query: string, country: string, limit: number): Promise<ProviderLocation[]>;
  findLocation(locationId: string, country: string): Promise<ProviderLocation | null>;
}

export class WeatherProviderError extends Error {
  constructor(public readonly status?: number, public readonly retryAfterSeconds?: number) {
    super('Weather provider request failed.');
  }
}
