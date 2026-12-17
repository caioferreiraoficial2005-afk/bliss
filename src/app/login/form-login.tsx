"use client";

import { useActionState } from "react";
import { entrar } from "./actions";

export function FormLogin({ voltar }: { voltar?: string }) {
  const [estado, acao, pendente] = useActionState(entrar, null);
  return (
    <form action={acao} className="space-y-4">
      <input type="hidden" name="voltar" value={voltar ?? "/"} />
      <div>
        <label className="rotulo" htmlFor="email">E-mail</label>
        <input id="email" name="email" type="email" autoComplete="username" required className="campo" />
      </div>
      <div>
        <label className="rotulo" htmlFor="senha">Senha</label>
        <input id="senha" name="senha" type="password" autoComplete="current-password" required className="campo" />
      </div>
      {estado && !estado.ok && (
        <p role="alert" className="rounded-2xl bg-coral-500/10 px-4 py-3 text-sm text-coral-600">{estado.mensagem}</p>
      )}
      <button className="botao w-full !py-3 !text-[15px]" disabled={pendente}>{pendente ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}
