-- =====================================================================
-- 2FA passa a ser configurável pelo admin (começa DESLIGADO, a pedido do dono).
-- Quando ligado: admin, gerente e contador só acessam com código do celular (aal2).
-- =====================================================================

create table privado.config (
  id boolean primary key default true check (id),   -- tabela de uma linha só
  exige_2fa boolean not null default false,
  alterado_em timestamptz not null default now(),
  alterado_por uuid
);
insert into privado.config (exige_2fa) values (false);

-- Regra de acesso: papel certo + conta ativa + (2FA, se estiver exigido)
create or replace function privado.pode(variadic papeis public.papel[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.perfis p
    where p.id = (select auth.uid())
      and p.ativo
      and p.papel = any (papeis)
      and (
        p.papel = 'operador'
        or not (select c.exige_2fa from privado.config c)
        or coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
      )
  )
$$;

-- O app consulta se o 2FA está exigido (só para logados).
create function public.config_exige_2fa() returns boolean
language sql stable security definer set search_path = '' as $$
  select exige_2fa from privado.config
$$;

-- Só o admin liga/desliga. Fica registrado no histórico.
create function public.admin_definir_2fa(p_exigir boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_antes boolean;
begin
  if not privado.pode('admin') then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select exige_2fa into v_antes from privado.config where id;
  update privado.config set exige_2fa = p_exigir, alterado_em = now(), alterado_por = auth.uid() where id;
  insert into public.auditoria (usuario, tabela, registro_id, acao, antes, depois)
  values (auth.uid(), 'perfis', 'config', 'editou', jsonb_build_object('exige_2fa', v_antes), jsonb_build_object('exige_2fa', p_exigir));
end $$;

revoke all on function public.config_exige_2fa() from public, anon;
revoke all on function public.admin_definir_2fa(boolean) from public, anon;
grant execute on function public.config_exige_2fa() to authenticated;
grant execute on function public.admin_definir_2fa(boolean) to authenticated;
