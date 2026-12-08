import { SPECIES } from './species.ts';
import type { Species } from './species.ts';
import type { PetType } from '../types/index.ts';
import type { CareAction } from './care.ts';
import { petTypeForHabitat } from '../../backend/src/modules/catalog/pet-types.ts';

interface Category { id: string; parentId: string | null; slug: string; habitatKey: string | null }
export interface CatalogSpecies {
  slug: string; name: string; categoryId: string; shortNote: string | null;
  media: { stateKey: string; storagePath: string }[];
  available?: boolean;
  additional?: boolean;
  guides?: { title: string; bodyText: string }[];
  careActions: { slotKey: string; name: string; speciesDescription: string; description: string; iconKey: string; effects: CareAction['effects'] }[];
}
export interface Catalog { categories: Category[]; species: CatalogSpecies[] }
const cacheKey = 'dewi_sri_catalog_v1';
const safeImage = (value: string) => /^\/(?:assets\/generated\/[a-zA-Z0-9._/-]+|api\/v1\/media\/[a-f0-9-]+\.webp)$/.test(value);
export const pendingCultivationGuide = 'Panduan budidaya khusus untuk spesies ini sedang disiapkan.';

export function catalogPetType(categories: Catalog['categories'], categoryId: string): PetType | undefined {
  const visited = new Set<string>();
  let category = categories.find(item => item.id === categoryId);
  while (category && !visited.has(category.id)) {
    visited.add(category.id);
    if (category.habitatKey) return petTypeForHabitat(category.habitatKey);
    const parentId = category.parentId;
    category = categories.find(item => item.id === parentId);
  }
}

export function catalogImages(media: CatalogSpecies['media'] = []) {
  const images: Record<string,string> = {};
  for (const {stateKey,storagePath} of media) {
    if (safeImage(storagePath) && !Object.hasOwn(images,stateKey)) images[stateKey] = storagePath;
  }
  return images;
}

export function applyCatalog(catalog: Catalog, fresh = true) {
  if (!Array.isArray(catalog.categories) || !Array.isArray(catalog.species)) throw Error('Katalog tidak valid.');
  const groups: Record<string, Species['group']> = {sayuran:'sayuran', buah:'buah', bijian:'bijian', unggas:'unggas', ruminansia:'ruminansia', 'hewan-kecil':'hewan-kecil'};
  if (fresh) for (const species of Object.values(SPECIES).flat()) species.available = false;
  for (const item of catalog.species) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug)) continue;
    const type = catalogPetType(catalog.categories,item.categoryId);
    if (!type) continue;
    const existing = SPECIES[type].find(s => s.id === item.slug);
    const stateImages = catalogImages(item.media);
    const actions: CareAction[] = item.careActions.filter(a => ['action1','action2','action3'].includes(a.slotKey)).map(a => ({
      slot: a.slotKey as CareAction['slot'], label: a.name, description: a.speciesDescription || a.description || '',
      icon: ['water','plant','sun','feed','clean'].includes(a.iconKey) ? a.iconKey as CareAction['icon'] : 'plant', effects: a.effects,
    }));
    const next: Species = { id: item.slug, label: item.name, image: stateImages.normal || existing?.image || '',
      wiltedImage:stateImages.wilted, stateImages, note: item.shortNote || '', group: groups[catalog.categories.find(c => c.id === item.categoryId)?.slug || ''] || (type === 'tunas' ? 'sayuran' : type === 'koki' ? 'ikan' : 'unggas'),
      available: item.available !== false, careActions: actions, guides: item.guides };
    if (existing) Object.assign(existing,next); else SPECIES[type].push(next);
  }
}

export async function loadCatalog(): Promise<string> {
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) applyCatalog(JSON.parse(cached),false);
  } catch { /* An invalid cache cannot prevent startup. */ }
  try {
    const response = await fetch('/api/v1/catalog', { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw Error();
    const result = await response.json();
    applyCatalog(result.data);
    // Retain historical species metadata so archived species still resolve in local records.
    const previous = JSON.parse(localStorage.getItem(cacheKey) || '{"species":[],"categories":[]}') as Catalog;
    const history = previous.species.filter(p => !result.data.species.some((s: CatalogSpecies) => s.slug === p.slug)).map(p => ({ ...p, available: false }));
    const oldCategories = previous.categories.filter(p => !result.data.categories.some((c: Category) => c.id===p.id));
    localStorage.setItem(cacheKey,JSON.stringify({ ...result.data, categories: [...result.data.categories,...oldCategories], species: [...result.data.species,...history] }));
    return '';
  } catch {
    return 'Katalog server belum tersedia. Menggunakan katalog tersimpan di perangkat ini.';
  }
}
