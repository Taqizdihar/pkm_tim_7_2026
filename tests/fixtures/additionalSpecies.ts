export const additionalSpecies = [
  ['bebek','Bebek','unggas'], ['puyuh','Puyuh','unggas'],
  ['kambing','Kambing','ruminansia'], ['domba','Domba','ruminansia'], ['sapi','Sapi','ruminansia'],
  ['kelinci','Kelinci','hewan-kecil'],
  ['tomat','Tomat','sayuran'], ['terong','Terong','sayuran'], ['mentimun','Mentimun','sayuran'], ['bayam','Bayam','sayuran'],
  ['kacang-panjang','Kacang Panjang','sayuran'], ['bawang-merah','Bawang Merah','sayuran'], ['pakcoy','Pakcoy','sayuran'],
  ['jagung','Jagung','bijian'],
] as const;

export const livestockCategory = (category:string) => category !== 'sayuran' && category !== 'bijian';
