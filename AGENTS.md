# Manutenção do Elo

## Produto

Use português brasileiro na interface, na documentação e nos comentários. Preserve controles grandes, alto contraste, rótulos claros e navegação por teclado. Teste em 360 px e com fonte ampliada.

## Tecnologias

- **Bun** executa o servidor, instala pacotes (`bun.lock`) e roda os testes. Não use npm nem Node.js.
- **TypeScript** estrito em todo o código. Importe com a extensão `.ts` ou `.vue`.
- **Vue 3** com `<script setup lang="ts">` e Composition API. **Vite** compila `web/` para `dist/`.
- **Drizzle ORM** sobre `bun:sqlite`. Evite SQL em texto fora de `sql` do Drizzle.

A interface compilada não pode depender de recursos externos (CDN, fontes, scripts), pois é usada em rede local sem internet. Dependências novas precisam de justificativa. Vue e ferramentas ficam em `devDependencies`. Só o que o servidor importa vai em `dependencies`.

Versões fixas com motivo:

- `typescript` 6: o `vue-tsc` 3.4 não funciona com o 7. O servidor é conferido por `bun check`, equivalente ao 7.1.
- `drizzle-orm` 0.45 e `drizzle-kit` 0.31: são as estáveis. A documentação oficial já descreve a 1.0 em rc, com outro formato de pasta de migrações.

Consulte a documentação atual antes de mudar a configuração: [Bun](https://bun.com/docs/llms.txt), [Vite](https://vite.dev/llms.txt), [Vue](https://vuejs.org/llms.txt), [Drizzle](https://orm.drizzle.team/llms.txt).

## Estrutura

- `server/index.ts` — entrada: inicia o servidor ou executa um comando do terminal (`cli.ts`).
- `server/elo.ts` — `createElo` monta tudo e trata as requisições. `admin.ts` cuida do painel, `accounts.ts` das contas, `contacts.ts` de quem enxerga quem, `push.ts` das notificações.
- `server/schema.ts` e `server/database.ts` — tabelas, conexão e migração.
- `shared/types.ts` — contrato entre servidor e interface.
- `web/src/composables/` — estado e regras da interface. `elo.ts` guarda o estado e a sincronização.
- `web/src/components/` — componentes. `web/src/sw.ts` — service worker, compilado por `scripts/build-sw.ts`.
- `android/` e `ios/` — WebViews que carregam o servidor publicado.

As rotas da API são POST na raiz (`/sync`, `/send`...). Rota nova exige atualizar também o proxy em `vite.config.ts` e os tipos em `web/src/lib/api.ts`. Mantenha compatibilidade com clientes já abertos.

Os `id` do HTML são usados por `web/src/style.css` e por `tests/pwa.ts`. Alguns estilos dependem do atributo `hidden`, por isso o compositor usa `:hidden` em vez de `v-show`.

## Aparência

- Cores, sombras e raios vêm das variáveis no início de `web/src/style.css`. Não use cores soltas nos componentes.
- O botão padrão é a ação principal. Use `.secondary`, `.danger`, `.danger-text`, `.row` e `.icon-button` para os demais. Vermelho cheio só para ações destrutivas ou desligar.
- Símbolos vêm de `AppIcon.vue`, não de caracteres como ⋮ ou ×. Botão só com ícone precisa de `aria-label`.
- Abaixo de 64rem de largura aparece uma tela por vez. Acima, lista e conversa ficam lado a lado. As duas usam os mesmos componentes.
- Ao mudar a aparência, gere capturas com `ELO_SHOTS=pasta bun run test:pwa` e olhe cada uma. Os testes não percebem tudo.

## Segurança e privacidade

- Valide sessão e destinatário no servidor. Nunca confie no remetente informado pelo cliente. Use `visibleTo` para decidir quem é contato.
- Não registre convites, cookies ou mensagens, nem em mensagens de erro.
- Guarde convites e sessões só como hash.
- Mantenha a CSP restrita: sem scripts ou estilos embutidos, sem `v-html`.
- O service worker guarda apenas arquivos públicos, nunca respostas da API nem a administração.
- Não versione `data/`, certificados, chaves ou `dist/`.

## Banco de dados

Altere `server/schema.ts`, execute `bun run db:generate -- --name descricao`, revise o SQL e versione `drizzle/`. As migrações são aplicadas ao iniciar. Não edite migrações publicadas nem `adoptLegacy`, que prepara bancos anteriores ao Drizzle. A migração inicial usa `IF NOT EXISTS` de propósito. O deploy não reverte o banco, então prefira mudanças que a versão anterior também aceite.

## Produção

O serviço roda na VPS com o usuário `nginx` e o Bun em `~nginx/.bun/bin/bun`. Não exija Bun em `/usr/local` nem outro usuário. `deploy/elo.service` é um modelo preenchido por `deploy/setup.sh`: mudanças nele só valem após `bash deploy/bootstrap.sh nginx`. O push em `main` publica apenas o aplicativo.

## Antes de concluir

1. Execute `bun run test` (tipos, compilação e testes).
2. Se mudou a interface, execute `bun run test:pwa`. Sem Chrome instalado, indique o executável em `ELO_CHROME`.
3. Para testar manualmente, use `DATA` apontando para uma pasta temporária em todos os comandos. `bun run dev` abre em http://127.0.0.1:5173.
4. Siga o roteiro do README em dois aparelhos.
5. Atualize o README e documente o que ficou sem validação.
