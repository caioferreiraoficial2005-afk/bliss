import { exigir, NOME_PAPEL } from "@/lib/auth";
import { Formulario } from "@/components/formularios";
import { CamposSenha } from "@/components/campos-senha";
import { Aviso, Titulo } from "@/components/ui";
import { trocarMinhaSenha } from "@/app/trocar-senha/actions";
import { sairDeTodos } from "@/app/login/actions";

export const metadata = { title: "Minha conta" };

export default async function Conta({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await exigir();
  const p = await searchParams;
  return (
    <>
      <Titulo titulo="Minha conta" sub={`${s.nome} · ${s.email} · ${NOME_PAPEL[s.papel]}`} />
      {p["senha-trocada"] && <div className="mb-4"><Aviso tipo="ok">Senha criada. A partir de agora, use a sua senha nova.</Aviso></div>}
      <div className="grid max-w-4xl gap-6 md:grid-cols-2">
        <section className="cartao p-5">
          <h2 className="mb-3 font-semibold text-agua-900">Trocar senha</h2>
          <Formulario acao={trocarMinhaSenha} rotuloBotao="Trocar senha">
            <CamposSenha pedirAtual />
          </Formulario>
          <p className="mt-3 text-xs text-agua-900/50">Ao trocar, você sai automaticamente dos outros aparelhos.</p>
        </section>
        <section className="cartao h-fit p-5 text-sm">
          <h2 className="mb-2 font-semibold text-agua-900">Segurança</h2>
          <p className={s.temFator ? "text-verde-600" : "text-agua-900/60"}>
            {s.temFator ? "Verificação em duas etapas ativa." : "Verificação em duas etapas não cadastrada."}
          </p>
          <p className="mt-3 text-xs text-agua-900/55">
            Trocou de celular ou perdeu o app? Peça ao administrador para <b>resetar o 2FA</b>. No próximo acesso você
            cadastra de novo.
          </p>
          <form action={sairDeTodos} className="mt-5 border-t border-black/5 pt-4">
            <button className="botao-sec">Sair de todos os aparelhos</button>
          </form>
        </section>
      </div>
    </>
  );
}
