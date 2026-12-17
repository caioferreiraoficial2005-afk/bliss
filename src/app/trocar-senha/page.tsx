import { redirect } from "next/navigation";
import { lerSessao } from "@/lib/auth";
import { sair } from "@/app/login/actions";
import { Formulario } from "@/components/formularios";
import { CamposSenha } from "@/components/campos-senha";
import { trocarProvisoria } from "./actions";

export const metadata = { title: "Crie sua senha" };

export default async function TrocarSenha() {
  const s = await lerSessao();
  if (!s) redirect("/login?bloqueado=1");
  if ((s.precisa2FA || s.temFator) && s.nivel !== "aal2") redirect("/2fa");
  if (!s.trocarSenha) redirect("/");

  return (
    <main className="flex min-h-dvh items-center justify-center bg-areia-100 px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-[0_12px_40px_rgba(0,0,0,0.08)]">
        <p className="text-sm font-medium text-agua-600">Primeiro acesso</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-agua-900">Crie a sua senha, {s.nome.split(" ")[0]}</h1>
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
