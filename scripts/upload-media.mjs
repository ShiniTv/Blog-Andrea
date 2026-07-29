#!/usr/bin/env node
/**
 * Sube media optimizada a Supabase Storage y registra filas en `photography`.
 *
 * Requiere en `.env`:
 *   PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY   (Project Settings → API → service_role)
 *
 * Uso:
 *   node scripts/upload-media.mjs
 *   node scripts/upload-media.mjs --replace-seed
 */
import { createClient } from "@supabase/supabase-js";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_MEDIA = path.join(ROOT, "public", "media");
const MANIFEST = path.join(PUBLIC_MEDIA, "manifest.json");
const BUCKET = "gallery";

function loadEnv() {
  return readFile(path.join(ROOT, ".env"), "utf8").then((text) =>
    Object.fromEntries(
      text
        .split(/\r?\n/)
        .filter((line) => line && !line.startsWith("#") && line.includes("="))
        .map((line) => {
          const i = line.indexOf("=");
          return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
        }),
    ),
  );
}

function contentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".webp") return "image/webp";
  if (ext === ".avif") return "image/avif";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".mp4") return "video/mp4";
  return "application/octet-stream";
}

function publicUrl(supabase, objectPath) {
  return supabase.storage.from(BUCKET).getPublicUrl(objectPath).data.publicUrl;
}

async function uploadFile(supabase, localPath, objectPath) {
  const body = await readFile(localPath);
  const { error } = await supabase.storage.from(BUCKET).upload(objectPath, body, {
    contentType: contentType(localPath),
    upsert: true,
    cacheControl: "31536000",
  });
  if (error) throw new Error(`${objectPath}: ${error.message}`);
  return publicUrl(supabase, objectPath);
}

async function main() {
  const env = await loadEnv();
  const url = env.PUBLIC_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    console.error(
      "Falta SUPABASE_SERVICE_ROLE_KEY en .env\n" +
        "Dashboard → Project Settings → API → service_role (secret)",
    );
    process.exit(1);
  }

  if (serviceKey === env.PUBLIC_SUPABASE_ANON_KEY) {
    console.error("SUPABASE_SERVICE_ROLE_KEY no puede ser la anon key.");
    process.exit(1);
  }

  const replaceSeed = process.argv.includes("--replace-seed");
  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const manifest = JSON.parse(await readFile(MANIFEST, "utf8"));
  console.log(`Items en manifest: ${manifest.items.length}`);

  if (replaceSeed) {
    const { error } = await supabase
      .from("photography")
      .delete()
      .like("url_high_res", "%images.unsplash.com%");
    if (error) console.warn("No se pudo limpiar seed:", error.message);
    else console.log("Seed Unsplash eliminado (si existía).");
  }

  const rows = [];

  for (const item of manifest.items) {
    process.stdout.write(`→ ${item.alt || item.id} ... `);

    try {
      if (item.mediaType === "image") {
        const thumbRel = item.src.replace(/^\/media\//, "");
        const fullRel = item.srcFull.replace(/^\/media\//, "");
        const thumbUrl = await uploadFile(
          supabase,
          path.join(PUBLIC_MEDIA, thumbRel),
          thumbRel,
        );
        const fullUrl = await uploadFile(
          supabase,
          path.join(PUBLIC_MEDIA, fullRel),
          fullRel,
        );

        // AVIF opcional (mejora LCP en browsers modernos)
        if (item.srcAvif) {
          const avifRel = item.srcAvif.replace(/^\/media\//, "");
          await uploadFile(supabase, path.join(PUBLIC_MEDIA, avifRel), avifRel);
        }
        if (item.srcFullAvif) {
          const avifFullRel = item.srcFullAvif.replace(/^\/media\//, "");
          await uploadFile(
            supabase,
            path.join(PUBLIC_MEDIA, avifFullRel),
            avifFullRel,
          );
        }

        rows.push({
          title: item.alt || item.title,
          url_thumbnail: thumbUrl,
          url_high_res: fullUrl,
          media_type: "image",
          url_video: null,
          duration_seconds: null,
          is_featured: Boolean(item.featured),
          aperture: null,
          shutter_speed: null,
          iso: null,
        });
      } else {
        const posterRel = item.src.replace(/^\/media\//, "");
        const posterFullRel = (item.srcFull || item.src).replace(/^\/media\//, "");
        const videoRel = item.srcVideo.replace(/^\/media\//, "");

        const posterUrl = await uploadFile(
          supabase,
          path.join(PUBLIC_MEDIA, posterRel),
          posterRel,
        );
        const posterFullUrl = await uploadFile(
          supabase,
          path.join(PUBLIC_MEDIA, posterFullRel),
          posterFullRel,
        );
        const videoUrl = await uploadFile(
          supabase,
          path.join(PUBLIC_MEDIA, videoRel),
          videoRel,
        );

        rows.push({
          title: item.alt || item.title,
          url_thumbnail: posterUrl,
          url_high_res: posterFullUrl,
          media_type: "video",
          url_video: videoUrl,
          duration_seconds: item.duration ?? null,
          is_featured: Boolean(item.featured),
          aperture: null,
          shutter_speed: null,
          iso: null,
        });
      }

      console.log("OK");
    } catch (error) {
      console.log("ERROR");
      console.error(error.message || error);
    }
  }

  // Evita duplicar si se re-ejecuta: borra por título del lote Andrea
  const titles = rows.map((r) => r.title).filter(Boolean);
  if (titles.length) {
    await supabase.from("photography").delete().in("title", titles);
  }

  const { data, error } = await supabase.from("photography").insert(rows).select("id, title, media_type");
  if (error) {
    console.error("Insert falló:", error.message);
    console.error(
      "¿Ejecutaste supabase/storage-setup.sql? (columnas media_type / url_video)",
    );
    process.exit(1);
  }

  console.log(`\nInsertadas ${data.length} filas en photography`);
  console.log("Listo. Reinicia `npm run dev` y abre /galeria");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
