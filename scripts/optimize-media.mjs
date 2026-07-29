#!/usr/bin/env node
/**
 * Optimiza fotos y videos de la carpeta fuente para el blog.
 * Requisitos: LCP rápido, lightbox nítido, video web con poster.
 *
 * Uso:
 *   node scripts/optimize-media.mjs
 *   node scripts/optimize-media.mjs --src "C:/Users/Alexis/Desktop/gallery"
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const args = process.argv.slice(2);
const srcFlag = args.indexOf("--src");
const SOURCE =
  srcFlag >= 0 && args[srcFlag + 1]
    ? path.resolve(args[srcFlag + 1])
    : path.resolve("C:/Users/Alexis/Desktop/gallery");

const OUT = path.join(ROOT, "media", "optimized");
const PUBLIC_MEDIA = path.join(ROOT, "public", "media");

const IMAGE_EXTS = new Set([".webp", ".jpg", ".jpeg", ".png", ".avif", ".tif", ".tiff"]);
const VIDEO_EXTS = new Set([".mp4", ".mov", ".m4v", ".webm"]);

/** No upscale: el master es el mínimo entre el ancho fuente y este tope */
const FULL_MAX_WIDTH = 1600;
const THUMB_MAX_WIDTH = 900;
const POSTER_MAX_WIDTH = 900;
const VIDEO_MAX_HEIGHT = 1280;

function slugify(name) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function shortHash(input) {
  return createHash("sha1").update(input).digest("hex").slice(0, 8);
}

function run(cmd, cmdArgs) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, cmdArgs, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited ${code}\n${stderr}`));
    });
  });
}

async function ffprobeJson(file) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "ffprobe",
      ["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", file],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    let out = "";
    let err = "";
    child.stdout.on("data", (c) => {
      out += c.toString();
    });
    child.stderr.on("data", (c) => {
      err += c.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) reject(new Error(err || `ffprobe ${code}`));
      else resolve(JSON.parse(out));
    });
  });
}

async function ensureDirs() {
  for (const dir of [
    path.join(OUT, "images"),
    path.join(OUT, "videos"),
    path.join(OUT, "posters"),
    path.join(PUBLIC_MEDIA, "images"),
    path.join(PUBLIC_MEDIA, "videos"),
    path.join(PUBLIC_MEDIA, "posters"),
  ]) {
    await mkdir(dir, { recursive: true });
  }
}

async function writeImageVariants(inputPath, baseName) {
  const image = sharp(inputPath, { failOn: "none" }).rotate();
  const meta = await image.metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;

  const fullWidth = Math.min(width || FULL_MAX_WIDTH, FULL_MAX_WIDTH);
  const thumbWidth = Math.min(width || THUMB_MAX_WIDTH, THUMB_MAX_WIDTH);

  const targets = [
    { kind: "full", width: fullWidth, webpQuality: 86, avifQuality: 58 },
    { kind: "thumb", width: thumbWidth, webpQuality: 80, avifQuality: 50 },
  ];

  const outputs = {};

  for (const target of targets) {
    const pipeline = sharp(inputPath, { failOn: "none" })
      .rotate()
      .resize({
        width: target.width,
        withoutEnlargement: true,
        fit: "inside",
      })
      .withMetadata({ exif: undefined, icc: undefined });

    const webpName = `${baseName}-${target.kind}.webp`;
    const avifName = `${baseName}-${target.kind}.avif`;
    const webpPath = path.join(OUT, "images", webpName);
    const avifPath = path.join(OUT, "images", avifName);

    await pipeline
      .clone()
      .webp({ quality: target.webpQuality, effort: 5 })
      .toFile(webpPath);
    await pipeline
      .clone()
      .avif({ quality: target.avifQuality, effort: 5 })
      .toFile(avifPath);

    await copyFile(webpPath, path.join(PUBLIC_MEDIA, "images", webpName));
    await copyFile(avifPath, path.join(PUBLIC_MEDIA, "images", avifName));

    outputs[target.kind] = {
      webp: `/media/images/${webpName}`,
      avif: `/media/images/${avifName}`,
      bytes: {
        webp: (await stat(webpPath)).size,
        avif: (await stat(avifPath)).size,
      },
    };
  }

  return {
    mediaType: "image",
    id: baseName,
    title: baseName.replace(/-/g, " "),
    width,
    height,
    aspect: width && height ? Number((width / height).toFixed(4)) : null,
    src: outputs.thumb.webp,
    srcAvif: outputs.thumb.avif,
    srcFull: outputs.full.webp,
    srcFullAvif: outputs.full.avif,
    meta: width && height ? `${width}×${height}` : "imagen",
    featured: false,
    outputs,
  };
}

async function writeVideoVariants(inputPath, baseName) {
  const probe = await ffprobeJson(inputPath);
  const videoStream = probe.streams.find((s) => s.codec_type === "video");
  const width = videoStream?.width ?? 0;
  const height = videoStream?.height ?? 0;
  const duration = Number(probe.format?.duration ?? 0);

  const outMp4 = path.join(OUT, "videos", `${baseName}.mp4`);
  const posterWebp = path.join(OUT, "posters", `${baseName}-poster.webp`);
  const posterAvif = path.join(OUT, "posters", `${baseName}-poster.avif`);
  const posterFullWebp = path.join(OUT, "posters", `${baseName}-poster-full.webp`);

  // Poster a ~0.4s (mejor que frame 0, a menudo negro)
  const seek = duration > 1 ? "0.4" : "0";
  const tmpPoster = path.join(OUT, "posters", `${baseName}-raw.jpg`);

  await run("ffmpeg", [
    "-y",
    "-ss",
    seek,
    "-i",
    inputPath,
    "-frames:v",
    "1",
    "-q:v",
    "2",
    tmpPoster,
  ]);

  const posterBase = sharp(tmpPoster, { failOn: "none" }).rotate();
  await posterBase
    .clone()
    .resize({ width: POSTER_MAX_WIDTH, withoutEnlargement: true, fit: "inside" })
    .webp({ quality: 82, effort: 5 })
    .toFile(posterWebp);
  await posterBase
    .clone()
    .resize({ width: POSTER_MAX_WIDTH, withoutEnlargement: true, fit: "inside" })
    .avif({ quality: 52, effort: 5 })
    .toFile(posterAvif);
  await posterBase
    .clone()
    .resize({ width: FULL_MAX_WIDTH, withoutEnlargement: true, fit: "inside" })
    .webp({ quality: 86, effort: 5 })
    .toFile(posterFullWebp);

  // H.264 web: vertical stories → max height 1280, faststart, audio AAC
  const scaleFilter =
    `scale=-2:'min(${VIDEO_MAX_HEIGHT},ih)':force_original_aspect_ratio=decrease`;

  await run("ffmpeg", [
    "-y",
    "-i",
    inputPath,
    "-vf",
    scaleFilter,
    "-c:v",
    "libx264",
    "-profile:v",
    "high",
    "-pix_fmt",
    "yuv420p",
    "-preset",
    "medium",
    "-crf",
    "22",
    "-movflags",
    "+faststart",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-ac",
    "2",
    outMp4,
  ]);

  const publicVideo = `${baseName}.mp4`;
  await copyFile(outMp4, path.join(PUBLIC_MEDIA, "videos", publicVideo));
  await copyFile(posterWebp, path.join(PUBLIC_MEDIA, "posters", `${baseName}-poster.webp`));
  await copyFile(posterAvif, path.join(PUBLIC_MEDIA, "posters", `${baseName}-poster.avif`));
  await copyFile(
    posterFullWebp,
    path.join(PUBLIC_MEDIA, "posters", `${baseName}-poster-full.webp`),
  );

  const seconds = Math.round(duration);
  const meta =
    seconds > 0
      ? `Video · ${seconds}s · ${width}×${height}`
      : `Video · ${width}×${height}`;

  return {
    mediaType: "video",
    id: baseName,
    title: baseName.replace(/-/g, " "),
    width,
    height,
    duration,
    aspect: width && height ? Number((width / height).toFixed(4)) : null,
    src: `/media/posters/${baseName}-poster.webp`,
    srcAvif: `/media/posters/${baseName}-poster.avif`,
    srcFull: `/media/posters/${baseName}-poster-full.webp`,
    srcVideo: `/media/videos/${publicVideo}`,
    meta,
    featured: false,
    bytes: {
      video: (await stat(outMp4)).size,
      poster: (await stat(posterWebp)).size,
    },
  };
}

async function main() {
  console.log(`Fuente: ${SOURCE}`);
  console.log(`Salida: ${OUT}`);
  console.log(`Público: ${PUBLIC_MEDIA}`);

  await ensureDirs();
  const entries = await readdir(SOURCE);
  const files = [];

  for (const name of entries) {
    const full = path.join(SOURCE, name);
    const info = await stat(full);
    if (!info.isFile()) continue;
    const ext = path.extname(name).toLowerCase();
    if (IMAGE_EXTS.has(ext) || VIDEO_EXTS.has(ext)) {
      files.push({ name, full, ext });
    }
  }

  files.sort((a, b) => a.name.localeCompare(b.name));
  console.log(`Archivos a procesar: ${files.length}`);

  const items = [];
  let images = 0;
  let videos = 0;

  for (const file of files) {
    const base = `${slugify(file.name) || "media"}-${shortHash(file.name)}`;
    process.stdout.write(`→ ${file.name} ... `);

    try {
      if (IMAGE_EXTS.has(file.ext)) {
        const item = await writeImageVariants(file.full, base);
        items.push({ ...item, sourceFile: file.name });
        images += 1;
        console.log("imagen OK");
      } else {
        const item = await writeVideoVariants(file.full, base);
        items.push({ ...item, sourceFile: file.name });
        videos += 1;
        console.log("video OK");
      }
    } catch (error) {
      console.log("ERROR");
      console.error(error);
    }
  }

  // Destacar primeras imágenes y el video más largo + títulos legibles
  let imageIndex = 0;
  let videoIndex = 0;
  for (const item of items) {
    if (item.mediaType === "image") {
      imageIndex += 1;
      item.title = `Fotograma ${String(imageIndex).padStart(2, "0")}`;
      item.alt = item.title;
      item.featured = imageIndex <= 2;
    } else {
      videoIndex += 1;
      item.title = `Historia ${String(videoIndex).padStart(2, "0")}`;
      item.alt = item.title;
      item.featured = false;
    }
  }
  const longestVideo = items
    .filter((i) => i.mediaType === "video")
    .sort((a, b) => (b.duration ?? 0) - (a.duration ?? 0))[0];
  if (longestVideo) longestVideo.featured = true;

  const manifest = {
    generatedAt: new Date().toISOString(),
    source: SOURCE,
    counts: { total: items.length, images, videos },
    items,
  };

  const manifestPath = path.join(OUT, "manifest.json");
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
  await writeFile(
    path.join(PUBLIC_MEDIA, "manifest.json"),
    JSON.stringify(manifest, null, 2),
  );

  const ts = `/* Generado por scripts/optimize-media.mjs — no editar a mano */
import type { GalleryPhoto } from "../data/photos";

export const optimizedGallery: GalleryPhoto[] = ${JSON.stringify(
    items.map((item) => ({
      id: item.id,
      src: item.src,
      srcFull: item.srcFull,
      srcAvif: item.srcAvif,
      srcFullAvif: item.srcFullAvif,
      srcVideo: item.srcVideo,
      mediaType: item.mediaType,
      alt: item.alt || item.title,
      meta: item.meta,
      featured: Boolean(item.featured),
      width: item.width,
      height: item.height,
      duration: item.duration,
    })),
    null,
    2,
  )};
`;

  await writeFile(path.join(ROOT, "src", "data", "optimized-gallery.ts"), ts);

  const totalOutBytes = items.reduce((sum, item) => {
    if (item.mediaType === "image") {
      return (
        sum +
        (item.outputs?.full?.bytes?.webp ?? 0) +
        (item.outputs?.thumb?.bytes?.webp ?? 0)
      );
    }
    return sum + (item.bytes?.video ?? 0) + (item.bytes?.poster ?? 0);
  }, 0);

  console.log("\nResumen");
  console.log(`  Imágenes: ${images}`);
  console.log(`  Videos:   ${videos}`);
  console.log(`  Salida webp/mp4 aprox: ${(totalOutBytes / 1024 / 1024).toFixed(1)} MB`);
  console.log(`  Manifest: ${manifestPath}`);
  console.log(`  Data:     src/data/optimized-gallery.ts`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
