export function pluralCs(count: number, one: string, few: string, many: string): string {
  const n = Math.abs(count);
  if (n === 1) {
    return one;
  }
  if (Number.isInteger(n) && n >= 2 && n <= 4) {
    return few;
  }
  return many;
}

function formatDecimal(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return String(rounded).replace('.', ',');
}

export function formatQuantity(qty: number, unit: 'g' | 'ml' | 'pcs'): string {
  if (unit === 'g') {
    return qty >= 1000 ? `${formatDecimal(qty / 1000)} kg` : `${qty} g`;
  }
  if (unit === 'ml') {
    return qty >= 1000 ? `${formatDecimal(qty / 1000)} l` : `${qty} ml`;
  }
  return `${qty} ks`;
}

export function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePhone(input: string): string | null {
  const cleaned = input.replace(/[\s\-.()]/g, '');
  if (/^\+420\d{9}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^00420\d{9}$/.test(cleaned)) {
    return `+420${cleaned.slice(5)}`;
  }
  if (/^[2-9]\d{8}$/.test(cleaned)) {
    return `+420${cleaned}`;
  }
  return null;
}

export function formatPhone(phone: string): string {
  const match = /^\+420(\d{3})(\d{3})(\d{3})$/.exec(phone);
  if (!match) {
    return phone;
  }
  return `+420 ${match[1]} ${match[2]} ${match[3]}`;
}

/** "Poslední kus", "Poslední 3 kusy", "Posledních 5 kusů". */
export function lastPiecesCs(count: number): string {
  if (count === 1) {
    return 'Poslední kus';
  }
  return `${pluralCs(count, 'Poslední', 'Poslední', 'Posledních')} ${count} ${pluralCs(count, 'kus', 'kusy', 'kusů')}`;
}
