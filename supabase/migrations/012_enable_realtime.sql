-- =============================================================================
-- Clube do Ph (Suprema ID 66724)
-- Migration 012: Habilitar Supabase Realtime nas tabelas operacionais
-- =============================================================================

do $$
declare
  v_table text;
  v_tables text[] := array[
    'players',
    'transactions',
    'poker_tables',
    'table_templates',
    'expenses',
    'partner_withdrawals',
    'club_settings'
  ];
begin
  foreach v_table in array v_tables loop
    if not exists (
      select 1
        from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end $$;
