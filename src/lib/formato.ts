const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const reaisCurto = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const pct = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

export const brl = (v: number | string | null | undefined) => reais.format(Number(v ?? 0));
export const brlCurto = (v: number | string | null | undefined) => reaisCurto.format(Number(v ?? 0));
export const porcento = (v: number) => (Number.isFinite(v) ? pct.format(v) : "—");

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MESES_LONGOS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** "2026-12-01" → "dez/26" */
export function mesCurto(iso: string) {
  const [a, m] = iso.split("-").map(Number);
  return `${MESES[m - 1]}/${String(a).slice(2)}`;
}
/** "2026-12" → "dezembro de 2026" */
export function mesLongo(iso: string) {
  const [a, m] = iso.split("-").map(Number);
  return `${MESES_LONGOS[m - 1]} de ${a}`;
}
/** "2026-12-09" → "09/12/2026" */
export function dataBR(iso: string | null | undefined) {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}
export function dataHoraBR(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Maceio", dateStyle: "short", timeStyle: "short" });
}
/** Dia da semana de uma data ISO sem erro de fuso. */
export function diaSemana(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}
/** Hoje no fuso de Alagoas, "AAAA-MM-DD". */
export function hojeISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Maceio" }).format(new Date());
}
export function mesAtualISO() {
  return hojeISO().slice(0, 7);
}
/** Valida "AAAA-MM" vindo da URL; se vier lixo, usa o mês atual. */
export function mesDaUrl(v: string | string[] | undefined) {
  return typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : mesAtualISO();
}
export function somarMeses(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
export function fimDoMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}
/** Dias entre hoje e a data (negativo = já passou). */
export function diasAte(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  const [ha, hm, hd] = hojeISO().split("-").map(Number);
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(ha, hm - 1, hd)) / 86400000);
}
/** "vence hoje", "venceu há 3 dias", "vence em 5 dias". */
export function textoVencimento(iso: string) {
  const n = diasAte(iso);
  if (n === 0) return "vence hoje";
  if (n === 1) return "vence amanhã";
  if (n === -1) return "venceu ontem";
  return n < 0 ? `venceu há ${-n} dias` : `vence em ${n} dias`;
}
/** Data ISO de N dias atrás (fuso de Alagoas). */
export function diasAtrasISO(n: number) {
  const [a, m, d] = hojeISO().split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d - n)).toISOString().slice(0, 10);
}
