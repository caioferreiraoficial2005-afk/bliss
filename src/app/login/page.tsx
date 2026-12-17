import { redirect } from "next/navigation";
import { lerSessao } from "@/lib/auth";
import { FormLogin } from "./form-login";

export const metadata = { title: "Entrar" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const p = await searchParams;
  // Já logado com sessão válida de verdade (checada no servidor) → vai para o sistema.
  if (!p.bloqueado && !p.expirou && (await lerSessao())) redirect("/");
  const aviso = p.expirou
    ? "Sua sessão expirou depois de 2 horas sem uso. Entre de novo."
    : p.bloqueado
      ? "Sua sessão foi encerrada. Entre de novo. (Se não conseguir, fale com o administrador.)"
      : p["saiu-de-todos"]
        ? "Você saiu de todos os aparelhos."
        : null;

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-gradient-to-b from-agua-100 via-agua-50 to-areia-50 px-4">
      <Ondas />
      <div className="relative w-full max-w-sm">
        <div className="mb-8 text-center">
          <img src="/icone.svg" alt="" className="mx-auto mb-3 h-14 w-14" />
          <h1 className="text-3xl font-bold tracking-tight text-agua-900">Bliss</h1>
          <p className="text-sm text-agua-900/60">Gestão do parque</p>
        </div>
        <div className="cartao p-6">
          {aviso && (
            <p className="mb-4 rounded-xl bg-sol-400/15 px-3 py-2 text-sm text-agua-900">{aviso}</p>
          )}
          <FormLogin voltar={p.voltar} />
        </div>
        <p className="mt-6 text-center text-xs text-agua-900/45">
          Acesso restrito. Toda ação fica registrada.
        </p>
      </div>
    </main>
  );
}

function Ondas() {
  return (
    <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-48 w-full text-agua-200/60" viewBox="0 0 1440 200" preserveAspectRatio="none" aria-hidden>
      <path fill="currentColor" d="M0 80c120-40 240-40 360 0s240 40 360 0 240-40 360 0 240 40 360 0v120H0z" />
      <path fill="currentColor" opacity=".6" d="M0 120c120-40 240-40 360 0s240 40 360 0 240-40 360 0 240 40 360 0v80H0z" />
    </svg>
  );
}
