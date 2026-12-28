import { api } from '../lib/api.ts'
import { pixelsToImage } from '../lib/images.ts'

const photos = new Map<number, { version: number; image: Promise<ImageData | undefined> }>()

/** Miniatura do contato, baixada uma vez por versão. */
export function photoOf(id: number, version: number) {
  const saved = photos.get(id)
  if (saved?.version === version) return saved.image
  const image = api('photo', { to: id })
    .then(result => result?.avatar ? pixelsToImage(result.avatar) : undefined)
    .catch(() => {
      photos.delete(id)
      return undefined
    })
  photos.set(id, { version, image })
  return image
}
