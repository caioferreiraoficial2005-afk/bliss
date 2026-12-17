import { redirect } from "next/navigation";
import { lerSessao, EXIGE_2FA, NOME_PAPEL } from "@/lib/auth";
import { sair } from "@/app/login/actions";
import { Cadastro2FA, Verificar2FA } from "./telas";

export const metadata = { title: "Verificação em duas etapas" };

export default async function Pagina2FA({ searchParams }: { searchParams: Promise<{ voltar?: string }> }) {
  const { voltar = "/" } = await searchParams;
  const s = await lerSessao();
  if (!s) redirect("/login?bloqueado=1");

  const destino = voltar.startsWith("/") && !voltar.startsWith("//") ? voltar : "/";
  if (s.nivel === "aal2") redirect(destino);
  const obrigatorio = EXIGE_2FA.includes(s.papel);
  if (!obrigatorio && !s.temFator) redirect(destino); // caixa: 2FA opcional

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-agua-100 to-areia-50 px-4">
      <div className="cartao w-full max-w-md p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-agua-600">Verificação em duas etapas</p>
        <h1 className="mt-1 text-xl font-bold text-agua-900">Olá, {s.nome.split(" ")[0]}</h1>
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
