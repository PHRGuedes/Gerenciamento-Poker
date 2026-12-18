import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

globalThis.__USE_MOCK_REQUIRE_MANAGER__ = true;

const {
  confirmWithdrawalAction,
  deleteTransactionAction,
  editTransactionAction,
  markEntryAsPaidAction,
  registerCashoutOrPaymentAction,
  sendChipsAction,
} = await import("@/actions/transactions");

function createSupabaseActionMock({
  validPlayerIds = ["player-a"],
  validTransactionIds = ["tx-a"],
  rpcHandler = async (fn, params) => ({ data: { fn, params }, error: null }),
} = {}) {
  const playerSet = new Set(validPlayerIds);
  const txSet = new Set(validTransactionIds);
  const rpcCalls = [];

  const supabase = {
    from(table) {
      const filters = {};
      const chain = {
        select: () => chain,
        eq(column, value) {
          filters[column] = value;
          return chain;
        },
        async maybeSingle() {
          if (table === "players") {
            const exists =
              filters.club_id === "club-a" && playerSet.has(filters.id);
            return { data: exists ? { id: filters.id } : null, error: null };
          }
          if (table === "transactions") {
            const exists =
              filters.club_id === "club-a" && txSet.has(filters.id);
            return { data: exists ? { id: filters.id } : null, error: null };
          }
          return { data: null, error: null };
        },
      };
      return chain;
    },
    async rpc(fn, params) {
      rpcCalls.push({ fn, params });
      return rpcHandler(fn, params);
    },
  };

  return { supabase, rpcCalls };
}

function setupManagerContext(options = {}) {
  const {
    clubId = "club-a",
    features = { fiado: true },
    ...mockOptions
  } = options;
  const mock = createSupabaseActionMock(mockOptions);
  globalThis.__REVALIDATED_PATHS__ = [];
  globalThis.__MOCK_REQUIRE_MANAGER__ = async () => ({
    clubId,
    features,
    supabase: mock.supabase,
  });
  return mock;
}

beforeEach(() => {
  setupManagerContext();
});

test("sendChipsAction registra envio pago (buyin_pix) e revalida rotas", async () => {
  const { rpcCalls } = setupManagerContext();

  const res = await sendChipsAction({
    player_id: "player-a",
    valor: "250,50",
    pago: true,
    observacoes: "Pix conferido",
  });

  assert.equal(res.ok, true);
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0].fn, "registrar_movimentacao");
  assert.deepEqual(rpcCalls[0].params, {
    p_player_id: "player-a",
    p_tipo: "buyin_pix",
    p_valor: 250.5,
    p_observacoes: "Pix conferido",
    p_valor_pago: 0,
    p_gerar_saque_pix: true,
    p_abater_fiado: true,
  });
  assert.deepEqual(globalThis.__REVALIDATED_PATHS__, [
    "/movimentacoes",
    "/jogadores",
    "/dashboard",
  ]);
});

test("sendChipsAction registra envio parcial e fiado integral (buyin_fiado)", async () => {
  const { rpcCalls } = setupManagerContext();

  const partial = await sendChipsAction({
    player_id: "player-a",
    valor: 300,
    pago: false,
    valor_pago: 100,
  });
  assert.equal(partial.ok, true);
  assert.equal(rpcCalls[0].params.p_tipo, "buyin_fiado");
  assert.equal(rpcCalls[0].params.p_valor, 300);
  assert.equal(rpcCalls[0].params.p_valor_pago, 100);

  const fiadoTotal = await sendChipsAction({
    player_id: "player-a",
    valor: 200,
    pago: false,
    valor_pago: 0,
  });
  assert.equal(fiadoTotal.ok, true);
  assert.equal(rpcCalls[1].params.p_tipo, "buyin_fiado");
  assert.equal(rpcCalls[1].params.p_valor_pago, 0);
});

test("sendChipsAction valida valor <= 0, valor_pago > valor, fiado desativado e jogador de outro clube", async () => {
  const zeroRes = await sendChipsAction({
    player_id: "player-a",
    valor: 0,
    pago: true,
  });
  assert.equal(zeroRes.ok, false);
  assert.match(zeroRes.error, /maior que zero/);

  const negativeRes = await sendChipsAction({
    player_id: "player-a",
    valor: -100,
    pago: true,
  });
  assert.equal(negativeRes.ok, false);

  const overPaidRes = await sendChipsAction({
    player_id: "player-a",
    valor: 100,
    pago: false,
    valor_pago: 150,
  });
  assert.equal(overPaidRes.ok, false);
  assert.match(overPaidRes.error, /não pode ser maior/);

  setupManagerContext({ features: { fiado: false } });
  const fiadoDisabledRes = await sendChipsAction({
    player_id: "player-a",
    valor: 100,
    pago: false,
    valor_pago: 0,
  });
  assert.equal(fiadoDisabledRes.ok, false);
  assert.match(fiadoDisabledRes.error, /fiado está desativado/);

  setupManagerContext({ validPlayerIds: ["player-a"] });
  const crossClubRes = await sendChipsAction({
    player_id: "player-from-club-b",
    valor: 100,
    pago: true,
  });
  assert.equal(crossClubRes.ok, false);
  assert.match(crossClubRes.error, /não encontrado neste clube/);
});

test("registerCashoutOrPaymentAction cobre saque com e sem abate de fiado e quitação", async () => {
  const { rpcCalls } = setupManagerContext();

  const withDeduction = await registerCashoutOrPaymentAction({
    player_id: "player-a",
    tipo: "cashout",
    valor: 500,
    gerar_saque_pix: true,
    abater_fiado: true,
  });
  assert.equal(withDeduction.ok, true);
  assert.equal(rpcCalls[0].params.p_abater_fiado, true);
  assert.equal(rpcCalls[0].params.p_gerar_saque_pix, true);

  const withoutDeduction = await registerCashoutOrPaymentAction({
    player_id: "player-a",
    tipo: "cashout",
    valor: 300,
    gerar_saque_pix: true,
    abater_fiado: false,
  });
  assert.equal(withoutDeduction.ok, true);
  assert.equal(rpcCalls[1].params.p_abater_fiado, false);

  const payment = await registerCashoutOrPaymentAction({
    player_id: "player-a",
    tipo: "pagamento_fiado",
    valor: "150,00",
  });
  assert.equal(payment.ok, true);
  assert.equal(rpcCalls[2].params.p_tipo, "pagamento_fiado");
  assert.equal(rpcCalls[2].params.p_valor, 150);
});

test("registerCashoutOrPaymentAction bloqueia valor inválido, fiado desativado e jogador de outro clube", async () => {
  const zeroRes = await registerCashoutOrPaymentAction({
    player_id: "player-a",
    tipo: "cashout",
    valor: 0,
  });
  assert.equal(zeroRes.ok, false);

  const crossClub = await registerCashoutOrPaymentAction({
    player_id: "player-other-club",
    tipo: "cashout",
    valor: 100,
  });
  assert.equal(crossClub.ok, false);
  assert.match(crossClub.error, /não encontrado neste clube/);

  setupManagerContext({ features: { fiado: false } });
  const fiadoDisabled = await registerCashoutOrPaymentAction({
    player_id: "player-a",
    tipo: "pagamento_fiado",
    valor: 100,
  });
  assert.equal(fiadoDisabled.ok, false);
  assert.match(fiadoDisabled.error, /fiado está desativado/);
});

test("markEntryAsPaidAction e confirmWithdrawalAction validam clube ativo e passam p_club_id", async () => {
  const { rpcCalls } = setupManagerContext();

  const paid = await markEntryAsPaidAction("tx-a", "fichas");
  assert.equal(paid.ok, true);
  assert.deepEqual(rpcCalls[0], {
    fn: "marcar_entrada_paga",
    params: {
      p_transaction_id: "tx-a",
      p_metodo: "fichas",
      p_club_id: "club-a",
    },
  });

  const paidOtherClub = await markEntryAsPaidAction("tx-club-b", "pix");
  assert.equal(paidOtherClub.ok, false);
  assert.match(paidOtherClub.error, /não encontrada neste clube/);

  const confirmed = await confirmWithdrawalAction("tx-a");
  assert.equal(confirmed.ok, true);
  assert.deepEqual(rpcCalls[1], {
    fn: "confirmar_saque_pix",
    params: {
      p_transaction_id: "tx-a",
      p_club_id: "club-a",
    },
  });

  const confirmOtherClub = await confirmWithdrawalAction("tx-club-b");
  assert.equal(confirmOtherClub.ok, false);
  assert.match(confirmOtherClub.error, /não encontrado neste clube/);
});

test("editTransactionAction valida clube da transação, clube do jogador, valores e envia p_club_id", async () => {
  const { rpcCalls } = setupManagerContext();

  const okRes = await editTransactionAction({
    transaction_id: "tx-a",
    player_id: "player-a",
    tipo: "cashout",
    valor: 400,
    gerar_saque_pix: true,
    abater_fiado: false,
    observacoes: "Ajustado",
  });
  assert.equal(okRes.ok, true);
  assert.deepEqual(rpcCalls[0], {
    fn: "editar_movimentacao",
    params: {
      p_transaction_id: "tx-a",
      p_player_id: "player-a",
      p_tipo: "cashout",
      p_valor: 400,
      p_valor_pago: 0,
      p_gerar_saque_pix: true,
      p_observacoes: "Ajustado",
      p_abater_fiado: false,
      p_club_id: "club-a",
    },
  });

  const wrongTx = await editTransactionAction({
    transaction_id: "tx-club-b",
    player_id: "player-a",
    tipo: "buyin_pix",
    valor: 100,
  });
  assert.equal(wrongTx.ok, false);
  assert.match(wrongTx.error, /Lançamento não encontrado neste clube/);

  const wrongPlayer = await editTransactionAction({
    transaction_id: "tx-a",
    player_id: "player-club-b",
    tipo: "buyin_pix",
    valor: 100,
  });
  assert.equal(wrongPlayer.ok, false);
  assert.match(wrongPlayer.error, /Jogador não encontrado neste clube/);

  const badPartial = await editTransactionAction({
    transaction_id: "tx-a",
    player_id: "player-a",
    tipo: "buyin_fiado",
    valor: 100,
    valor_pago: 100,
  });
  assert.equal(badPartial.ok, false);
  assert.match(badPartial.error, /menor que o total/);
});

test("deleteTransactionAction usa excluir_movimentacao atômica com p_club_id e propaga erros", async () => {
  const { rpcCalls } = setupManagerContext();

  const okRes = await deleteTransactionAction("tx-a");
  assert.equal(okRes.ok, true);
  assert.deepEqual(rpcCalls[0], {
    fn: "excluir_movimentacao",
    params: {
      p_transaction_id: "tx-a",
      p_club_id: "club-a",
    },
  });

  setupManagerContext({
    rpcHandler: async () => ({
      data: null,
      error: { message: "Este lançamento não pertence ao clube ativo selecionado." },
    }),
  });
  const errRes = await deleteTransactionAction("tx-club-b");
  assert.equal(errRes.ok, false);
  assert.match(errRes.error, /clube ativo/);
  assert.deepEqual(globalThis.__REVALIDATED_PATHS__, []);
});
