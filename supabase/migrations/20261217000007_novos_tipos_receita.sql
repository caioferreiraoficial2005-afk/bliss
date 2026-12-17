-- Novos tipos de "outras receitas" pedidos pelo Areski.
alter type public.tipo_receita add value if not exists 'pacote_grupos';
alter type public.tipo_receita add value if not exists 'cliente_recorrente';
