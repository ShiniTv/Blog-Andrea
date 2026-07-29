import type { APIRoute } from "astro";
import type { ChallengeType } from "../../../lib/recovery-crypto";
import { createServiceSupabase } from "../../../lib/supabase-admin";

export const prerender = false;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export const GET: APIRoute = async () => {
  const admin = createServiceSupabase();
  if (!admin) {
    return json({ enabled: false, error: "Recuperación no configurada en el servidor." }, 503);
  }

  const { data, error } = await admin
    .from("account_recovery")
    .select("user_id, enabled, challenge_type, prompt, media_paths, locked_until")
    .eq("enabled", true)
    .not("answer_hash", "is", null)
    .limit(1)
    .maybeSingle();

  if (error) {
    if (/does not exist|relation/i.test(error.message)) {
      return json({
        enabled: false,
        hint: "Ejecuta supabase/account-recovery.sql en Supabase.",
      });
    }
    return json({ enabled: false, error: error.message }, 500);
  }

  if (!data?.enabled) {
    return json({
      enabled: false,
      hint: "Activa un acertijo en Perfil → Cuenta cuando puedas entrar.",
    });
  }

  if (data.locked_until && new Date(data.locked_until).getTime() > Date.now()) {
    return json({
      enabled: true,
      locked: true,
      lockedUntil: data.locked_until,
      message: "Demasiados intentos. Espera un momento.",
    });
  }

  const type = data.challenge_type as ChallengeType;
  const paths = data.media_paths ?? [];
  let media: { path: string; url: string }[] = [];

  if (paths.length > 0 && (type === "photo" || type === "photo_pick" || type === "audio")) {
    const signed = await Promise.all(
      paths.map(async (path) => {
        const { data: s } = await admin.storage.from("vault").createSignedUrl(path, 60 * 15);
        return s?.signedUrl ? { path, url: s.signedUrl } : null;
      }),
    );
    media = signed.filter((x): x is { path: string; url: string } => Boolean(x));
    if (type === "photo_pick") {
      media = [...media].sort(() => Math.random() - 0.5);
    }
  }

  return json({
    enabled: true,
    locked: false,
    type,
    prompt: data.prompt,
    media,
  });
};
