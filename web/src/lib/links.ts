export const inviteLink = (code: string) => location.origin + '/#' + code
export const localOnly = () => ['localhost', '127.0.0.1'].includes(location.hostname)
/** Aceita o link inteiro ou só o código. */
export const inviteCode = (text: string) => text.trim().split('#').pop() ?? ''
