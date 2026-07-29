import type { APIRoute } from "astro";
import { consumeRecoveryToken } from "../../../lib/recovery-token";
import { createServiceSupabase } from "../../../lib/supabase-admin";

export const prerender = false;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export const POST: APIRoute = async ({ request }) => {
  const admin = createServiceSupabase();
  if (!admin) return json({ ok: false, error: "Servidor sin service role." }, 503);

  let body: { token?: string; password?: string };
  try {
    body = (await request.json()) as { token?: string; password?: string };
  } catch {
    return json({ ok: false, error: "Petición inválida." }, 400);
  }

  const token = body.token ?? "";
  const password = body.password ?? "";
  if (!token || password.length < 8) {
    return json({ ok: false, error: "Contraseña de al menos 8 caracteres y token válidos." }, 400);
  }

  const parsed = await consumeRecoveryToken(token);
  if (!parsed.ok) return json({ ok: false, error: parsed.error }, 401);

  const { data: userData, error: userError } = await admin.auth.admin.getUserById(parsed.userId);
  if (userError || !userData.user?.email) {
    return json({ ok: false, error: "Usuario no encontrado." }, 404);
  }

  const { error: updateError } = await admin.auth.admin.updateUserById(parsed.userId, {
    password,
  });
  if (updateError) {
    return json({ ok: false, error: updateError.message }, 500);
  }

  return json({
    ok: true,
    email: userData.user.email,
    message: "Contraseña actualizada. Ya puedes entrar.",
  });
};
