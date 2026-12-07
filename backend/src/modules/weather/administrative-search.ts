import { villageBoundaryEndpoint } from './administrative-location.js';
import { roundWeatherCoordinates } from './location-repository.js';
import { providerObject } from './normalization.js';
import { isAdm4, isAdministrativeParentId, isAdministrativeVillageId, WeatherProviderError, type ProviderLocation } from './provider.js';
import { weatherJson } from './provider-http.js';
import type { Coordinates, WeatherLocationCandidate } from './types.js';

type Level = NonNullable<WeatherLocationCandidate['level']>;
type Area = WeatherLocationCandidate & {level: Level};
const columns = {
  village: { code: 'KDEPUM', name: 'WADMKD', parents: ['WADMKC', 'WADMKK', 'WADMPR'] },
  district: { code: 'KDCPUM', name: 'WADMKC', parents: ['WADMKK', 'WADMPR'] },
  regency: { code: 'KDPKAB', name: 'WADMKK', parents: ['WADMPR'] },
} as const;
const levels: Level[] = ['village', 'district', 'regency'];
const villages = 'TIPADM IN (1, 2)';
const districtCode = /^\d{2}\.\d{2}\.\d{2}$/;
const regencyCode = /^\d{2}\.\d{2}$/;
const witaProvinces = new Set(['51', '52', '53', '63', '64', '65', '71', '72', '73', '74', '75', '76']);
const witProvinces = new Set(['81', '82', '91', '92', '93', '94', '95', '96']);

function timezone(code: string) {
  const province = code.slice(0, 2);
  return witProvinces.has(province) ? 'Asia/Jayapura' : witaProvinces.has(province) ? 'Asia/Makassar' : 'Asia/Jakarta';
}

function placeName(value: unknown) {
  return typeof value === 'string' && value.length <= 150 && !/\p{Cc}/u.test(value) ? value.trim() : '';
}

function regencyName(name: string, code: string) {
  if (/^(kota|kabupaten)\s/i.test(name)) return name;
  return (Number(code.slice(3, 5)) >= 71 ? 'Kota ' : 'Kabupaten ') + name;
}

function normalizeArea(attributes: Record<string, unknown>, level: Level): Area | undefined {
  const { code: codeField, name: nameField, parents } = columns[level];
  const code = attributes[codeField], name = placeName(attributes[nameField]);
  if (typeof code !== 'string' || !name ||
    !(level === 'village' ? isAdm4(code) : (level === 'district' ? districtCode : regencyCode).test(code))) return;
  const hierarchy = parents.map(field => {
    const value = placeName(attributes[field]);
    return value && field === 'WADMKK' ? regencyName(value, code) : value;
  });
  if (hierarchy.some(part => !part)) return;
  const title = level === 'regency' ? regencyName(name, code) : name;
  const label = [title, ...hierarchy].join(', ');
  if (label.length > 320) return;
  return { locationId: 'big:' + code, name: title, administrativeArea: hierarchy.join(', '), label,
    timezone: timezone(code), countryCode: 'ID', level };
}

function nameQuery(query: string) {
  const cleaned = query.normalize('NFC').trim().replace(/\s+/g, ' ').toUpperCase();
  if (!cleaned) return { name: '', qualifiers: [] as string[] };
  // Characters used by locality names. Quote apostrophes when constructing ArcGIS string literals.
  if (!/^[\p{L}\p{M}\p{N} .,'’-]+$/u.test(cleaned)) return;
  const [name, ...qualifiers] = cleaned.split(',').map(part => part.trim());
  const prefix = /^(DESA|KELURAHAN|KECAMATAN|KABUPATEN|KOTA)\s+/.exec(name)?.[1];
  const level: Level | undefined = prefix === 'DESA' || prefix === 'KELURAHAN' ? 'village'
    : prefix === 'KECAMATAN' ? 'district' : prefix ? 'regency' : undefined;
  return { name: prefix && level !== 'regency' ? name.slice(prefix.length + 1) : name,
    qualifiers: qualifiers.filter(part => part && part !== 'INDONESIA'), level };
}

const sqlText = (value: string) => value.replaceAll("'", "''");
function matchesName(field: string, raw: string) {
  if (field !== 'WADMKK') return `UPPER(${field}) LIKE '${sqlText(raw.replace(/^(KECAMATAN|PROVINSI)\s+/, ''))}%'`;
  const name = sqlText(raw.replace(/^KABUPATEN\s+/, ''));
  if (raw.startsWith('KOTA ')) return `UPPER(${field}) LIKE '${name}%'`;
  const official = `UPPER(${field}) LIKE '${name}%' OR UPPER(${field}) LIKE 'KABUPATEN ${name}%'`;
  return raw.startsWith('KABUPATEN ') ? `(${official})` : `(${official} OR UPPER(${field}) LIKE 'KOTA ${name}%')`;
}

export interface AdministrativeSearch {
  search(query: string, limit: number, parent?: string): Promise<WeatherLocationCandidate[]>;
  confirmVillage(id: string): Promise<(ProviderLocation & {adm4: string}) | undefined>;
}

export function createAdministrativeSearch(timeoutMs: number, fetcher: typeof fetch = fetch): AdministrativeSearch {
  const get = weatherJson(timeoutMs, fetcher);

  async function query(params: Record<string, string>) {
    const response = providerObject(await get(villageBoundaryEndpoint, { f: 'json', ...params }));
    if (!response || response.error) throw new WeatherProviderError();
    return response;
  }

  async function areas(level: Level, where: string, limit: number) {
    const { code, name, parents } = columns[level];
    const fields = [name, code, ...parents].join(',');
    const response = await query({
      where: `${villages} AND ${where}`, outFields: fields, returnGeometry: 'false',
      returnDistinctValues: 'true', orderByFields: fields, resultRecordCount: String(limit),
    });
    if (!Array.isArray(response.features)) throw new WeatherProviderError();
    const matches = new Map<string, Area>();
    for (const feature of response.features.slice(0, limit)) {
      const attributes = providerObject(providerObject(feature)?.attributes);
      const area = attributes && normalizeArea(attributes, level);
      if (area && !matches.has(area.locationId)) matches.set(area.locationId, area);
    }
    return [...matches.values()];
  }

  return {
    async search(input, limit, parent) {
      if (parent && !isAdministrativeParentId(parent)) return [];
      const terms = nameQuery(input);
      if (!terms || (!parent && !terms.name)) return [];
      if (parent) {
        const parentCode = parent.slice(4);
        const isRegency = regencyCode.test(parentCode);
        const level = isRegency ? 'district' : 'village';
        const scoped = `${isRegency ? 'KDPKAB' : 'KDCPUM'}='${parentCode}'`;
        return areas(level, terms.name ? `${scoped} AND ${matchesName(columns[level].name, terms.name)}` : scoped, limit);
      }
      const results = await Promise.allSettled((terms.level ? [terms.level] : levels).map(level => {
        const { name, parents } = columns[level];
        const qualifiers = terms.qualifiers.map(term => parents.length ? `(${parents.map(field => matchesName(field, term)).join(' OR ')})` : '1=0');
        return areas(level, [matchesName(name, terms.name), ...qualifiers].join(' AND '), limit);
      }));
      const found = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
      if (!found.length) {
        const failure = results.find(result => result.status === 'rejected');
        if (failure) throw failure.reason;
      }
      return found.sort((a, b) =>
        Number(b.name.toUpperCase() === terms.name) - Number(a.name.toUpperCase() === terms.name) ||
        levels.indexOf(a.level) - levels.indexOf(b.level));
    },
    async confirmVillage(id) {
      if (!isAdministrativeVillageId(id)) return;
      const adm4 = id.slice(4);
      const where = `KDEPUM='${adm4}'`;
      const [verified, boundary] = await Promise.all([
        areas('village', where, 2),
        query({ where: `${villages} AND ${where}`, returnExtentOnly: 'true', outSR: '4326' }),
      ]);
      if (verified.length !== 1 || verified[0].locationId !== id) return;
      const extent = providerObject(boundary.extent);
      const { xmin, ymin, xmax, ymax } = extent ?? {};
      if (typeof xmin !== 'number' || typeof ymin !== 'number' || typeof xmax !== 'number' || typeof ymax !== 'number' ||
        ![xmin, ymin, xmax, ymax].every(Number.isFinite) || xmin < -180 || xmax > 180 || ymin < -90 || ymax > 90 ||
        xmin >= xmax || ymin >= ymax) return;
      // The village extent supplies an approximate backup point for Open-Meteo. BMKG uses the verified village code.
      const coordinates: Coordinates = { longitude: (xmin + xmax) / 2, latitude: (ymin + ymax) / 2 };
      return { ...verified[0], ...roundWeatherCoordinates(coordinates), adm4 };
    },
  };
}
