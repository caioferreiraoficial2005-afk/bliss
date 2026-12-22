-- =====================================================================
-- 1) Resumo mensal: investimentos aparecem à parte (não entram no lucro da operação).
-- 2) Saldos: o dinheiro de verdade (banco e caixa) num dia, para conferir com o sistema.
-- 3) Estoque: produtos (bebida, comida, limpeza) com entradas (compras) e saídas (vendas do mês).
--    O estoque é controle: NÃO entra no lucro (a compra já entra pelas despesas).
-- =====================================================================

create or replace view public.v_resumo_mensal with (security_invoker = true) as
with
  fat as (
    select date_trunc('month', data)::date as competencia,
           sum(day_use) as day_use, sum(cozinha_bar) as cozinha_bar, sum(taxa_servico) as taxa_servico,
           count(*) filter (where day_use + cozinha_bar > 0) as dias_abertos
    from public.faturamento_diario where excluido_em is null group by 1),
  rec as (
    select date_trunc('month', data)::date as competencia, sum(valor) as total
    from public.outras_receitas where excluido_em is null group by 1),
  fol as (
    select competencia, sum(salario + hora_extra + outros) as total
    from public.folha where excluido_em is null group by 1),
  des as (
    select competencia,
           sum(valor) filter (where tipo = 'variavel') as variaveis,
           sum(valor) filter (where tipo = 'fixa') as fixas,
           sum(valor) filter (where tipo = 'investimento') as investimentos
    from public.despesas where excluido_em is null group by 1),
  meses as (
    select competencia from fat union select competencia from rec
    union select competencia from fol union select competencia from des)
select
  m.competencia,
  coalesce(fat.dias_abertos, 0)                     as dias_abertos,
  coalesce(fat.day_use, 0)                          as day_use,
  coalesce(fat.cozinha_bar, 0)                      as cozinha_bar,
  coalesce(fat.taxa_servico, 0)                     as taxa_servico,
  coalesce(rec.total, 0)                            as outras_receitas,
  coalesce(fat.day_use, 0) + coalesce(fat.cozinha_bar, 0) - coalesce(fat.taxa_servico, 0)
    + coalesce(rec.total, 0)                        as faturamento_liquido,
  coalesce(fol.total, 0)                            as folha,
  coalesce(des.variaveis, 0)                        as despesas_variaveis,
  coalesce(des.fixas, 0)                            as despesas_fixas,
  coalesce(fol.total, 0) + coalesce(des.variaveis, 0) + coalesce(des.fixas, 0) as despesas_total,
  coalesce(fat.day_use, 0) + coalesce(fat.cozinha_bar, 0) - coalesce(fat.taxa_servico, 0)
    + coalesce(rec.total, 0)
    - coalesce(fol.total, 0) - coalesce(des.variaveis, 0) - coalesce(des.fixas, 0) as lucro,
  coalesce(des.investimentos, 0)                    as investimentos
from meses m
left join fat using (competencia)
left join rec using (competencia)
left join fol using (competencia)
left join des using (competencia);

-- ---------------------------------------------------------------------
-- Saldos (banco e caixa)
-- ---------------------------------------------------------------------
create table public.saldos (
  id             bigint generated always as identity primary key,
  data           date not null check (data between date '2020-01-01' and date '2100-12-31'),
  conta          text not null check (char_length(conta) between 1 and 60),
  valor          numeric(14, 2) not null check (valor between -100000000 and 100000000),
  observacao     text check (char_length(observacao) <= 200),
  criado_por     uuid, criado_em timestamptz,
  atualizado_por uuid, atualizado_em timestamptz,
  excluido_em    timestamptz
);
comment on table public.saldos is 'Quanto tinha de verdade em cada conta (banco, caixa) num dia. Serve para conferir com o que o sistema calcula.';
create unique index saldos_dia_conta on public.saldos (data, lower(conta)) where excluido_em is null;

-- ---------------------------------------------------------------------
-- Estoque
-- ---------------------------------------------------------------------
create type public.grupo_produto as enum ('bebida', 'comida', 'limpeza', 'outro');
create type public.tipo_movimento as enum ('entrada', 'saida');

create table public.produtos (
  id             bigint generated always as identity primary key,
  nome           text not null check (char_length(nome) between 1 and 80),
  grupo          public.grupo_produto not null default 'bebida',
  unidade        text not null default 'unidade'
                   check (unidade in ('unidade', 'garrafa', 'lata', 'caixa', 'fardo', 'pacote', 'kg', 'litro')),
  preco_venda    numeric(12, 2) check (preco_venda >= 0),
  ativo          boolean not null default true,
  criado_por     uuid, criado_em timestamptz,
  atualizado_por uuid, atualizado_em timestamptz,
  excluido_em    timestamptz
);
comment on column public.produtos.preco_venda is 'Quanto rende cada unidade vendida (garrafa de whisky: o total das doses de uma garrafa).';
create unique index produtos_nome on public.produtos (lower(nome)) where excluido_em is null;

create table public.estoque_movimentos (
  id             bigint generated always as identity primary key,
  produto_id     bigint not null references public.produtos (id),
  competencia    date not null check (extract(day from competencia) = 1),
  data           date check (data between date '2020-01-01' and date '2100-12-31'),
  tipo           public.tipo_movimento not null,
  quantidade     numeric(12, 3) not null check (quantidade > 0 and quantidade < 1000000),
  valor_unitario numeric(12, 2) check (valor_unitario >= 0),
  observacao     text check (char_length(observacao) <= 200),
  criado_por     uuid, criado_em timestamptz,
  atualizado_por uuid, atualizado_em timestamptz,
  excluido_em    timestamptz
);
comment on column public.estoque_movimentos.valor_unitario is 'Entrada: custo de cada unidade. Saída: preço de venda de cada unidade.';
create index estoque_mov_competencia on public.estoque_movimentos (competencia) where excluido_em is null;
create index estoque_mov_produto on public.estoque_movimentos (produto_id);
-- Uma saída por produto por mês (a contagem do fim do mês).
create unique index estoque_saida_mes on public.estoque_movimentos (produto_id, competencia) where tipo = 'saida' and excluido_em is null;

-- ---------------------------------------------------------------------
-- Carimbo, auditoria, permissões
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['saldos', 'produtos', 'estoque_movimentos'] loop
    execute format('create trigger carimbo before insert or update on public.%I for each row execute function privado.carimbo()', t);
    execute format('create trigger auditar after insert or update or delete on public.%I for each row execute function privado.auditar()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke delete, truncate on public.%I from authenticated', t);
  end loop;
end $$;

-- Saldos: dinheiro da empresa. Admin lança; contador consulta.
create policy "ler saldos" on public.saldos for select to authenticated using (privado.pode('admin', 'contador'));
create policy "admin lanca saldos" on public.saldos for insert to authenticated with check (privado.pode('admin'));
create policy "admin edita saldos" on public.saldos for update to authenticated using (privado.pode('admin')) with check (privado.pode('admin'));

-- Estoque: admin e gerente lançam; contador consulta.
create policy "ler produtos" on public.produtos for select to authenticated using (privado.pode('admin', 'gerente', 'contador'));
create policy "lancar produtos" on public.produtos for insert to authenticated with check (privado.pode('admin', 'gerente'));
create policy "editar produtos" on public.produtos for update to authenticated using (privado.pode('admin', 'gerente')) with check (privado.pode('admin', 'gerente'));
create policy "ler estoque" on public.estoque_movimentos for select to authenticated using (privado.pode('admin', 'gerente', 'contador'));
create policy "lancar estoque" on public.estoque_movimentos for insert to authenticated with check (privado.pode('admin', 'gerente'));
create policy "editar estoque" on public.estoque_movimentos for update to authenticated using (privado.pode('admin', 'gerente')) with check (privado.pode('admin', 'gerente'));

-- ---------------------------------------------------------------------
-- Desfazer: passa a valer também para saldos e estoque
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
  if a.tabela not in ('faturamento_diario', 'outras_receitas', 'despesas', 'funcionarios', 'folha', 'saldos', 'produtos', 'estoque_movimentos') then
    raise exception 'Isto não pode ser desfeito por aqui.' using errcode = '42501';
  end if;
  if not (
       privado.pode('admin')
    or (privado.pode('gerente') and a.tabela in ('faturamento_diario', 'outras_receitas', 'despesas', 'produtos', 'estoque_movimentos'))
    or (privado.pode('operador') and a.tabela in ('faturamento_diario', 'outras_receitas')
        and a.usuario = auth.uid() and a.em > now() - interval '12 hours')
  ) then
    raise exception 'Você não tem permissão para desfazer esta alteração.' using errcode = '42501';
  end if;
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
