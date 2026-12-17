"use client";

import { useEffect, useRef, useState } from "react";

/** Campos de nova senha com checklist ao vivo. */
export function CamposSenha({ pedirAtual = false }: { pedirAtual?: boolean }) {
  const [nova, setNova] = useState("");
  const [conf, setConf] = useState("");
  const [ver, setVer] = useState(false);
  const regras = [
    { ok: nova.length >= 10, txt: "10 caracteres ou mais" },
    { ok: /[A-Za-z]/.test(nova), txt: "pelo menos uma letra" },
    { ok: /[0-9]/.test(nova), txt: "pelo menos um número" },
    { ok: nova.length > 0 && nova === conf, txt: "as duas senhas iguais" },
  ];
  const tipo = ver ? "text" : "password";
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // quando o formulário é limpo depois de salvar, zera também o checklist
    const form = ref.current?.closest("form");
    const limpar = () => { setNova(""); setConf(""); };
    form?.addEventListener("reset", limpar);
    return () => form?.removeEventListener("reset", limpar);
  }, []);

  return (
    <div ref={ref} className="space-y-3">
      {pedirAtual && (
        <div>
          <label className="rotulo" htmlFor="atual">Senha atual</label>
          <input id="atual" name="atual" type={tipo} autoComplete="current-password" required className="campo" />
        </div>
      )}
      <div>
        <label className="rotulo" htmlFor="nova">Nova senha</label>
        <input id="nova" name="nova" type={tipo} autoComplete="new-password" required minLength={10} maxLength={72}
          value={nova} onChange={(e) => setNova(e.target.value)} className="campo" />
      </div>
      <div>
        <label className="rotulo" htmlFor="confirmacao">Repita a nova senha</label>
        <input id="confirmacao" name="confirmacao" type={tipo} autoComplete="new-password" required maxLength={72}
          value={conf} onChange={(e) => setConf(e.target.value)} className="campo" />
      </div>
      <label className="flex items-center gap-2 text-xs text-agua-900/60">
        <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} className="accent-agua-600" /> Mostrar senha
      </label>
      <ul className="grid grid-cols-2 gap-1 text-xs">
        {regras.map((r) => (
          <li key={r.txt} className={r.ok ? "text-verde-600" : "text-agua-900/45"}>{r.ok ? "✓" : "○"} {r.txt}</li>
        ))}
      </ul>
      <p className="text-xs text-agua-900/50">Dica: uma frase curta com um número fica forte e fácil de lembrar (não use datas de aniversário).</p>
    </div>
  );
}
