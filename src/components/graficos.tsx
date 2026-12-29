"use client";

import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const AZUL = "#0a66e0";
const AZUL_CLARO = "#a9cbff";
const CINZA = "#d2d2d7";
const PRETO = "#1d1d1f";
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const k = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil` : String(v));

const tooltip = {
  contentStyle: { borderRadius: 14, border: "none", boxShadow: "0 8px 30px rgba(0,0,0,0.12)", fontSize: 12, padding: "8px 12px" },
  cursor: { fill: "rgba(0,0,0,0.04)" },
  formatter: (v: unknown) => brl(Number(v)),
};
const eixo = { tickLine: false, axisLine: false, fontSize: 11, stroke: "#8e8e93" } as const;

export function GraficoMensal({ dados, comLucro }: { dados: { mes: string; dayUse: number; bar: number; outras: number; despesas: number; lucro: number }[]; comLucro: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={230}>
      <ComposedChart data={dados} margin={{ top: 14, right: 4, left: 0, bottom: 0 }} barGap={4}>
        <CartesianGrid stroke="#e5e5ea" vertical={false} />
        <XAxis dataKey="mes" {...eixo} fontSize={12} />
        <YAxis tickFormatter={k} {...eixo} width={50} />
        <Tooltip {...tooltip} />
        <Bar dataKey="dayUse" name="Day use" stackId="f" fill={AZUL} maxBarSize={34} />
        <Bar dataKey="bar" name="Bar e restaurante" stackId="f" fill={AZUL_CLARO} maxBarSize={34} />
        <Bar dataKey="outras" name="Outras receitas" stackId="f" fill="#d7e6ff" radius={[6, 6, 0, 0]} maxBarSize={34} />
        <Bar dataKey="despesas" name="Despesas" fill={CINZA} radius={[6, 6, 6, 6]} maxBarSize={34} />
        {comLucro && <Line dataKey="lucro" name="Lucro" stroke={PRETO} strokeWidth={2.5} dot={{ r: 3.5, fill: "#fff", strokeWidth: 2.5 }} />}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function GraficoSemana({ dados }: { dados: { dia: string; media: number; dias: number }[] }) {
  const max = Math.max(...dados.map((d) => d.media), 1);
  return (
    <ResponsiveContainer width="100%" height={230}>
      <BarChart data={dados} margin={{ top: 14, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#e5e5ea" vertical={false} />
        <XAxis dataKey="dia" {...eixo} fontSize={12} />
        <YAxis tickFormatter={k} {...eixo} width={50} />
        <Tooltip {...tooltip} labelFormatter={(l, p) => `${l} · ${p?.[0]?.payload?.dias ?? 0} dia(s) aberto(s)`} />
        <Bar dataKey="media" name="Média por dia" radius={[6, 6, 6, 6]} maxBarSize={38}>
          {dados.map((d) => <Cell key={d.dia} fill={d.media >= max * 0.5 ? AZUL : CINZA} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GraficoDiario({ dados }: { dados: { dia: string; dayUse: number; cozinhaBar: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={150}>
      <BarChart data={dados} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
        <XAxis dataKey="dia" {...eixo} interval="preserveStartEnd" />
        <Tooltip {...tooltip} />
        <Bar dataKey="dayUse" name="Day use" stackId="a" fill={AZUL} maxBarSize={22} />
        <Bar dataKey="cozinhaBar" name="Bar e restaurante" stackId="a" fill={AZUL_CLARO} radius={[5, 5, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}
