-- =====================================================================
-- Notas fiscais de ENTRADA (o que fornecedores mandam: Ambev, Atacadão…)
-- Cada despesa pode ter número da nota, chave de 44 dígitos e o arquivo
-- (PDF/XML/foto) guardado num bucket PRIVADO.
-- Emissão de nota para cliente (NFC-e/NFS-e) NÃO é feita aqui.
-- =====================================================================

alter table public.despesas
  add column numero_nota text check (char_length(numero_nota) <= 30),
  add column chave_nfe   text check (chave_nfe ~ '^[0-9]{44}$'),
  add column anexo_path  text check (char_length(anexo_path) <= 300);

comment on column public.despesas.chave_nfe is 'Chave de acesso da NF-e (44 dígitos) — permite consultar a nota na SEFAZ.';
comment on column public.despesas.anexo_path is 'Caminho do arquivo no bucket privado "notas".';

create unique index despesas_chave_nfe_unica on public.despesas (chave_nfe)
  where chave_nfe is not null and excluido_em is null;

-- Bucket privado: só PDF, XML e imagem, até 10 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('notas', 'notas', false, 10485760,
        array['application/pdf', 'application/xml', 'text/xml', 'image/jpeg', 'image/png', 'image/webp']);

create policy "notas: ler" on storage.objects for select to authenticated
  using (bucket_id = 'notas' and privado.pode('admin', 'gerente', 'contador'));
create policy "notas: enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'notas' and privado.pode('admin', 'gerente'));
-- Sem policy de update/delete: arquivo de nota enviado não é trocado nem apagado pela API.
