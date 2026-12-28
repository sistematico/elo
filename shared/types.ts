// Contrato entre o servidor (Bun) e a interface (Vue). Sem dependências de plataforma.
export const MESSAGE_KINDS = ['text', 'audio', 'image'] as const
export const CALL_KINDS = ['offer', 'answer', 'ice', 'end'] as const

export type MessageKind = (typeof MESSAGE_KINDS)[number]
export type CallKind = (typeof CALL_KINDS)[number]
export type EventKind = MessageKind | CallKind

export const isMessageKind = (kind: unknown): kind is MessageKind => MESSAGE_KINDS.includes(kind as MessageKind)
export const isCallKind = (kind: unknown): kind is CallKind => CALL_KINDS.includes(kind as CallKind)

/** Família reservada às contas de demonstração das lojas. */
export const REVIEW_FAMILY = '@review'

export interface EloEvent {
  id: number
  sender: number
  recipient: number
  kind: EventKind
  body: string
  time: number
}

export interface Me {
  id: number
  name: string
  family: string
  photoVersion: number
}

export interface Contact {
  id: number
  name: string
  photoVersion: number
  online: boolean
  unread: number
}

export interface Removal {
  seq: number
  message: number
}

export interface SyncResult {
  user: Me
  people: Contact[]
  events: EloEvent[]
  removals: Removal[]
  pushKey: string | null
}

export interface AdminPerson {
  id: number
  name: string
  family: string
  active: boolean
  pending: boolean
  expires: number
}

export interface AdminResult {
  invite?: string
  people: AdminPerson[]
}
