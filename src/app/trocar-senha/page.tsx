import { redirect } from "next/navigation";
import { EXIGE_2FA, lerSessao } from "@/lib/auth";
import { sair } from "@/app/login/actions";
import { Formulario } from "@/components/formularios";
import { CamposSenha } from "@/components/campos-senha";
import { trocarProvisoria } from "./actions";

export const metadata = { title: "Crie sua senha" };

export default async function TrocarSenha() {
  const s = await lerSessao();
  if (!s) redirect("/login?bloqueado=1");
  if (EXIGE_2FA.includes(s.papel) && s.nivel !== "aal2") redirect("/2fa");
  if (!s.trocarSenha) redirect("/");

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-agua-100 to-areia-50 px-4">
      <div className="cartao w-full max-w-md p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-agua-600">Primeiro acesso</p>
        <h1 className="mt-1 text-xl font-bold text-agua-900">Crie a sua senha, {s.nome.split(" ")[0]}</h1>
        <p className="mt-2 text-sm text-agua-900/70">
          Você entrou com uma senha provisória. Agora escolha uma senha <b>só sua</b>, que você lembre — ninguém mais
          (nem o administrador) vai saber qual é.
        </p>
        <Formulario acao={trocarProvisoria} rotuloBotao="Salvar minha senha" className="mt-4">
          <CamposSenha />
        </Formulario>
        <form action={sair} className="mt-6 text-center">
          <button className="text-xs text-agua-900/50 underline hover:text-agua-900">Sair</button>
        </form>
      </div>
    </main>
  );
}
