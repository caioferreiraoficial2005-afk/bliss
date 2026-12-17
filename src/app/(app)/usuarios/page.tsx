import { exigir, NOME_PAPEL, type Papel } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";
import { dataBR } from "@/lib/formato";
import { Aviso, Titulo } from "@/components/ui";
import { Formulario } from "@/components/formularios";
import { salvarUsuario } from "./actions";

export const metadata = { title: "Usuários" };

const O_QUE_FAZ: Record<Papel, string> = {
  admin: "Tudo: lança, edita, vê salários, libera usuários e vê o histórico. 2FA obrigatório.",
  gerente: "Lança e edita faturamento e despesas. Não vê salários. 2FA obrigatório.",
  operador: "Caixa: lança o faturamento de hoje/ontem e corrige o próprio lançamento por 12h.",
  contador: "Só consulta (inclusive folha) e abre as notas fiscais. 2FA obrigatório.",
};

export default async function Usuarios() {
  const s = await exigir("admin");
  const supabase = await criarCliente();
  const { data } = await supabase.from("perfis").select("id, nome, email, papel, ativo, criado_em").order("ativo").order("criado_em");
  const perfis = data ?? [];

  return (
    <>
      <Titulo titulo="Usuários" sub="Quem pode entrar no sistema e o que cada um pode fazer" />

      <div className="mb-6 grid gap-3 md:grid-cols-2">
        {(Object.keys(O_QUE_FAZ) as Papel[]).map((p) => (
          <div key={p} className="cartao p-4 text-sm">
            <p className="font-semibold text-agua-900">{NOME_PAPEL[p]}</p>
            <p className="text-agua-900/65">{O_QUE_FAZ[p]}</p>
          </div>
        ))}
      </div>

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
            <p className="mt-2 text-xs text-agua-900/45">
              Criado em {dataBR(u.criado_em)}{u.id === s.id ? " · é você" : ""}{!u.ativo ? " · aguardando liberação" : ""}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-6">
        <Aviso>
          <b>Para adicionar alguém:</b> crie o acesso no painel do Supabase (Authentication → Users → Add user, com e-mail e
          senha forte). A conta aparece aqui <b>bloqueada</b>; escolha o papel, marque &quot;Ativo&quot; e salve. Para tirar o
          acesso de alguém, desmarque &quot;Ativo&quot; — a pessoa perde o acesso na hora.
        </Aviso>
      </div>
    </>
  );
}
