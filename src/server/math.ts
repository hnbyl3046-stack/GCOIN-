// Exact 8-decimal fixed-point arithmetic using BigInt (1 unit = 10^8 subunits)
export const DECIMALS = 8;
export const SCALE = 100_000_000n;

export function parseUnits(value: string | number | bigint | null | undefined): bigint {
  if (value === null || value === undefined) return 0n;
  if (typeof value === 'bigint') return value;
  const raw = typeof value === 'number' ? value.toFixed(DECIMALS) : String(value).trim();
  if (!raw || raw === '') return 0n;
  const negative = raw.startsWith('-');
  const clean = negative ? raw.slice(1) : raw;
  const [intPartRaw, fracPartRaw = ''] = clean.split('.');
  const intPart = intPartRaw.replace(/[^0-9]/g, '') || '0';
  const fracClean = fracPartRaw.replace(/[^0-9]/g, '').padEnd(DECIMALS, '0').slice(0, DECIMALS);
  const result = BigInt(intPart) * SCALE + BigInt(fracClean);
  return negative ? -result : result;
}

export function formatUnits(units: bigint, decimals = DECIMALS): string {
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const intPart = abs / SCALE;
  const fracPart = (abs % SCALE).toString().padStart(DECIMALS, '0').slice(0, decimals);
  return `${negative ? '-' : ''}${intPart.toString()}.${fracPart}`;
}

export function mulUnits(a: bigint, b: bigint): bigint {
  return (a * b) / SCALE;
}

export function divUnits(a: bigint, b: bigint): bigint {
  if (b === 0n) throw new Error('Division by zero');
  return (a * SCALE) / b;
}

export function pctOf(amount: bigint, pct: string | number): bigint {
  const pctUnits = parseUnits(pct); // e.g. 10% -> 10 * 10^8
  return (amount * pctUnits) / (100n * SCALE);
}

export function sqrtBigInt(value: bigint): bigint {
  if (value < 0n) throw new Error('Square root of negative number');
  if (value < 2n) return value;
  let x0 = value / 2n;
  let x1 = (x0 + value / x0) / 2n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + value / x0) / 2n;
  }
  return x0;
}
