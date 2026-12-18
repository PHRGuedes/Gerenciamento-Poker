# Backup e Restauração (Supabase / PostgreSQL)

Em operação comercial multi-clube, perder o histórico de transações, saldos ou rake gera prejuízo financeiro direto. Este guia define a política de backups no Supabase e o checklist periódico de teste de restauração.

---

## 1. Política Recomendada no Supabase

### Plano Pro (Recomendado para produção comercial)
1. Acesse **Supabase Dashboard → Database → Backups**.
2. **Daily Backups (automático):** incluídos no plano Pro (retenção diária de 7 dias).
3. **Point-in-Time Recovery (PITR) — Fortemente recomendado:**
   - Habilite o add-on **PITR** para permitir restauração até o segundo exato antes de uma falha ou exclusão acidental em massa (RPO de segundos/minutos).
4. **Backup lógico semanal complementar (opcional fora do Supabase):**
   - Exporte schema + dados via `pg_dump` autenticado (usando `DATABASE_URL` em ambiente seguro, **nunca** em repositório Git) e armazene criptografado fora da conta principal.

---

## 2. Procedimento de Restauração

### Cenário A — Erro lógico / exclusão acidental recente (com PITR)
1. Identifique o horário UTC exato **antes** do incidente (consultando `club_audit_logs` ou `transaction_audit_logs`).
2. No **Supabase Dashboard → Database → Backups → Point in Time**:
   - Selecione a data/hora alvo em UTC.
   - Prefira restaurar primeiro em um **projeto/branch de staging** para conferir integridade de `players.saldo_atual`, `transactions` e `poker_tables` antes de promover para produção.
3. Caso restaure no projeto principal:
   - Coloque o sistema em manutenção (ou pause tráfego) durante a janela de restore.
   - Após o restore, confira a soma do lastro e rode `recalcular_jogador` apenas se houver inconsistência pontual.

### Cenário B — Restauração a partir de Daily Backup
1. Acesse **Database → Backups → Scheduled backups**.
2. Escolha o snapshot diário desejado e clique em **Restore to new project** (recomendado para validação) ou **Restore**.
3. Se restaurar em um novo projeto:
   - Atualize `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` na Vercel.
   - Verifique se o Supabase Auth (usuários em `auth.users`) e Realtime (`supabase_realtime`) estão ativos no projeto restaurado.

---

## 3. Checklist Periódico de Teste de Restore (Mensal)

Backup nunca testado é backup incerto. Execute mensalmente em projeto de homologação:

- [ ] **1. Restaurar snapshot:** restaurar o último Daily Backup (ou ponto PITR) para um projeto/instância temporária de teste.
- [ ] **2. Validar contagem e integridade:** comparar quantidade de registros em `clubs`, `profiles`, `players`, `transactions`, `poker_tables`, `expenses`, `partner_withdrawals` e `bank_reconciliations`.
- [ ] **3. Validar regras de banco:** executar [supabase/tests/regression_transactions.sql](file:///c:/Users/ypedr/OneDrive/Desktop/Dev/Gerenciamento-Poker/supabase/tests/regression_transactions.sql) e [supabase/tests/rls_isolation.sql](file:///c:/Users/ypedr/OneDrive/Desktop/Dev/Gerenciamento-Poker/supabase/tests/rls_isolation.sql) no projeto restaurado.
- [ ] **4. Validar leitura na aplicação:** apontar um preview local temporariamente para a instância de teste e conferir Dashboard, Caixa e Fichas e Financeiro.
- [ ] **5. Registrar evidência e destruir instância temporária:** anotar data, tempo total do restore (RTO) e responsável; apagar o projeto temporário após validar.
