# Higiene de Segredos, Dados Pessoais (PII) e Rotação de Chaves

Este documento consolida a auditoria de dados pessoais e segredos antes da comercialização SaaS e define os procedimentos de limpeza e rotação.

---

## 1. Verificação de Segredos e `.env`

- `.gitignore` ignora `.env`, `.env.local`, `.env.*.local` e `.env*` (com exceção apenas de `.env.example`).
- Verificação via `git ls-files ".env*"`: **apenas `.env.example` está versionado** (`.env.local` nunca foi commitado).
- Verificação no código (`src/`): **nenhuma referência a `SERVICE_ROLE_KEY`** nem em código de cliente nem em `NEXT_PUBLIC_*`. Apenas `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` são usadas no app.

---

## 2. Inventário de Dados Pessoais (PII) no Repositório

Os seguintes arquivos contêm dados reais legados da operação inicial (não são segredos de API, mas contêm PII):

| Arquivo | Dados encontrados | Observação |
|---|---|---|
| `supabase/migrations/003_seed_initial_data.sql` | Chave Pix/CPF (`039.678.821.10`), nomes, IDs Suprema e telefones de 9 jogadores | Seed inicial do Clube do Ph |
| `supabase/migrations/005_create_manager_profile_example.sql` | E-mails pessoais (`ypedrow624@gmail.com`, `pedrolucasassisvilela@gmail.com`) | Allowlist inicial da trigger de cadastro |
| `supabase/migrations/013_multi_club_hub.sql` | Fallback de chave Pix (`039.678.821.10`) e e-mail do Super Admin (`ypedrow624@gmail.com`) | Migração para multi-clube |
| `supabase/migrations/014_accounts_and_club_invitations.sql` | E-mails pessoais (`ypedrow624@gmail.com`, `pedrolucasassisvilela@gmail.com`) na função `handle_allowed_manager_signup` | Allowlist legada na trigger |
| `supabase/migrations/015_seed_demo_club.sql` | Clube fictício (`Clube Royale (Demo)`), mas insere massa demo no banco | Deve rodar só em dev/demo |
| `supabase/migrations/016_grant_master_filhodaluz8.sql` | E-mail pessoal (`filhodaluz8@gmail.com`) | Concessão pontual de Super Admin |
| `supabase/migrations/019_expenses_paid_and_rake_cash.sql` | `club_id` fixo de atualização pontual (`4eac9731-...`) | Ajuste de dado específico do Clube do Ph |
| `src/app/layout.js` e `ClubFormModal.jsx` | Referência/placeholder ao ID `66724` | Identificação visual / exemplo |

### Como remover sem quebrar o histórico em produção

1. **Não reescrever migrations já aplicadas** no banco atual do Clube do Ph (isso quebraria o controle de ordem/checksum caso adote Supabase CLI).
2. **Para novas instâncias comerciais ou novos clientes em banco limpo:**
   - Pular os arquivos específicos de dados pessoais/seed (`003`, `005`, `015`, `016`) e usar [supabase/seeds/dev_demo.sql](file:///c:/Users/ypedr/OneDrive/Desktop/Dev/Gerenciamento-Poker/supabase/seeds/dev_demo.sql) apenas em ambientes de desenvolvimento/homologação.
   - Em banco já existente (SaaS único multi-tenant), apenas cadastre os novos clubes via **Hub de Casas (`/hub`)** e convide os gestores via **Configurações → Equipe** (`club_invitations`), pois os convites não dependem dos e-mails fixos da migration `014`.
3. **Caso deseje apagar o histórico do Git antes de abrir o código para terceiros:** use `git filter-repo` em cópia dedicada somente após migrar todas as instâncias, sabendo que reescrever histórico altera os hashes dos commits.

---

## 3. Checklist de Rotação das Chaves do Supabase

Execute esta rotação sempre que suspeitar de exposição de `.env.local`, trocar equipe técnica ou preparar o lançamento comercial:

- [ ] **1. Gerar / rotacionar chaves no Supabase Dashboard** (`Project Settings → API`):
  - Se usar chaves novas (`Publishable` / `Secret`), crie nova `Secret key` e revogue a anterior após atualizar a Vercel.
  - Se usar `Legacy API Keys` (`anon` / `service_role`), clique em **Rotate JWT Secret** (atenção: isso invalida todas as sessões ativas e força novo login dos gestores) ou regenere a chave comprometida.
- [ ] **2. Atualizar variáveis na Vercel** (`Project Settings → Environment Variables`):
  - Atualizar `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` nos ambientes **Production** e **Preview**.
  - Garantir que `SUPABASE_SERVICE_ROLE_KEY` (se existir em integrações futuras) **nunca** tenha prefixo `NEXT_PUBLIC_`.
- [ ] **3. Atualizar `.env.local` local** (sem versionar no Git).
- [ ] **4. Disparar Redeploy na Vercel** para que o build e as Edge/Serverless Functions carreguem as novas chaves.
- [ ] **5. Validar fluxo pós-rotação:**
  - Testar login em `/login` e troca de clube no `/hub`.
  - Testar uma leitura e uma escrita autenticada em `/dashboard` e `/movimentacoes`.
  - Confirmar no navegador (DevTools → Network) que nenhuma chave privada aparece no bundle cliente.
