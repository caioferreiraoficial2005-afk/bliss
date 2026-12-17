-- Guarda o e-mail no perfil (para a tela de usuários) e trava as colunas que podem mudar.
alter table public.perfis add column email text;
update public.perfis p set email = u.email from auth.users u where u.id = p.id;

create or replace function privado.novo_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, nome, email)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'nome', ''), split_part(new.email, '@', 1)), new.email);
  return new;
end $$;

-- e-mail e id não mudam pela API (só o papel, o nome e o ativo)
revoke update on public.perfis from authenticated;
grant update (nome, papel, ativo) on public.perfis to authenticated;
