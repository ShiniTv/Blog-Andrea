import type { APIRoute } from "astro";
import {
  type ChallengeType,
  verifyAnswerHash,
} from "../../../lib/recovery-crypto";
import { mintRecoveryToken } from "../../../lib/recovery-token";
import { clientIp, consumeIpQuota } from "../../../lib/rate-limit";
import { createServiceSupabase } from "../../../lib/supabase-admin";

export const prerender = false;

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export const POST: APIRoute = async ({ request }) => {
  const admin = createServiceSupabase();
  if (!admin) return json({ ok: false, error: "Servidor sin service role." }, 503);

  const ip = clientIp(request);
  const quota = consumeIpQuota(ip, 25, 15 * 60 * 1000);
  if (!quota.ok) {
    return json(
      {
        ok: false,
        locked: true,
        error: `Demasiados intentos desde esta red. Espera ~${Math.ceil(quota.retryAfterSec / 60)} min.`,
      },
      429,
    );
  }

  let body: { answer?: string };
  try {
    body = (await request.json()) as { answer?: string };
  } catch {
    return json({ ok: false, error: "Petición inválida." }, 400);
  }

  const answer = typeof body.answer === "string" ? body.answer : "";
  if (!answer.trim()) return json({ ok: false, error: "Respuesta vacía." }, 400);

  const { data, error } = await admin
    .from("account_recovery")
    .select("*")
    .eq("enabled", true)
    .not("answer_hash", "is", null)
    .limit(1)
    .maybeSingle();

  if (error || !data?.answer_hash || !data.salt) {
    return json({ ok: false, error: "No hay acertijo activo." }, 404);
  }

  if (data.locked_until && new Date(data.locked_until).getTime() > Date.now()) {
    return json({
      ok: false,
      locked: true,
      error: "Bloqueado temporalmente por intentos fallidos.",
      lockedUntil: data.locked_until,
    }, 429);
  }

  const type = data.challenge_type as ChallengeType;
  const match = await verifyAnswerHash(data.salt, type, answer, data.answer_hash);

  if (!match) {
    const fails = (data.fail_count ?? 0) + 1;
    const patch: { fail_count: number; locked_until?: string } = { fail_count: fails };
    if (fails >= MAX_FAILS) {
      patch.locked_until = new Date(Date.now() + LOCK_MINUTES * 60 * 1000).toISOString();
      patch.fail_count = 0;
    }
    await admin.from("account_recovery").update(patch).eq("user_id", data.user_id);
    return json({
      ok: false,
      error:
        fails >= MAX_FAILS
          ? `Demasiados intentos. Espera ${LOCK_MINUTES} minutos.`
          : "Respuesta incorrecta.",
      remaining: Math.max(0, MAX_FAILS - fails),
    }, 401);
  }

  await admin
    .from("account_recovery")
    .update({ fail_count: 0, locked_until: null, updated_at: new Date().toISOString() })
    .eq("user_id", data.user_id);

  const token = await mintRecoveryToken(data.user_id);
  if (!token) return json({ ok: false, error: "No se pudo emitir token." }, 500);

  return json({ ok: true, token });
};
