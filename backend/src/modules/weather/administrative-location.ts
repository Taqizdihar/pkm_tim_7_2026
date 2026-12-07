import { roundWeatherCoordinates } from './location-repository.js';
import { providerObject } from './normalization.js';
import { isAdm4, WeatherProviderError } from './provider.js';
import { weatherJson } from './provider-http.js';
import type { WeatherLocation } from './types.js';

export const villageBoundaryEndpoint = 'https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0/query';
type LocationQuery = Pick<WeatherLocation, 'source' | 'label' | 'latitude' | 'longitude'>;
export type ResolveAdm4 = (location: LocationQuery) => Promise<string | undefined>;

function normalizeName(name: unknown) {
  if (typeof name !== 'string') return '';
  const normalized = name.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
  if (['jakarta', 'dki jakarta', 'daerah khusus ibukota jakarta'].includes(normalized)) return 'jakarta';
  return normalized.replace(/^(?:provinsi|kecamatan|distrik|kelurahan|desa|kabupaten|kab\.|kotamadya|kota(?: administrasi| adm\.)?)\s+/, '');
}

function matchesHierarchy(label: string, attributes: Record<string, unknown>) {
  const [name, ...parents] = label.split(',').map(normalizeName).filter(part => part && part !== 'indonesia');
  const village = normalizeName(attributes.WADMKD);
  const district = normalizeName(attributes.WADMKC);
  const regency = normalizeName(attributes.WADMKK);
  const province = normalizeName(attributes.WADMPR);
  if (!village || !district || !regency || !province || village !== name ||
    ![name, ...parents].includes(regency) || ![name, ...parents].includes(province)) return false;
  const hierarchy = [district, regency, province].filter(part => part !== name);
  let lastMatch = -1;
  for (const parent of parents) {
    const index = hierarchy.indexOf(parent, lastMatch + 1);
    if (index < 0) return false;
    lastMatch = index;
  }
  return true;
}

export function createAdministrativeResolver(timeoutMs: number, fetcher: typeof fetch = fetch): ResolveAdm4 {
  const get = weatherJson(Math.min(timeoutMs, 3000), fetcher);
  return async location => {
    if (location.latitude < -11.02 || location.latitude > 6.09 || location.longitude < 94.96 || location.longitude > 141.03) return;
    const device = location.source === 'device';
    const { latitude, longitude } = device ? roundWeatherCoordinates(location) : location;
    // Resolve the entire 0.01° rounding cell for GPS so a village across the boundary cannot be guessed.
    const cell = [longitude - 0.005, latitude - 0.005, longitude + 0.005, latitude + 0.005].map(value => value.toFixed(3));
    const result = providerObject(await get(villageBoundaryEndpoint, {
      f: 'json', where: 'TIPADM IN (1, 2)', inSR: '4326',
      geometry: device ? cell.join(',') : [longitude, latitude].join(','),
      geometryType: device ? 'esriGeometryEnvelope' : 'esriGeometryPoint',
      spatialRel: device ? 'esriSpatialRelWithin' : 'esriSpatialRelIntersects',
      outFields: 'KDEPUM,WADMKD,WADMKC,WADMKK,WADMPR', returnGeometry: 'false', resultRecordCount: '8',
    }));
    if (!result || result.error || !Array.isArray(result.features)) throw new WeatherProviderError();
    if (result.exceededTransferLimit || result.features.length !== 1) return;
    const attributes = providerObject(providerObject(result.features[0])?.attributes);
    if (!attributes || !isAdm4(attributes.KDEPUM)) return;
    return device || matchesHierarchy(location.label, attributes) ? attributes.KDEPUM : undefined;
  };
}
