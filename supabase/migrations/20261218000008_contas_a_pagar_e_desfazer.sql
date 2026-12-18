-- =====================================================================
-- 1) Contas a pagar: despesa e folha podem estar pagas ou a pagar.
--    Boleto = despesa a pagar com vencimento (e, se quiser, código de barras e o PDF).
-- 2) Desfazer: volta UMA alteração de UM lançamento, sem mexer em nada além dele.
-- =====================================================================

alter table public.despesas
  add column vencimento    date check (vencimento between date '2020-01-01' and date '2100-12-31'),
  add column pago_em       date check (pago_em between date '2020-01-01' and date '2100-12-31'),
  add column codigo_barras text check (codigo_barras ~ '^[0-9]{44,48}$');
comment on column public.despesas.pago_em is 'Dia em que foi paga. Vazio = ainda a pagar.';
create index despesas_a_pagar_idx on public.despesas (vencimento) where excluido_em is null and pago_em is null;

alter table public.folha
  add column pago_em date check (pago_em between date '2020-01-01' and date '2100-12-31');
comment on column public.folha.pago_em is 'Dia em que foi paga. Vazio = ainda a pagar.';

-- O que já estava lançado conta como pago (sem gerar 300 linhas no histórico).
alter table public.despesas disable trigger user;
update public.despesas set pago_em = coalesce(data, competencia) where pago_em is null;
alter table public.despesas enable trigger user;
alter table public.folha disable trigger user;
update public.folha set pago_em = (competencia + interval '1 month' - interval '1 day')::date where pago_em is null;
alter table public.folha enable trigger user;

-- ---------------------------------------------------------------------
-- Desfazer
-- ---------------------------------------------------------------------
create or replace function public.desfazer(p_auditoria bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  a        public.auditoria;
  v_ultima bigint;
  v_cols   text;
begin
  select * into a from public.auditoria where id = p_auditoria;
  if not found then raise exception 'Alteração não encontrada.' using errcode = 'P0002'; end if;
  if a.tabela not in ('faturamento_diario', 'outras_receitas', 'despesas', 'funcionarios', 'folha') then
    raise exception 'Isto não pode ser desfeito por aqui.' using errcode = '42501';
  end if;

  -- Quem pode desfazer o quê
  if not (
       privado.pode('admin')
    or (privado.pode('gerente') and a.tabela in ('faturamento_diario', 'outras_receitas', 'despesas'))
    or (privado.pode('operador') and a.tabela in ('faturamento_diario', 'outras_receitas')
        and a.usuario = auth.uid() and a.em > now() - interval '12 hours')
  ) then
    raise exception 'Você não tem permissão para desfazer esta alteração.' using errcode = '42501';
  end if;

  -- Só a última alteração DAQUELE lançamento: nunca passa por cima de uma correção mais nova.
  select max(id) into v_ultima from public.auditoria where tabela = a.tabela and registro_id = a.registro_id;
  if v_ultima <> a.id then
    raise exception 'Este lançamento foi alterado de novo depois. Desfaça primeiro a alteração mais nova dele.' using errcode = 'P0001';
  end if;

  if a.acao in ('criou', 'restaurou') then
    execute format('update public.%I set excluido_em = now() where id = $1', a.tabela) using a.registro_id::bigint;
    return 'Desfeito: o lançamento saiu das contas.';
  elsif a.acao = 'removeu' then
    execute format('update public.%I set excluido_em = null where id = $1', a.tabela) using a.registro_id::bigint;
    return 'Desfeito: o lançamento voltou.';
  elsif a.acao = 'editou' then
    select string_agg(format('%I', column_name), ', ' order by ordinal_position) into v_cols
    from information_schema.columns
    where table_schema = 'public' and table_name = a.tabela
      and column_name not in ('id', 'criado_por', 'criado_em', 'atualizado_por', 'atualizado_em', 'excluido_em');
    execute format(
      'update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where id = $2',
      a.tabela, v_cols, v_cols, a.tabela
    ) using a.antes, a.registro_id::bigint;
    return 'Desfeito: o lançamento voltou a ser como era antes.';
  end if;
  raise exception 'Isto não pode ser desfeito.' using errcode = '42501';
end $$;

-- Última alteração que EU fiz num lançamento (para o botão "Desfazer" logo depois de salvar).
create or replace function public.minha_ultima_alteracao(p_tabela text, p_registro bigint) returns bigint
language sql stable security definer set search_path = '' as $$
  select a.id from public.auditoria a
  where a.tabela = p_tabela and a.registro_id = p_registro::text
    and a.id = (select max(b.id) from public.auditoria b where b.tabela = p_tabela and b.registro_id = p_registro::text)
    and a.usuario = auth.uid();
$$;

revoke all on function public.desfazer(bigint) from public, anon;
revoke all on function public.minha_ultima_alteracao(text, bigint) from public, anon;
grant execute on function public.desfazer(bigint) to authenticated;
grant execute on function public.minha_ultima_alteracao(text, bigint) to authenticated;
