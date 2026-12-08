/**
 * Compresses an uploaded image file via HTML5 Canvas into a crisp JPEG/WebP data URL
 * safely under target bytes so it persists reliably inside Firestore documents
 * and remains permanently locked once saved.
 */
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const MAX_UPLOAD_RAW_BYTES = 12 * 1024 * 1024;

async function validateImageUpload(file: File): Promise<void> {
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    throw new Error('Only PNG, JPG, WebP, or GIF image files are allowed.');
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_RAW_BYTES) {
    throw new Error('Image file size must be between 1 byte and 12 MB.');
  }
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isPng =
    header.length >= 4 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47;
  const isJpeg =
    header.length >= 3 &&
    header[0] === 0xff &&
    header[1] === 0xd8 &&
    header[2] === 0xff;
  const isGif =
    header.length >= 4 &&
    header[0] === 0x47 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x38;
  const isWebp =
    header.length >= 12 &&
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50;

  if (!isPng && !isJpeg && !isGif && !isWebp) {
    throw new Error('Uploaded file content is not a valid PNG, JPG, WebP, or GIF image.');
  }
}

async function compressImageInternal(
  file: File,
  maxDimension: number,
  targetBytes: number,
  maxAllowedBytes: number
): Promise<string> {
  await validateImageUpload(file);

  const imageUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('Invalid image format.'));
    element.src = imageUrl;
  });

  const canvas = document.createElement('canvas');
  let { width, height } = img;

  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.85;
  // Prefer JPEG so WhatsApp, Facebook, and all social crawlers support og:image universally
  let output = canvas.toDataURL('image/jpeg', quality);

  while (output.length > targetBytes && quality > 0.42) {
    quality -= 0.1;
    output = canvas.toDataURL('image/jpeg', quality);
  }

  if (output.length > maxAllowedBytes) {
    throw new Error('Image is still too large after compression. Please choose a smaller photo.');
  }

  return output;
}

export async function compressProductImage(
  file: File,
  maxDimension = 760,
  slotRole: 'primary' | 'gallery' = 'primary'
): Promise<string> {
  if (slotRole === 'gallery') {
    return compressImageInternal(file, Math.min(maxDimension, 640), 95000, 145000);
  }
  return compressImageInternal(file, maxDimension, 150000, 210000);
}

export async function compressCategoryImage(file: File): Promise<string> {
  return compressImageInternal(file, 480, 120000, 180000);
}

export async function compressSubcategoryImage(file: File): Promise<string> {
  return compressImageInternal(file, 200, 24000, 35000);
}

export async function compressReviewImage(file: File): Promise<string> {
  return compressImageInternal(file, 560, 72000, 120000);
}

export async function compressLogoImage(file: File): Promise<string> {
  await validateImageUpload(file);

  const imageUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read logo file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('Invalid logo image format.'));
    element.src = imageUrl;
  });

  const maxDimension = 280;
  let { width, height } = img;
  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // Preserve transparency via WebP/PNG first
  let output = canvas.toDataURL('image/webp', 0.9);
  if (output.length > 90000 || !output.startsWith('data:image/webp')) {
    output = canvas.toDataURL('image/png');
  }
  if (output.length > 140000) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    let q = 0.85;
    output = canvas.toDataURL('image/jpeg', q);
    while (output.length > 120000 && q > 0.45) {
      q -= 0.1;
      output = canvas.toDataURL('image/jpeg', q);
    }
  }
  if (output.length > 210000) {
    throw new Error('Logo image is still too large after compression. Please use a smaller image.');
  }
  return output;
}

/**
 * Converts any image URL (including SVG data URI or local asset) into a PNG Blob
 * so users can natively share or download a real photo file on WhatsApp & Facebook.
 */
export async function imageSrcToPngBlob(src: string): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load product image for sharing.'));
    el.src = src;
  });

  const size = 800;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  const scale = Math.min(size / (img.width || size), size / (img.height || size));
  const w = (img.width || size) * scale;
  const h = (img.height || size) * scale;
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to export PNG image'));
    }, 'image/png');
  });
}
