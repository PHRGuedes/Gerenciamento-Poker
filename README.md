# Clube do Ph — Sistema Administrativo (Suprema ID 66724)

Sistema web administrativo para gestão operacional e financeira do **Clube do Ph** (jogadores, fichas, Pix, fiado, ciclo de mesas, rake, despesas, retiradas de sócios e controle de lastro).

## Stack

- **Next.js** (App Router, Server Components, Server Actions)
- **React** + **JavaScript puro** (sem TypeScript)
- **Tailwind CSS** + **Lucide Icons**
- **Supabase** (`@supabase/supabase-js` + `@supabase/ssr`)

## Configuração Local

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Crie o arquivo `.env.local` a partir do modelo:
   ```bash
   cp .env.example .env.local
   ```
3. Preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` no `.env.local`.
4. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```
