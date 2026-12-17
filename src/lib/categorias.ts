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
export const CATEGORIAS_DESPESA_FIXAS = ["INVESTIMENTO EM INFRAESTRUTURA"];

export const DIAS_LONGOS = ["Domingos", "Segundas", "Terças", "Quartas", "Quintas", "Sextas", "Sábados"];
