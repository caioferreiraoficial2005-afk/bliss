-- Teste das travas de segurança (RLS). Rode no SQL Editor do Supabase.
-- Cria usuários falsos, tenta fazer o que cada papel NÃO pode, e no final
-- dá um "erro" de propósito com o resultado — isso desfaz tudo (nada fica gravado).
-- Cada linha mostra [esperado]: obtido. Se algum não bater, tem furo.
do $$
declare
  r text := E'\n';
  admin_id uuid := gen_random_uuid();
  ger_id uuid := gen_random_uuid();
  op_id uuid := gen_random_uuid();
  cont_id uuid := gen_random_uuid();
  n int; ok boolean; quem uuid;
begin
  update privado.config set exige_2fa = true where id; -- estes testes conferem o modo COM 2FA
  insert into auth.users (id, email, aud, role, instance_id, raw_user_meta_data) values
    (admin_id, 'teste-admin@x.com', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000', '{"nome":"Admin Teste"}'),
    (ger_id,   'teste-ger@x.com',   'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000', '{}'),
    (op_id,    'teste-op@x.com',    'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000', '{}'),
    (cont_id,  'teste-cont@x.com',  'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000', '{}');
  select count(*) into n from public.perfis where id in (admin_id, ger_id, op_id, cont_id) and not ativo;
  r := r || '01 conta nova nasce inativa [4]: ' || n || E'\n';

  perform set_config('request.jwt.claims', json_build_object('sub', op_id, 'role','authenticated','aal','aal1')::text, true);
  set local role authenticated;
  begin insert into public.faturamento_diario (data, day_use) values (current_date, 10); ok := true; exception when others then ok := false; end;
  r := r || '02 inativo lança [f]: ' || ok || E'\n';
  reset role;

  update public.perfis set ativo = true, papel = 'admin' where id = admin_id;
  update public.perfis set ativo = true, papel = 'gerente' where id = ger_id;
  update public.perfis set ativo = true, papel = 'operador' where id = op_id;
  update public.perfis set ativo = true, papel = 'contador' where id = cont_id;
  insert into public.despesas (competencia, tipo, categoria, valor) values ('2026-12-01', 'variavel', 'BAR', 100);
  insert into public.funcionarios (nome, salario_base) values ('Fulano Teste', 1621);

  perform set_config('request.jwt.claims', json_build_object('sub', op_id, 'role','authenticated','aal','aal1')::text, true);
  set local role authenticated;
  begin insert into public.faturamento_diario (data, day_use, criado_por) values (current_date, 500, admin_id); ok := true; exception when others then ok := false; end;
  r := r || '03 operador lança hoje [t]: ' || ok || E'\n';
  begin insert into public.faturamento_diario (data, day_use) values (current_date - 30, 500); ok := true; exception when others then ok := false; end;
  r := r || '04 operador lança 30 dias atrás [f]: ' || ok || E'\n';
  select count(*) into n from public.despesas;
  r := r || '05 operador vê despesas [0]: ' || n || E'\n';
  select count(*) into n from public.funcionarios;
  r := r || '06 operador vê salários [0]: ' || n || E'\n';
  update public.perfis set papel = 'admin' where id = op_id; get diagnostics n = row_count;
  r := r || '07 operador se promove a admin [0]: ' || n || E'\n';
  begin delete from public.faturamento_diario; ok := true; exception when others then ok := false; end;
  r := r || '08 operador apaga de verdade [f]: ' || ok || E'\n';
  begin update public.faturamento_diario set excluido_em = now(); ok := true; exception when others then ok := false; end;
  r := r || '09 operador remove lançamento [f]: ' || ok || E'\n';
  begin select count(*) into n from public.auditoria; exception when others then n := -1; end;
  r := r || '10 operador lê auditoria [0]: ' || n || E'\n';
  reset role;

  select criado_por into quem from public.faturamento_diario where data = current_date and excluido_em is null;
  r := r || '11 criado_por falsificado foi ignorado [t]: ' || (quem = op_id) || E'\n';
  select count(*) into n from public.auditoria where usuario = op_id and tabela = 'faturamento_diario' and acao = 'criou';
  r := r || '12 lançamento do operador foi pra auditoria [1]: ' || n || E'\n';

  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role','authenticated','aal','aal1')::text, true);
  set local role authenticated;
  select count(*) into n from public.despesas;
  r := r || '13 admin SEM 2FA vê despesas [0]: ' || n || E'\n';
  select count(*) into n from public.perfis;
  r := r || '14 admin SEM 2FA vê só o próprio perfil [1]: ' || n || E'\n';
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role','authenticated','aal','aal2')::text, true);
  set local role authenticated;
  select count(*) into n from public.despesas;
  r := r || '15 admin COM 2FA vê despesas [1]: ' || n || E'\n';
  select count(*) into n from public.funcionarios;
  r := r || '16 admin COM 2FA vê funcionários [1]: ' || n || E'\n';
  update public.faturamento_diario set excluido_em = now() where data = current_date; get diagnostics n = row_count;
  r := r || '17 admin remove lançamento [1]: ' || n || E'\n';
  update public.faturamento_diario set excluido_em = null where data = current_date; get diagnostics n = row_count;
  r := r || '18 admin restaura lançamento [1]: ' || n || E'\n';
  select count(*) into n from public.auditoria where acao in ('removeu','restaurou');
  r := r || '19 remover/restaurar na auditoria [2]: ' || n || E'\n';
  begin update public.auditoria set acao = 'editou'; ok := true; exception when others then ok := false; end;
  r := r || '20 admin adultera auditoria [f]: ' || ok || E'\n';
  select lucro into n from public.v_resumo_mensal where competencia = date_trunc('month', current_date)::date;
  r := r || '21 resumo do mês calcula lucro (500-100) [400]: ' || n || E'\n';
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', ger_id, 'role','authenticated','aal','aal2')::text, true);
  set local role authenticated;
  select count(*) into n from public.funcionarios;
  r := r || '22 gerente vê salários [0]: ' || n || E'\n';
  begin insert into public.despesas (competencia, tipo, categoria, valor) values ('2026-12-01','fixa','ENERGIA', 50); ok := true; exception when others then ok := false; end;
  r := r || '23 gerente lança despesa [t]: ' || ok || E'\n';
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', cont_id, 'role','authenticated','aal','aal2')::text, true);
  set local role authenticated;
  select count(*) into n from public.funcionarios;
  r := r || '24 contador lê salários [1]: ' || n || E'\n';
  begin insert into public.despesas (competencia, tipo, categoria, valor) values ('2026-12-01','fixa','X', 50); ok := true; exception when others then ok := false; end;
  r := r || '25 contador lança despesa [f]: ' || ok || E'\n';
  reset role;

  set local role anon;
  begin select count(*) into n from public.faturamento_diario; ok := true; exception when others then ok := false; end;
  r := r || '26 sem login lê faturamento [f]: ' || ok || E'\n';
  begin select count(*) into n from public.v_resumo_mensal; ok := true; exception when others then ok := false; end;
  r := r || '27 sem login lê resumo [f]: ' || ok || E'\n';
  reset role;

  update public.perfis set ativo = false where id = admin_id;
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role','authenticated','aal','aal2')::text, true);
  set local role authenticated;
  select count(*) into n from public.despesas;
  r := r || '28 admin desativado vê despesas [0]: ' || n || E'\n';
  reset role;

  raise exception 'RESULTADO (tudo desfeito):%', r;
end $$;
