import { getRecoverySigningSecret } from "./supabase-admin";

function b64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlFromString(s: string): string {
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacSign(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return b64url(new Uint8Array(sig));
}

const TTL_MS = 10 * 60 * 1000; // 10 minutos

export async function mintRecoveryToken(userId: string): Promise<string | null> {
  const secret = getRecoverySigningSecret();
  if (!secret) return null;
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(8)));
  const body = b64urlFromString(
    JSON.stringify({ uid: userId, exp: Date.now() + TTL_MS, n: nonce }),
  );
  const sig = await hmacSign(secret, body);
  return `${body}.${sig}`;
}

export async function consumeRecoveryToken(
  token: string,
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const secret = getRecoverySigningSecret();
  if (!secret) return { ok: false, error: "Servidor sin clave de recuperación." };

  const [body, sig] = token.split(".");
  if (!body || !sig) return { ok: false, error: "Token inválido." };

  const expected = await hmacSign(secret, body);
  if (expected !== sig) return { ok: false, error: "Token inválido." };

  try {
    const json = new TextDecoder().decode(fromB64url(body));
    const data = JSON.parse(json) as { uid?: string; exp?: number };
    if (!data.uid || !data.exp) return { ok: false, error: "Token inválido." };
    if (Date.now() > data.exp) return { ok: false, error: "El token expiró. Vuelve a resolver el acertijo." };
    return { ok: true, userId: data.uid };
  } catch {
    return { ok: false, error: "Token inválido." };
  }
}
