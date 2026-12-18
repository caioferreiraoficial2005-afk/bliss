"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";

/**
 * Desfaz alterações pelo histórico, uma por uma e só as indicadas.
 * O banco recusa se o lançamento foi mexido de novo depois — assim nunca apaga uma correção mais nova.
 */
export async function desfazerAlteracoes(ids: number[]): Promise<{ ok: boolean; mensagem: string }> {
  await exigir();
  const lista = z.array(z.number().int().positive()).min(1).max(200).parse(ids);
  const supabase = await criarCliente();
  let mensagem = "";
  // Do mais novo para o mais antigo, para voltar na ordem certa.
  for (const id of [...lista].sort((a, b) => b - a)) {
    const { data, error } = await supabase.rpc("desfazer", { p_auditoria: id });
    if (error) {
      revalidatePath("/", "layout");
      const texto = /alterado de novo|permissão|não encontrada|não pode/i.test(error.message) ? error.message : "Não foi possível desfazer.";
      return { ok: false, mensagem: texto };
    }
    mensagem = String(data ?? "Desfeito.");
  }
  revalidatePath("/", "layout");
  return { ok: true, mensagem: lista.length > 1 ? `Desfeito (${lista.length} lançamentos).` : mensagem };
}
