import test from "node:test";
import assert from "node:assert/strict";
import { getDefaultClubRoute, normalizeClubFeatures } from "@/lib/clubs/theme";
import { buildCsvContent } from "@/lib/utils/export";
import { computeDebtAgeDays } from "@/lib/utils/formatters";

test("normalizeClubFeatures mantém abas e funcionalidades ativas por padrão e respeita desativações", () => {
  const defaults = normalizeClubFeatures(undefined);
  assert.equal(defaults.dashboard, true);
  assert.equal(defaults.jogadores, true);
  assert.equal(defaults.conciliacao, true);
  assert.equal(defaults.aging, true);
  assert.equal(defaults.exportacao, true);
  assert.equal(defaults.auditoria, true);
  assert.equal(defaults.bar, false);

  const custom = normalizeClubFeatures({
    dashboard: false,
    jogadores: false,
    movimentacoes: true,
    bar: true,
  });
  assert.equal(custom.dashboard, false);
  assert.equal(custom.jogadores, false);
  assert.equal(custom.movimentacoes, true);
  assert.equal(custom.bar, true);
});

test("getDefaultClubRoute retorna a primeira aba visível ou /acesso-negado se todas estiverem ocultas", () => {
  assert.equal(getDefaultClubRoute({ dashboard: true }), "/dashboard");
  assert.equal(
    getDefaultClubRoute({ dashboard: false, jogadores: false, movimentacoes: true }),
    "/movimentacoes"
  );
  assert.equal(
    getDefaultClubRoute({
      dashboard: false,
      jogadores: false,
      movimentacoes: false,
      mesas: false,
      financeiro: false,
      configuracoes: false,
    }),
    "/acesso-negado"
  );
});

test("buildCsvContent gera CSV com BOM UTF-8, separador ; e escape de aspas", () => {
  const csv = buildCsvContent(
    ["Nome", "Observação"],
    [['João "PH"', "Valor; 100"]]
  );
  assert.equal(csv.startsWith("\uFEFF"), true);
  assert.match(csv, /Nome;Observação/);
  assert.match(csv, /"João ""PH""";"Valor; 100"/);
});

test("computeDebtAgeDays calcula dias em aberto no fuso de São Paulo", () => {
  assert.equal(computeDebtAgeDays("2026-12-10T15:00:00Z", "2026-12-18"), 8);
  assert.equal(computeDebtAgeDays("2026-12-18T15:00:00Z", "2026-12-18"), 0);
  assert.equal(computeDebtAgeDays(null, "2026-12-18"), 0);
});
