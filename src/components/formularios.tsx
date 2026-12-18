"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import type { Resultado } from "@/lib/validacao";
import { useAviso } from "@/components/aviso-desfazer";

type Acao = (estado: Resultado, form: FormData) => Promise<Resultado>;

/** Formulário com mensagem de sucesso/erro, reset após salvar e aviso com "Desfazer". */
export function Formulario({
  acao,
  children,
  rotuloBotao = "Salvar",
  limparAoSalvar = true,
  className = "",
  chave,
}: {
  acao: Acao;
  children: React.ReactNode;
  rotuloBotao?: string;
  limparAoSalvar?: boolean;
  className?: string;
  /** Muda quando o lançamento em edição muda no banco (ex.: depois de "Desfazer"): os campos são recarregados. */
  chave?: string;
}) {
  const [estado, executar, pendente] = useActionState(acao, null);
  const [, iniciar] = useTransition();
  const mostrar = useAviso();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok && limparAoSalvar) ref.current?.reset();
    if (estado?.ok) mostrar({ texto: estado.mensagem, desfazer: estado.desfazer });
  }, [estado, limparAoSalvar, mostrar]);

  // Envia manualmente (em vez de action=) para o React NÃO apagar o que foi digitado quando dá erro.
  return (
    <form
      key={chave}
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        iniciar(() => executar(dados));
      }}
    >
      {children}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className="botao" disabled={pendente}>{pendente ? "Salvando…" : rotuloBotao}</button>
        {estado && !estado.ok && <p role="status" className="text-sm text-coral-600">{estado.mensagem}</p>}
      </div>
    </form>
  );
}

type AcaoSimples = (form: FormData) => Promise<{ desfazer?: number[]; mensagem?: string } | void>;

/** Botão de excluir com confirmação; depois mostra o aviso com "Desfazer". */
export function BotaoRemover({ acao, id, rotulo = "Excluir" }: { acao: AcaoSimples; id: number | string; rotulo?: string }) {
  const mostrar = useAviso();
  const [pendente, iniciar] = useTransition();
  return (
    <button
      type="button"
      disabled={pendente}
      className="botao-perigo"
      onClick={() => {
        if (!confirm("Excluir este lançamento? Ele sai das contas, mas dá para desfazer.")) return;
        const f = new FormData();
        f.set("id", String(id));
        iniciar(async () => {
          const r = await acao(f);
          mostrar({ texto: r?.mensagem ?? "Lançamento excluído.", desfazer: r?.desfazer });
        });
      }}
    >
      {pendente ? "Excluindo…" : rotulo}
    </button>
  );
}

/** Botão de ação rápida (ex.: "Paguei") que mostra o aviso com "Desfazer". */
export function BotaoAcao({ acao, campos, rotulo, className = "botao-sec !px-3 !py-1.5 text-xs", confirmar }: {
  acao: AcaoSimples;
  campos: Record<string, string>;
  rotulo: string;
  className?: string;
  confirmar?: string;
}) {
  const mostrar = useAviso();
  const [pendente, iniciar] = useTransition();
  return (
    <button
      type="button"
      disabled={pendente}
      className={className}
      onClick={() => {
        if (confirmar && !confirm(confirmar)) return;
        const f = new FormData();
        for (const [k, v] of Object.entries(campos)) f.set(k, v);
        iniciar(async () => {
          const r = await acao(f);
          if (r?.mensagem) mostrar({ texto: r.mensagem, desfazer: r.desfazer });
        });
      }}
    >
      {pendente ? "…" : rotulo}
    </button>
  );
}
