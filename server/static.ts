import { existsSync } from 'node:fs'
import { join } from 'node:path'

const pages: Record<string, string> = {
  'index.html': '/',
  'admin.html': '/admin',
  'privacidade.html': '/privacidade',
}

/** Lista fixa montada na inicialização: nenhum caminho vindo do cliente chega ao disco. */
export function loadStatic(dir: string) {
  const files = new Map<string, { file: string; type: string; cache: string }>()
  if (!existsSync(dir)) return files
  for (const name of new Bun.Glob('**/*').scanSync(dir)) {
    const file = join(dir, name)
    const type = name.endsWith('.webmanifest') ? 'application/manifest+json'
      : name.endsWith('.js') ? 'text/javascript' : Bun.file(file).type
    // Os arquivos em assets/ têm hash no nome e nunca mudam de conteúdo.
    const cache = name.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-store'
    files.set(pages[name] ?? '/' + name, { file, type, cache })
  }
  return files
}
