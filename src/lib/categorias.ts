/** Tipos de "outras receitas" (a ordem aqui é a ordem das listas na tela). */
export const TIPOS_RECEITA = {
  passaporte: "Passaporte",
  evento: "Evento",
  aluguel_salao: "Aluguel do salão",
  pacote_grupos: "Pacote de grupos",
  cliente_recorrente: "Cliente recorrente",
  outro: "Outro",
} as const;
export type TipoReceita = keyof typeof TIPOS_RECEITA;
export const CHAVES_RECEITA = Object.keys(TIPOS_RECEITA) as [TipoReceita, ...TipoReceita[]];

/** Categorias de despesa que aparecem como sugestão mesmo antes do primeiro lançamento. */
export const CATEGORIAS_DESPESA_FIXAS = ["INFRAESTRUTURA", "TROCO E DEVOLUÇÕES"];

/** Tipos de despesa. Investimento (infraestrutura, obra, equipamento) fica fora do lucro da operação. */
export const TIPOS_DESPESA = { variavel: "Variável", fixa: "Fixa", investimento: "Investimento" } as const;
export type TipoDespesa = keyof typeof TIPOS_DESPESA;
export const ehTipoDespesa = (v: unknown): v is TipoDespesa => typeof v === "string" && v in TIPOS_DESPESA;

export const DIAS_LONGOS = ["Domingos", "Segundas", "Terças", "Quartas", "Quintas", "Sextas", "Sábados"];

/** Estoque */
export const GRUPOS = ["bebida", "comida", "limpeza", "outro"] as const;
export const NOME_GRUPO: Record<(typeof GRUPOS)[number], string> = { bebida: "Bebidas", comida: "Comida", limpeza: "Limpeza", outro: "Outros" };
export const UNIDADES = ["unidade", "garrafa", "lata", "caixa", "fardo", "pacote", "kg", "litro"] as const;
/** Plural para "3 garrafas", "2 kg". */
export const plural = (u: string, q: number) => (u === "kg" || q === 1 ? u : u === "unidade" ? "unidades" : `${u}s`);
