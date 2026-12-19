/**
 * Réduit une photo avant l'envoi (côté le plus long : 1600 px, JPEG) : une photo de téléphone de 6 Mo
 * devient une image de quelques centaines de Ko. Les GIF sont envoyés tels quels.
 * En cas d'échec (format non lisible par le navigateur), le fichier d'origine est renvoyé.
 */
export async function prepareImage(file: File, maxSide = 1600, quality = 0.85): Promise<Blob> {
  if (file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#ffffff"; // fond blanc : un PNG transparent ne devient pas noir
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    return blob ?? file;
  } catch {
    return file;
  }
}
