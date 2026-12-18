"use client";

import { useState } from "react";

/** Copia o código de barras do boleto para colar no app do banco. */
export function CopiarCodigo({ codigo }: { codigo: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-agua-600 ring-1 ring-black/5"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(codigo);
          setOk(true);
          setTimeout(() => setOk(false), 2500);
        } catch {
          prompt("Copie o código:", codigo);
        }
      }}
    >
      {ok ? "Copiado" : "Copiar código"}
    </button>
  );
}
