export type GalleryMediaType = "image" | "video";

export interface GalleryPhoto {
  id: string;
  src: string;
  srcFull: string;
  alt: string;
  meta: string;
  featured?: boolean;
  mediaType?: GalleryMediaType;
  srcAvif?: string;
  srcFullAvif?: string;
  srcVideo?: string;
  width?: number;
  height?: number;
  duration?: number;
}

/** Fallback remoto de demostración (Unsplash) si no hay media local ni Supabase. */
export const galleryPhotos: GalleryPhoto[] = [
  {
    id: "atardecer",
    src: "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1200&q=80",
    srcFull:
      "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=2800&q=90",
    alt: "Silueta al atardecer",
    meta: "f/2.8 · 1/200 · ISO 200",
    featured: true,
    mediaType: "image",
  },
  {
    id: "niebla",
    src: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1200&q=80",
    srcFull:
      "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=2800&q=90",
    alt: "Colinas entre niebla",
    meta: "f/5.6 · 1/60 · ISO 400",
    mediaType: "image",
  },
  {
    id: "camino",
    src: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80",
    srcFull:
      "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=2800&q=90",
    alt: "Camino entre árboles",
    meta: "f/4 · 1/125 · ISO 100",
    mediaType: "image",
  },
  {
    id: "valle",
    src: "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1200&q=80",
    srcFull:
      "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=2800&q=90",
    alt: "Valle al amanecer",
    meta: "f/8 · 1/250 · ISO 100",
    featured: true,
    mediaType: "image",
  },
];
