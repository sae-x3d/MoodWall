export function coverCrop(width: number, height: number, zoom = 1, x = 0, y = 0) {
  const scale = Math.max(1, Math.min(4, zoom));
  const cropWidth = Math.min(width, height * 4 / 3) / scale;
  const cropHeight = cropWidth * 3 / 4;
  return { x: (width - cropWidth) * (Math.max(-1, Math.min(1, x)) + 1) / 2,
    y: (height - cropHeight) * (Math.max(-1, Math.min(1, y)) + 1) / 2,
    width: cropWidth, height: cropHeight };
}
