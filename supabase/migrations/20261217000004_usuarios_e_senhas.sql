-- =====================================================================
-- Usuários e senhas geridos de dentro do sistema (sem chave de administrador no app)
--  * admin cria usuário com senha provisória → a pessoa é obrigada a trocar no 1º acesso
--  * admin redefine senha (nova provisória) e reseta o 2FA de quem perdeu o celular
--  * cada um troca a própria senha conferindo a senha atual
-- Todas as funções conferem o papel e o 2FA (privado.pode) dentro do banco.
-- =====================================================================

alter table public.perfis add column trocar_senha boolean not null default false;

-- Encerra todas as sessões de um usuário (ele precisa entrar de novo).
create function privado.derrubar_sessoes(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from auth.refresh_tokens where user_id = p_id::text;
  delete from auth.sessions where user_id = p_id;
$$;

create function privado.validar_senha(p_senha text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_senha is null or char_length(p_senha) < 10 or char_length(p_senha) > 72
     or p_senha !~ '[A-Za-z]' or p_senha !~ '[0-9]' then
    raise exception 'senha_fraca' using errcode = '22023';
  end if;
end $$;

-- ---------------------------------------------------------------------
create function public.admin_criar_usuario(p_email text, p_nome text, p_papel public.papel, p_senha text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := lower(trim(p_email));
begin
  if not privado.pode('admin') then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 200 then
    raise exception 'email_invalido' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_nome, ''))) not between 1 and 120 then
    raise exception 'nome_invalido' using errcode = '22023';
  end if;
  perform privado.validar_senha(p_senha);
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'email_existente' using errcode = '23505';
  end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
          extensions.crypt(p_senha, extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', jsonb_build_object('nome', trim(p_nome)), now(), now(),
          '', '', '', '');
  insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
          'email', v_id::text, null, now(), now());

  -- o gatilho já criou o perfil (inativo); aqui ele é liberado com o papel escolhido
  update public.perfis set nome = trim(p_nome), papel = p_papel, ativo = true, trocar_senha = true where id = v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
create function public.admin_redefinir_senha(p_id uuid, p_senha text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.pode('admin') then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_id = auth.uid() then raise exception 'use_minha_conta' using errcode = '22023'; end if;
  perform privado.validar_senha(p_senha);
  update auth.users set encrypted_password = extensions.crypt(p_senha, extensions.gen_salt('bf')), updated_at = now()
  where id = p_id;
  if not found then raise exception 'usuario_inexistente' using errcode = '22023'; end if;
  update public.perfis set trocar_senha = true where id = p_id;
  perform privado.derrubar_sessoes(p_id);
end $$;

-- ---------------------------------------------------------------------
create function public.admin_resetar_2fa(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.pode('admin') then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_id = auth.uid() then raise exception 'use_minha_conta' using errcode = '22023'; end if;
  delete from auth.mfa_factors where user_id = p_id;
  perform privado.derrubar_sessoes(p_id);
  -- registra no histórico (mfa_factors não tem gatilho de auditoria)
  insert into public.auditoria (usuario, tabela, registro_id, acao, antes, depois)
  values (auth.uid(), 'perfis', p_id::text, 'editou', jsonb_build_object('2fa', 'cadastrado'), jsonb_build_object('2fa', 'resetado'));
end $$;

-- ---------------------------------------------------------------------
-- Confere a senha atual do PRÓPRIO usuário (para a tela "Minha conta").
create function public.conferir_minha_senha(p_senha text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and u.encrypted_password = extensions.crypt(coalesce(p_senha, ''), u.encrypted_password)
  )
$$;

-- Marca que o usuário já trocou a senha provisória.
create function public.confirmar_troca_senha() returns void
language sql security definer set search_path = '' as $$
  update public.perfis set trocar_senha = false where id = auth.uid();
$$;

-- Só usuários logados chamam; anônimo não.
revoke all on function public.admin_criar_usuario(text, text, public.papel, text) from public, anon;
revoke all on function public.admin_redefinir_senha(uuid, text) from public, anon;
revoke all on function public.admin_resetar_2fa(uuid) from public, anon;
revoke all on function public.conferir_minha_senha(text) from public, anon;
revoke all on function public.confirmar_troca_senha() from public, anon;
revoke all on function privado.derrubar_sessoes(uuid) from public, anon, authenticated;
revoke all on function privado.validar_senha(text) from public, anon;
grant execute on function public.admin_criar_usuario(text, text, public.papel, text) to authenticated;
grant execute on function public.admin_redefinir_senha(uuid, text) to authenticated;
grant execute on function public.admin_resetar_2fa(uuid) to authenticated;
grant execute on function public.conferir_minha_senha(text) to authenticated;
grant execute on function public.confirmar_troca_senha() to authenticated;
grant execute on function privado.validar_senha(text) to authenticated;
