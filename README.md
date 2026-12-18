# Sistema Administrativo Multi-Clube — Gestão de Poker

Sistema web multi-tenant para gestão de clubes de poker (online, presencial ou híbrido). Suporta múltiplas casas isoladas por `club_id` com RLS no Supabase, Hub do Super Admin para personalização de visibilidade por clube, controle de fichas enviadas (Pix/fiado), saques Pix, mesas com rake, despesas, retiradas de sócios, conciliação bancária, aging de fiado, auditoria ampliada e exportação CSV/PDF.

## Stack

- **Next.js 16** (App Router, Server Components, Server Actions) — JavaScript puro
- **React 19** + **Tailwind CSS 4** + `lucide-react`
- **Supabase**: PostgreSQL, Auth (`@supabase/ssr`), Realtime e RLS multi-tenant
- **Sentry** (`@sentry/nextjs`, opcional via DSN, com scrubbing automático de PII/dados financeiros)
- **Vercel** (deploy) e **GitHub Actions** (CI em `.github/workflows/ci.yml`)

## Rodando localmente

```bash
npm install
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local
# preencha NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:3000
```

Outros comandos: `npm run lint`, `npm test`, `npm run build`, `npm run start`.

> Nunca coloque `SERVICE_ROLE_KEY` em variáveis `NEXT_PUBLIC_*` nem versione o `.env.local`.

## Migrations SQL (ordem exata)

Execute no **SQL Editor** do Supabase, uma por vez, na ordem (`001` a `025`).
Para **novos clientes em banco limpo** (sem dados iniciais do Clube do Ph), pule os seeds específicos `003`, `005`, `015` e `016` e utilize `supabase/seeds/dev_demo.sql` apenas em desenvolvimento (veja `docs/SECURITY_HYGIENE.md`).

| # | Arquivo | Conteúdo |
|---|---------|----------|
| 1 | `001_initial_schema.sql` | 8 tabelas base, constraints, índices e triggers `updated_at` |
| 2 | `002_rpc_functions.sql` | RPCs iniciais `registrar_movimentacao` e `confirmar_saque_pix` |
| 3 | `003_seed_initial_data.sql` | *(Legado Clube do Ph)* Carga inicial de configuração, modelos e jogadores |
| 4 | `004_rls_policies.sql` | `is_active_manager()`, RLS inicial e grants mínimos |
| 5 | `005_create_manager_profile_example.sql` | *(Legado Clube do Ph)* Trigger inicial de vínculo de gestores |
| 6 | `006_chips_payment_cards.sql` | Cards de fichas pagas/não pagas, FIFO no saque e `marcar_entrada_paga` |
| 7 | `007_transactions_enhancements.sql` | Pagamento parcial, edição/exclusão de lançamentos e `recalcular_jogador` |
| 8 | `008_chip_card_payment_methods.sql` | Quitação de card fiado com Pix ou Fichas |
| 9 | `009_rake_withdrawals.sql` | Saques específicos de rake (`tipo_retirada`) |
| 10 | `010_dashboard_caixa_aggregations.sql` | RPCs `get_caixa_summary` e `get_dashboard_summary` |
| 11 | `011_transaction_audit_logs.sql` | Tabela `transaction_audit_logs` e trigger de auditoria |
| 12 | `012_enable_realtime.sql` | Publicação Realtime nas tabelas operacionais |
| 13 | `013_multi_club_hub.sql` | Tabela `clubs`, `club_id` multi-tenant, `can_access_club()` e Hub |
| 14 | `014_accounts_and_club_invitations.sql` | Convites por clube (`club_invitations`) e gestão de equipe |
| 15 | `015_seed_demo_club.sql` | *(Demo opcional)* Clube Royale de demonstração |
| 16 | `016_grant_master_filhodaluz8.sql` | *(Legado)* Concessão pontual de Super Admin |
| 17 | `017_optional_online_fields.sql` | `id_suprema` opcional para clubes presenciais |
| 18 | `018_cashout_optional_fiado_deduction.sql` | Cash-out com opção de abater ou não dívida de fiado |
| 19 | `019_expenses_paid_and_rake_cash.sql` | Status paga/a pagar em despesas e agregação no Dashboard |
| 20 | `020_security_hardening_and_atomic_delete.sql` | Proteção de colunas sensíveis em `clubs`, `excluir_movimentacao` atômica e `p_club_id` nas RPCs |
| 21 | `021_tables_summary_rpc.sql` | RPC `get_tables_summary` e índice para paginação server-side de mesas |
| 22 | `022_consolidate_registrar_movimentacao.sql` | Consolida sobrecargas antigas de `registrar_movimentacao` |
| 23 | `023_remove_limite_fiado_reconciliation_audit.sql` | Remove `limite_fiado`, cria `bank_reconciliations` e `club_audit_logs` |
| 24 | `024_rls_multi_tenant_hardening.sql` | Hardening RLS (`profiles`, `club_settings`, `can_access_club` exige clube ativo, `REVOKE` de `anon` e unicidade por `club_id`) |
| 25 | `025_cleanup_legacy_rpc_overloads.sql` | Remove sobrecargas legadas das RPCs (42725 / `anon` execute) e revoga `anon` das funções de trigger |

## Testes e Validação

### 1. Testes unitários (Node.js)
```bash
npm test
```
Executa os testes em `tests/*.test.mjs` cobrindo Server Actions financeiras (`transactions.js`), métricas do Dashboard (`getDashboardMetrics`), formatação/aging (`formatters.js`), parsers (`numbers.js`), WhatsApp (`whatsapp.js`), feature flags/exportação CSV e sanitização de PII para o Sentry.

### 2. Lint e Build
```bash
npm run lint
npm run build
```

### 3. Testes SQL no Banco (Supabase SQL Editor)
Execute os scripts abaixo diretamente no **SQL Editor** do Supabase (ambos rodam dentro de `BEGIN ... ROLLBACK` e não gravam dados permanentes):
- **Isolamento multi-tenant (RLS e RPCs entre 2 clubes):** execute [supabase/tests/rls_isolation.sql](file:///c:/Users/ypedr/OneDrive/Desktop/Dev/Gerenciamento-Poker/supabase/tests/rls_isolation.sql).
- **Regressão financeira (`registrar_movimentacao`, `recalcular_jogador`, `excluir_movimentacao`):** execute [supabase/tests/regression_transactions.sql](file:///c:/Users/ypedr/OneDrive/Desktop/Dev/Gerenciamento-Poker/supabase/tests/regression_transactions.sql).

## Documentação Operacional e Segurança

- **Higiene de segredos, PII e rotação de chaves:** [docs/SECURITY_HYGIENE.md](file:///c:/Users/ypedr/OneDrive/Desktop/Dev/Gerenciamento-Poker/docs/SECURITY_HYGIENE.md)
- **Backups e teste de restore:** [docs/BACKUP.md](file:///c:/Users/ypedr/OneDrive/Desktop/Dev/Gerenciamento-Poker/docs/BACKUP.md)

## Estrutura

```
src/
  actions/         Server Actions (auth, jogadores, caixa, mesas, financeiro, hub, export, config)
  app/             Rotas (auth), (dashboard), global-error.js e páginas globais
  components/      ui/, layout/, audit/ e módulos de negócio
  lib/             supabase/, auth/, clubs/, queries/, monitoring/, utils/
supabase/
  migrations/      SQL versionado (001 a 025)
  seeds/           Seeds opcionais para dev/demo
  tests/           Testes SQL transacionais (rls_isolation.sql, regression_transactions.sql)
tests/             Testes unitários Node (node --test)
docs/              Guias de segurança e backup
```

## Deploy e CI

- **CI:** `.github/workflows/ci.yml` executa `npm ci`, `npm run lint`, `npm test` e `npm run build` em todo `push` e `pull_request` para `main` e `preview`.
- **Deploy:** `main` = produção · `preview` = homologação na Vercel. Variáveis obrigatórias: `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Opcionais (Sentry sem PII): `SENTRY_DSN` e `NEXT_PUBLIC_SENTRY_DSN`.
