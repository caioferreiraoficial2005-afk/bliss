import "server-only";

// Sem letras/números que confundem (0/O, 1/l/I) — fácil de ditar por telefone.
const LETRAS = "abcdefghjkmnpqrstuvwxyz";
const NUMEROS = "23456789";

/** Senha provisória aleatória, ex.: "Bliss-k7mq-4tx9-pw2e". */
export function gerarSenhaProvisoria() {
  const todos = LETRAS + NUMEROS;
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const blocos = [0, 4, 8].map((i) => Array.from(bytes.slice(i, i + 4), (b) => todos[b % todos.length]).join(""));
  // garante pelo menos um número
  if (!/[0-9]/.test(blocos.join(""))) blocos[0] = blocos[0].slice(0, 3) + NUMEROS[bytes[0] % NUMEROS.length];
  return `Bliss-${blocos.join("-")}`;
}

/** Traduz os erros das funções do banco para mensagens da tela. */
export function erroSenha(msg?: string) {
  if (!msg) return "Não foi possível concluir. Tente de novo.";
  if (msg.includes("senha_fraca")) return "A senha precisa ter 10+ caracteres, com letra e número.";
  if (msg.includes("email_existente")) return "Já existe um usuário com esse e-mail.";
  if (msg.includes("email_invalido")) return "E-mail inválido.";
  if (msg.includes("nome_invalido")) return "Informe o nome.";
  if (msg.includes("use_minha_conta")) return "Para a sua própria conta, use a tela Minha conta.";
  if (msg.includes("sem_permissao")) return "Você não tem permissão para isso.";
  if (msg.includes("muitas_tentativas")) return "Muitas tentativas erradas. Espere 10 minutos.";
  if (/weak|pwned|leaked/i.test(msg)) return "Essa senha é fraca ou já vazou na internet. Escolha outra.";
  if (/same/i.test(msg)) return "A nova senha precisa ser diferente da atual.";
  if (/reauthentication|aal2/i.test(msg)) return "Por segurança, saia e entre de novo antes de trocar a senha.";
  console.error("[senha]", msg);
  return "Não foi possível concluir. Tente de novo.";
}
