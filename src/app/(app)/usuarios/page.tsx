import { exigir, NOME_PAPEL, type Papel } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { dataBR } from "@/lib/formato";
import { Titulo } from "@/components/ui";
import { Formulario } from "@/components/formularios";
import { definir2FA, salvarUsuario } from "./actions";
import { AcoesUsuario, FormNovoUsuario, Interruptor2FA } from "./componentes";

export const metadata = { title: "Usuários" };

const O_QUE_FAZ: Record<Papel, string> = {
  admin: "Tudo: lança, edita, vê salários, cria usuários e vê o histórico. 2FA quando ligado.",
  gerente: "Lança e edita faturamento e despesas. Não vê salários. 2FA quando ligado.",
  operador: "Caixa: lança o faturamento de hoje/ontem e corrige o próprio lançamento por 12h.",
  contador: "Só consulta (inclusive folha) e abre as notas fiscais. 2FA quando ligado.",
};

export default async function Usuarios() {
  const s = await exigir("admin");
  const supabase = await criarCliente();
  const { data } = await supabase
    .from("perfis")
    .select("id, nome, email, papel, ativo, trocar_senha, criado_em")
    .order("ativo", { ascending: false })
    .order("criado_em");
  const perfis = (data ?? []).filter((u) => !u.email?.endsWith("@bliss.test") || u.ativo); // esconde contas de teste bloqueadas

  return (
    <>
      <Titulo titulo="Usuários" sub="Quem pode entrar no sistema e o que cada um pode fazer" />

      <div className="mb-6"><Interruptor2FA ligado={s.exige2FA} acao={definir2FA} /></div>

      <section className="cartao mb-6 border-agua-200 p-5">
        <h2 className="font-semibold text-agua-900">➕ Novo usuário</h2>
        <p className="mb-3 text-xs text-agua-900/55">
          O sistema gera uma senha provisória. Passe para a pessoa — no primeiro acesso ela é obrigada a criar a própria senha.
        </p>
        <FormNovoUsuario />
      </section>

      <div className="space-y-3">
        {perfis.map((u) => (
          <div key={u.id} className={`cartao p-4 ${u.ativo ? "" : "border-sol-400/60 bg-sol-400/5"}`}>
            <Formulario acao={salvarUsuario} limparAoSalvar={false}>
              <input type="hidden" name="id" value={u.id} />
              <div className="grid items-end gap-3 md:grid-cols-[1.2fr_1.2fr_1fr_auto]">
                <div>
                  <label className="rotulo">Nome</label>
                  <input name="nome" defaultValue={u.nome} maxLength={120} className="campo" />
                </div>
                <div>
                  <p className="rotulo">E-mail</p>
                  <p className="truncate py-2 text-sm text-agua-900/70">{u.email}</p>
                </div>
                <div>
                  <label className="rotulo">Papel</label>
                  <select name="papel" defaultValue={u.papel} className="campo" disabled={u.id === s.id}>
                    {(Object.keys(NOME_PAPEL) as Papel[]).map((p) => <option key={p} value={p}>{NOME_PAPEL[p]}</option>)}
                  </select>
                  {u.id === s.id && <input type="hidden" name="papel" value={u.papel} />}
                </div>
                <label className="flex items-center gap-2 pb-2 text-sm">
                  <input type="checkbox" name="ativo" defaultChecked={u.ativo} disabled={u.id === s.id} className="h-4 w-4 accent-agua-600" />
                  {u.ativo ? "Ativo" : "Bloqueado"}
                  {u.id === s.id && <input type="hidden" name="ativo" value="true" />}
                </label>
              </div>
            </Formulario>
            <div className="mt-3 flex flex-wrap items-start justify-between gap-3 border-t border-areia-100 pt-3">
              <p className="text-xs text-agua-900/45">
                Criado em {dataBR(u.criado_em)}
                {u.id === s.id ? " · é você" : ""}
                {u.trocar_senha ? " · ainda com senha provisória" : ""}
              </p>
              {u.id !== s.id && <AcoesUsuario id={u.id} email={u.email ?? ""} />}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-3 md:grid-cols-2">
        {(Object.keys(O_QUE_FAZ) as Papel[]).map((p) => (
          <div key={p} className="rounded-xl border border-areia-200 bg-white/60 p-3 text-xs">
            <p className="font-semibold text-agua-900">{NOME_PAPEL[p]}</p>
            <p className="text-agua-900/65">{O_QUE_FAZ[p]}</p>
          </div>
        ))}
      </div>
    </>
  );
}
