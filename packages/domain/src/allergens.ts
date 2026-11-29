export interface Allergen {
  code: number;
  name: string;
}

export const ALLERGENS: Allergen[] = [
  { code: 1, name: 'Obiloviny obsahující lepek' },
  { code: 2, name: 'Korýši' },
  { code: 3, name: 'Vejce' },
  { code: 4, name: 'Ryby' },
  { code: 5, name: 'Arašídy' },
  { code: 6, name: 'Sójové boby' },
  { code: 7, name: 'Mléko' },
  { code: 8, name: 'Skořápkové plody' },
  { code: 9, name: 'Celer' },
  { code: 10, name: 'Hořčice' },
  { code: 11, name: 'Sezam' },
  { code: 12, name: 'Oxid siřičitý a siřičitany' },
  { code: 13, name: 'Vlčí bob' },
  { code: 14, name: 'Měkkýši' },
];

export function allergenName(code: number): string | null {
  const allergen = ALLERGENS.find((item) => item.code === code);
  return allergen ? allergen.name : null;
}
