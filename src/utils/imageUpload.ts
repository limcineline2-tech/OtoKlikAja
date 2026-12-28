export const MAX_IMAGE_DATA_LENGTH = 180_000;
export const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

export interface CompressedImageResult {
  dataUrl: string;
  sizeKB: number;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('File gambar tidak dapat dibaca. Coba pilih foto lain (JPG/PNG/WebP).'));
    };
    img.src = objectUrl;
  });
}

function renderJpeg(img: HTMLImageElement, maxDim: number, quality: number): string {
  const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const targetW = Math.max(1, Math.round((img.naturalWidth || img.width) * ratio));
  const targetH = Math.max(1, Math.round((img.naturalHeight || img.height) * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Perangkat tidak mendukung pemrosesan gambar.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses a user-selected or camera-captured image into a crisp JPEG data URL
 * bounded comfortably under Firestore document limits.
 */
export async function compressImageFile(file: File): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Format file harus berupa gambar (JPG, PNG, atau WebP).');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Ukuran file terlalu besar (maks. 15 MB).');
  }

  const img = await loadImageFromFile(file);
  const attempts: { maxDim: number; quality: number }[] = [
    { maxDim: 800, quality: 0.78 },
    { maxDim: 800, quality: 0.65 },
    { maxDim: 720, quality: 0.56 },
    { maxDim: 640, quality: 0.5 },
    { maxDim: 520, quality: 0.45 },
  ];

  let dataUrl = '';
  for (const step of attempts) {
    dataUrl = renderJpeg(img, step.maxDim, step.quality);
    if (dataUrl.length <= MAX_IMAGE_DATA_LENGTH) {
      break;
    }
  }

  if (dataUrl.length > MAX_IMAGE_DATA_LENGTH) {
    throw new Error('Ukuran hasil kompresi foto masih terlalu besar. Coba ambil foto dengan resolusi lebih rendah.');
  }

  const approxBytes = Math.round((dataUrl.length * 3) / 4);
  return {
    dataUrl,
    sizeKB: Math.max(1, Math.round(approxBytes / 1024)),
  };
}
