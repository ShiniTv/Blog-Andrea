import type { SiteMediaRow } from "./database.types";
import { isSupabaseConfigured, supabase } from "./supabase";

export type CoverSlot = "home_hero" | "home_feature" | "gallery_hero" | "escritos_hero";
/** @deprecated usar CoverSlot */
export type HomeSlot = CoverSlot;

export type ImageFocus = "center" | "top" | "bottom";

export const IMAGE_FOCUS_OPTIONS: { value: ImageFocus; label: string; hint: string }[] = [
  { value: "center", label: "Centro", hint: "Equilibrado (recomendado)" },
  { value: "top", label: "Arriba", hint: "Prioriza cielo / rostros altos" },
  { value: "bottom", label: "Abajo", hint: "Prioriza suelo / sujeto bajo" },
];

export function focusObjectClass(focus: ImageFocus | null | undefined): string {
  switch (focus) {
    case "top":
      return "object-top";
    case "bottom":
      return "object-bottom";
    case "center":
    default:
      return "object-[center_38%]";
  }
}

export const COVER_SLOT_META: Record<
  CoverSlot,
  { label: string; group: string; maxWidth: number; hint: string; previewPath: string }
> = {
  home_hero: {
    label: "Inicio — Hero",
    group: "Inicio",
    maxWidth: 2400,
    hint: "Pantalla completa del inicio. Ideal ~2400×1600 o vertical 1080×1920.",
    previewPath: "/",
  },
  home_feature: {
    label: "Inicio — Sección galería",
    group: "Inicio",
    maxWidth: 1600,
    hint: "Imagen de la sección oscura del inicio.",
    previewPath: "/",
  },
  gallery_hero: {
    label: "Galería — Portada",
    group: "Galería",
    maxWidth: 2400,
    hint: "Hero de /galeria. Misma lógica de pantalla completa.",
    previewPath: "/galeria",
  },
  escritos_hero: {
    label: "Escritos — Portada",
    group: "Escritos",
    maxWidth: 2400,
    hint: "Hero de /escritos.",
    previewPath: "/escritos",
  },
};

/** alias */
export const HOME_SLOT_META = COVER_SLOT_META;

export const DEFAULT_COVER_MEDIA: Record<
  CoverSlot,
  { url: string; alt: string; focus: ImageFocus }
> = {
  home_hero: {
    url: "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=2400&q=80",
    alt: "Imagen principal del inicio",
    focus: "center",
  },
  home_feature: {
    url: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1400&q=80",
    alt: "Imagen de la sección galería del inicio",
    focus: "center",
  },
  gallery_hero: {
    url: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=2400&q=80",
    alt: "Portada de la galería",
    focus: "center",
  },
  escritos_hero: {
    url: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=2400&q=80",
    alt: "Portada de escritos",
    focus: "center",
  },
};

export const DEFAULT_HOME_MEDIA = DEFAULT_COVER_MEDIA;

export const ALL_COVER_SLOTS: CoverSlot[] = [
  "home_hero",
  "home_feature",
  "gallery_hero",
  "escritos_hero",
];

function emptyCoverMap(): Record<CoverSlot, SiteMediaRow | null> {
  return {
    home_hero: null,
    home_feature: null,
    gallery_hero: null,
    escritos_hero: null,
  };
}

export async function getCoverMedia(
  slots: CoverSlot[] = ALL_COVER_SLOTS,
): Promise<Record<CoverSlot, SiteMediaRow | null>> {
  const map = emptyCoverMap();
  if (!isSupabaseConfigured || !supabase) return map;

  const { data, error } = await supabase.from("site_media").select("*").in("slot", slots);

  if (error || !data) {
    if (error) console.warn("[site_media]", error.message);
    return map;
  }

  for (const row of data) {
    if ((slots as string[]).includes(row.slot)) {
      map[row.slot as CoverSlot] = row;
    }
  }
  return map;
}

export async function getHomeMedia(): Promise<Record<CoverSlot, SiteMediaRow | null>> {
  return getCoverMedia(["home_hero", "home_feature"]);
}

export function resolveCover(
  slot: CoverSlot,
  row: SiteMediaRow | null | undefined,
): { url: string; alt: string; focus: ImageFocus } {
  const fallback = DEFAULT_COVER_MEDIA[slot];
  if (row?.url) {
    const focus =
      row.focus === "top" || row.focus === "bottom" || row.focus === "center" ? row.focus : "center";
    return {
      url: row.url,
      alt: row.alt?.trim() || fallback.alt,
      focus,
    };
  }
  return fallback;
}

export function resolveHomeUrl(
  slot: CoverSlot,
  row: SiteMediaRow | null | undefined,
): { url: string; alt: string; focus: ImageFocus } {
  return resolveCover(slot, row);
}
