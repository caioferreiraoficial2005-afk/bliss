import writeExcelFile from "write-excel-file/node";
import { lerSessao } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { DIAS_SEMANA, diaSemana } from "@/lib/formato";
import { DIAS_LONGOS, TIPOS_DESPESA, TIPOS_RECEITA, ehTipoDespesa } from "@/lib/categorias";
import { filtroDespesas, mesesDaFolha, periodoDaUrl } from "@/lib/periodo";

/**
 * Exporta o período escolhido para um arquivo Excel (.xlsx), uma aba por assunto.
 * As consultas passam pelo RLS: cada pessoa só exporta o que já pode ver na tela.
 */
type Celula = { value: string | number | Date; type?: unknown; format?: string; fontWeight?: "bold" } | null;

const n = (v: unknown) => Number(v ?? 0);
const txt = (v: unknown): Celula => (v === null || v === undefined || v === "" ? null : { value: String(v) });
const dinheiro = (v: unknown, negrito = false): Celula => ({ value: n(v), type: Number, format: "#,##0.00", ...(negrito ? { fontWeight: "bold" as const } : {}) });
const data = (iso: string | null): Celula => {
  if (!iso) return null;
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return { value: new Date(Date.UTC(a, m - 1, d)), type: Date, format: "dd/mm/yyyy" };
};
const cabecalho = (...nomes: string[]): Celula[] => nomes.map((x) => ({ value: x, fontWeight: "bold" as const }));
const mes = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export async function GET(req: Request) {
  const s = await lerSessao();
  if (!s || ((s.precisa2FA || s.temFator) && s.nivel !== "aal2") || s.trocarSenha || !["admin", "gerente", "contador"].includes(s.papel)) {
    return new Response("Sem permissão", { status: 403 });
  }
  const p = Object.fromEntries(new URL(req.url).searchParams);
  const per = periodoDaUrl(p);
  // Filtros opcionais (os mesmos das telas). Com "abas", o arquivo traz só aquele assunto.
  const so = p.abas === "despesas" || p.abas === "faturamento" ? p.abas : null;
  const fTipo = ehTipoDespesa(p.tipo) ? p.tipo : null;
  const fCat = typeof p.cat === "string" && p.cat.length <= 60 ? p.cat : "";
  const fDia = /^[0-6]$/.test(p.dia ?? "") ? Number(p.dia) : null;
  const fRec = p.rec && p.rec in TIPOS_RECEITA ? p.rec : null;
  const veFolha = (s.papel === "admin" || s.papel === "contador") && !so;
  const fm = mesesDaFolha(per);

  const supabase = await criarCliente();
  const [{ data: dias }, { data: receitas }, { data: despesas }, { data: folha }, { data: funcs }] = await Promise.all([
    supabase.from("faturamento_diario").select("data, day_use, cozinha_bar, taxa_servico, observacao").is("excluido_em", null).gte("data", per.de).lte("data", per.ate).order("data"),
    supabase.from("outras_receitas").select("data, tipo, descricao, valor").is("excluido_em", null).gte("data", per.de).lte("data", per.ate).order("data"),
    supabase.from("despesas").select("competencia, data, tipo, categoria, fornecedor, descricao, setor, valor, numero_nota, chave_nfe, vencimento, pago_em, codigo_barras").is("excluido_em", null).or(filtroDespesas(per)).order("competencia").order("categoria"),
    veFolha
      ? supabase.from("folha").select("competencia, funcionario_id, descricao, salario, hora_extra, outros, diarias, desconto_alimentacao, desconto_outros, observacao, total, pago_em").is("excluido_em", null).gte("competencia", fm.de).lte("competencia", fm.ate).order("competencia")
      : Promise.resolve({ data: [] as never[] }),
    veFolha ? supabase.from("funcionarios").select("id, nome") : Promise.resolve({ data: [] as never[] }),
  ]);
  const D = (dias ?? []).filter((x) => fDia === null || diaSemana(x.data) === fDia);
  const R = (receitas ?? []).filter((x) => !fRec || x.tipo === fRec);
  const E = (despesas ?? []).filter((x) => (!fTipo || x.tipo === fTipo) && (!fCat || x.categoria === fCat));
  const F = folha ?? [];
  const filtrosTexto = [fTipo && `só ${TIPOS_DESPESA[fTipo].toLowerCase()}`, fCat && `categoria ${fCat}`, fDia !== null && `só ${DIAS_LONGOS[fDia].toLowerCase()}`, fRec && `receitas: ${TIPOS_RECEITA[fRec as keyof typeof TIPOS_RECEITA]}`].filter(Boolean).join(" · ");
  const linhaFiltro = (colunas: number): Celula[][] => (filtrosTexto ? [[{ value: `Filtro: ${filtrosTexto}` }, ...Array(colunas - 1).fill(null)]] : []);
  const nomes = new Map((funcs ?? []).map((f: { id: number; nome: string }) => [f.id, f.nome]));

  const dayUse = D.reduce((a, x) => a + n(x.day_use), 0);
  const bar = D.reduce((a, x) => a + n(x.cozinha_bar) - n(x.taxa_servico), 0);
  const outras = R.reduce((a, x) => a + n(x.valor), 0);
  const compras = E.filter((x) => x.tipo === "variavel").reduce((a, x) => a + n(x.valor), 0);
  const fixas = E.filter((x) => x.tipo === "fixa").reduce((a, x) => a + n(x.valor), 0);
  const invest = E.filter((x) => x.tipo === "investimento").reduce((a, x) => a + n(x.valor), 0);
  const totalFolha = F.reduce((a, x) => a + n(x.total), 0);
  const fat = dayUse + bar + outras;

  const resumo: Celula[][] = [
    [{ value: "Bliss — resumo do período", fontWeight: "bold" }, null],
    [{ value: "Período" }, { value: `${per.de.split("-").reverse().join("/")} a ${per.ate.split("-").reverse().join("/")}` }],
    [null, null],
    [{ value: "Day use" }, dinheiro(dayUse)],
    [{ value: "Bar e restaurante (sem taxa de serviço)" }, dinheiro(bar)],
    [{ value: "Outras receitas" }, dinheiro(outras)],
    [{ value: "Faturamento", fontWeight: "bold" }, dinheiro(fat, true)],
    [null, null],
    ...(veFolha ? [[{ value: "Folha" }, dinheiro(totalFolha)] as Celula[]] : []),
    [{ value: "Compras (despesas variáveis)" }, dinheiro(compras)],
    [{ value: "Contas fixas" }, dinheiro(fixas)],
    [{ value: "Despesas", fontWeight: "bold" }, dinheiro(compras + fixas + (veFolha ? totalFolha : 0), true)],
    ...(veFolha ? [[null, null] as Celula[], [{ value: "Lucro da operação", fontWeight: "bold" }, dinheiro(fat - compras - fixas - totalFolha, true)] as Celula[]] : []),
    ...(invest > 0 ? [[{ value: "Investimentos (fora do lucro)" }, dinheiro(invest)] as Celula[]] : []),
    ...(veFolha && invest > 0 ? [[{ value: "Depois dos investimentos", fontWeight: "bold" }, dinheiro(fat - compras - fixas - totalFolha - invest, true)] as Celula[]] : []),
    ...(per.modo === "intervalo" ? [[null, null] as Celula[], [{ value: "Obs.: em datas soltas, a folha e as contas sem data contam o mês inteiro." }, null] as Celula[]] : []),
  ];

  const abasTodas = [
    { sheet: "Resumo", data: resumo, columns: [{ width: 36 }, { width: 24 }] },
    {
      sheet: "Faturamento",
      stickyRowsCount: 1,
      columns: [{ width: 12 }, { width: 8 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 40 }],
      data: [
        cabecalho("Data", "Dia", "Day use", "Bar e restaurante", "Taxa de serviço", "Líquido", "Observação"),
        ...D.map((x): Celula[] => [data(x.data), txt(DIAS_SEMANA[diaSemana(x.data)]), dinheiro(x.day_use), dinheiro(x.cozinha_bar), dinheiro(x.taxa_servico), dinheiro(n(x.day_use) + n(x.cozinha_bar) - n(x.taxa_servico)), txt(x.observacao)]),
        [{ value: "Total", fontWeight: "bold" }, null, dinheiro(dayUse, true), dinheiro(D.reduce((a, x) => a + n(x.cozinha_bar), 0), true), dinheiro(D.reduce((a, x) => a + n(x.taxa_servico), 0), true), dinheiro(dayUse + bar, true), null],
        ...linhaFiltro(7),
      ],
    },
    {
      sheet: "Outras receitas",
      stickyRowsCount: 1,
      columns: [{ width: 12 }, { width: 18 }, { width: 50 }, { width: 14 }],
      data: [
        cabecalho("Data", "Tipo", "Descrição", "Valor"),
        ...R.map((x): Celula[] => [data(x.data), txt((TIPOS_RECEITA as Record<string, string>)[x.tipo as string] ?? x.tipo), txt(x.descricao), dinheiro(x.valor)]),
        [{ value: "Total", fontWeight: "bold" }, null, null, dinheiro(outras, true)],
        ...linhaFiltro(4),
      ],
    },
    {
      sheet: "Despesas",
      stickyRowsCount: 1,
      columns: [{ width: 10 }, { width: 12 }, { width: 10 }, { width: 28 }, { width: 34 }, { width: 38 }, { width: 18 }, { width: 14 }, { width: 11 }, { width: 12 }, { width: 12 }, { width: 14 }, { width: 48 }, { width: 50 }],
      data: [
        cabecalho("Mês", "Data", "Tipo", "Categoria", "Fornecedor", "Descrição", "Setor", "Valor", "Situação", "Vencimento", "Pago em", "Nº da nota", "Chave da NF-e", "Código de barras"),
        ...E.map((x): Celula[] => [txt(mes(x.competencia)), data(x.data), txt(TIPOS_DESPESA[x.tipo as keyof typeof TIPOS_DESPESA] ?? x.tipo), txt(x.categoria), txt(x.fornecedor), txt(x.descricao), txt(x.setor), dinheiro(x.valor), txt(x.pago_em ? "Paga" : "A pagar"), data(x.vencimento), data(x.pago_em), txt(x.numero_nota), txt(x.chave_nfe), txt(x.codigo_barras)]),
        [{ value: "Total", fontWeight: "bold" }, null, null, null, null, null, null, dinheiro(compras + fixas + invest, true), null, null, null, null, null, null],
        ...linhaFiltro(14),
      ],
    },
    ...(veFolha
      ? [{
          sheet: "Folha",
          stickyRowsCount: 1,
          columns: [{ width: 10 }, { width: 30 }, { width: 34 }, { width: 13 }, { width: 12 }, { width: 13 }, { width: 11 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 11 }, { width: 40 }],
          data: [
            cabecalho("Mês", "Funcionário", "Descrição", "Salário", "Hora extra", "Gratificação", "Diárias", "Desc. alimentação", "Desc. diversos", "Valor a pagar", "Situação", "Motivo"),
            ...F.map((x): Celula[] => [
              txt(mes(x.competencia)), txt(nomes.get(x.funcionario_id)), txt(x.descricao), dinheiro(x.salario), dinheiro(x.hora_extra), dinheiro(x.outros),
              dinheiro(x.diarias), dinheiro(x.desconto_alimentacao), dinheiro(x.desconto_outros), dinheiro(x.total), txt(x.pago_em ? "Paga" : "A pagar"), txt(x.observacao),
            ]),
            [
              { value: "Total", fontWeight: "bold" as const }, null, null,
              dinheiro(F.reduce((a, x) => a + n(x.salario), 0), true), dinheiro(F.reduce((a, x) => a + n(x.hora_extra), 0), true),
              dinheiro(F.reduce((a, x) => a + n(x.outros), 0), true), dinheiro(F.reduce((a, x) => a + n(x.diarias), 0), true),
              dinheiro(F.reduce((a, x) => a + n(x.desconto_alimentacao), 0), true), dinheiro(F.reduce((a, x) => a + n(x.desconto_outros), 0), true),
              dinheiro(totalFolha, true), null, null,
            ] as Celula[],
          ],
        }]
      : []),
  ];

  const quais = so === "despesas" ? ["Despesas"] : so === "faturamento" ? ["Faturamento", "Outras receitas"] : null;
  const abas = quais ? abasTodas.filter((a) => quais.includes(a.sheet)) : abasTodas;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const arquivo = await writeExcelFile(abas as any).toBuffer();
  return new Response(new Uint8Array(arquivo), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="bliss_${so ? `${so}_` : ""}${per.de}_a_${per.ate}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
