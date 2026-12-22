import { z } from "zod";

/**
 * Lê número no jeito brasileiro: "1.234,56", "1234,56", "1.500" (mil e quinhentos), "12.000", "4.5", "-300".
 * Ponto só vira decimal quando não está separando milhar (ex.: "4.5"). Vazio → null; inválido → NaN.
 */
export function numeroBR(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  let s = String(v).trim().replace(/[R$\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Aceita "1.234,56", "1234,56", "1.500" ou "1234.56". */
export const dinheiro = (rotulo: string, { minimo = 0, obrigatorio = true } = {}) =>
  z.preprocess(
    (v) => {
      const n = numeroBR(v);
      return n === null ? (obrigatorio ? undefined : 0) : n;
    },
    z
      .number({ error: `${rotulo}: informe um valor` })
      .refine(Number.isFinite, `${rotulo}: valor inválido`)
      .min(minimo, `${rotulo}: não pode ser menor que ${minimo}`)
      .max(10_000_000, `${rotulo}: valor alto demais — confira`)
      .transform((n) => Math.round(n * 100) / 100),
  );

export const dataISO = (rotulo: string) =>
  z.string({ error: `${rotulo}: informe a data` }).regex(/^\d{4}-\d{2}-\d{2}$/, `${rotulo}: data inválida`);

export const textoOpcional = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.string().max(max).nullable());

export const id = z.coerce.number().int().positive();

/** Primeiro erro de validação em texto simples para mostrar na tela. */
export function primeiroErro(e: z.ZodError) {
  return e.issues[0]?.message ?? "Dados inválidos";
}

/** Resultado de um formulário. `desfazer` = alteração(ões) que o botão "Desfazer" pode voltar. */
export type Resultado = { ok: boolean; mensagem: string; desfazer?: number[] } | null;

/** Converte erro do banco em mensagem amigável, sem vazar detalhe técnico. */
export function erroAmigavel(err: { code?: string; message?: string } | null): string {
  if (!err) return "Erro desconhecido";
  if (err.code === "23505") return "Já existe um lançamento igual (ex.: o mesmo dia ou a mesma chave de nota).";
  if (err.code === "23514") return "Algum valor está fora do permitido (ex.: taxa maior que a venda).";
  if (err.code === "42501" || /row-level security/i.test(err.message ?? "")) return "Você não tem permissão para isso.";
  console.error("[banco]", err);
  return "Não foi possível salvar. Tente de novo.";
}

/** Regras de senha (iguais às do banco): 10+ caracteres, com letra e número. */
export const senhaNova = z
  .object({
    nova: z
      .string()
      .min(10, "A senha precisa ter pelo menos 10 caracteres.")
      .max(72, "Senha longa demais.")
      .regex(/[A-Za-z]/, "A senha precisa ter pelo menos uma letra.")
      .regex(/[0-9]/, "A senha precisa ter pelo menos um número."),
    confirmacao: z.string(),
  })
  .refine((d) => d.nova === d.confirmacao, { message: "As duas senhas não são iguais." });
