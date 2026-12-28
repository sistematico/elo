import { and, eq } from 'drizzle-orm'
import webpush from 'web-push'
import { unreadCount } from './contacts.ts'
import type { Db } from './database.ts'
import { people, pushConfig, pushSubscriptions } from './schema.ts'

export type SendPush = (...args: Parameters<typeof webpush.sendNotification>) => Promise<unknown>

export function createPush(db: Db, subject: string, sendPush: SendPush = webpush.sendNotification.bind(webpush)) {
  const readKeys = () => db.select({ publicKey: pushConfig.publicKey, privateKey: pushConfig.privateKey }).from(pushConfig).get()
  if (!readKeys()) db.insert(pushConfig).values({ id: 1, ...webpush.generateVAPIDKeys() }).onConflictDoNothing().run()
  const vapid = readKeys()!

  /** O alerta leva apenas a contagem, nunca nomes ou conteúdo. */
  function notify(id: number) {
    const payload = JSON.stringify({ badge: unreadCount(db, id) })
    const rows = db.select({
      endpoint: pushSubscriptions.endpoint,
      session: pushSubscriptions.session,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth,
    }).from(pushSubscriptions)
      .innerJoin(people, and(eq(people.id, pushSubscriptions.owner), eq(people.session, pushSubscriptions.session)))
      .where(eq(pushSubscriptions.owner, id)).all()
    for (const { endpoint, session, p256dh, auth } of rows) {
      sendPush({ endpoint, keys: { p256dh, auth } }, payload, {
        TTL: 300, urgency: 'high', timeout: 5000, vapidDetails: { subject, ...vapid },
      }).catch((error: { statusCode?: number }) => {
        // Assinatura encerrada pelo serviço de push.
        if (error.statusCode === 404 || error.statusCode === 410) {
          db.delete(pushSubscriptions).where(and(
            eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.owner, id), eq(pushSubscriptions.session, session),
          )).run()
        }
      })
    }
  }
  return { publicKey: vapid.publicKey, notify }
}

export type Push = ReturnType<typeof createPush>
