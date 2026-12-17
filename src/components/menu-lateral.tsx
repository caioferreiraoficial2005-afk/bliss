"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { ItemMenu } from "@/app/(app)/layout";

const ICONES: Record<string, React.ReactNode> = {
  painel: <path d="M3 13h8V3H3zm0 8h8v-6H3zm10 0h8V11h-8zm0-18v6h8V3z" />,
  caixa: <path d="M3 6h18v12H3zm9 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM5 8v2a2 2 0 0 0 2-2zm12 0a2 2 0 0 0 2 2V8zM5 16h2a2 2 0 0 0-2-2zm14-2a2 2 0 0 0-2 2h2z" />,
  despesa: <path d="M6 2h9l5 5v15H6zm8 1.5V8h4.5zM9 12v2h8v-2zm0 4v2h8v-2z" />,
  equipe: <path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM1 20c0-3.3 3.6-6 8-6s8 2.7 8 6v1H1zm17 1v-1c0-1.7-.7-3.2-1.9-4.4C19.9 15.9 23 17.8 23 20v1z" />,
  chave: <path d="M7 14a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm5.7-4A6 6 0 1 0 12.7 14H16v3h3v-3h2v-4z" />,
  conta: <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-4.4 0-8 2.2-8 5v3h16v-3c0-2.8-3.6-5-8-5z" />,
  historico: <path d="M13 3a9 9 0 0 0-9 9H1l4 4 4-4H6a7 7 0 1 1 2.1 5l-1.4 1.4A9 9 0 1 0 13 3zm-1 5v5l4.3 2.5.7-1.2-3.5-2.1V8z" />,
};

export function MenuLateral({ itens, children }: { itens: ItemMenu[]; children: React.ReactNode }) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const ativo = (href: string) => (href === "/" ? caminho === "/" : caminho.startsWith(href));

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between bg-agua-800 px-4 py-3 lg:hidden">
        <Marca />
        <button onClick={() => setAberto(!aberto)} className="rounded-lg p-2 text-white hover:bg-white/10" aria-label="Abrir menu">
          <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current"><path d="M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z" /></svg>
        </button>
      </header>
      <aside
        className={`${aberto ? "block" : "hidden"} fixed inset-x-0 top-[56px] z-20 bg-agua-800 lg:sticky lg:top-0 lg:block lg:h-dvh lg:w-64 lg:shrink-0`}
      >
        <div className="flex h-full flex-col bg-gradient-to-b from-agua-800 to-agua-900">
          <div className="hidden p-5 lg:block"><Marca /></div>
          <nav className="flex-1 space-y-1 px-3 py-2">
            {itens.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                onClick={() => setAberto(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  ativo(i.href) ? "bg-white text-agua-800 shadow" : "text-agua-50/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">{ICONES[i.icone]}</svg>
                {i.rotulo}
              </Link>
            ))}
          </nav>
          {children}
        </div>
      </aside>
    </>
  );
}

function Marca() {
  return (
    <div className="flex items-center gap-2">
      <img src="/icone.svg" alt="" className="h-8 w-8" />
      <div className="leading-tight">
        <p className="font-bold text-white">Bliss</p>
        <p className="text-[11px] text-agua-100/70">Gestão</p>
      </div>
    </div>
  );
}
