"use client";

import { useActionState, useState, useTransition } from "react";
import { iniciarCadastro, verificarCodigo, type EstadoCadastro } from "./actions";

function CampoCodigo({ fatorId, voltar }: { fatorId?: string; voltar: string }) {
  const [estado, acao, pendente] = useActionState(verificarCodigo, null);
  return (
    <form action={acao} className="mt-4 space-y-3">
      {fatorId && <input type="hidden" name="fatorId" value={fatorId} />}
      <input type="hidden" name="voltar" value={voltar} />
      <input
        name="codigo"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        placeholder="000 000"
        autoFocus
        required
        className="campo num text-center text-2xl tracking-[0.4em]"
      />
      {estado?.erro && <p role="alert" className="rounded-xl bg-coral-500/10 px-3 py-2 text-sm text-coral-600">{estado.erro}</p>}
      <button className="botao w-full" disabled={pendente}>{pendente ? "Conferindo…" : "Confirmar"}</button>
    </form>
  );
}

export function Verificar2FA({ voltar }: { voltar: string }) {
  return <CampoCodigo voltar={voltar} />;
}

export function Cadastro2FA({ voltar }: { voltar: string }) {
  const [dados, setDados] = useState<EstadoCadastro>(null);
  const [pendente, iniciar] = useTransition();

  if (!dados || "erro" in dados) {
    return (
      <div className="mt-4 space-y-3">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-agua-900/80">
          <li>Instale o <b>Google Authenticator</b> (ou Authy / Microsoft Authenticator) no celular.</li>
          <li>Clique no botão abaixo e escaneie o QR code com o app.</li>
          <li>Digite o código de 6 números que aparecer.</li>
        </ol>
        {dados && "erro" in dados && <p className="text-sm text-coral-600">{dados.erro}</p>}
        <button className="botao w-full" disabled={pendente} onClick={() => iniciar(async () => setDados(await iniciarCadastro()))}>
          {pendente ? "Gerando…" : "Gerar QR code"}
        </button>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <div className="flex justify-center rounded-2xl border border-areia-200 bg-white p-4">
        {/* QR vem do Supabase como SVG em data URL */}
        <img src={dados.qr} alt="QR code para o app autenticador" className="h-48 w-48" />
      </div>
      <details className="mt-2 text-xs text-agua-900/60">
        <summary className="cursor-pointer">Não consegue escanear? Digite a chave</summary>
        <code className="mt-1 block break-all rounded-lg bg-areia-100 p-2 text-agua-900">{dados.segredo}</code>
      </details>
      <CampoCodigo fatorId={dados.fatorId} voltar={voltar} />
    </div>
  );
}
