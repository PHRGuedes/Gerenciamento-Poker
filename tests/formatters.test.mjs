import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSaoPauloDateFilterBounds,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatDuration,
  matchesSaoPauloDateBounds,
  saoPauloDateBoundsToTimestampRange,
} from "@/lib/utils/formatters";

test("formatCurrency formata BRL e trata valores nulos, inválidos e -0", () => {
  const zero = formatCurrency(0);
  assert.equal(formatCurrency(null), zero);
  assert.equal(formatCurrency(""), zero);
  assert.equal(formatCurrency("invalido"), zero);
  assert.equal(formatCurrency(-0), zero);
  assert.match(formatCurrency(1234.5), /1\.234,50/);
  assert.match(formatCurrency(-250), /-R\$\s?250,00|R\$\s?-250,00/);
});

test("formatDate formata datas civis YYYY-MM-DD sem deslocamento de fuso", () => {
  assert.equal(formatDate("2026-12-18"), "18/12/2026");
  assert.equal(formatDate(""), "—");
  assert.equal(formatDate("data-invalida"), "—");
});

test("formatDateTime usa fuso America/Sao_Paulo", () => {
  const formatted = formatDateTime("2026-12-18T15:30:00Z");
  assert.match(formatted, /^18\/12\/2026,?\s12:30$/);
  assert.equal(formatDateTime(null), "—");
});

test("formatDuration calcula duração em minutos e horas", () => {
  assert.equal(
    formatDuration("2026-12-18T10:00:00Z", "2026-12-18T10:45:00Z"),
    "45min"
  );
  assert.equal(
    formatDuration("2026-12-18T10:00:00Z", "2026-12-18T13:05:00Z"),
    "3h 05min"
  );
  assert.equal(formatDuration(null, "2026-12-18T10:00:00Z"), "—");
});

test("buildSaoPauloDateFilterBounds e saoPauloDateBoundsToTimestampRange", () => {
  assert.equal(buildSaoPauloDateFilterBounds("todas"), null);

  const customSwapped = buildSaoPauloDateFilterBounds(
    "custom",
    "2026-12-20",
    "2026-12-10"
  );
  assert.deepEqual(customSwapped, {
    start: "2026-12-10",
    end: "2026-12-20",
  });

  assert.deepEqual(saoPauloDateBoundsToTimestampRange(customSwapped), {
    startIso: "2026-12-10T00:00:00-03:00",
    endIso: "2026-12-20T23:59:59.999-03:00",
  });

  assert.equal(
    matchesSaoPauloDateBounds("2026-12-15T12:00:00Z", customSwapped),
    true
  );
  assert.equal(
    matchesSaoPauloDateBounds("2026-12-25T12:00:00Z", customSwapped),
    false
  );
});
