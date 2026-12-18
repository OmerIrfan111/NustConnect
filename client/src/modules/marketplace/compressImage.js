/**
 * Shrinks a photo in the browser before upload: longest side at most MAX_SIDE px, re-encoded as JPEG (WebP stays WebP).
 * Phone photos of 4–8 MB usually end up around 200–500 KB, so uploads are fast on mobile data and fit the 5 MB limit.
 * Small files are left alone, and so is anything the browser cannot decode (the server still checks type and size).
 */
const MAX_SIDE = 1600;
const SKIP_BELOW = 300 * 1024; // already small enough
const QUALITY = 0.82;

export default async function compressImage(file) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < SKIP_BELOW) {
      bitmap.close?.();
      return file;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    const type = file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
    if (type === 'image/jpeg') {
      // PNG transparency would turn black in a JPEG: paint a white background first.
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
    if (!blob || blob.size >= file.size) return file; // no gain: keep the original
    const name = file.name.replace(/\.(png|jpe?g|webp)$/i, '') + (type === 'image/webp' ? '.webp' : '.jpg');
    return new File([blob], name, { type, lastModified: Date.now() });
  } catch {
    return file;
  }
}
