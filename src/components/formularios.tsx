"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import type { Resultado } from "@/lib/validacao";

type Acao = (estado: Resultado, form: FormData) => Promise<Resultado>;

/** Formulário com mensagem de sucesso/erro e reset após salvar. */
export function Formulario({
  acao,
  children,
  rotuloBotao = "Salvar",
  limparAoSalvar = true,
  className = "",
}: {
  acao: Acao;
  children: React.ReactNode;
  rotuloBotao?: string;
  limparAoSalvar?: boolean;
  className?: string;
}) {
  const [estado, executar, pendente] = useActionState(acao, null);
  const [, iniciar] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok && limparAoSalvar) ref.current?.reset();
  }, [estado, limparAoSalvar]);

  // Envia manualmente (em vez de action=) para o React NÃO apagar o que foi digitado quando dá erro.
  return (
    <form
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
        {estado && (
          <p role="status" className={`text-sm ${estado.ok ? "text-verde-600" : "text-coral-600"}`}>{estado.mensagem}</p>
        )}
      </div>
    </form>
  );
}

/** Botão de remover com confirmação. A remoção é reversível (vai para o histórico). */
export function BotaoRemover({ acao, id, rotulo = "Excluir" }: { acao: (form: FormData) => Promise<void>; id: number | string; rotulo?: string }) {
  return (
    <form
      action={acao}
      onSubmit={(e) => {
        if (!confirm("Excluir este lançamento? Ele sai das contas, mas fica guardado no histórico e pode ser restaurado.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className="botao-perigo">{rotulo}</button>
    </form>
  );
}
