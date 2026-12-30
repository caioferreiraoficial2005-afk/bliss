import { fimDoMes } from "@/lib/formato";

export type PessoaEquipe = { ativo: boolean; data_admissao: string | null; data_saida: string | null };

/**
 * A pessoa trabalhou (ou trabalha) no mês "AAAA-MM"?
 * - entrou depois do fim do mês → não
 * - saiu antes do começo do mês → não
 * - sem datas → vale o "ativo"
 */
export function trabalhaNoMes(p: PessoaEquipe, mes: string): boolean {
  const inicio = `${mes}-01`;
  const fim = fimDoMes(mes);
  if (p.data_admissao && p.data_admissao > fim) return false;
  if (p.data_saida) return p.data_saida >= inicio;
  return p.ativo;
}

/** Mês anterior de "AAAA-MM". */
export function mesAnterior(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}
