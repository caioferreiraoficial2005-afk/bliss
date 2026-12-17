import { redirect } from "next/navigation";
import { lerSessao, NOME_PAPEL } from "@/lib/auth";
import { sair } from "@/app/login/actions";
import { Cadastro2FA, Verificar2FA } from "./telas";

export const metadata = { title: "Verificação em duas etapas" };

export default async function Pagina2FA({ searchParams }: { searchParams: Promise<{ voltar?: string }> }) {
  const { voltar = "/" } = await searchParams;
  const s = await lerSessao();
  if (!s) redirect("/login?bloqueado=1");

  const destino = voltar.startsWith("/") && !voltar.startsWith("//") ? voltar : "/";
  if (s.nivel === "aal2") redirect(destino);
  if (!s.precisa2FA && !s.temFator) redirect(destino); // 2FA desligado (ou papel que não precisa)

  return (
    <main className="flex min-h-dvh items-center justify-center bg-areia-100 px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-[0_12px_40px_rgba(0,0,0,0.08)]">
        <p className="text-sm font-medium text-agua-600">Verificação em duas etapas</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-agua-900">Olá, {s.nome.split(" ")[0]}</h1>
        {s.temFator ? (
          <>
            <p className="mt-2 text-sm text-agua-900/70">
              Abra o app autenticador no celular e digite o código de 6 números do <b>Bliss Gestão</b>.
            </p>
            <Verificar2FA voltar={destino} />
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-agua-900/70">
              Como <b>{NOME_PAPEL[s.papel]}</b>, você vê dados sensíveis. Por isso, além da senha, o acesso pede um
              código do celular. Configure uma vez só:
            </p>
            <Cadastro2FA voltar={destino} />
          </>
        )}
        <form action={sair} className="mt-6 text-center">
          <button className="text-xs text-agua-900/50 underline hover:text-agua-900">Sair</button>
        </form>
      </div>
    </main>
  );
}
