import { NextResponse } from "next/server";
import { lerSessao } from "@/lib/auth";
import { criarCliente } from "@/lib/supabase/server";

/**
 * Abre o arquivo da nota fiscal. O bucket é privado: geramos um link que vale 60 segundos,
 * e só para quem tem permissão de ver a despesa (o RLS confere).
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await lerSessao();
  if (!s || ((s.precisa2FA || s.temFator) && s.nivel !== "aal2") || !["admin", "gerente", "contador"].includes(s.papel)) {
    return new NextResponse("Sem permissão", { status: 403 });
  }
  const { id } = await params;
  if (!/^\d+$/.test(id)) return new NextResponse("Não encontrado", { status: 404 });

  const supabase = await criarCliente();
  const { data } = await supabase.from("despesas").select("anexo_path").eq("id", Number(id)).maybeSingle();
  if (!data?.anexo_path) return new NextResponse("Não encontrado", { status: 404 });

  const { data: link } = await supabase.storage.from("notas").createSignedUrl(data.anexo_path, 60);
  if (!link?.signedUrl) return new NextResponse("Não encontrado", { status: 404 });
  return NextResponse.redirect(link.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
