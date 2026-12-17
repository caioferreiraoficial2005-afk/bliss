import { dataBR, fimDoMes, mesAtualISO, mesLongo } from "@/lib/formato";

export type Periodo = {
  modo: "mes" | "intervalo";
  /** mês de referência (AAAA-MM) — no intervalo, é o mês da data inicial */
  mes: string;
  de: string;
  ate: string;
  rotulo: string;
  /** pedaço de URL que representa o período, ex.: "mes=2026-12" */
  query: string;
};

const DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Lê ?mes=AAAA-MM ou ?de=AAAA-MM-DD&ate=AAAA-MM-DD. Qualquer coisa inválida vira o mês atual. */
export function periodoDaUrl(p: Record<string, string | string[] | undefined>): Periodo {
  const de = typeof p.de === "string" ? p.de : "";
  const ate = typeof p.ate === "string" ? p.ate : "";
  if (DATA.test(de) && DATA.test(ate) && de <= ate) {
    return { modo: "intervalo", mes: de.slice(0, 7), de, ate, rotulo: `${dataBR(de).slice(0, 5)} a ${dataBR(ate)}`, query: `de=${de}&ate=${ate}` };
  }
  const mes = typeof p.mes === "string" && MES.test(p.mes) ? p.mes : mesAtualISO();
  const r = mesLongo(mes);
  return { modo: "mes", mes, de: `${mes}-01`, ate: fimDoMes(mes), rotulo: r[0].toUpperCase() + r.slice(1), query: `mes=${mes}` };
}

/**
 * Filtro de despesas (para usar em .or()).
 * Mês inteiro: vale o mês da despesa (competência). Intervalo de dias: vale a data da compra;
 * despesa sem data entra pelo mês.
 */
export function filtroDespesas(per: Periodo): string {
  if (per.modo === "mes") return `competencia.eq.${per.de}`;
  const mesInicial = `${per.de.slice(0, 7)}-01`;
  return `and(data.gte.${per.de},data.lte.${per.ate}),and(data.is.null,competencia.gte.${mesInicial},competencia.lte.${per.ate})`;
}

/** A folha é mensal: entram os meses que começam dentro do período. */
export function mesesDaFolha(per: Periodo) {
  return { de: `${per.de.slice(0, 7)}-01`, ate: per.ate };
}
