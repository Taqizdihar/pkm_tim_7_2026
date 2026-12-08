export const speciesOrigins = {
  main: {
    label: 'Spesies Utama',
    badge: 'UTAMA',
    description: 'Pilihan jenis budidaya utama yang tersedia di Virtual Farm.',
  },
  additional: {
    label: 'Spesies Tambahan',
    badge: 'TAMBAHAN',
    description: 'Pilihan jenis tanaman dan hewan tambahan yang dapat Anda rawat dan budidayakan.',
  },
} as const;

export type SpeciesOrigin = keyof typeof speciesOrigins;
export const speciesOrigin = (additional?: boolean): SpeciesOrigin => additional === true ? 'additional' : 'main';

export function SpeciesOriginBadge({additional, id, full = false}: {additional?:boolean; id?:string; full?:boolean}) {
  const origin = speciesOrigin(additional);
  return <span id={id} className={`species-origin-badge species-origin-badge--${origin}`}>
    {full ? speciesOrigins[origin].label : speciesOrigins[origin].badge}
  </span>;
}
