import test from "node:test";
import assert from "node:assert/strict";
import { scrubSentryEvent } from "@/lib/monitoring/sentry-scrub";

test("scrubSentryEvent remove PII e campos financeiros mantendo metadados técnicos", () => {
  const sanitized = scrubSentryEvent({
    message: "Erro ao processar RPC",
    user: { id: "user-123", email: "gestor@clube.com", ip_address: "1.2.3.4" },
    request: {
      url: "/movimentacoes",
      data: { valor: 500, chave_pix: "123.456.789-00" },
      cookies: { session: "secret-jwt" },
      headers: {
        authorization: "Bearer xyz",
        "x-custom": "ok",
      },
    },
    extra: {
      action: "sendChipsAction",
      clubId: "club-1",
      valor: 1500,
      saldo_atual: -300,
      chave_pix: "039.678.821.10",
      telefone: "64999999999",
      nome: "Jogador Teste",
    },
  });

  assert.deepEqual(sanitized.user, { id: "user-123" });
  assert.equal(sanitized.request.data, undefined);
  assert.equal(sanitized.request.cookies, undefined);
  assert.equal(sanitized.request.headers.authorization, "[Filtered]");
  assert.equal(sanitized.request.headers["x-custom"], "ok");
  assert.equal(sanitized.extra.action, "sendChipsAction");
  assert.equal(sanitized.extra.clubId, "club-1");
  assert.equal(sanitized.extra.valor, "[Filtered]");
  assert.equal(sanitized.extra.saldo_atual, "[Filtered]");
  assert.equal(sanitized.extra.chave_pix, "[Filtered]");
  assert.equal(sanitized.extra.telefone, "[Filtered]");
  assert.equal(sanitized.extra.nome, "[Filtered]");
});
