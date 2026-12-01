const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

/**
 * Formata um valor numérico em moeda brasileira (BRL).
 * @param {number | string | null | undefined} value
 * @returns {string}
 */
export function formatCurrency(value) {
  if (value === null || value === undefined || value === "") {
    return currencyFormatter.format(0);
  }

  const numericValue = Number(value);

  if (Number.isNaN(numericValue)) {
    return currencyFormatter.format(0);
  }

  const normalized = Object.is(numericValue, -0) ? 0 : numericValue;
  return currencyFormatter.format(normalized);
}

/**
 * Formata uma data/hora no padrão brasileiro (dd/mm/aaaa, hh:mm) no fuso de Brasília.
 * @param {Date | string | number | null | undefined} dateInput
 * @returns {string}
 */
export function formatDateTime(dateInput) {
  if (dateInput === null || dateInput === undefined || dateInput === "") {
    return "—";
  }

  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return dateTimeFormatter.format(date);
}

/**
 * Formata uma data civil (YYYY-MM-DD ou Date) no padrão brasileiro (dd/mm/aaaa) sem deslocamento de fuso.
 * @param {Date | string | number | null | undefined} dateInput
 * @returns {string}
 */
export function formatDate(dateInput) {
  if (dateInput === null || dateInput === undefined || dateInput === "") {
    return "—";
  }

  if (typeof dateInput === "string") {
    const match = dateInput.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
  }

  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

/**
 * Calcula e formata a duração entre duas datas (ex.: "45min", "3h 15min").
 * @param {Date | string | number | null | undefined} startDate
 * @param {Date | string | number | null | undefined} endDate
 * @returns {string}
 */
export function formatDuration(startDate, endDate) {
  if (!startDate || !endDate) {
    return "—";
  }

  const start = startDate instanceof Date ? startDate : new Date(startDate);
  const end = endDate instanceof Date ? endDate : new Date(endDate);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return "—";
  }

  const diffMs = Math.max(0, end.getTime() - start.getTime());
  const totalMinutes = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes}min`;
  }

  return `${hours}h ${String(minutes).padStart(2, "0")}min`;
}
