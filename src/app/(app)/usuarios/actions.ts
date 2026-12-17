"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { erroAmigavel, primeiroErro, type Resultado } from "@/lib/validacao";

const esquema = z.object({
  id: z.uuid(),
  nome: z.string().trim().min(1, "Informe o nome").max(120),
  papel: z.enum(["admin", "gerente", "operador", "contador"]),
  ativo: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});

export async function salvarUsuario(_: Resultado, form: FormData): Promise<Resultado> {
  const s = await exigir("admin");
  const d = esquema.safeParse(Object.fromEntries(form));
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };

  // O admin não pode se trancar para fora do sistema.
  if (d.data.id === s.id && (!d.data.ativo || d.data.papel !== "admin")) {
    return { ok: false, mensagem: "Você não pode desativar nem rebaixar a sua própria conta." };
  }

  const supabase = await criarCliente();
  const { id, ...valores } = d.data;
  const { data, error } = await supabase.from("perfis").update(valores).eq("id", id).select("id");
  if (error) return { ok: false, mensagem: erroAmigavel(error) };
  if (!data?.length) return { ok: false, mensagem: "Sem permissão." };
  revalidatePath("/usuarios");
  return { ok: true, mensagem: "Salvo." };
}
