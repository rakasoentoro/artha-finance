export async function compressImageToDataUrl(
  file: File,
  maxSize = 256,
  quality = 0.82
): Promise<string> {
  const img = await loadImageFromFile(file);
  const canvas = document.createElement('canvas');
  canvas.width = maxSize;
  canvas.height = maxSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia di browser ini.');

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const side = Math.min(srcW, srcH);
  const sx = Math.max(0, (srcW - side) / 2);
  const sy = Math.max(0, (srcH - side) / 2);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, maxSize, maxSize);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSize, maxSize);

  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp') && webp.length < 200_000) return webp;
  return canvas.toDataURL('image/jpeg', Math.min(0.8, quality));
}

const MAX_RECEIPT_BASE64_CHARS = 4_500_000;

export async function compressReceiptImage(
  file: File | Blob,
  maxSide = 2000,
  quality = 0.88
): Promise<{ base64: string; dataUrl: string; mimeType: string }> {
  const img = await loadImageFromFile(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const longestSide = Math.max(srcW, srcH);
  const scale = longestSide > maxSide ? maxSide / longestSide : 1;
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const mimeType = 'image/jpeg';
  let dataUrl = canvas.toDataURL(mimeType, quality);
  let base64 = dataUrl.split(',')[1] ?? '';

  if (base64.length > MAX_RECEIPT_BASE64_CHARS) {
    dataUrl = canvas.toDataURL(mimeType, 0.78);
    base64 = dataUrl.split(',')[1] ?? '';
  }
  if (base64.length > MAX_RECEIPT_BASE64_CHARS) {
    dataUrl = canvas.toDataURL(mimeType, 0.68);
    base64 = dataUrl.split(',')[1] ?? '';
  }

  return { base64, dataUrl, mimeType };
}

function loadImageFromFile(file: File | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gagal membaca file gambar.'));
    };
    img.src = url;
  });
}
