export const petTypes = ['tunas', 'koki', 'kuning', 'ternak'] as const;
export type PetType = typeof petTypes[number];

const habitatTypes = new Map<string, PetType>([
  ['kebun', 'tunas'], ['kolam', 'koki'], ['kandang', 'kuning'], ['ternak', 'ternak'],
]);

export const petTypeForHabitat = (habitat?: string | null) => habitatTypes.get(habitat ?? '');

export const additionalPetExpression = "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(s.config_json,'$.additionalPet'))='true',0)";
