"use client";

import { useRouter } from "next/navigation";

/**
 * Lista de escolha que filtra a página pela URL (?param=valor).
 * `base` é o endereço com o resto dos filtros, sem este parâmetro.
 */
export function FiltroLista({ param, valor, opcoes, todos, base, rotulo }: {
  param: string;
  valor: string;
  opcoes: { valor: string; rotulo: string }[];
  todos: string;
  base: string;
  rotulo: string;
}) {
  const router = useRouter();
  return (
    <select
      aria-label={rotulo}
      value={valor}
      onChange={(e) => {
        const v = e.target.value;
        router.push(v ? `${base}${base.includes("?") ? "&" : "?"}${param}=${encodeURIComponent(v)}` : base, { scroll: false });
      }}
      className={`campo !w-auto max-w-full !rounded-full !py-2 !pr-9 text-sm ${valor ? "!border-agua-500 !text-agua-600" : ""}`}
    >
      <option value="">{todos}</option>
      {opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
    </select>
  );
}
