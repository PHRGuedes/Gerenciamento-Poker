-- =============================================================================
-- Migration 025:
--   1. Remove sobrecargas legadas das RPCs que ainda tinham EXECUTE para
--      PUBLIC/anon, ignoravam p_club_id e causavam ambiguidade (42725 / PGRST203)
--      em registrar_movimentacao.
--   2. Revoga EXECUTE de PUBLIC/anon nas funções de trigger SECURITY DEFINER
--      expostas no schema public (reportadas pelo Security Advisor 0028).
-- Idempotente e não destrutiva; preserva integralmente a lógica financeira.
-- =============================================================================

begin;

drop function if exists public.registrar_movimentacao(uuid, text, numeric, text, boolean);
drop function if exists public.marcar_entrada_paga(uuid);
drop function if exists public.get_caixa_summary();
drop function if exists public.get_dashboard_summary();

revoke execute on function public.handle_allowed_manager_signup() from public, anon;
revoke execute on function public.protect_club_sensitive_columns() from public, anon;
revoke execute on function public.log_player_audit() from public, anon;
revoke execute on function public.log_expense_audit() from public, anon;
revoke execute on function public.log_withdrawal_audit() from public, anon;
revoke execute on function public.log_club_audit() from public, anon;
revoke execute on function public.log_reconciliation_audit() from public, anon;

commit;
