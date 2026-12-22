/** Ícones de traço fino, no mesmo estilo em todo o sistema. */
const TRACOS: Record<string, React.ReactNode> = {
  painel: (<><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></>),
  caixa: (<><rect x="2.5" y="6" width="19" height="12" rx="3" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9.5v5M18 9.5v5" /></>),
  despesa: (<><path d="M6 3.5h12v17l-3-1.8-3 1.8-3-1.8-3 1.8z" /><path d="M9.5 8.5h5M9.5 12.5h5" /></>),
  equipe: (<><circle cx="9" cy="8.5" r="3.5" /><path d="M2.5 20c0-3.3 2.9-5.8 6.5-5.8s6.5 2.5 6.5 5.8" /><circle cx="17.5" cy="9.5" r="2.5" /><path d="M17.5 14.6c2.4.3 4 2.3 4 4.9" /></>),
  chave: (<><circle cx="8" cy="15.5" r="4" /><path d="M11 12.5 20 3.5M16.5 7l3 3M14 9.5l2 2" /></>),
  historico: (<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>),
  conta: (<><circle cx="12" cy="8" r="4" /><path d="M4 20.5c0-3.9 3.6-6.8 8-6.8s8 2.9 8 6.8" /></>),
  sair: (<><path d="M14.5 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M9.5 16 5.5 12l4-4M5.5 12h10" /></>),
  mais: (<><circle cx="5.5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="18.5" cy="12" r="1.3" /></>),
  baixar: <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14" />,
  esq: <path d="m14.5 6-6 6 6 6" />,
  dir: <path d="m9.5 6 6 6-6 6" />,
  boleto: (<><rect x="2.5" y="5" width="19" height="14" rx="3" /><path d="M6.5 9v6M9.5 9v6M12 9v6M14.5 9v4M17.5 9v6" /></>),
  estoque: (<><path d="M3.5 8 12 3.5 20.5 8v8L12 20.5 3.5 16z" /><path d="M3.5 8 12 12.5 20.5 8M12 12.5v8" /></>),
  banco: (<><path d="M3.5 9 12 4l8.5 5" /><path d="M5.5 9.5v7M10 9.5v7M14 9.5v7M18.5 9.5v7M3.5 19.5h17" /></>),
  calendario: (<><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>),
};

export function Icone({ nome, className = "h-6 w-6" }: { nome: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {TRACOS[nome]}
    </svg>
  );
}
