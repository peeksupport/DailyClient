/** Dibuja la vista frontal de una skin (formato 64x64 o 64x32) en un canvas. */
export function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src })
}
export function drawSkin(c: HTMLCanvasElement, img: HTMLImageElement, scale: number, slim = false): void {
  c.width = 16 * scale; c.height = 32 * scale
  const g = c.getContext('2d')!; g.imageSmoothingEnabled = false; g.clearRect(0, 0, c.width, c.height)
  const legacy = img.height === 32
  const part = (sx: number, sy: number, w: number, h: number, dx: number, dy: number, flip = false) => {
    g.save()
    if (flip) { g.translate((dx + w) * scale, dy * scale); g.scale(-1, 1); g.drawImage(img, sx, sy, w, h, 0, 0, w * scale, h * scale) }
    else g.drawImage(img, sx, sy, w, h, dx * scale, dy * scale, w * scale, h * scale)
    g.restore()
  }
  const aw = slim ? 3 : 4
  part(8, 8, 8, 8, 4, 0); part(20, 20, 8, 12, 4, 8)
  part(44, 20, aw, 12, 4 - aw, 8); legacy ? part(44, 20, aw, 12, 12, 8, true) : part(36, 52, aw, 12, 12, 8)
  part(4, 20, 4, 12, 4, 20); legacy ? part(4, 20, 4, 12, 8, 20, true) : part(20, 52, 4, 12, 8, 20)
  if (!legacy) {
    part(20, 36, 8, 12, 4, 8); part(44, 36, aw, 12, 4 - aw, 8); part(52, 52, aw, 12, 12, 8); part(4, 36, 4, 12, 4, 20); part(4, 52, 4, 12, 8, 20)
  }
  part(40, 8, 8, 8, 4, 0)
}
export async function headFromSkin(dataUrl: string, size = 36): Promise<string> {
  const img = await loadImg(dataUrl)
  const c = document.createElement('canvas'); c.width = c.height = size
  const g = c.getContext('2d')!; g.imageSmoothingEnabled = false
  g.drawImage(img, 8, 8, 8, 8, 0, 0, size, size); g.drawImage(img, 40, 8, 8, 8, 0, 0, size, size)
  return c.toDataURL()
}
