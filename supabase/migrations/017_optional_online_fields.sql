-- =============================================================================
-- Migration 017: Campos opcionais para clubes presenciais (sem ID online)
-- =============================================================================

alter table public.players
  alter column id_suprema drop not null;

update public.players
   set id_suprema = null
 where btrim(coalesce(id_suprema, '')) = '';
