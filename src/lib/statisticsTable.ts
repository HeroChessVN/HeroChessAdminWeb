const vietnamese = new Intl.Collator('vi', { numeric: true, sensitivity: 'accent' });

export const searchText = (value: string) => value.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd').trim();

export function compareValues(a: string | number | null, b: string | number | null, descending: boolean) {
  // Missing rates belong at the end in either direction. Zero is a valid rate.
  if (a === null || b === null) return Number(a === null) - Number(b === null);
  const order = typeof a === 'number' && typeof b === 'number' ? a - b : vietnamese.compare(String(a), String(b));
  return descending ? -order : order;
}
