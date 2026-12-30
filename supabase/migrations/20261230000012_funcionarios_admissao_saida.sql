-- Quando a pessoa entrou e quando saiu. Assim o sistema sabe quem trabalhou em cada mês,
-- e desligar alguém em janeiro não muda nada na folha de dezembro.
alter table public.funcionarios
  add column data_admissao date check (data_admissao between date '2000-01-01' and date '2100-12-31'),
  add column data_saida    date check (data_saida between date '2000-01-01' and date '2100-12-31');
alter table public.funcionarios
  add constraint funcionarios_saida_depois_admissao check (data_saida is null or data_admissao is null or data_saida >= data_admissao);
comment on column public.funcionarios.data_saida is 'Último dia de trabalho (desligamento). Vazio = continua na equipe.';
