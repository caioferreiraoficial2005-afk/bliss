import Link from "next/link";
import { mesLongo, somarMeses } from "@/lib/formato";

export function Titulo({ titulo, sub, children }: { titulo: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-agua-900">{titulo}</h1>
        {sub && <p className="text-sm text-agua-900/60">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

/** Seletor ← mês → que muda o ?mes= da URL. */
export function SeletorMes({ mes, caminho }: { mes: string; caminho: string }) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-areia-200 bg-white p-1 text-sm">
      <Link className="rounded-lg px-2 py-1 hover:bg-areia-100" href={`${caminho}?mes=${somarMeses(mes, -1)}`} aria-label="Mês anterior">←</Link>
      <span className="min-w-36 text-center font-semibold text-agua-900">{mesLongo(mes).replace(/^./, (c) => c.toUpperCase())}</span>
      <Link className="rounded-lg px-2 py-1 hover:bg-areia-100" href={`${caminho}?mes=${somarMeses(mes, 1)}`} aria-label="Próximo mês">→</Link>
    </div>
  );
}

export function Aviso({ tipo = "info", children }: { tipo?: "info" | "alerta" | "perigo" | "ok"; children: React.ReactNode }) {
  const cores = {
    info: "bg-agua-50 text-agua-800 border-agua-100",
    alerta: "bg-sol-400/15 text-agua-900 border-sol-400/40",
    perigo: "bg-coral-500/10 text-coral-600 border-coral-500/30",
    ok: "bg-verde-500/10 text-verde-600 border-verde-500/30",
  }[tipo];
  return <div className={`rounded-xl border px-4 py-3 text-sm ${cores}`}>{children}</div>;
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="px-3 py-10 text-center text-sm text-agua-900/45">{children}</p>;
}
