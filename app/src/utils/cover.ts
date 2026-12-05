// Réencode la photo pour limiter les lectures du fil et écarter les métadonnées de la photo.
export async function prepareCover(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choisis une image JPEG, PNG ou WebP.');
  }
  if (file.size > 16 * 1024 * 1024) throw new Error('Choisis une image de moins de 16 Mo.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error();
    for (const width of [960, 720, 480, 320]) {
      const scale = Math.min(1, width / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const cover = canvas.toDataURL('image/jpeg', 0.72);
      if (cover.startsWith('data:image/jpeg;base64,') && cover.length <= 120000) return cover;
    }
    throw new Error();
  } catch {
    throw new Error('Impossible de préparer cette image. Essaie une autre photo.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function prepareAvatar(file: File): Promise<string> {
  const image = new Image();
  image.src = await prepareCover(file);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Impossible de préparer l’avatar.');
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 160, 160);
  const avatar = canvas.toDataURL('image/jpeg', .7);
  if (avatar.length > 30000) throw new Error('Choisis une photo plus simple pour ton avatar.');
  return avatar;
}

export function validateCoverFile(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choisis une image JPEG, PNG ou WebP.');
  if (file.size > 16 * 1024 * 1024) throw new Error('Choisis une image de moins de 16 Mo.');
}

export function encodeCover(image: HTMLImageElement, crop: { x: number; y: number; width: number; height: number }) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Impossible de préparer cette photo.');
  for (const width of [960, 720, 480, 320]) {
    canvas.width = Math.max(4, Math.floor(Math.min(width, crop.width) / 4) * 4);
    canvas.height = canvas.width * 3 / 4;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL('image/jpeg', .72);
    if (result.length <= 120000) return result;
  }
  throw new Error('Cette photo est trop lourde. Essaie un cadrage plus serré.');
}

export async function coverThumbnail(source: string) {
  if (!source) return '';
  try {
    const image = new Image(); image.src = source; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = 200; canvas.height = 150;
    const ctx = canvas.getContext('2d'); if (!ctx) return '';
    const side = Math.min(image.width, image.height * 4 / 3), height = side * 3 / 4;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 200, 150);
    ctx.drawImage(image, (image.width - side) / 2, (image.height - height) / 2, side, height, 0, 0, 200, 150);
    const result = canvas.toDataURL('image/jpeg', .55);
    return result.length <= 30000 ? result : '';
  } catch { return ''; }
}
