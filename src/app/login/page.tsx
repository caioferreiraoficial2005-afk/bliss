import { redirect } from "next/navigation";
import { lerSessao } from "@/lib/auth";
import { FormLogin } from "./form-login";

export const metadata = { title: "Entrar" };

// Imagens em /public. Ligue cada uma quando o arquivo existir.
const IMAGENS = { fundo: true, fundoCelular: true, logo: true };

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

  const { fundo, fundoCelular } = IMAGENS;
  const logo = IMAGENS.logo ? "/logo-bliss.png" : "/logo-simbolo.png";

  return (
    <main className="relative grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(420px,36%)]">
      {/* Foto: ocupa o lado esquerdo no computador e o fundo inteiro no celular */}
      <div className="fixed inset-0 overflow-hidden bg-agua-900 lg:relative lg:inset-auto lg:m-3 lg:rounded-[28px]">
        {fundo && (
          <picture>
            {fundoCelular && <source media="(max-width: 1023px)" srcSet="/login-fundo-celular.jpg" />}
            <img src="/login-fundo.jpg" alt="" className="h-full w-full object-cover" />
          </picture>
        )}
        <div className="absolute inset-0 bg-black/10 lg:bg-transparent lg:bg-gradient-to-t lg:from-black/45 lg:via-black/5 lg:to-transparent" />
        <p className="absolute bottom-8 left-8 hidden text-2xl font-semibold tracking-tight text-white lg:block">
          Bliss Aqua Clube
          <span className="block text-sm font-normal text-white/70">Gestão do parque</span>
        </p>
      </div>

      <div className="relative flex min-h-dvh items-center justify-center p-5 lg:min-h-0 lg:p-10">
        <div className="w-full max-w-sm rounded-[28px] border border-white/50 bg-white/55 p-7 shadow-[0_20px_60px_rgba(0,0,0,0.22)] backdrop-blur-2xl backdrop-saturate-150 lg:border-0 lg:bg-white lg:p-0 lg:shadow-none lg:backdrop-blur-none lg:backdrop-saturate-100">
          <img src={logo} alt="Bliss" className="mb-6 h-28 w-auto" />
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-agua-900">Entrar</h1>
          <p className="mb-6 mt-1 text-sm text-agua-900/60">Acesso restrito à equipe do Bliss.</p>
          {aviso && <p className="mb-4 rounded-2xl bg-agua-50 px-4 py-3 text-sm text-agua-900">{aviso}</p>}
          <FormLogin voltar={p.voltar} />
        </div>
      </div>
    </main>
  );
}
