"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { dataISO, dinheiro, erroAmigavel, id, primeiroErro, textoOpcional, type Resultado } from "@/lib/validacao";

const TIPOS_ARQUIVO: Record<string, string> = {
  "application/pdf": "pdf",
  "application/xml": "xml",
  "text/xml": "xml",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const TAMANHO_MAX = 10 * 1024 * 1024;

const esquema = z.object({
  id: id.optional(),
  competencia: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido"),
  data: z.preprocess((v) => (v ? v : null), dataISO("Data").nullable()),
  tipo: z.enum(["variavel", "fixa"], { error: "Escolha se é variável ou fixa" }),
  categoria: z.string().trim().min(1, "Informe a categoria").max(60),
  fornecedor: textoOpcional(120),
  descricao: textoOpcional(200),
  setor: textoOpcional(60),
  valor: dinheiro("Valor", { minimo: 0.01 }),
  numero_nota: textoOpcional(30),
  chave_nfe: z.preprocess(
    (v) => (typeof v === "string" && v.replace(/\D/g, "") ? v.replace(/\D/g, "") : null),
    z.string().regex(/^\d{44}$/, "A chave da nota tem 44 números.").nullable(),
  ),
});

/** Confere a "assinatura" do arquivo — não confia só na extensão/tipo que o navegador mandou. */
async function arquivoValido(f: File): Promise<string | null> {
  const ext = TIPOS_ARQUIVO[f.type];
  if (!ext || f.size === 0 || f.size > TAMANHO_MAX) return null;
  const b = new Uint8Array(await f.slice(0, 16).arrayBuffer());
  const txt = new TextDecoder().decode(b).trimStart();
  const ok =
    (ext === "pdf" && txt.startsWith("%PDF")) ||
    (ext === "xml" && txt.startsWith("<")) ||
    (ext === "jpg" && b[0] === 0xff && b[1] === 0xd8) ||
    (ext === "png" && b[0] === 0x89 && b[1] === 0x50) ||
    (ext === "webp" && txt.startsWith("RIFF"));
  return ok ? ext : null;
}

export async function salvarDespesa(_: Resultado, form: FormData): Promise<Resultado> {
  await exigir("admin", "gerente");
  const { anexo, ...resto } = Object.fromEntries(form);
  if (!resto.id) delete resto.id;
  const d = esquema.safeParse(resto);
  if (!d.success) return { ok: false, mensagem: primeiroErro(d.error) };

  const supabase = await criarCliente();
  const { id: registro, competencia, ...valores } = d.data;
  const linha: Record<string, unknown> = { ...valores, competencia: `${competencia}-01` };

  if (anexo instanceof File && anexo.size > 0) {
    const ext = await arquivoValido(anexo);
    if (!ext) return { ok: false, mensagem: "Arquivo inválido. Envie PDF, XML ou foto (JPG/PNG) de até 10 MB." };
    const caminho = `${competencia}/${crypto.randomUUID()}.${ext}`; // nome aleatório: não dá pra adivinhar
    const { error: errUp } = await supabase.storage.from("notas").upload(caminho, anexo, { contentType: anexo.type, upsert: false });
    if (errUp) return { ok: false, mensagem: "Não foi possível enviar o arquivo da nota." };
    linha.anexo_path = caminho;
  }

  const { data: gravado, error } = registro
    ? await supabase.from("despesas").update(linha).eq("id", registro).is("excluido_em", null).select("id")
    : await supabase.from("despesas").insert(linha).select("id");
  if (error) return { ok: false, mensagem: erroAmigavel(error) };
  if (!gravado?.length) return { ok: false, mensagem: "Você não tem permissão para alterar esta despesa." };

  revalidatePath("/despesas");
  revalidatePath("/");
  return { ok: true, mensagem: registro ? "Despesa atualizada." : "Despesa lançada." };
}

export async function removerDespesa(form: FormData) {
  await exigir("admin", "gerente");
  const registro = id.parse(form.get("id"));
  const supabase = await criarCliente();
  await supabase.from("despesas").update({ excluido_em: new Date().toISOString() }).eq("id", registro);
  revalidatePath("/despesas");
  revalidatePath("/");
}

/** Copia as despesas fixas do mês anterior (energia, internet, sistemas…) para o mês escolhido. */
export async function copiarFixas(form: FormData) {
  await exigir("admin", "gerente");
  const destino = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).parse(form.get("mes"));
  const [a, m] = destino.split("-").map(Number);
  const anterior = new Date(Date.UTC(a, m - 2, 1)).toISOString().slice(0, 10);

  const supabase = await criarCliente();
  const [{ data: fixas }, { count }] = await Promise.all([
    supabase.from("despesas").select("categoria, fornecedor, descricao, setor, valor").eq("tipo", "fixa").eq("competencia", anterior).is("excluido_em", null),
    supabase.from("despesas").select("id", { count: "exact", head: true }).eq("tipo", "fixa").eq("competencia", `${destino}-01`).is("excluido_em", null),
  ]);
  if (!fixas?.length || (count ?? 0) > 0) return; // nada para copiar, ou o mês já tem fixas
  await supabase.from("despesas").insert(fixas.map((f) => ({ ...f, tipo: "fixa", competencia: `${destino}-01` })));
  revalidatePath("/despesas");
  revalidatePath("/");
}
