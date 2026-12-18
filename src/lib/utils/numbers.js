export function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/**
 * Converte valores numéricos digitados no formato PT-BR ou EN (ex.: "1.250,50", "1250.5") em número.
 */
export function parseLocaleNumber(
  rawValue,
  { fallback = NaN, round = false, fallbackOnNaN = false } = {}
) {
  if (rawValue === null || rawValue === undefined || rawValue === "") {
    return fallback;
  }

  if (typeof rawValue === "number") {
    if (Number.isNaN(rawValue)) {
      return fallbackOnNaN ? fallback : NaN;
    }
    return round ? round2(rawValue) : rawValue;
  }

  const text = String(rawValue).trim();
  if (!text) {
    return fallback;
  }

  let normalized = text.replace(/\s+/g, "");
  if (normalized.includes(",") && normalized.includes(".")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (normalized.includes(",")) {
    normalized = normalized.replace(",", ".");
  }

  const parsed = Number(normalized);
  if (Number.isNaN(parsed)) {
    return fallbackOnNaN ? fallback : NaN;
  }

  return round ? round2(parsed) : parsed;
}

export function parseCurrencyAmount(rawValue) {
  return parseLocaleNumber(rawValue, { round: true });
}
