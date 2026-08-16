export const DEFAULT_JEWELRY_TYPES = [
  'Necklace',
  'Chain',
  'Ring',
  'Earrings',
  'Bracelet',
  'Bangle',
  'Anklet',
  'Pendant',
  'Coin',
  'Bar',
  'Other',
];

export function createDefaultJewelryTypes() {
  return DEFAULT_JEWELRY_TYPES.map(name => ({
    id: `type-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    isDefault: true,
  }));
}
