import Link from "next/link";
import { mesLongo, somarMeses } from "@/lib/formato";
import type { Periodo } from "@/lib/periodo";
import { Icone } from "@/components/icones";

export function Titulo({ titulo, sub, children }: { titulo: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-agua-900">{titulo}</h1>
        {sub && <p className="mt-0.5 text-sm text-agua-900/50">{sub}</p>}
      </div>
      {children && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{children}</div>}
    </div>
  );
}

function Setas({ mes, caminho, rotulo, extra = {} }: { mes: string; caminho: string; rotulo: string; extra?: Record<string, string> }) {
  const resto = Object.keys(extra).length ? `&${new URLSearchParams(extra)}` : "";
  const seta = "grid h-9 w-9 place-items-center rounded-full text-agua-900/70 transition hover:bg-white hover:text-agua-900";
  return (
    <div className="flex w-full items-center justify-between rounded-full bg-areia-100 p-1 text-sm sm:w-auto">
      <Link className={seta} href={`${caminho}?mes=${somarMeses(mes, -1)}${resto}`} aria-label="Mês anterior"><Icone nome="esq" className="h-5 w-5" /></Link>
      <span className="min-w-40 px-1 text-center font-medium text-agua-900">{rotulo}</span>
      <Link className={seta} href={`${caminho}?mes=${somarMeses(mes, 1)}${resto}`} aria-label="Próximo mês"><Icone nome="dir" className="h-5 w-5" /></Link>
    </div>
  );
}

/** Só mês (usado na folha, que é mensal). */
export function SeletorMes({ mes, caminho, extra }: { mes: string; caminho: string; extra?: Record<string, string> }) {
  const r = mesLongo(mes);
  return <Setas mes={mes} caminho={caminho} rotulo={r[0].toUpperCase() + r.slice(1)} extra={extra} />;
}

/** Mês com setas + escolha livre "de tal dia até tal dia". */
export function SeletorPeriodo({ per, caminho, extra = {} }: { per: Periodo; caminho: string; extra?: Record<string, string> }) {
  return (
    <>
      <Setas mes={per.mes} caminho={caminho} rotulo={per.rotulo} extra={extra} />
      <details className="relative">
        <summary className={`botao-sec cursor-pointer list-none ${per.modo === "intervalo" ? "!border-agua-500 !text-agua-600" : ""}`}>
          <Icone nome="calendario" className="h-[18px] w-[18px]" /> Datas
        </summary>
        <form method="get" action={caminho} className="absolute left-0 z-20 mt-2 w-[min(16rem,calc(100vw-2rem))] space-y-3 rounded-2xl bg-white p-4 shadow-[0_12px_40px_rgba(0,0,0,0.14)] ring-1 ring-black/5 sm:left-auto sm:right-0">
          <div>
            <label className="rotulo" htmlFor="per-de">De</label>
            <input id="per-de" type="date" name="de" required defaultValue={per.de} className="campo" />
          </div>
          <div>
            <label className="rotulo" htmlFor="per-ate">Até</label>
            <input id="per-ate" type="date" name="ate" required defaultValue={per.ate} className="campo" />
          </div>
          {Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <button className="botao w-full">Aplicar</button>
        </form>
      </details>
    </>
  );
}

export function BotaoExportar({ query, titulo }: { query: string; titulo?: string }) {
  return (
    <a href={`/exportar?${query}`} className="botao-sec" download title={titulo}>
      <Icone nome="baixar" className="h-[18px] w-[18px]" /> Excel
    </a>
  );
}

export function Aviso({ tipo = "info", children }: { tipo?: "info" | "alerta" | "perigo" | "ok"; children: React.ReactNode }) {
  const cores = {
    info: "bg-agua-50 text-agua-900",
    alerta: "bg-sol-400/12 text-agua-900",
    perigo: "bg-coral-500/10 text-coral-600",
    ok: "bg-verde-500/10 text-verde-600",
  }[tipo];
  return <div className={`rounded-2xl px-4 py-3 text-sm ${cores}`}>{children}</div>;
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-12 text-center text-sm text-agua-900/40">{children}</p>;
}
