export function roundHalfUp(value: number): number {
  return Math.sign(value) * Math.floor(Math.abs(value) + 0.5);
}

const czkFormatter = new Intl.NumberFormat('cs-CZ', {
  style: 'currency',
  currency: 'CZK',
  minimumFractionDigits: 2,
});

export function formatCzk(halers: number): string {
  return czkFormatter.format(halers / 100);
}

export function parseCzk(input: string): number {
  const normalized = input.replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    throw new Error(`Neplatná částka: ${input}`);
  }
  return roundHalfUp(Number(normalized) * 100);
}

export function priceExclVat(priceHalers: number, vatPermille: number): number {
  return roundHalfUp((priceHalers * 1000) / (1000 + vatPermille));
}
