# Clube do Ph — Sistema Administrativo

Sistema web interno para gestão do **Clube do Ph** (clube de poker online na plataforma **Suprema**, ID `66724`). Uso exclusivo dos gestores: controle de jogadores, fichas enviadas (Pix/fiado), saques Pix, mesas com rake manual, despesas, retiradas de sócios e **equação de lastro** em tempo real.

## Stack

- **Next.js 16** (App Router, Server Components, Server Actions) — JavaScript puro, sem TypeScript
- **React 19** + **Tailwind CSS 4** + `lucide-react`
- **Supabase**: PostgreSQL, Auth (JWT via `@supabase/ssr`) e RLS
- **Vercel** (deploy) e **GitHub** (CI/CD)

## Rodando localmente

```bash
npm install
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local
# preencha NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:3000
```

Outros comandos: `npm run lint`, `npm run build`, `npm run start`.

> Nunca coloque `SERVICE_ROLE_KEY` em variáveis `NEXT_PUBLIC_*` nem versione o `.env.local`.

## Migrations SQL (ordem exata)

Execute no **SQL Editor** do Supabase (ou via MCP/CLI), uma por vez, na ordem:

| # | Arquivo | Conteúdo |
|---|---------|----------|
| 1 | `001_initial_schema.sql` | 8 tabelas, constraints, índices e triggers `updated_at` |
| 2 | `002_rpc_functions.sql` | RPCs iniciais `registrar_movimentacao` e `confirmar_saque_pix` |
| 3 | `003_seed_initial_data.sql` | Configuração do clube, 2 modelos de mesa e 9 jogadores (idempotente) |
| 4 | `004_rls_policies.sql` | `is_active_manager()`, RLS em todas as tabelas e grants mínimos |
| 5 | `005_create_manager_profile_example.sql` | Trigger que vincula automaticamente os e-mails dos gestores a `profiles` |
| 6 | `006_chips_payment_cards.sql` | Cards de fichas pagas/não pagas, desconto FIFO no saque e `marcar_entrada_paga` |

## Cadastrar um novo gestor

1. Supabase → **Authentication → Users → Add user → Create new user** (marque *Auto Confirm User*).
2. Vincule o usuário em `public.profiles` (o `id` deve ser o UUID do usuário em Auth):

```sql
insert into public.profiles (id, nome, nick, role, ativo)
select id, 'Nome do Gestor', 'nick', 'gestor', true   -- role: 'gestor' ou 'socio_gestor'
from auth.users
where lower(email) = lower('email@exemplo.com')
on conflict (id) do update set ativo = true;
```

3. Para os e-mails já autorizados no trigger da migration `005`, o perfil é criado automaticamente ao criar o usuário.
4. Para desativar um gestor: `update public.profiles set ativo = false where id = '<uuid>';`
5. Recomendado: desative **Allow new users to sign up** em *Authentication → Sign In / Providers*.

## Estrutura

```
src/
  actions/      Server Actions (auth, jogadores, caixa, mesas, financeiro, config)
  app/          Rotas (auth), (dashboard) e páginas globais
  components/   ui/, layout/ e módulos de negócio
  lib/          supabase/, auth/, queries/, utils/
supabase/migrations/   SQL versionado
```

## Deploy

`main` = produção · `preview` = homologação. Cada push dispara build na Vercel. Variáveis necessárias em *Production* e *Preview*: `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
