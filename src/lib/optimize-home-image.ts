/**
 * Optimiza imágenes del inicio en el navegador antes de subirlas.
 * - Máximo ancho configurable (no upscale)
 * - Salida WebP calidad ~0.86
 * - Rechaza archivos que no sean imagen
 */
export async function optimizeHomeImage(
  file: File,
  maxWidth: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Solo se admiten imágenes (JPG, PNG, WebP, AVIF).");
  }

  if (file.size > 25 * 1024 * 1024) {
    throw new Error("El archivo supera 25 MB. Usa una versión más ligera.");
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("No se pudo preparar el canvas de optimización.");
  }

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error("No se pudo convertir a WebP."));
      },
      "image/webp",
      0.86,
    );
  });

  return { blob, width, height };
}
