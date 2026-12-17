-- Limita a conferência da senha atual a 5 erros a cada 10 minutos (contra chute de senha).
create table privado.tentativas_senha (
  usuario uuid not null,
  em timestamptz not null default now()
);
create index on privado.tentativas_senha (usuario, em);

create or replace function public.conferir_minha_senha(p_senha text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare v_ok boolean;
begin
  if (select count(*) from privado.tentativas_senha where usuario = auth.uid() and em > now() - interval '10 minutes') >= 5 then
    raise exception 'muitas_tentativas' using errcode = '22023';
  end if;
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and u.encrypted_password = extensions.crypt(coalesce(p_senha, ''), u.encrypted_password)
  ) into v_ok;
  if not v_ok then
    insert into privado.tentativas_senha (usuario) values (auth.uid());
    delete from privado.tentativas_senha where em < now() - interval '1 day';
  end if;
  return v_ok;
end $$;
revoke all on function public.conferir_minha_senha(text) from public, anon;
grant execute on function public.conferir_minha_senha(text) to authenticated;
