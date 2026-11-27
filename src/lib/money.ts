// Money travels as BigInt minor units (cents) on the server and as integer cents (number) in JSON.
// User input is parsed from a decimal string so no float ever touches a stored amount.

const MONEY_PATTERN = /^\d{1,12}(\.\d{1,2})?$/;

export function isValidMoneyInput(value: string): boolean {
  return MONEY_PATTERN.test(value.trim());
}

/** "125.5" -> 12550n. Throws on anything that is not a plain non-negative decimal with <= 2 places. */
export function parseMoney(value: string): bigint {
  const trimmed = value.trim();
  if (!MONEY_PATTERN.test(trimmed)) throw new Error(`Invalid money amount: ${value}`);
  const [whole, fraction = ""] = trimmed.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

/** 12550n -> "125.50" (no currency symbol, no grouping) for form fields and CSV. */
export function centsToDecimal(cents: bigint | number): string {
  const value = BigInt(cents);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const text = `${abs / 100n}.${(abs % 100n).toString().padStart(2, "0")}`;
  return negative ? `-${text}` : text;
}

const formatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(cents: bigint | number, currency = "USD"): string {
  let formatter = formatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", { style: "currency", currency });
    formatters.set(currency, formatter);
  }
  return formatter.format(Number(cents) / 100);
}

export function formatCompactMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(cents / 100);
}
