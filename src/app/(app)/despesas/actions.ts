"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { hojeISO } from "@/lib/formato";
import { paraDesfazer } from "@/lib/desfazer";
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
  tipo: z.enum(["variavel", "fixa", "investimento"], { error: "Escolha o tipo da despesa" }),
  // Sempre em maiúsculas, para "cozinha" e "COZINHA" não virarem duas categorias.
  categoria: z.string().trim().min(1, "Informe a categoria").max(60).transform((v) => v.replace(/\s+/g, " ").toLocaleUpperCase("pt-BR")),
  fornecedor: textoOpcional(120),
  descricao: textoOpcional(200),
  setor: textoOpcional(60),
  valor: dinheiro("Valor", { minimo: 0.01 }),
  numero_nota: textoOpcional(30),
  chave_nfe: z.preprocess(
    (v) => (typeof v === "string" && v.replace(/\D/g, "") ? v.replace(/\D/g, "") : null),
    z.string().regex(/^\d{44}$/, "A chave da nota tem 44 números.").nullable(),
  ),
  situacao: z.enum(["paga", "apagar"]).default("paga"),
  vencimento: z.preprocess((v) => (v ? v : null), dataISO("Vencimento").nullable()),
  codigo_barras: z.preprocess(
    (v) => (typeof v === "string" && v.replace(/\D/g, "") ? v.replace(/\D/g, "") : null),
    z.string().regex(/^\d{44,48}$/, "O código de barras do boleto tem 47 ou 48 números.").nullable(),
  ),
}).refine((d) => d.situacao === "paga" || d.vencimento, { message: "Conta a pagar: informe o vencimento.", path: ["vencimento"] });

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
  const { id: registro, competencia, situacao, ...valores } = d.data;
  // Paga: mantém o dia em que já constava paga; se acabou de virar paga, vale o dia da compra ou hoje.
  let pagoEm: string | null = null;
  if (situacao === "paga") {
    const atual = registro ? (await supabase.from("despesas").select("pago_em").eq("id", registro).maybeSingle()).data?.pago_em : null;
    pagoEm = atual ?? valores.data ?? hojeISO();
  }
  const linha: Record<string, unknown> = { ...valores, competencia: `${competencia}-01`, pago_em: pagoEm };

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

  revalidatePath("/", "layout");
  const mensagem = registro ? "Despesa atualizada." : situacao === "apagar" ? "Conta a pagar lançada." : "Despesa lançada.";
  return { ok: true, mensagem, desfazer: await paraDesfazer(supabase, "despesas", [gravado[0].id]) };
}

export async function removerDespesa(form: FormData) {
  await exigir("admin", "gerente");
  const registro = id.parse(form.get("id"));
  const supabase = await criarCliente();
  const { data } = await supabase.from("despesas").update({ excluido_em: new Date().toISOString() }).eq("id", registro).is("excluido_em", null).select("id");
  revalidatePath("/", "layout");
  if (!data?.length) return { mensagem: "Não foi possível excluir." };
  return { mensagem: "Despesa excluída.", desfazer: await paraDesfazer(supabase, "despesas", [registro]) };
}

/** "Paguei": marca a conta como paga hoje (dá para desfazer). */
export async function marcarPaga(form: FormData) {
  await exigir("admin", "gerente");
  const registro = id.parse(form.get("id"));
  const supabase = await criarCliente();
  const { data } = await supabase.from("despesas").update({ pago_em: hojeISO() }).eq("id", registro).is("excluido_em", null).is("pago_em", null).select("id");
  revalidatePath("/", "layout");
  if (!data?.length) return { mensagem: "Esta conta já estava paga." };
  return { mensagem: "Conta marcada como paga.", desfazer: await paraDesfazer(supabase, "despesas", [registro]) };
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
