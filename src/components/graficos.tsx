"use client";

import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const COR = { agua: "#12a6c2", aguaEscura: "#116a82", sol: "#fbbf47", coral: "#ef5b4c", verde: "#16a37a", areia: "#e8dcc6" };
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const k = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil` : String(v));

const tooltip = {
  contentStyle: { borderRadius: 12, border: "1px solid #e8dcc6", fontSize: 12 },
  formatter: (v: unknown) => brl(Number(v)),
};

export function GraficoMensal({ dados }: { dados: { mes: string; faturamento: number; despesas: number; lucro: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#f4eee3" vertical={false} />
        <XAxis dataKey="mes" tickLine={false} axisLine={false} fontSize={12} />
        <YAxis tickFormatter={k} tickLine={false} axisLine={false} fontSize={11} width={52} />
        <Tooltip {...tooltip} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="faturamento" name="Faturamento" fill={COR.agua} radius={[6, 6, 0, 0]} />
        <Bar dataKey="despesas" name="Despesas" fill={COR.areia} radius={[6, 6, 0, 0]} />
        <Line dataKey="lucro" name="Lucro" stroke={COR.aguaEscura} strokeWidth={3} dot={{ r: 4 }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function GraficoSemana({ dados }: { dados: { dia: string; media: number; dias: number }[] }) {
  const max = Math.max(...dados.map((d) => d.media), 1);
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#f4eee3" vertical={false} />
        <XAxis dataKey="dia" tickLine={false} axisLine={false} fontSize={12} />
        <YAxis tickFormatter={k} tickLine={false} axisLine={false} fontSize={11} width={52} />
        <Tooltip {...tooltip} labelFormatter={(l, p) => `${l} · ${p?.[0]?.payload?.dias ?? 0} dia(s) aberto(s)`} />
        <Bar dataKey="media" name="Média por dia" radius={[6, 6, 0, 0]}>
          {dados.map((d) => (
            <Cell key={d.dia} fill={d.media >= max * 0.6 ? COR.agua : d.media >= max * 0.2 ? COR.sol : COR.coral} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GraficoDiario({ dados }: { dados: { dia: string; dayUse: number; cozinhaBar: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#f4eee3" vertical={false} />
        <XAxis dataKey="dia" tickLine={false} axisLine={false} fontSize={11} />
        <YAxis tickFormatter={k} tickLine={false} axisLine={false} fontSize={11} width={52} />
        <Tooltip {...tooltip} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="dayUse" name="Day use" stackId="a" fill={COR.agua} />
        <Bar dataKey="cozinhaBar" name="Cozinha/bar" stackId="a" fill={COR.sol} radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
