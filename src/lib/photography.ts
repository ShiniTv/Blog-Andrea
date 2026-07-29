import { galleryPhotos, type GalleryPhoto } from "../data/photos";
import { optimizedGallery } from "../data/optimized-gallery";
import type { PhotographyRow } from "./database.types";
import { isSupabaseConfigured, supabase } from "./supabase";

const BASE_COLUMNS =
  "id, post_id, title, url_high_res, url_thumbnail, aperture, shutter_speed, iso, is_featured, created_at";
const VIDEO_COLUMNS = "url_video, media_type, duration_seconds";

function formatExif(photo: Pick<PhotographyRow, "aperture" | "shutter_speed" | "iso">) {
  const parts = [photo.aperture, photo.shutter_speed, photo.iso].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "Sin EXIF";
}

export function mapPhotographyToGallery(photo: PhotographyRow): GalleryPhoto {
  const mediaType = photo.media_type === "video" ? "video" : "image";
  return {
    id: photo.id,
    src: photo.url_thumbnail,
    srcFull: photo.url_high_res,
    srcVideo: photo.url_video ?? undefined,
    mediaType,
    alt: photo.title?.trim() || (mediaType === "video" ? "Video" : "Fotografía"),
    meta:
      mediaType === "video"
        ? photo.duration_seconds
          ? `Video · ${Math.round(photo.duration_seconds)}s`
          : "Video"
        : formatExif(photo),
    featured: photo.is_featured,
    duration: photo.duration_seconds ?? undefined,
  };
}

export type GallerySource = "supabase" | "optimized" | "local";

export interface GalleryResult {
  photos: GalleryPhoto[];
  source: GallerySource;
}

function isAndreaInventory(rows: PhotographyRow[]) {
  return rows.some(
    (row) =>
      row.url_thumbnail?.includes("/storage/") ||
      row.url_thumbnail?.includes("/media/") ||
      Boolean(row.url_video) ||
      row.media_type === "video" ||
      Boolean(row.title?.match(/Fotograma|Historia/i)),
  );
}

async function fetchPhotographyRows(): Promise<PhotographyRow[] | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const full = await supabase
    .from("photography")
    .select(`${BASE_COLUMNS}, ${VIDEO_COLUMNS}`)
    .order("is_featured", { ascending: false })
    .order("created_at", { ascending: false });

  if (!full.error && full.data) return full.data as PhotographyRow[];

  const basic = await supabase
    .from("photography")
    .select(BASE_COLUMNS)
    .order("is_featured", { ascending: false })
    .order("created_at", { ascending: false });

  if (!basic.error && basic.data) {
    return basic.data.map((row) => ({
      ...row,
      url_video: null,
      media_type: "image" as const,
      duration_seconds: null,
    }));
  }

  if (full.error) console.warn("[gallery] Supabase error:", full.error.message);
  return null;
}

export async function getGalleryPhotos(): Promise<GalleryResult> {
  const data = await fetchPhotographyRows();

  if (data && data.length > 0) {
    if (isAndreaInventory(data) || optimizedGallery.length === 0) {
      return { photos: data.map(mapPhotographyToGallery), source: "supabase" };
    }
  }

  if (optimizedGallery.length > 0) {
    return { photos: optimizedGallery, source: "optimized" };
  }

  return { photos: galleryPhotos, source: "local" };
}
