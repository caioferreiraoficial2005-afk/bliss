-- =====================================================================
-- Folha igual à planilha de pagamento: gratificação, diárias, descontos e o motivo.
-- O valor final de cada linha ("total", o líquido a pagar) é calculado pelo próprio banco,
-- e todo o sistema (painel, banco e caixa, contas a pagar, Excel) lê esse mesmo número.
-- "outros" passa a ser chamado de Gratificação na tela.
-- =====================================================================
alter table public.folha
  add column diarias              numeric(12, 2) not null default 0 check (diarias >= 0 and diarias < 1000000),
  add column desconto_alimentacao numeric(12, 2) not null default 0 check (desconto_alimentacao >= 0 and desconto_alimentacao < 1000000),
  add column desconto_outros      numeric(12, 2) not null default 0 check (desconto_outros >= 0 and desconto_outros < 1000000),
  add column observacao           text check (char_length(observacao) <= 300);
comment on column public.folha.outros is 'Gratificação / bonificação.';
comment on column public.folha.observacao is 'Motivo da gratificação ou do desconto.';

alter table public.folha
  add column total numeric(12, 2) generated always as
    (salario + hora_extra + outros + diarias - desconto_alimentacao - desconto_outros) stored;
comment on column public.folha.total is 'Valor a pagar (líquido): salário + hora extra + gratificação + diárias − descontos.';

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
    select competencia, sum(total) as total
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

-- Desfazer: não tenta gravar colunas calculadas (como folha.total).
create or replace function public.desfazer(p_auditoria bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  a        public.auditoria;
  v_ultima bigint;
  v_cols   text;
begin
  select * into a from public.auditoria where id = p_auditoria;
  if not found then raise exception 'Alteração não encontrada.' using errcode = 'P0002'; end if;
  if a.tabela not in ('faturamento_diario', 'outras_receitas', 'despesas', 'funcionarios', 'folha', 'saldos', 'produtos', 'estoque_movimentos', 'contas') then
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
      and is_generated = 'NEVER'
      and column_name not in ('id', 'criado_por', 'criado_em', 'atualizado_por', 'atualizado_em', 'excluido_em');
    execute format(
      -- Campos que não existiam na época da alteração ficam com o valor atual (jsonb_populate_record usa a linha atual como base).
      'update public.%I t set (%s) = (select %s from jsonb_populate_record(t, $1)) where id = $2',
      a.tabela, v_cols, v_cols
    ) using a.antes, a.registro_id::bigint;
    return 'Desfeito: o lançamento voltou a ser como era antes.';
  end if;
  raise exception 'Isto não pode ser desfeito.' using errcode = '42501';
end $$;
