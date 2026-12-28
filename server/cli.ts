import type { Accounts } from './accounts.ts'

/** Executa um comando do terminal e devolve o texto a mostrar. */
export function runCommand(accounts: Accounts, command: string, args: string[]) {
  const [arg, family] = args
  switch (command) {
    case 'admin-inicializar':
      return 'Senha inicial do admin: ' + accounts.initAdmin()
    case 'admin':
      return 'Código de administração (5 minutos): ' + accounts.adminCode()
    case 'convidar':
      return '/#' + accounts.invite(arg, family)
    case 'remover':
      if (!Number.isSafeInteger(Number(arg)) || !arg) throw Error('Informe o número mostrado em listar')
      return accounts.revoke(Number(arg))
    case 'revisao':
      if (arg !== 'ativar' && arg !== 'desativar') throw Error('Use ativar ou desativar')
      return accounts.review(arg === 'ativar')
    case 'listar':
      return Bun.inspect.table(accounts.list())
    default:
      throw Error('Comandos: admin-inicializar, admin, convidar, listar, remover, revisao')
  }
}
