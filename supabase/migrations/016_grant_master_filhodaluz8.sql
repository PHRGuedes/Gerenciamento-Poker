-- =============================================================================
-- Migration 016: Concede permissão Master (is_super_admin = true) a filhodaluz8@gmail.com
-- =============================================================================

update public.profiles p
   set is_super_admin = true,
       ativo = true,
       role = 'gestor',
       email = lower(coalesce(p.email, u.email))
  from auth.users u
 where u.id = p.id
   and lower(u.email) = 'filhodaluz8@gmail.com';
