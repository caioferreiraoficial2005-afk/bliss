# Bliss · Gestão

Sistema interno de gestão do Bliss: faturamento diário, despesas (com nota fiscal), funcionários e folha, e um painel com os números que importam.

**Stack:** Next.js 16 (App Router) · Supabase (Postgres + Auth + Storage) · Tailwind · hospedagem na Vercel.

## Segurança — o que está implementado

| Camada | O que faz |
|---|---|
| **RLS no banco** | Toda tabela tem Row Level Security. A permissão é checada no Postgres, não só na tela. Sem policy = ninguém acessa. |
| **Perfis** | `admin`, `gerente`, `operador` (caixa), `contador`. Conta nova nasce **bloqueada** até o admin liberar. |
| **2FA obrigatório** | Admin, gerente e contador só acessam dados com código do app autenticador (o banco exige `aal2`). |
| **Nada se apaga** | "Remover" preenche `excluido_em`. `DELETE` é bloqueado para todos. O admin pode restaurar. |
| **Auditoria** | Trigger grava quem criou/editou/removeu, quando, valor antes e depois. Ninguém edita a auditoria. |
| **Carimbo** | `criado_por`/`atualizado_por` são preenchidos pelo banco — não dá pra falsificar. |
| **Sem chave de admin no app** | O app usa só a chave pública + sessão do usuário. Mesmo se o código vazar, o RLS segura. |
| **Validação** | Zod no servidor + `CHECK` no banco (valores, datas, tamanhos, chave de NF-e com 44 dígitos). |
| **Cabeçalhos** | CSP com nonce, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `noindex`. |
| **Sessão** | Expira após 2h sem uso. Botão "sair de todos os aparelhos". |
| **Login** | Mesma mensagem para e-mail inexistente e senha errada. Limite de tentativas do Supabase Auth. |
| **Arquivos de nota** | Bucket privado, tipo e conteúdo do arquivo conferidos, nome aleatório, link temporário de 60s. |
| **LGPD** | Nomes e salários só para admin e contador. A planilha original e dados pessoais ficam fora do Git. |

Teste das travas: rode `supabase/tests/teste_seguranca.sql` no SQL Editor do Supabase. Cada linha mostra `[esperado]: obtido`.

## Rodar localmente

```bash
cp .env.example .env.local   # preencha com a URL e a publishable key do Supabase
npm install
npm run dev
```

## Banco

As migrations estão em `supabase/migrations/` (aplicadas em ordem).

Importar a planilha antiga (gera um `.sql` com os dados — **não versionar**):

```bash
python3 scripts/importar_planilha.py caminho/ACOMPANHAMENTO_GERAL_BLISS.xlsx dados/import.sql
```

O script confere cada total com a planilha e lista tudo o que não bateu.

## Adicionar um usuário

1. Supabase → Authentication → Users → **Add user** (e-mail + senha forte, "Auto confirm").
2. No sistema, como admin: **Usuários** → escolher o papel → marcar **Ativo** → Salvar.
3. No primeiro acesso, a pessoa cadastra o 2FA no celular (se o papel exigir).

## Configurações recomendadas no painel do Supabase

- Authentication → Sign In / Providers → **desligar "Allow new users to sign up"** (só o admin cria contas).
- Authentication → Passwords → senha mínima de 10 caracteres, exigir letras e números, ligar proteção contra senhas vazadas (se o plano permitir).
- Authentication → Rate Limits → conferir os limites de tentativas de login.
- Database → Backups → conferir os backups diários.
