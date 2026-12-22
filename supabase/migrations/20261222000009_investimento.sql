-- Tipo de despesa "investimento" (infraestrutura): fica separado do custo da operação.
alter type public.tipo_despesa add value if not exists 'investimento';
