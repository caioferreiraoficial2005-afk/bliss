"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { criarCliente } from "@/lib/supabase/server";

export type EstadoCadastro = { qr: string; segredo: string; fatorId: string } | { erro: string } | null;
export type Estado2FA = { erro: string } | null;

function destinoSeguro(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "/";
  return s.startsWith("/") && !s.startsWith("//") && !s.includes("\\") ? s : "/";
}

/** Gera o QR code para cadastrar o app autenticador (Google Authenticator, Authy…). */
export async function iniciarCadastro(): Promise<EstadoCadastro> {
  const supabase = await criarCliente();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) redirect("/login");

  // limpa tentativas de cadastro que ficaram pela metade
  const { data: fatores } = await supabase.auth.mfa.listFactors();
  for (const f of fatores?.all ?? []) {
    if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `Celular ${new Date().toISOString().slice(0, 10)}`,
    issuer: "Bliss Gestão",
  });
  if (error || !data) return { erro: "Não foi possível gerar o QR code. Tente de novo." };
  return { qr: data.totp.qr_code, segredo: data.totp.secret, fatorId: data.id };
}

const codigo = z.string().regex(/^\d{6}$/, "O código tem 6 números.");

/** Confere o código de 6 dígitos (no cadastro ou no login). */
export async function verificarCodigo(_: Estado2FA, form: FormData): Promise<Estado2FA> {
  const c = codigo.safeParse(String(form.get("codigo") ?? "").replace(/\s/g, ""));
  if (!c.success) return { erro: c.error.issues[0].message };

  const supabase = await criarCliente();
  let fatorId = typeof form.get("fatorId") === "string" ? String(form.get("fatorId")) : "";
  if (!fatorId) {
    const { data } = await supabase.auth.mfa.listFactors();
    fatorId = data?.totp?.[0]?.id ?? "";
  }
  if (!fatorId) return { erro: "Nenhum autenticador cadastrado." };

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fatorId, code: c.data });
  if (error) {
    console.error("[2fa] falha na verificação:", error.status, error.code, error.message);
    if (error.status === 429) return { erro: "Muitas tentativas. Espere um pouco." };
    return { erro: "Código incorreto ou expirado. Confira o relógio do celular e tente de novo." };
  }
  redirect(destinoSeguro(form.get("voltar")));
}
