-- =====================================================================
-- Contas onde fica o dinheiro do Bliss (bancos e caixa em espécie).
-- Antes o nome da conta era texto livre em cada saldo, e um campo renomeado
-- fazia a conta "sumir" do formulário (foi o que aconteceu com o caixa).
-- Agora cada saldo aponta para uma conta cadastrada.
-- =====================================================================
create type public.tipo_conta as enum ('banco', 'especie');

create table public.contas (
  id             bigint generated always as identity primary key,
  nome           text not null check (char_length(nome) between 1 and 60),
  tipo           public.tipo_conta not null default 'banco',
  ordem          smallint not null default 100,
  ativa          boolean not null default true,
  criado_por     uuid, criado_em timestamptz,
  atualizado_por uuid, atualizado_em timestamptz,
  excluido_em    timestamptz
);
comment on table public.contas is 'Onde o dinheiro fica: bancos (Bradesco, Mercado Pago, Stone) e caixa em espécie.';
create unique index contas_nome on public.contas (lower(nome)) where excluido_em is null;

insert into public.contas (nome, tipo, ordem, criado_em) values
  ('Bradesco', 'banco', 1, now()),
  ('Mercado Pago', 'banco', 2, now()),
  ('Stone', 'banco', 3, now()),
  ('Caixa (espécie)', 'especie', 4, now());

-- Saldo passa a apontar para a conta (o nome continua gravado, para o histórico).
alter table public.saldos add column conta_id bigint references public.contas (id);
alter table public.saldos disable trigger user;
update public.saldos s set conta_id = c.id
from public.contas c
where lower(c.nome) = lower(s.conta) and c.excluido_em is null;
alter table public.saldos enable trigger user;
create unique index saldos_dia_conta_id on public.saldos (data, conta_id) where excluido_em is null and conta_id is not null;

create trigger carimbo before insert or update on public.contas for each row execute function privado.carimbo();
create trigger auditar after insert or update or delete on public.contas for each row execute function privado.auditar();
alter table public.contas enable row level security;
revoke all on public.contas from anon;
revoke delete, truncate on public.contas from authenticated;
create policy "ler contas" on public.contas for select to authenticated using (privado.pode('admin', 'contador'));
create policy "admin cria contas" on public.contas for insert to authenticated with check (privado.pode('admin'));
create policy "admin edita contas" on public.contas for update to authenticated using (privado.pode('admin')) with check (privado.pode('admin'));

-- Desfazer passa a valer também para as contas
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
      and column_name not in ('id', 'criado_por', 'criado_em', 'atualizado_por', 'atualizado_em', 'excluido_em');
    execute format(
      'update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where id = $2',
      a.tabela, v_cols, v_cols, a.tabela
    ) using a.antes, a.registro_id::bigint;
    return 'Desfeito: o lançamento voltou a ser como era antes.';
  end if;
  raise exception 'Isto não pode ser desfeito.' using errcode = '42501';
end $$;
