import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type TabelaDados = "faturamento_diario" | "outras_receitas" | "despesas" | "funcionarios" | "folha" | "saldos" | "produtos" | "estoque_movimentos" | "contas";

/** Ids no histórico da última alteração que ESTA pessoa fez em cada lançamento (para o botão "Desfazer"). */
export async function paraDesfazer(supabase: SupabaseClient, tabela: TabelaDados, ids: number[]): Promise<number[]> {
  const r = await Promise.all(ids.map((id) => supabase.rpc("minha_ultima_alteracao", { p_tabela: tabela, p_registro: id })));
  return r.map((x) => x.data as number | null).filter((x): x is number => typeof x === "number");
}
