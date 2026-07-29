/** Normalización + hash de respuestas de recuperación (cliente y servidor). */

export type ChallengeType = "riddle" | "lyric" | "pin" | "photo" | "photo_pick" | "audio";

export const CHALLENGE_OPTIONS: {
  type: ChallengeType;
  label: string;
  hint: string;
}[] = [
  {
    type: "riddle",
    label: "Acertijo personal",
    hint: "Una pregunta solo tú sabrías: primera cámara, ciudad, apodo…",
  },
  {
    type: "lyric",
    label: "Canción o frase",
    hint: "Una letra, verso o mantra. Se ignora mayúsculas y acentos.",
  },
  {
    type: "audio",
    label: "Clip de audio",
    hint: "Sube un fragmento corto (canción, voz, sonido) y una respuesta secreta.",
  },
  {
    type: "pin",
    label: "PIN secreto",
    hint: "4–8 dígitos personales (no uses la misma contraseña).",
  },
  {
    type: "photo",
    label: "Foto + respuesta",
    hint: "Una imagen-pista y una palabra clave (lugar, persona, año…).",
  },
  {
    type: "photo_pick",
    label: "Puzzle de fotos",
    hint: "Sube varias fotos y elige cuál es la correcta. En el login hay que acertarla.",
  },
];

export function normalizeAnswer(type: ChallengeType, raw: string): string {
  if (type === "pin") {
    return raw.replace(/\D/g, "");
  }
  if (type === "photo_pick") {
    return raw.trim();
  }
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ");
}

export function newSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashAnswer(salt: string, normalized: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${normalized}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function verifyAnswerHash(
  salt: string,
  type: ChallengeType,
  raw: string,
  expectedHash: string,
): Promise<boolean> {
  const normalized = normalizeAnswer(type, raw);
  if (!normalized) return false;
  const got = await hashAnswer(salt, normalized);
  return got === expectedHash;
}

export function validateAnswerInput(type: ChallengeType, raw: string): string | null {
  const n = normalizeAnswer(type, raw);
  if (!n) return "La respuesta no puede estar vacía.";
  if (type === "pin") {
    if (n.length < 4 || n.length > 8) return "El PIN debe tener entre 4 y 8 dígitos.";
  }
  if (type === "riddle" || type === "lyric" || type === "photo" || type === "audio") {
    if (n.length < 2) return "Usa al menos 2 caracteres.";
  }
  return null;
}
