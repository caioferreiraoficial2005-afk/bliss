"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition } from "react";
import { desfazerAlteracoes } from "@/app/(app)/desfazer";

type Aviso = { texto: string; desfazer?: number[]; erro?: boolean };
const Ctx = createContext<(a: Aviso) => void>(() => {});

/** Aviso que aparece embaixo da tela por alguns segundos, com botão "Desfazer" quando dá. */
export function AvisoProvider({ children }: { children: React.ReactNode }) {
  const [aviso, setAviso] = useState<(Aviso & { n: number }) | null>(null);
  const [pendente, iniciar] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mostrar = useCallback((a: Aviso) => {
    if (timer.current) clearTimeout(timer.current);
    setAviso({ ...a, n: Date.now() });
    timer.current = setTimeout(() => setAviso(null), a.desfazer?.length ? 20000 : 6000);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return (
    <Ctx.Provider value={mostrar}>
      {children}
      {aviso && (
        <div role="status" className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-agua-900 px-4 py-3 text-sm text-white shadow-[0_12px_40px_rgba(0,0,0,0.25)] lg:bottom-6">
          <span className={`flex-1 ${aviso.erro ? "text-coral-500" : ""}`}>{aviso.texto}</span>
          {aviso.desfazer?.length ? (
            <button
              disabled={pendente}
              onClick={() => iniciar(async () => {
                const r = await desfazerAlteracoes(aviso.desfazer!);
                mostrar({ texto: r.mensagem, erro: !r.ok });
              })}
              className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-agua-900 disabled:opacity-60"
            >
              {pendente ? "Desfazendo…" : "Desfazer"}
            </button>
          ) : null}
          <button onClick={() => setAviso(null)} aria-label="Fechar" className="px-1 text-white/50 hover:text-white">✕</button>
        </div>
      )}
    </Ctx.Provider>
  );
}

export const useAviso = () => useContext(Ctx);

/** Botão "Desfazer" avulso (usado no Histórico). */
export function BotaoDesfazer({ ids, rotulo = "Desfazer" }: { ids: number[]; rotulo?: string }) {
  const mostrar = useAviso();
  const [pendente, iniciar] = useTransition();
  return (
    <button
      disabled={pendente}
      onClick={() => {
        if (!confirm("Voltar este lançamento para como estava antes desta alteração? Só ele muda; o resto continua igual.")) return;
        iniciar(async () => {
          const r = await desfazerAlteracoes(ids);
          mostrar({ texto: r.mensagem, erro: !r.ok });
        });
      }}
      className="botao-sec !px-2.5 !py-1 text-xs"
    >
      {pendente ? "…" : rotulo}
    </button>
  );
}
