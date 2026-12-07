export function speciesDisplayName(slug: string, name: string) {
  const label = name.trim();
  return slug === 'kangkung' && label.toLocaleLowerCase('id-ID') === 'kangkun' ? 'Kangkung' : label;
}
