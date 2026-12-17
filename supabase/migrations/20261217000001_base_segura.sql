-- =====================================================================
-- BLISS · Gestão — base segura
-- Regras:
--   * Toda tabela tem RLS ligado. Sem policy = ninguém acessa.
--   * Ninguém apaga de verdade: "remover" = preencher excluido_em.
--   * Tudo que muda vai para o log de auditoria (quem, quando, antes, depois).
--   * Admin, gerente e contador só acessam com 2FA (aal2). Operador (caixa) não precisa.
--   * Funções auxiliares ficam no schema "privado", que a API não expõe.
-- =====================================================================

create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

-- ---------------------------------------------------------------------
-- Perfis de acesso
-- ---------------------------------------------------------------------
create type public.papel as enum ('admin', 'gerente', 'operador', 'contador');

create table public.perfis (
  id          uuid primary key references auth.users (id) on delete cascade,
  nome        text not null check (char_length(nome) between 1 and 120),
  papel       public.papel not null default 'operador',
  ativo       boolean not null default false,
  criado_em   timestamptz not null default now()
);
comment on table public.perfis is 'Quem pode entrar e com qual papel. Conta nova nasce INATIVA até o admin liberar.';

-- Conta criada no Auth vira perfil inativo automaticamente.
create function privado.novo_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, nome)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'nome', ''), split_part(new.email, '@', 1)));
  return new;
end $$;

create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function privado.novo_usuario();

-- O usuário logado tem um destes papéis (e 2FA quando exigido)?
create function privado.pode(variadic papeis public.papel[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.perfis p
    where p.id = (select auth.uid())
      and p.ativo
      and p.papel = any (papeis)
      and (p.papel = 'operador' or coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2')
  )
$$;
revoke all on function privado.pode(public.papel[]) from public, anon;
grant execute on function privado.pode(public.papel[]) to authenticated;

-- ---------------------------------------------------------------------
-- Carimbo automático (ninguém consegue falsificar quem criou/editou)
-- ---------------------------------------------------------------------
create function privado.carimbo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por    := auth.uid();
    new.criado_em     := now();
    new.atualizado_por := null;
    new.atualizado_em  := null;
    new.excluido_em    := null;
  else
    new.criado_por    := old.criado_por;
    new.criado_em     := old.criado_em;
    new.atualizado_por := auth.uid();
    new.atualizado_em  := now();
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Log de auditoria (só o sistema escreve; ninguém edita nem apaga)
-- ---------------------------------------------------------------------
create table public.auditoria (
  id           bigint generated always as identity primary key,
  em           timestamptz not null default now(),
  usuario      uuid,
  tabela       text not null,
  registro_id  text not null,
  acao         text not null check (acao in ('criou', 'editou', 'removeu', 'restaurou', 'apagou')),
  antes        jsonb,
  depois       jsonb
);
create index auditoria_em_idx on public.auditoria (em desc);
create index auditoria_registro_idx on public.auditoria (tabela, registro_id);

create function privado.auditar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_acao text;
  v_id   text;
begin
  if tg_op = 'INSERT' then
    v_acao := 'criou'; v_id := new.id::text;
  elsif tg_op = 'DELETE' then
    v_acao := 'apagou'; v_id := old.id::text;
  else
    v_id := new.id::text;
    if (to_jsonb(old) ->> 'excluido_em') is null and (to_jsonb(new) ->> 'excluido_em') is not null then
      v_acao := 'removeu';
    elsif (to_jsonb(old) ->> 'excluido_em') is not null and (to_jsonb(new) ->> 'excluido_em') is null then
      v_acao := 'restaurou';
    else
      v_acao := 'editou';
    end if;
  end if;

  insert into public.auditoria (usuario, tabela, registro_id, acao, antes, depois)
  values (
    auth.uid(), tg_table_name, v_id, v_acao,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------------
-- Faturamento diário (bilheteria + cozinha/bar/lanchonete)
-- ---------------------------------------------------------------------
create table public.faturamento_diario (
  id             bigint generated always as identity primary key,
  data           date not null check (data between date '2020-01-01' and date '2100-12-31'),
  day_use        numeric(12, 2) not null default 0 check (day_use >= 0),
  cozinha_bar    numeric(12, 2) not null default 0 check (cozinha_bar >= 0),
  taxa_servico   numeric(12, 2) not null default 0 check (taxa_servico >= 0 and taxa_servico <= cozinha_bar),
  observacao     text check (char_length(observacao) <= 500),
  criado_por     uuid, criado_em timestamptz,
  atualizado_por uuid, atualizado_em timestamptz,
  excluido_em    timestamptz
);
comment on column public.faturamento_diario.cozinha_bar is 'Venda de cozinha/bar/lanchonete COM taxa de serviço.';
comment on column public.faturamento_diario.taxa_servico is 'Parte da venda que é taxa de serviço (repassada à equipe). Sai do faturamento líquido.';
create unique index faturamento_um_por_dia on public.faturamento_diario (data) where excluido_em is null;

-- ---------------------------------------------------------------------
-- Outras receitas (passaporte, evento, aluguel do salão…)
-- ---------------------------------------------------------------------
create type public.tipo_receita as enum ('passaporte', 'evento', 'aluguel_salao', 'outro');

create table public.outras_receitas (
  id             bigint generated always as identity primary key,
  data           date not null check (data between date '2020-01-01' and date '2100-12-31'),
  tipo           public.tipo_receita not null,
  descricao      text check (char_length(descricao) <= 200),
  valor          numeric(12, 2) not null check (valor > 0),
  criado_por     uuid, criado_em timestamptz,
  atualizado_por uuid, atualizado_em timestamptz,
  excluido_em    timestamptz
);

-- ---------------------------------------------------------------------
-- Despesas (variáveis e fixas)
-- ---------------------------------------------------------------------
create type public.tipo_despesa as enum ('variavel', 'fixa');

create table public.despesas (
  id             bigint generated always as identity primary key,
  competencia    date not null check (extract(day from competencia) = 1),
  data           date check (data between date '2020-01-01' and date '2100-12-31'),
  tipo           public.tipo_despesa not null,
  categoria      text not null check (char_length(categoria) between 1 and 60),
  fornecedor     text check (char_length(fornecedor) <= 120),
  descricao      text check (char_length(descricao) <= 200),
  setor          text check (char_length(setor) <= 60),
  valor          numeric(12, 2) not null check (valor > 0),
  criado_por     uuid, criado_em timestamptz,
  atualizado_por uuid, atualizado_em timestamptz,
  excluido_em    timestamptz
);
comment on column public.despesas.competencia is 'Mês a que a despesa pertence (sempre dia 1). É o que conta no resultado do mês.';
create index despesas_competencia_idx on public.despesas (competencia) where excluido_em is null;

-- ---------------------------------------------------------------------
-- Funcionários e folha (dados pessoais — LGPD: só admin e contador)
-- ---------------------------------------------------------------------
create table public.funcionarios (
  id             bigint generated always as identity primary key,
  nome           text not null check (char_length(nome) between 1 and 120),
  setor          text check (char_length(setor) <= 60),
  funcao         text check (char_length(funcao) <= 60),
  salario_base   numeric(12, 2) check (salario_base >= 0),
  ativo          boolean not null default true,
  criado_por     uuid, criado_em timestamptz,
  atualizado_por uuid, atualizado_em timestamptz,
  excluido_em    timestamptz
);

create table public.folha (
  id             bigint generated always as identity primary key,
  competencia    date not null check (extract(day from competencia) = 1),
  funcionario_id bigint not null references public.funcionarios (id),
  descricao      text check (char_length(descricao) <= 120),
  salario        numeric(12, 2) not null default 0 check (salario >= 0),
  hora_extra     numeric(12, 2) not null default 0 check (hora_extra >= 0),
  outros         numeric(12, 2) not null default 0 check (outros >= 0),
  criado_por     uuid, criado_em timestamptz,
  atualizado_por uuid, atualizado_em timestamptz,
  excluido_em    timestamptz
);
create index folha_competencia_idx on public.folha (competencia) where excluido_em is null;
create index folha_funcionario_idx on public.folha (funcionario_id);

-- ---------------------------------------------------------------------
-- Triggers de carimbo e auditoria em todas as tabelas de dados
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['faturamento_diario', 'outras_receitas', 'despesas', 'funcionarios', 'folha'] loop
    execute format('create trigger carimbo before insert or update on public.%I for each row execute function privado.carimbo()', t);
    execute format('create trigger auditar after insert or update or delete on public.%I for each row execute function privado.auditar()', t);
  end loop;
end $$;
create trigger auditar after insert or update or delete on public.perfis
  for each row execute function privado.auditar();

-- ---------------------------------------------------------------------
-- Permissões de tabela: anônimo não toca em nada; ninguém dá DELETE.
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;
revoke insert, update on public.auditoria from authenticated;
alter default privileges in schema public revoke all on tables from anon;

alter table public.perfis              enable row level security;
alter table public.auditoria           enable row level security;
alter table public.faturamento_diario  enable row level security;
alter table public.outras_receitas     enable row level security;
alter table public.despesas            enable row level security;
alter table public.funcionarios        enable row level security;
alter table public.folha               enable row level security;

-- Perfis: cada um vê o próprio; admin vê e edita todos.
create policy "ver o proprio perfil" on public.perfis for select to authenticated
  using (id = (select auth.uid()) or privado.pode('admin'));
create policy "admin edita perfis" on public.perfis for update to authenticated
  using (privado.pode('admin')) with check (privado.pode('admin'));

-- Auditoria: só admin lê.
create policy "admin le auditoria" on public.auditoria for select to authenticated
  using (privado.pode('admin'));

-- Faturamento diário e outras receitas
--   admin/gerente: tudo (menos apagar de verdade)
--   contador: só lê
--   operador (caixa): lê os últimos 7 dias, lança, e corrige o que ELE lançou nas últimas 12h
create policy "ler faturamento" on public.faturamento_diario for select to authenticated
  using (privado.pode('admin', 'gerente', 'contador')
         or (privado.pode('operador') and excluido_em is null and data >= current_date - 7));
create policy "lancar faturamento" on public.faturamento_diario for insert to authenticated
  with check (privado.pode('admin', 'gerente')
              or (privado.pode('operador') and data between current_date - 1 and current_date));
create policy "editar faturamento" on public.faturamento_diario for update to authenticated
  using (privado.pode('admin', 'gerente')
         or (privado.pode('operador') and criado_por = (select auth.uid()) and criado_em > now() - interval '12 hours' and excluido_em is null))
  with check (privado.pode('admin', 'gerente')
              or (privado.pode('operador') and excluido_em is null and data between current_date - 1 and current_date));

create policy "ler receitas" on public.outras_receitas for select to authenticated
  using (privado.pode('admin', 'gerente', 'contador')
         or (privado.pode('operador') and excluido_em is null and data >= current_date - 7));
create policy "lancar receitas" on public.outras_receitas for insert to authenticated
  with check (privado.pode('admin', 'gerente')
              or (privado.pode('operador') and data between current_date - 1 and current_date));
create policy "editar receitas" on public.outras_receitas for update to authenticated
  using (privado.pode('admin', 'gerente')
         or (privado.pode('operador') and criado_por = (select auth.uid()) and criado_em > now() - interval '12 hours' and excluido_em is null))
  with check (privado.pode('admin', 'gerente')
              or (privado.pode('operador') and excluido_em is null and data between current_date - 1 and current_date));

-- Despesas: admin/gerente lançam e editam; contador lê.
create policy "ler despesas" on public.despesas for select to authenticated
  using (privado.pode('admin', 'gerente', 'contador'));
create policy "lancar despesas" on public.despesas for insert to authenticated
  with check (privado.pode('admin', 'gerente'));
create policy "editar despesas" on public.despesas for update to authenticated
  using (privado.pode('admin', 'gerente')) with check (privado.pode('admin', 'gerente'));

-- Funcionários e folha: só admin mexe; contador lê.
create policy "ler funcionarios" on public.funcionarios for select to authenticated
  using (privado.pode('admin', 'contador'));
create policy "admin lanca funcionarios" on public.funcionarios for insert to authenticated
  with check (privado.pode('admin'));
create policy "admin edita funcionarios" on public.funcionarios for update to authenticated
  using (privado.pode('admin')) with check (privado.pode('admin'));

create policy "ler folha" on public.folha for select to authenticated
  using (privado.pode('admin', 'contador'));
create policy "admin lanca folha" on public.folha for insert to authenticated
  with check (privado.pode('admin'));
create policy "admin edita folha" on public.folha for update to authenticated
  using (privado.pode('admin')) with check (privado.pode('admin'));

-- ---------------------------------------------------------------------
-- Resumo do mês (respeita o RLS de quem consulta)
-- Faturamento líquido = day use + cozinha/bar − taxa de serviço + outras receitas
-- ---------------------------------------------------------------------
create view public.v_resumo_mensal with (security_invoker = true) as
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
           sum(valor) filter (where tipo = 'fixa') as fixas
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
    - coalesce(fol.total, 0) - coalesce(des.variaveis, 0) - coalesce(des.fixas, 0) as lucro
from meses m
left join fat using (competencia)
left join rec using (competencia)
left join fol using (competencia)
left join des using (competencia);

revoke all on public.v_resumo_mensal from anon;
grant select on public.v_resumo_mensal to authenticated;
