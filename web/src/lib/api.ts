import type { SyncResult } from '../../../shared/types.ts'
import type { MessageKind, CallKind } from '../../../shared/types.ts'

/** Corpo e resposta de cada rota autenticada do servidor. */
interface Routes {
  'sync': [{ after: number; removedAfter: number }, SyncResult]
  'login': [{ code: string }, true]
  'send': [{ to: number; kind: MessageKind | CallKind; body: string }, true]
  'read': [{ to: number; through: number }, true]
  'remove': [{ to: number; message: number; action: 'self' | 'both' }, true]
  'photo': [{ to: number }, { avatar: string | null }]
  'avatar': [{ body: string | null }, true]
  'invite': [{ name: string }, { invite: string }]
  'block': [{ to: number }, true]
  'delete': [Record<string, never>, true]
  'push/subscribe': [{ subscription: PushSubscriptionJSON }, true]
  'push/unsubscribe': [{ endpoint: string }, true]
}

let unauthorized = () => { }
export const onUnauthorized = (handler: () => void) => { unauthorized = handler }

/** Devolve undefined quando não há sessão e lança erro nas demais falhas. */
export async function api<P extends keyof Routes>(path: P, data: Routes[P][0]): Promise<Routes[P][1] | undefined> {
  const response = await fetch('/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  if (response.status === 401) {
    unauthorized()
    return
  }
  if (!response.ok) throw Error('Falha em ' + path)
  return response.json()
}
