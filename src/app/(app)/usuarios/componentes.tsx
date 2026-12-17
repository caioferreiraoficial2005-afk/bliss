"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { criarUsuario, redefinirSenha, resetar2FA, type ResultadoSenha } from "./actions";

type Acao = (e: ResultadoSenha, f: FormData) => Promise<ResultadoSenha>;

/** Mostra a senha provisória UMA vez, com botão de copiar a mensagem pronta para mandar à pessoa. */
function CaixaSenha({ r }: { r: ResultadoSenha }) {
  const [copiado, setCopiado] = useState(false);
  if (!r) return null;
  if (!r.ok) return <p role="status" className="mt-3 text-sm text-coral-600">{r.mensagem}</p>;
  if (!r.senha) return <p role="status" className="mt-3 text-sm text-verde-600">{r.mensagem}</p>;
  const texto = `Seu acesso ao sistema do Bliss:\nE-mail: ${r.email}\nSenha provisória: ${r.senha}\nNo primeiro acesso o sistema vai pedir para você criar a sua própria senha.`;
  return (
    <div role="status" className="mt-3 rounded-xl border-2 border-dashed border-sol-400 bg-sol-400/10 p-4 text-sm">
      <p className="font-semibold text-agua-900">{r.mensagem}</p>
      <p className="mt-1 text-agua-900/70">Senha provisória (aparece só agora — passe para a pessoa pessoalmente ou por mensagem):</p>
      <p className="num mt-2 select-all rounded-lg bg-white px-3 py-2 text-center text-lg font-bold tracking-wide text-agua-900" data-senha>{r.senha}</p>
      <button
        type="button"
        className="botao-sec mt-2 w-full"
        onClick={async () => { await navigator.clipboard.writeText(texto); setCopiado(true); }}
      >
        {copiado ? "✓ Copiado" : "Copiar mensagem com e-mail e senha"}
      </button>
    </div>
  );
}

export function FormNovoUsuario() {
  const [estado, executar, pendente] = useActionState(criarUsuario as Acao, null);
  const [, iniciar] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado?.ok) ref.current?.reset(); }, [estado]);
  return (
    <div>
      <form
        ref={ref}
        className="grid items-end gap-3 md:grid-cols-[1.2fr_1.2fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          const dados = new FormData(e.currentTarget);
          iniciar(() => executar(dados));
        }}
      >
        <div>
          <label className="rotulo" htmlFor="novo-nome">Nome</label>
          <input id="novo-nome" name="nome" required maxLength={120} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="novo-email">E-mail (login)</label>
          <input id="novo-email" name="email" type="email" required maxLength={200} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="novo-papel">Papel</label>
          <select id="novo-papel" name="papel" defaultValue="operador" className="campo">
            <option value="operador">Caixa</option>
            <option value="gerente">Gerente</option>
            <option value="contador">Contador</option>
            <option value="admin">Administrador</option>
          </select>
        </div>
        <button className="botao" disabled={pendente}>{pendente ? "Criando…" : "Criar usuário"}</button>
      </form>
      <CaixaSenha r={estado} />
    </div>
  );
}

export function AcoesUsuario({ id, email }: { id: string; email: string }) {
  const [rSenha, execSenha, pSenha] = useActionState(redefinirSenha as Acao, null);
  const [r2fa, exec2fa, p2fa] = useActionState(resetar2FA as Acao, null);
  const [, iniciar] = useTransition();
  const disparar = (fn: (f: FormData) => void, pergunta: string) => {
    if (!confirm(pergunta)) return;
    const f = new FormData();
    f.set("id", id);
    f.set("email", email);
    iniciar(() => fn(f));
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="botao-sec !py-1.5 text-xs"
          disabled={pSenha}
          onClick={() => disparar(execSenha, "Gerar uma nova senha provisória? A senha atual dessa pessoa deixa de funcionar e ela sai de todos os aparelhos.")}
        >
          🔑 Redefinir senha
        </button>
        {(
          <button
            type="button"
            className="botao-sec !py-1.5 text-xs"
            disabled={p2fa}
            onClick={() => disparar(exec2fa, "Resetar o 2FA? Use quando a pessoa trocou ou perdeu o celular. Ela vai cadastrar de novo no próximo acesso.")}
          >
            📱 Resetar 2FA
          </button>
        )}
      </div>
      <CaixaSenha r={rSenha} />
      <CaixaSenha r={r2fa} />
    </div>
  );
}

export function Interruptor2FA({ ligado, acao }: { ligado: boolean; acao: (f: FormData) => Promise<void> }) {
  return (
    <form
      action={acao}
      onSubmit={(e) => {
        const msg = ligado
          ? "Desligar o 2FA? O acesso passa a depender só da senha."
          : "Ligar o 2FA? Administrador, gerente e contador vão precisar do app Google Authenticator no celular. Você mesmo vai cadastrar o seu logo em seguida.";
        if (!confirm(msg)) e.preventDefault();
      }}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${ligado ? "border-verde-500/30 bg-verde-500/5" : "border-sol-400/50 bg-sol-400/10"}`}
    >
      <input type="hidden" name="exigir" value={ligado ? "false" : "true"} />
      <div className="text-sm">
        <p className="font-semibold text-agua-900">
          🔐 Verificação em duas etapas (2FA): {ligado ? <span className="text-verde-600">LIGADA</span> : <span className="text-sol-500">DESLIGADA</span>}
        </p>
        <p className="text-xs text-agua-900/60">
          {ligado
            ? "Admin, gerente e contador entram com senha + código do celular."
            : "O acesso depende só da senha. Recomendado ligar quando todos tiverem o app Google Authenticator no celular."}
        </p>
      </div>
      <button className={ligado ? "botao-sec" : "botao"}>{ligado ? "Desligar" : "Ligar 2FA"}</button>
    </form>
  );
}
