/** Configuración pública del sitio (SEO + URLs canónicas). */

export const SITE_NAME = "Andrea";
export const SITE_TAGLINE = "Fotografía & Narrativa";
export const SITE_DEFAULT_TITLE = "Andrea — Fotografía & Narrativa";
export const SITE_DEFAULT_DESCRIPTION =
  "Espacio narrativo donde la fotografía y la escritura coexisten. Miradas íntimas, historias y fotogramas.";

/**
 * URL canónica del sitio. Definir PUBLIC_SITE_URL en producción
 * (ej. https://andrea.example.com). En local usa el origin de la petición.
 */
export function getSiteUrl(requestUrl?: URL | string): string {
  const fromEnv = import.meta.env.PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (fromEnv) return fromEnv;

  if (requestUrl) {
    const u = typeof requestUrl === "string" ? new URL(requestUrl) : requestUrl;
    return u.origin;
  }

  return "http://localhost:4321";
}

export function absoluteUrl(path: string, base: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${base.replace(/\/$/, "")}${normalized}`;
}

export const DEFAULT_OG_IMAGE =
  "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1200&q=80";
