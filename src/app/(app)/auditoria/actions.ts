"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";

const esquema = z.object({
  tabela: z.enum(["faturamento_diario", "outras_receitas", "despesas", "funcionarios", "folha"]),
  id: z.coerce.number().int().positive(),
});

/** Desfaz uma remoção (só admin). Fica registrado como "restaurou". */
export async function restaurar(form: FormData) {
  await exigir("admin");
  const d = esquema.parse(Object.fromEntries(form));
  const supabase = await criarCliente();
  await supabase.from(d.tabela).update({ excluido_em: null }).eq("id", d.id);
  revalidatePath("/auditoria");
  revalidatePath("/", "layout");
}
