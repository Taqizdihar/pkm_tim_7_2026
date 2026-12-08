export const petTypes = ['tunas', 'koki', 'kuning', 'ternak'] as const;
export type PetType = typeof petTypes[number];

const habitatTypes = new Map<string, PetType>([
  ['kebun', 'tunas'], ['kolam', 'koki'], ['kandang', 'kuning'], ['ternak', 'ternak'],
]);

export interface PetCategory {
  id: string;
  parentId: string | null;
  slug: string;
  habitatKey: string | null;
  isActive?: boolean;
}

export function resolvePetCategory(categories: ReadonlyMap<string,PetCategory>, categoryId: string) {
  const visited = new Set<string>();
  let category = categories.get(categoryId);
  let habitat: string | null = null;
  let active = true;
  while (category && !visited.has(category.id)) {
    visited.add(category.id);
    active = active && category.isActive !== false;
    habitat ||= category.habitatKey;
    if (category.parentId === null) {
      // Earlier installations use kandang throughout this branch, including its root.
      const type = category.slug === 'hewan-ternak' && (category.habitatKey === 'kandang' || category.habitatKey === 'ternak')
        ? 'ternak' as const : habitatTypes.get(habitat ?? '');
      return {type,active};
    }
    category = categories.get(category.parentId);
  }
  return {type:undefined,active:false};
}

export const additionalPetExpression = "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(s.config_json,'$.additionalPet'))='true',0)";
