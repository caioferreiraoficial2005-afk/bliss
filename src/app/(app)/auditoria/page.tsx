import Link from "next/link";
import { exigir } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { dataHoraBR } from "@/lib/formato";
import { Titulo, Vazio } from "@/components/ui";
import { BotaoDesfazer } from "@/components/aviso-desfazer";

export const metadata = { title: "Histórico" };

const TABELAS: Record<string, string> = {
  faturamento_diario: "Faturamento",
  outras_receitas: "Outras receitas",
  despesas: "Despesas",
  funcionarios: "Funcionários",
  folha: "Folha",
  perfis: "Usuários",
  saldos: "Banco e caixa",
  produtos: "Produtos",
  estoque_movimentos: "Estoque",
};
const COR_ACAO: Record<string, string> = {
  criou: "bg-verde-500/10 text-verde-600",
  editou: "bg-agua-100 text-agua-800",
  removeu: "bg-coral-500/10 text-coral-600",
  restaurou: "bg-sol-400/20 text-agua-900",
  apagou: "bg-coral-600 text-white",
};
const NOME_CAMPO: Record<string, string> = {
  day_use: "day use", cozinha_bar: "bar e restaurante", taxa_servico: "taxa de serviço", observacao: "observação",
  competencia: "mês", descricao: "descrição", pago_em: "pago em", vencimento: "vencimento", codigo_barras: "código de barras",
  numero_nota: "nº da nota", chave_nfe: "chave da nota", anexo_path: "arquivo", hora_extra: "hora extra",
  salario_base: "salário-base", funcionario_id: "funcionário", produto_id: "produto", quantidade: "quantidade",
  valor_unitario: "valor de cada", preco_venda: "preço de venda",
  outros: "gratificação", diarias: "diárias", desconto_alimentacao: "desconto alimentação", desconto_outros: "descontos diversos",
  data_admissao: "admissão", data_saida: "saída", total: "valor a pagar",
};
const DESFAZIVEL = new Set(["faturamento_diario", "outras_receitas", "despesas", "funcionarios", "folha", "saldos", "produtos", "estoque_movimentos"]);
const IGNORAR = new Set(["criado_por", "criado_em", "atualizado_por", "atualizado_em", "excluido_em", "id"]);

type Evento = {
  id: number; em: string; usuario: string | null; tabela: string; registro_id: string; acao: string;
  antes: Record<string, unknown> | null; depois: Record<string, unknown> | null;
};

function mudancas(e: Evento) {
  if (e.acao !== "editou" || !e.antes || !e.depois) return [];
  return Object.keys(e.depois)
    .filter((k) => !IGNORAR.has(k) && JSON.stringify(e.antes![k]) !== JSON.stringify(e.depois![k]))
    .map((k) => ({ campo: k, de: e.antes![k], para: e.depois![k] }));
}

function resumo(e: Evento) {
  const r = (e.depois ?? e.antes ?? {}) as Record<string, unknown>;
  return [r.data, r.competencia, r.nome, r.fornecedor, r.categoria, r.descricao, r.valor ?? r.salario ?? r.day_use]
    .filter((v) => v !== null && v !== undefined && v !== "")
    .slice(0, 4)
    .join(" · ");
}

export default async function Auditoria({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await exigir("admin");
  const p = await searchParams;
  const tabela = p.tabela && p.tabela in TABELAS ? p.tabela : null;
  const pagina = Math.max(0, Number.parseInt(p.pagina ?? "0", 10) || 0);
  const POR_PAGINA = 50;

  const supabase = await criarCliente();
  let q = supabase
    .from("auditoria")
    .select("id, em, usuario, tabela, registro_id, acao, antes, depois")
    .order("em", { ascending: false })
    .range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA - 1);
  if (tabela) q = q.eq("tabela", tabela);
  const [{ data }, { data: pessoas }] = await Promise.all([q, supabase.from("perfis").select("id, nome")]);
  const eventos = (data ?? []) as Evento[];

  // Qual é a alteração mais recente de cada lançamento: só ela pode ser desfeita (para não passar por cima de nada).
  const porTabela = new Map<string, Set<string>>();
  for (const e of eventos) if (DESFAZIVEL.has(e.tabela)) (porTabela.get(e.tabela) ?? porTabela.set(e.tabela, new Set()).get(e.tabela)!).add(e.registro_id);
  const ultimas = new Map<string, number>();
  await Promise.all(
    [...porTabela].map(async ([t, ids]) => {
      const { data: l } = await supabase.from("auditoria").select("id, registro_id").eq("tabela", t).in("registro_id", [...ids]).order("id", { ascending: false }).limit(5000);
      for (const x of l ?? []) if (!ultimas.has(`${t}:${x.registro_id}`)) ultimas.set(`${t}:${x.registro_id}`, x.id);
    }),
  );
  const nomes = new Map((pessoas ?? []).map((x) => [x.id, x.nome]));
  const link = (extra: Record<string, string>) => `/auditoria?${new URLSearchParams({ ...(tabela ? { tabela } : {}), ...extra })}`;

  return (
    <>
      <Titulo titulo="Histórico" sub="Tudo o que foi criado, editado ou removido, por quem e quando. Dá para desfazer cada alteração separada, sem mexer no resto." />
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href="/auditoria" className={`rounded-full px-3 py-1 ${!tabela ? "bg-agua-600 text-white" : "bg-areia-100 hover:bg-areia-200"}`}>Tudo</Link>
        {Object.entries(TABELAS).map(([k, r]) => (
          <Link key={k} href={`/auditoria?tabela=${k}`} className={`rounded-full px-3 py-1 ${tabela === k ? "bg-agua-600 text-white" : "bg-areia-100 hover:bg-areia-200"}`}>{r}</Link>
        ))}
      </div>

      <div className="cartao divide-y divide-areia-100">
        {eventos.map((e) => {
          const m = mudancas(e);
          return (
            <div key={e.id} className="flex flex-wrap items-start gap-3 px-4 py-3 text-sm">
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COR_ACAO[e.acao]}`}>{e.acao}</span>
              <div className="min-w-0 flex-1">
                <p>
                  <b>{e.usuario ? (nomes.get(e.usuario) ?? "Usuário removido") : "Sistema (importação)"}</b>{" "}
                  <span className="text-agua-900/60">em {TABELAS[e.tabela] ?? e.tabela} #{e.registro_id}</span>
                </p>
                <p className="truncate text-xs text-agua-900/55">{resumo(e)}</p>
                {m.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs">
                    {m.map((x) => (
                      <li key={x.campo}>
                        <span className="font-medium">{NOME_CAMPO[x.campo] ?? x.campo}</span>: <s className="text-coral-600">{String(x.de ?? "—")}</s> → <span className="text-verde-600">{String(x.para ?? "—")}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex items-center gap-2">
                <time className="whitespace-nowrap text-xs text-agua-900/50">{dataHoraBR(e.em)}</time>
                {DESFAZIVEL.has(e.tabela) && ["criou", "editou", "removeu", "restaurou"].includes(e.acao) && (
                  ultimas.get(`${e.tabela}:${e.registro_id}`) === e.id
                    ? <BotaoDesfazer ids={[e.id]} rotulo={e.acao === "removeu" ? "Restaurar" : "Desfazer"} />
                    : <span className="text-[11px] text-agua-900/35" title="Este lançamento foi alterado de novo depois. Desfaça primeiro a alteração mais nova dele.">mudou depois</span>
                )}
              </div>
            </div>
          );
        })}
        {eventos.length === 0 && <Vazio>Nada registrado.</Vazio>}
      </div>

      <div className="mt-4 flex justify-between text-sm">
        {pagina > 0 ? <Link className="botao-sec" href={link({ pagina: String(pagina - 1) })}>← Mais recentes</Link> : <span />}
        {eventos.length === POR_PAGINA && <Link className="botao-sec" href={link({ pagina: String(pagina + 1) })}>Mais antigos →</Link>}
      </div>
    </>
  );
}
