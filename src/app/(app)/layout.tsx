import { exigir, NOME_PAPEL, type Papel } from "@/lib/auth";
import { sair, sairDeTodos } from "@/app/login/actions";
import { MenuLateral } from "@/components/menu-lateral";

export const dynamic = "force-dynamic";

export type ItemMenu = { href: string; rotulo: string; icone: string; papeis: Papel[] };

const MENU: ItemMenu[] = [
  { href: "/", rotulo: "Painel", icone: "painel", papeis: ["admin", "gerente", "contador"] },
  { href: "/faturamento", rotulo: "Faturamento", icone: "caixa", papeis: ["admin", "gerente", "contador", "operador"] },
  { href: "/despesas", rotulo: "Despesas", icone: "despesa", papeis: ["admin", "gerente", "contador"] },
  { href: "/folha", rotulo: "Funcionários e folha", icone: "equipe", papeis: ["admin", "contador"] },
  { href: "/usuarios", rotulo: "Usuários", icone: "chave", papeis: ["admin"] },
  { href: "/auditoria", rotulo: "Histórico", icone: "historico", papeis: ["admin"] },
  { href: "/conta", rotulo: "Minha conta", icone: "conta", papeis: ["admin", "gerente", "contador", "operador"] },
];

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const s = await exigir();
  const itens = MENU.filter((i) => i.papeis.includes(s.papel));

  return (
    <div className="min-h-dvh lg:flex">
      <MenuLateral itens={itens}>
        <div className="border-t border-white/10 p-4 text-sm">
          <p className="font-semibold text-white">{s.nome}</p>
          <p className="text-xs text-agua-100/70">{NOME_PAPEL[s.papel]}{s.nivel === "aal2" ? " · 2FA ✓" : ""}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <form action={sair}>
              <button className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20">Sair</button>
            </form>
            <form action={sairDeTodos}>
              <button className="rounded-lg px-2 py-1.5 text-xs text-agua-100/70 hover:text-white" title="Encerra a sessão em todos os aparelhos">
                Sair de todos os aparelhos
              </button>
            </form>
          </div>
        </div>
      </MenuLateral>
      <main className="min-w-0 flex-1 px-4 pb-16 pt-6 sm:px-8">{children}</main>
    </div>
  );
}
