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

const SAO_PAULO_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export const DATE_FILTER_OPTIONS = [
  { value: "todas", label: "Todas as datas" },
  { value: "hoje", label: "Hoje" },
  { value: "ontem", label: "Ontem" },
  { value: "7dias", label: "Últimos 7 dias" },
  { value: "mes", label: "Este mês" },
  { value: "custom", label: "Data / Período..." },
];

export function toSaoPauloDateIso(value) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return SAO_PAULO_DATE_FORMATTER.format(date);
}

function shiftSaoPauloIsoDays(isoDate, deltaDays) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}

export function buildSaoPauloDateFilterBounds(
  dateFilter,
  customStartDate = "",
  customEndDate = ""
) {
  if (!dateFilter || dateFilter === "todas") {
    return null;
  }

  const todayIso = toSaoPauloDateIso(new Date());

  if (dateFilter === "hoje") {
    return { start: todayIso, end: todayIso };
  }

  if (dateFilter === "ontem") {
    const yesterdayIso = shiftSaoPauloIsoDays(todayIso, -1);
    return { start: yesterdayIso, end: yesterdayIso };
  }

  if (dateFilter === "7dias" || dateFilter === "7d") {
    return { start: shiftSaoPauloIsoDays(todayIso, -6), end: todayIso };
  }

  if (dateFilter === "30dias" || dateFilter === "30d") {
    return { start: shiftSaoPauloIsoDays(todayIso, -29), end: todayIso };
  }

  if (dateFilter === "mes" || dateFilter === "mes_atual") {
    return { start: `${todayIso.slice(0, 7)}-01`, end: todayIso };
  }

  if (dateFilter === "custom") {
    if (customStartDate && customEndDate && customStartDate > customEndDate) {
      return { start: customEndDate, end: customStartDate };
    }
    return {
      start: customStartDate || "",
      end: customEndDate || "",
    };
  }

  return null;
}

export function saoPauloDateBoundsToTimestampRange(bounds) {
  if (!bounds) {
    return { startIso: null, endIso: null };
  }

  const isoRegex = /^\d{4}-\d{2}-\d{2}$/;
  const startIso =
    bounds.start && isoRegex.test(bounds.start)
      ? `${bounds.start}T00:00:00-03:00`
      : null;
  const endIso =
    bounds.end && isoRegex.test(bounds.end)
      ? `${bounds.end}T23:59:59.999-03:00`
      : null;

  return { startIso, endIso };
}

export function matchesSaoPauloDateBounds(dateValue, bounds) {
  if (!bounds) return true;
  const iso = toSaoPauloDateIso(dateValue);
  if (!iso) return false;
  if (bounds.start && iso < bounds.start) return false;
  if (bounds.end && iso > bounds.end) return false;
  return true;
}

export function computeDebtAgeDays(
  createdAt,
  todayIso = toSaoPauloDateIso(new Date())
) {
  const startIso = toSaoPauloDateIso(createdAt);
  if (!startIso || !todayIso) return 0;

  const startMs = new Date(`${startIso}T12:00:00Z`).getTime();
  const endMs = new Date(`${todayIso}T12:00:00Z`).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 0;

  return Math.max(0, Math.round((endMs - startMs) / 86_400_000));
}
