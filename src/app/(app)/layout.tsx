import { exigir, NOME_PAPEL, type Papel } from "@/lib/auth";
import { Menu } from "@/components/menu-lateral";
import { AvisoProvider } from "@/components/aviso-desfazer";

export const dynamic = "force-dynamic";

export type ItemMenu = { href: string; rotulo: string; curto: string; icone: string; papeis: Papel[] };

const MENU: ItemMenu[] = [
  { href: "/", rotulo: "Painel", curto: "Painel", icone: "painel", papeis: ["admin", "gerente", "contador"] },
  { href: "/faturamento", rotulo: "Faturamento", curto: "Faturamento", icone: "caixa", papeis: ["admin", "gerente", "contador", "operador"] },
  { href: "/despesas", rotulo: "Despesas", curto: "Despesas", icone: "despesa", papeis: ["admin", "gerente", "contador"] },
  { href: "/a-pagar", rotulo: "Contas a pagar", curto: "A pagar", icone: "boleto", papeis: ["admin", "gerente", "contador"] },
  { href: "/estoque", rotulo: "Estoque", curto: "Estoque", icone: "estoque", papeis: ["admin", "gerente", "contador"] },
  { href: "/banco", rotulo: "Banco e caixa", curto: "Banco", icone: "banco", papeis: ["admin", "contador"] },
  { href: "/folha", rotulo: "Funcionários e folha", curto: "Folha", icone: "equipe", papeis: ["admin", "contador"] },
  { href: "/usuarios", rotulo: "Usuários", curto: "Usuários", icone: "chave", papeis: ["admin"] },
  { href: "/auditoria", rotulo: "Histórico", curto: "Histórico", icone: "historico", papeis: ["admin"] },
];

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const s = await exigir();
  const itens = MENU.filter((i) => i.papeis.includes(s.papel));
  return (
    <div className="min-h-dvh lg:pl-[116px]">
      <Menu itens={itens} nome={s.nome} papel={NOME_PAPEL[s.papel]} />
      <AvisoProvider>
        <main className="mx-auto w-full max-w-[1180px] px-4 pb-32 pt-6 sm:px-8 lg:pb-14 lg:pt-9">{children}</main>
      </AvisoProvider>
    </div>
  );
}
