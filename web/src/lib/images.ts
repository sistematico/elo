const TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const IMAGE_ACCEPT = TYPES.join(',')

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, context: canvas.getContext('2d')! }
}

async function open(file: File, limitMB: number) {
  if (file.size > limitMB * 1024 * 1024 || !TYPES.includes(file.type)) throw Error('Imagem não aceita')
  return createImageBitmap(file)
}

/** Recorta o centro e devolve só os pixels RGBA de 96 × 96 em base64, sem metadados. */
export async function avatarPixels(file: File) {
  const image = await open(file, 12)
  const size = Math.min(image.width, image.height)
  const { context } = surface(96, 96)
  context.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 96, 96)
  image.close()
  return btoa(String.fromCharCode(...context.getImageData(0, 0, 96, 96).data))
}

export const pixelsToImage = (data: string) => new ImageData(Uint8ClampedArray.from(atob(data), c => c.charCodeAt(0)), 96)

/** JPEG de até 1440 pixels no lado maior. */
export async function messageJpeg(file: File) {
  const image = await open(file, 20)
  const scale = Math.min(1, 1440 / Math.max(image.width, image.height))
  const { canvas, context } = surface(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)))
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas.toDataURL('image/jpeg', .82)
}
