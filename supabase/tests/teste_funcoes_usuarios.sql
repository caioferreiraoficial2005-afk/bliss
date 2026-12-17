-- Teste das funções de usuário/senha. Precisa de um admin e de um caixa existentes:
-- troque os e-mails abaixo. No fim dá "erro" de propósito para desfazer tudo.
do $$
declare
  r text := E'\n';
  adm uuid := (select id from public.perfis where papel = 'admin' and ativo limit 1);
  op uuid := (select id from public.perfis where papel = 'operador' and ativo limit 1);
  ok boolean;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', op, 'role','authenticated','aal','aal1')::text, true);
  set local role authenticated;
  begin perform public.admin_criar_usuario('x@y.com','X','admin','Senha123456'); ok := true; exception when others then ok := false; end;
  r := r || '01 caixa cria usuário admin [f]: ' || ok || E'\n';
  begin perform public.admin_redefinir_senha(adm,'Senha123456'); ok := true; exception when others then ok := false; end;
  r := r || '02 caixa redefine senha do admin [f]: ' || ok || E'\n';
  begin perform public.admin_resetar_2fa(adm); ok := true; exception when others then ok := false; end;
  r := r || '03 caixa reseta 2FA do admin [f]: ' || ok || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated','aal','aal1')::text, true);
  set local role authenticated;
  begin perform public.admin_criar_usuario('x@y.com','X','admin','Senha123456'); ok := true; exception when others then ok := false; end;
  r := r || '04 admin SEM 2FA cria usuário [f]: ' || ok || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated','aal','aal2')::text, true);
  set local role authenticated;
  begin perform public.admin_criar_usuario('x@y.com','X','admin','fraca'); ok := true; exception when others then ok := false; end;
  r := r || '05 admin cria com senha fraca [f]: ' || ok || E'\n';
  begin perform public.admin_criar_usuario('x-teste@y.com','X','operador','Senha123456'); ok := true; exception when others then ok := false; end;
  r := r || '06 admin COM 2FA cria usuário [t]: ' || ok || E'\n';
  begin perform public.admin_redefinir_senha(adm,'Senha123456'); ok := true; exception when others then ok := false; end;
  r := r || '07 admin redefine a própria senha por aqui [f]: ' || ok || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', op, 'role','authenticated','aal','aal1')::text, true);
  set local role authenticated;
  for i in 1..5 loop perform public.conferir_minha_senha('chute' || i); end loop;
  begin perform public.conferir_minha_senha('chute6'); ok := true; exception when others then ok := false; end;
  r := r || '08 6º chute de senha em 10 min [f]: ' || ok || E'\n';
  reset role;
  set local role anon;
  begin perform public.conferir_minha_senha('x'); ok := true; exception when others then ok := false; end;
  r := r || '09 sem login chama função [f]: ' || ok || E'\n';
  reset role;
  raise exception 'RESULTADO (tudo desfeito):%', r;
end $$;
