"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { ItemMenu } from "@/app/(app)/layout";
import { sair } from "@/app/login/actions";
import { Icone } from "@/components/icones";

export function Menu({ itens, nome, papel }: { itens: ItemMenu[]; nome: string; papel: string }) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const ativo = (href: string) => (href === "/" ? caminho === "/" : caminho.startsWith(href));

  const precisaMais = itens.length > 4;
  const barra = precisaMais ? itens.slice(0, 4) : itens;
  const resto = precisaMais ? itens.slice(4) : [];

  const itemBarra = (on: boolean) =>
    `flex flex-col items-center gap-1 py-2 text-[11px] font-medium transition ${on ? "text-agua-600" : "text-agua-900/45"}`;

  return (
    <>
      {/* Computador: barra preta lateral, só ícones grandes + nome curto */}
      <aside className="fixed bottom-3 left-3 top-3 z-30 hidden w-[92px] flex-col items-center rounded-[28px] bg-agua-900 py-5 lg:flex">
        <img src="/logo-simbolo.png" alt="Bliss" className="h-14 w-14 rounded-2xl" />
        <nav className="mt-5 flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none]">
          {itens.map((i) => (
            <Link
              key={i.href}
              href={i.href}
              title={i.rotulo}
              className={`flex w-[76px] shrink-0 flex-col items-center gap-1 rounded-2xl py-2 text-[10.5px] font-medium transition ${
                ativo(i.href) ? "bg-white text-agua-900" : "text-white/55 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icone nome={i.icone} className="h-6 w-6" />
              {i.curto}
            </Link>
          ))}
        </nav>
        <Link
          href="/conta"
          title={`${nome} · ${papel}`}
          className={`flex w-[76px] flex-col items-center gap-1 rounded-2xl py-2.5 text-[10.5px] font-medium transition ${
            ativo("/conta") ? "bg-white text-agua-900" : "text-white/55 hover:bg-white/10 hover:text-white"
          }`}
        >
          <Icone nome="conta" className="h-[26px] w-[26px]" />
          Conta
        </Link>
        <form action={sair}>
          <button title="Sair" className="mt-1.5 flex w-[76px] flex-col items-center gap-1 rounded-2xl py-2.5 text-[10.5px] font-medium text-white/55 transition hover:bg-white/10 hover:text-white">
            <Icone nome="sair" className="h-[26px] w-[26px]" />
            Sair
          </button>
        </form>
      </aside>

      {/* Celular: barra embaixo, translúcida */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid border-t border-black/5 bg-white/80 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
        style={{ gridTemplateColumns: `repeat(${barra.length + 1}, minmax(0, 1fr))` }}
      >
        {barra.map((i) => (
          <Link key={i.href} href={i.href} className={itemBarra(ativo(i.href) && !aberto)}>
            <Icone nome={i.icone} className="h-7 w-7" />
            {i.curto}
          </Link>
        ))}
        <button type="button" onClick={() => setAberto(true)} className={itemBarra(aberto || resto.some((i) => ativo(i.href)) || ativo("/conta"))}>
          <Icone nome="mais" className="h-7 w-7" />
          Mais
        </button>
      </nav>

      {aberto && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-label="Mais opções">
          <button type="button" aria-label="Fechar" className="absolute inset-0 bg-black/35" onClick={() => setAberto(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-[28px] bg-white p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] shadow-2xl">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-areia-200" />
            <p className="text-lg font-semibold">{nome}</p>
            <p className="mb-4 text-sm text-agua-900/50">{papel}</p>
            <div className="space-y-1">
              {[...resto, { href: "/conta", rotulo: "Minha conta", icone: "conta" }].map((i) => (
                <Link key={i.href} href={i.href} onClick={() => setAberto(false)} className="flex items-center gap-4 rounded-2xl px-3 py-3.5 text-base font-medium active:bg-areia-100">
                  <Icone nome={i.icone} className="h-7 w-7 text-agua-900/70" />
                  {i.rotulo}
                </Link>
              ))}
              <form action={sair}>
                <button className="flex w-full items-center gap-4 rounded-2xl px-3 py-3.5 text-base font-medium text-coral-600 active:bg-areia-100">
                  <Icone nome="sair" className="h-7 w-7" />
                  Sair
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
