# Elo

O Elo é um aplicativo de comunicação familiar pensado para pessoas idosas, com botões grandes e alto contraste. O administrador reúne parentes pelo nome exato da família no convite. Use nomes distintos para grupos diferentes. Perfis anteriores pertencem ao grupo Principal.

**Esta versão é um protótipo web instalável no iPhone, no Android e no computador.** Os projetos Android e iOS usam a interface web dentro de aplicativos próprios. Ainda não há versões publicadas nas lojas.

## Instalar a versão web (PWA)

Abra [elo.paxa.dev](https://elo.paxa.dev/) no navegador e escolha **Instalar Elo**. O botão abre a confirmação de instalação quando disponível ou mostra as instruções do navegador. Instale antes de usar o convite e abra o app pelo novo ícone. Em alguns sistemas a sessão do navegador não é compartilhada com o aplicativo instalado.

- **Android** — No Chrome, use o menu ⋮ → Adicionar à tela inicial → Instalar.
- **iPhone e iPad** — No Safari, use Compartilhar → Adicionar à Tela de Início. Ative Abrir como App se a opção aparecer.
- **Windows, Linux e macOS** — No Chrome ou Edge, use o ícone de instalação na barra de endereço ou o menu do navegador. No Safari compatível do Mac, use Arquivo → Adicionar ao Dock.

A PWA dispensa APK e lojas. Depois da primeira visita com conexão, o navegador pode abrir a interface sem rede e tentar reconectar. O cache do service worker contém apenas arquivos públicos. Não guarda conversas, convites ou respostas da API. Para trocar mensagens ou ligar, o servidor precisa estar acessível. O acesso pela rede local funciona sem internet quando a própria rede fornece o servidor HTTPS e o DNS.

## Notificações

Em **Conversas**, toque no seu nome (⋮) para abrir **Minha conta**. Escolha ou remova sua foto e ajuste as notificações. O Elo recorta o centro da imagem (JPG, PNG ou WebP de até 12 MB) e envia apenas os pixels da miniatura de 96 × 96. A foto fica visível aos contatos autorizados. Para bloquear alguém, abra a conversa e toque em ⋮.

No iPhone (iOS 16.4 ou superior), instale o Elo na tela inicial, abra pelo ícone, toque no seu nome (⋮) em Conversas e escolha **Ativar notificações**. Autorize o pedido do sistema. Se a instalação pedir um novo convite, no painel administrativo use **Vincular aparelho** no perfil existente, copie o convite e cole no aplicativo instalado. Ao utilizá-lo, a sessão anterior será encerrada sem apagar as conversas. Em navegadores compatíveis no Android e computador, use o mesmo botão. Verifique som, avisos e emblemas nos Ajustes do aparelho; o modo Foco e o silencioso podem limitar os avisos. O push usa internet e não inclui o texto da conversa. O contador considera mensagens novas desde a atualização, marcando como lidas ao abrir a conversa. Teste em dois aparelhos reais com o Elo minimizado e a tela bloqueada; o ambiente CI não consegue verificar a entrega real pelo serviço da Apple.

## Recursos implementados

- Mensagens de texto, emojis e imagens. Selecione JPG, PNG ou WebP de até 20 MB e confirme a prévia. O Elo envia JPEG de até 1440 pixels no lado maior.
- Use ⋯ em uma mensagem para apagar para você. Quem enviou também pode apagar para ambos. A remoção se propaga na próxima sincronização e não alcança cópias já salvas.
- Gravação e reprodução de recados de áudio.
- Chamadas de áudio e vídeo por WebRTC.
- Convites individuais e revogação de acesso pelo administrador.
- Uso em rede local sem internet, com o servidor da família ligado e configurado.

## Comece no computador

O projeto usa TypeScript com [Bun](https://bun.com/docs/installation) 1.5 ou superior, Vue e Vite na interface e Drizzle ORM com SQLite no servidor. A interface compilada não busca nada fora do servidor da família.

Abra um terminal e inicie o servidor. Se você clonou o projeto em outro local, ajuste o caminho nos dois blocos de comandos.

```sh
cd /home/lucas/code/elo
bun install
bun run build
bun start
```

Mantenha o terminal aberto e acesse http://127.0.0.1:3000 no mesmo computador. Para usar o celular, siga a seção [Celulares e rede](#celulares-e-rede). Repita `bun run build` e reinicie o servidor depois de atualizar o código.

Um banco criado pelas versões em Node.js é adotado na primeira inicialização, com perfis, sessões e conversas. Faça uma cópia de `data/` com o servidor parado antes de atualizar.

## Desenvolvimento

`bun run dev` inicia o servidor e o Vite com recarga automática. Abra http://127.0.0.1:5173. O Vite encaminha a API para a porta do servidor. Nesse modo não há service worker, cache offline nem notificações. Use uma pasta temporária para não misturar com os dados reais, por exemplo `DATA=/tmp/elo-dev bun run dev`.

| Comando | Função |
| --- | --- |
| `bun run dev` | Servidor e interface em desenvolvimento |
| `bun run build` | Compila a interface e o service worker em `dist/` |
| `bun start` | Inicia o servidor com a interface compilada |
| `bun run elo <comando>` | Administração pelo terminal |
| `bun run typecheck` | Confere os tipos do servidor, do service worker e do Vue |
| `bun run test` | Tipos, compilação e testes automatizados |
| `bun run test:pwa` | Roteiro no Chrome, após a compilação |
| `bun run db:generate` | Gera a migração após mudar `server/schema.ts` |

| Pasta | Conteúdo |
| --- | --- |
| `server/` | Servidor HTTP, regras de acesso, esquema do banco e comandos do terminal |
| `shared/` | Tipos do contrato entre servidor e interface |
| `web/` | Páginas, componentes Vue, service worker e arquivos públicos |
| `drizzle/` | Migrações SQL, aplicadas ao iniciar |
| `tests/` | Testes do servidor, da migração e do navegador |

Para mudar o banco, altere `server/schema.ts`, execute `bun run db:generate -- --name descricao`, revise o SQL e versione a pasta `drizzle/`. Nunca edite uma migração já publicada.

## Convidar e entrar

Quem já participa abre **Conversas → Convidar**, informa o nome e toca em **Gerar convite**. Compartilhe o link individual em particular. Ele vale 15 minutos e só pode ser usado uma vez. O servidor usa a família de quem convida. Contas de demonstração não podem convidar.

Quem recebe abre o link e toca em **Entrar** ou cola o link na tela de entrada do aplicativo. Um aparelho já conectado mantém a sessão ao abrir o link. Para recuperar um perfil em outro aparelho, peça ao administrador para usar **Vincular aparelho**. Criar um novo perfil não recupera o histórico.

## Administração e primeiro convite

1. Após iniciar ou reiniciar o servidor atualizado, abra [Administrar convites](http://127.0.0.1:3000/admin) no computador do servidor. Em uma instalação HTTPS, acrescente `/admin` ao endereço do Elo.
2. Entre como **admin** com a sua senha. Na primeira configuração manual, execute `bun run elo admin-inicializar` no servidor, com o mesmo usuário e DATA do serviço, para gerar a senha inicial. Guarde-a em um gerenciador de senhas. Se esquecer a senha, no terminal do servidor, na pasta do projeto, execute `bun run elo admin` com o mesmo usuário e diretório DATA do serviço. Digite os 8 números no painel e toque em **Entrar**. O código vale por 5 minutos, com até 5 tentativas.
3. Escreva o nome da pessoa e toque em **Gerar convite**. Copie o link antes de gerar o próximo. Para celulares, use o painel no endereço HTTPS acessível aos aparelhos. Um link de 127.0.0.1 só funciona no próprio computador.
4. Compartilhe somente o convite individual. No aplicativo, cole o link inteiro no campo de convite. Para entrar você mesmo, gere um convite com seu nome.
5. Use **Cancelar convite** ou **Remover acesso** conforme necessário. Ao terminar, toque em **Sair da administração**.

Altere a senha no painel em **Alterar senha de administração** (mínimo de 12 caracteres). A alteração encerra a sessão e preserva os familiares e conversas. A sessão administrativa dura 15 minutos. Recarregar a página perde o acesso. Gerar outro código invalida o anterior e encerra a sessão administrativa anterior. O servidor ignora o antigo arquivo admin.txt. Os convites e acessos dos familiares são preservados.

### Alternativa pelo terminal

Em outro terminal, crie os primeiros convites e confira a lista de participantes.

```sh
cd /home/lucas/code/elo
bun run elo convidar "Maria"
bun run elo convidar "João"
bun run elo listar
```

Cole cada convite em um perfil de navegador diferente e toque em Entrar. Para montar um link, acrescente a saída completa ao endereço sem barra final. O convite vale 15 minutos e funciona uma vez. Entregue pessoalmente após confirmar a identidade. Quem receber o código pode assumir aquele nome. Todos veem os nomes dos participantes. Não há busca pública.

Para bloquear um aparelho ou cancelar um convite, confira o número em listar e execute, por exemplo, `bun run elo remover 2`. A revogação impede novos acessos. Dados já baixados continuam no dispositivo. Cada convite cria um perfil separado. Um novo perfil não recupera conversas anteriores.

## Celulares e rede

Hospede em um computador que fique ligado. Use certificado TLS confiável nos aparelhos e correspondente ao nome do servidor. Para escutar em todas as interfaces, use

```sh
CERT=/caminho/certificado.pem KEY=/caminho/chave.pem PORT=8443 bun start
```

Acesse https://elo.exemplo.org:8443 substituindo pelo seu domínio. No iPhone use Compartilhar → Adicionar à Tela de Início no Safari. No Android use Instalar aplicativo ou Adicionar à tela inicial no Chrome. Instale antes de colar o convite para manter a sessão no contexto correto.

- Para funcionar sem internet, mantenha o servidor na rede da família, com DNS local apontando o domínio para o IP interno, certificado válido e Wi-Fi sem isolamento de clientes. Não há recursos externos. Teste desligando a conexão WAN do roteador e os dados móveis.
- Para acesso remoto, use VPN familiar com acesso ao mesmo servidor e endereço. Não exponha este protótipo diretamente à internet. Duas instalações independentes não sincronizam.
- Para chamadas, mantenha o Elo aberto nos dois aparelhos e permita microfone e câmera. WebRTC direto depende de rota entre os aparelhos. Redes diferentes podem exigir TURN, ainda ausente. Notificações de mensagem em segundo plano usam Web Push quando autorizadas e com internet; chamadas ainda exigem o aplicativo aberto. Não há Bluetooth ou comunicação sem servidor.
- O servidor armazena texto e áudio em SQLite em data/ sem criptografia de ponta a ponta. Proteja o disco, as cópias de segurança e a conta do administrador. Não use para emergências ou conteúdo sensível.

## Aplicativos Android e iOS

Os dois clientes carregam a interface do servidor em WebView e mantêm a sessão por cookie. O destino dos dois aplicativos é `https://elo.paxa.dev`. Para outro servidor, ajuste os arquivos abaixo. A origem é fixa para impedir navegação para outros sites dentro do aplicativo. A mudança de servidor exige recompilação. Não coloque chaves ou convites no código.

- **Android** — Edite `android/app/src/main/java/br/familia/elo/MainActivity.java`. Abra a pasta android no Android Studio com SDK 36, JDK 17 e Gradle 8.11.1 instalado localmente (sem wrapper no repositório). Selecione um dispositivo com Android 8 ou superior e execute Run. Para gerar um APK de teste pelo terminal, use `cd android && gradle assembleDebug`.
- **iOS** — Edite `ios/Elo/Elo.swift`. Em um Mac com Xcode e XcodeGen instalados, execute `cd ios && xcodegen generate && open Elo.xcodeproj`. Em Signing & Capabilities, selecione sua equipe e um identificador disponível. Execute no iPhone com iOS 16 ou superior.

Use um convite por instalação. Abra o app e cole o convite manualmente. Links externos abrem no navegador. Verifique as permissões de câmera, microfone e rede local, além da persistência da sessão após fechar e reabrir. Os projetos ainda não foram compilados ou assinados neste ambiente.

## Validação e próximos passos

Os testes automatizados passaram com um banco SQLite temporário. Eles verificam o bloqueio de acesso sem sessão, a rejeição de convites reutilizados, a privacidade da conversa diante de um terceiro familiar, a revogação de acesso e a migração de bancos anteriores. Para repetir os testes, execute `bun run test` na pasta do projeto.

O roteiro `bun run test:pwa` usa o Chrome instalado, ou o executável indicado em `ELO_CHROME`, com servidor e banco temporários. Cobre entrada, administração, mensagens, imagens, exclusão, bloqueio, reabertura sem rede, gravação e reprodução de áudio e chamadas entre duas sessões. Microfone, câmera e rede são simulados no mesmo computador. Para salvar capturas de tela, indique uma pasta existente em `ELO_SHOTS`.

A interface foi conferida no Chromium em 360 px, com fonte ampliada em até 150% e navegação por teclado. Com perfis em sessões isoladas e um banco temporário, foram testados o acesso por convite, as mensagens nos dois sentidos, as carinhas e a reabertura da interface PWA sem conexão.

**Validação pendente** — A versão em Bun e Vue ainda não foi testada em aparelhos físicos, em leitores de tela, com entrega real de push nem na VPS. O workflow e o `bootstrap.sh` atualizados ainda não foram executados. Confira também a escolha e remoção da foto nas versões nativas para Android e iOS.  O roteiro em dois aparelhos físicos ainda precisa cobrir chamadas, gravação e reprodução de áudio, perda de Wi-Fi, funcionamento em rede local sem internet, notificações em segundo plano e leitores de tela.

Em dois aparelhos, confira as margens no iPhone, o convite de participante, a prévia de imagens e a exclusão nos dois modos. Confirme envio nos dois sentidos, emojis, gravação e cancelamento, reprodução cruzada, atender, recusar, desligar e reconectar após perder o Wi-Fi. Repita com leitor de tela e fonte ampliada.

Antes de produção, priorize revisão de segurança, criptografia ponta a ponta com biblioteca auditada, paginação do histórico, limites de armazenamento e testes com idosos. Depois, vinculação de vários dispositivos, TURN autenticado e distribuição móvel. Avalie Bluetooth em um protótipo nativo separado.

## Publicação na App Store e no Google Play

Guia revisado em dezembro de 2026. Confira os requisitos oficiais antes de cada envio. Os comandos de desenvolvimento acima permitem testar o protótipo. Para distribuir uma versão pública, siga primeiro a preparação comum e depois o roteiro da loja desejada.

### Preparação comum às duas lojas

**O Elo ainda não está pronto para envio.** Resolva estes pontos antes de solicitar revisão.

1. **Separe as famílias.** O servidor filtra contatos e conversas por família. A administração é centralizada. Teste que uma família não consegue ver nomes, mensagens nem chamadas da outra. Se o objetivo for avaliar o app apenas com parentes, comece pelo TestFlight ou pelo teste interno do Google Play.
2. **Prepare o servidor.** Depois da revisão de segurança, configure o endereço HTTPS definitivo nos dois clientes conforme a seção de aplicativos. Verifique o certificado, a disponibilidade fora do Wi-Fi de casa e a recuperação após queda de conexão. Proteja o painel administrativo. Não exponha o protótipo atual diretamente à internet.
3. **Viabilize a revisão.** Crie um ambiente de demonstração isolado, acessível pela versão enviada, com dados fictícios e dois perfis para testar conversas e chamadas. Ative os perfis de revisão conforme as instruções abaixo. O convite atual vence em 15 minutos e só funciona uma vez. Teste o acesso após reinstalar, em outra rede, sem depender de uma pessoa enviando códigos. Informe as credenciais somente nos campos privados das lojas. Nunca forneça o código administrativo nem acesso à família real. Consulte as [regras de acesso do Google](https://support.google.com/googleplay/android-developer/answer/15748846) e as [diretrizes da Apple](https://developer.apple.com/app-store/review/guidelines/).
4. **Revise segurança e privacidade.** Publique páginas HTTPS de suporte e política de privacidade acessíveis sem login. Inclua o link da política no app. Documente quem opera o servidor, quais dados recebe, finalidade, retenção, compartilhamento, proteção e exclusão. Considere nomes, identificadores, textos, áudios e registros do servidor. Diferencie as chamadas diretas dos recados armazenados. Não anuncie criptografia de ponta a ponta para as mensagens. Revogar acesso mantém registros no banco. Implemente os fluxos de exclusão de conta e dados aplicáveis, inclusive solicitação no app e página externa para o Google. Revise também bloqueio, denúncia e tratamento de abuso em mensagens.
5. **Confira a experiência móvel.** A interface atual depende de WebView. A Apple pode recusar um aplicativo que apenas reproduz um site pela diretriz 4.2. Avalie o valor específico para celular, como atendimento de chamadas integrado ao sistema e recursos de acessibilidade. Teste em aparelhos reais com VoiceOver, TalkBack, fonte ampliada, câmera e microfone permitidos e negados. Verifique chamadas entre redes diferentes, perda de Wi-Fi e retorno ao app. Não prometa atendimento em segundo plano enquanto esse recurso estiver ausente.
6. **Prepare a ficha.** Verifique a disponibilidade do nome Elo. Separe ícone, descrição curta e completa, contato de suporte e capturas reais com familiares fictícios. Mostre entrada por convite, contatos, conversa e chamada. Use os tamanhos solicitados por cada console. Informe que o serviço requer convite e servidor configurado.

### Apple App Store — iPhone e iPad

#### 1. Conta, assinatura e identificação

1. Em um Mac, instale Xcode e XcodeGen. A Apple exige Xcode 26 ou superior com SDK do iOS 26 ou superior para envios desde 28 de abril de 2026. O SDK de compilação pode coexistir com o mínimo de instalação iOS 16 do Elo. Confira os [requisitos de envio](https://developer.apple.com/support/upcoming-requirements/).
2. Inscreva-se no [Apple Developer Program](https://developer.apple.com/programs/enroll/), conclua a verificação, aceite os contratos e mantenha a associação ativa. Adicione a conta em Xcode → Settings → Accounts.
3. Em `ios/project.yml`, escolha um `PRODUCT_BUNDLE_IDENTIFIER` exclusivo da equipe. O valor inicial é `br.familia.elo`. Defina `MARKETING_VERSION` para a versão pública, por exemplo `"1.0"`, e `CURRENT_PROJECT_VERSION` para o número da compilação, por exemplo `1`. Guarde alterações permanentes no YAML, pois o XcodeGen recria o projeto.
4. Na raiz do repositório, execute

```sh
cd ios
xcodegen generate
open Elo.xcodeproj
```

5. Selecione o alvo Elo → Signing & Capabilities → Automatically manage signing. Escolha a equipe responsável e confirme que o identificador está registrado em [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/identifiers/list). Resolva erros de assinatura antes de continuar.
6. Confira o ícone em Assets, as justificativas de câmera, microfone e rede local e as famílias de dispositivos suportadas. Se incluir iPad, teste também nesse formato. Conecte um aparelho, selecione-o como destino e execute Product → Run.

#### 2. Cadastro, envio e TestFlight

1. Entre no [App Store Connect](https://appstoreconnect.apple.com/), abra Apps → + → New App. Escolha iOS, nome disponível, idioma principal, o mesmo Bundle ID e um SKU interno único, como `elo-ios-001`. Salve.
2. No Xcode, escolha o esquema Elo e um destino genérico de dispositivo iOS físico. Execute Product → Archive. Se a opção estiver desativada, confira se o destino é um simulador.
3. Em Window → Organizer → Archives, escolha o arquivo recém-criado. Use Validate App, corrija os erros e depois Distribute App → App Store Connect → Upload. Revise equipe, assinatura e versão. Aguarde o processamento e confira os avisos recebidos. Veja o [guia de envio de compilações](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/).
4. Na aba TestFlight, selecione a compilação, responda às perguntas de conformidade de exportação conforme a criptografia realmente usada e adicione testadores internos. Para participantes externos, crie um grupo, informe o que testar e conclua a revisão beta quando solicitada. Instale pelo TestFlight e repita os testes com a versão distribuída.

#### 3. Revisão e lançamento

1. Em App Store Connect, complete informações do app, categoria, classificação etária, direitos sobre conteúdo, preço e países. Em App Privacy, declare as práticas reais do app, do servidor e dos serviços integrados. Verifique se alguma API exige manifesto de privacidade e justificativa.
2. Na página da versão, adicione descrição, palavras-chave, URLs de suporte e privacidade, capturas por dispositivo exigido e a compilação processada. Em App Review Information, forneça contato, credenciais de demonstração e instruções para reproduzir uma conversa e uma chamada.
3. Escolha lançamento manual para controlar a data. Clique em **Add for Review** e, na submissão, em **Submit for Review**. Acompanhe mensagens e responda às dúvidas da equipe. Após aprovação, use **Release This Version** quando o servidor estiver pronto. Consulte o [passo a passo de submissão da Apple](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/).

### Google Play Store — Android

#### 1. Conta e configuração do projeto

1. Crie uma conta no [Google Play Console](https://play.google.com/console/), escolha o tipo pessoal ou organização, conclua o cadastro, o pagamento e as verificações solicitadas. Crie o aplicativo, defina idioma, nome, tipo aplicativo, preço e aceite as declarações aplicáveis.
2. **Verifique a configuração Android antes de enviar.** O arquivo `android/app/build.gradle` usa `compileSdk 36` e `targetSdk 36`. Desde 31 de agosto de 2026, novos apps de celular e atualizações exigem API 36 ou superior. Confira a [política de API de destino](https://support.google.com/googleplay/android-developer/answer/11926878). Instale a plataforma necessária no SDK Manager. Atualize o Android Gradle Plugin e o Gradle para versões compatíveis com o SDK escolhido, ajuste `compileSdk` e `targetSdk`, sincronize e teste as mudanças de comportamento. Aumentar o alvo não exige automaticamente aumentar `minSdk`.
3. Defina um `applicationId` disponível e definitivo antes do primeiro envio. Para manter o código Java atual, preserve o `namespace` se mudar apenas o identificador da loja. Defina `versionCode` como inteiro crescente e `versionName` como versão visível, por exemplo `'1.0'`.

#### 2. Gerar e proteger o pacote assinado

1. Abra a pasta `android` no Android Studio. Após sincronizar, escolha Build → Generate Signed Bundle / APK → Android App Bundle e selecione o módulo app.
2. Na primeira publicação, escolha **Create new** para gerar a chave de upload. Salve o arquivo `.jks` fora do repositório. Defina alias, senhas fortes e validade suficiente. Guarde uma cópia de segurança protegida e registre o alias e as senhas no gerenciador de senhas da equipe.
3. Selecione a variante **release**, escolha a pasta de saída e gere o arquivo `.aab`. Localize-o pela notificação do Android Studio. O APK de depuração usado durante o desenvolvimento não serve para esse envio.
4. Na primeira versão no Play Console, configure **Play App Signing**. Na opção padrão, o Google gerencia a chave de assinatura entregue aos usuários e você assina cada pacote com a chave de upload. Confira o [guia de assinatura Android](https://developer.android.com/studio/publish/app-signing).

#### 3. Ficha, testes e produção

1. Complete a ficha principal com nome, descrições, ícone, imagem de destaque, capturas de tela e contato. Em Conteúdo do app, preencha política de privacidade, Segurança dos dados, anúncios, público-alvo, classificação indicativa e demais declarações solicitadas. Em Acesso ao app, informe a restrição por convite e as instruções e credenciais reutilizáveis em inglês.
2. Em Teste interno, crie uma versão, envie o AAB, inclua notas, resolva os erros e disponibilize para uma lista de testadores. Compartilhe o link de adesão e instale pelo Google Play. Verifique o relatório de pré-lançamento e teste uma atualização sem perder a sessão.
3. Para contas pessoais criadas após 13 de novembro de 2023, faça um **teste fechado com pelo menos 12 testadores inscritos continuamente por 14 dias**. O teste interno não substitui essa etapa. Colete feedback, registre correções e solicite acesso à produção no painel. Responda às perguntas sobre os testes e aguarde a aprovação. Veja os [requisitos de teste do Google](https://support.google.com/googleplay/android-developer/answer/14151465).
4. Com acesso liberado, selecione países e regiões em Produção. Promova a versão testada ou crie uma versão com o AAB assinado. Confira as notas, revise os avisos e envie as alterações para análise em Visão geral da publicação. Se usar publicação gerenciada, libere as alterações aprovadas no momento desejado. Consulte o [guia de lançamento do Google Play](https://support.google.com/googleplay/android-developer/answer/9859348).

### Depois da publicação

- Instale pelas lojas em aparelhos limpos. Gere convites novos, confira o envio e recebimento de mensagens e faça uma chamada entre Android e iPhone. Acompanhe falhas, avaliações e solicitações de suporte.
- Para corrigir uma compilação já enviada, aumente `CURRENT_PROJECT_VERSION` no iOS e `versionCode` no Android antes de gerar os respectivos pacotes. Para uma nova versão pública, atualize também `MARKETING_VERSION` e `versionName`. Preserve identificadores e assinatura.
- Registre o commit de cada versão, mantenha compatibilidade do servidor com clientes antigos e repita os testes antes de atualizar a interface compartilhada.


## Deploy web em elo.paxa.dev

> **Migração de Node.js para Bun** — Faça uma vez, antes do primeiro push em main com esta versão. Até lá o workflow para antes de publicar e a versão atual continua no ar.
>
> 1. Em psique, confirme que o usuário `nginx` tem o Bun 1.5 ou superior em `~/.bun/bin/bun`. Não é preciso instalar em outro lugar.
> 2. No computador com acesso root, com as mudanças já em um commit local, execute `bash deploy/bootstrap.sh nginx`. Ele confere o Bun, guarda o banco e o serviço anteriores em `/root/elo-antes-do-bun.*`, troca o serviço e publica. O Elo fica fora do ar por alguns segundos.
>
> Nesta primeira troca o retorno automático não funciona, pois a versão anterior depende do serviço em Node.js. Para voltar, copie o `elo.service` guardado para `/etc/systemd/system/`, execute `systemctl daemon-reload`, aponte `releases/current` para a versão anterior e reinicie. O banco atual continua compatível com ela.

O serviço roda com o usuário de deploy (`nginx`) e o Bun dele. Um `bun upgrade` feito por esse usuário vale para o Elo no próximo reinício. O usuário `nginx` também passa a ser dono de `/var/lib/elo`, então qualquer outro site ou processo que rode com ele consegue ler o banco.

O workflow `.github/workflows/deploy.yml` usa push em main ou execução manual em Actions → Elo web. Os jobs de Android e iOS compilam separadamente, sem assinatura de distribuição. O job web exige testes aprovados e envia o servidor, as migrações, a interface compilada e as dependências de produção, reunidos por `deploy/package.sh`. O SQLite e os segredos ficam em /var/lib/elo entre versões.

1. Aponte o DNS para a VPS psique (23.94.50.176). Verifique as portas públicas 80 e 443, Nginx com /etc/nginx/sites.d ou /etc/nginx/conf.d, Certbot com o plugin DNS da Cloudflare, Bun 1.5+ na pasta do usuário de deploy (~/.bun/bin/bun), systemd, curl, tar e flock. Em SELinux, confirme a permissão do Nginx para conectar ao backend em 127.0.0.1:3187. Mantenha essa porta interna.
2. Use PROJECT_PATH=/var/www/elo.paxa.dev (valor padrão). Configure os Secrets SSH_USER, SSH_PORT e SSH_PASS (ou SSH_KEY). A chave pública de host em deploy/known_hosts veio do cadastro SSH de psique. Se houver rotação, confirme a nova chave pelo console da VPS antes de atualizá-la.
3. Na primeira instalação, execute o comando abaixo no computador que acessa `root@psique` com chave SSH. Informe apenas o nome do usuário Linux correspondente a SSH_USER. O script instala o serviço, configura o Nginx e Certbot, valida o sudoers e publica o checkout local. Use uma cópia limpa e revisada do repositório. A chave SSH de root permanece no computador.

```sh
cd /home/lucas/code/elo
bash deploy/bootstrap.sh nginx
```

Em psique, o usuário de deploy é `nginx`. O instalador verifica se um certificado existente cobre `elo.paxa.dev`, inclusive um curinga válido para `*.paxa.dev`. Só na ausência de um certificado válido executa `certbot certonly --dns-cloudflare --dns-cloudflare-credentials /etc/cloudflare.ini --non-interactive -d elo.paxa.dev` com as opções do alias Bash `mkcert` de psique. A validação DNS dispensa o desafio HTTP. Não força webroot nem altera tokens, contas ou hooks de renovação. Mantenha /etc/cloudflare.ini apenas na VPS, fora do repositório e dos logs. Confirme que a renovação existente recarrega o Nginx.

O arquivo preferencial é `/etc/nginx/sites.d/70-elo.paxa.dev.conf`. A configuração antiga em conf.d é migrada somente se identificada como gerenciada pelo Elo. O script valida a inclusão via `nginx -T` e restaura o arquivo anterior se o teste ou a recarga falhar.

O exemplo em [deploy/elo.sudoers.example](deploy/elo.sudoers.example) permite apenas o comando de reinício do Elo. O instalador substitui o usuário de exemplo, valida a regra com visudo e instala /etc/sudoers.d/elo como root:root com modo 0440. Para instalar apenas a regra a partir de um checkout confiável na VPS, execute como root `bash deploy/install-sudoers.sh usuario_de_deploy`. Confira as demais permissões com `sudo -l -U usuario_de_deploy`. O script não restringe permissões concedidas por outros arquivos.

4. Para deploys normais basta permissão de escrita em /var/www/elo.paxa.dev/releases e sudo sem senha restrito a `/usr/bin/systemctl restart elo.service`. Não conceda sudo irrestrito ao robô. Revise as configurações de produção e a renovação do certificado. Alterações em deploy/elo.service ou deploy/elo.conf após a instalação exigem reaplicar setup.sh. Proteja main e o ambiente production no GitHub.
5. Confira `curl -fsS https://elo.paxa.dev/health` e compare version com o SHA da publicação. O script tenta voltar ao link da versão anterior em caso de falha no teste HTTPS. Não reverte o banco. Faça backup SQLite consistente antes de migrações. Diagnóstico na VPS com `sudo journalctl -u elo.service -n 60`. Na pasta da versão ativa, execute `sudo -u nginx env DATA=/var/lib/elo ~nginx/.bun/bin/bun server/index.ts admin` e use o código em /admin. Não compartilhe o código.
6. Revise o texto em /privacidade com o responsável pelo serviço antes da distribuição pública, incluindo identificação, canal externo de denúncias e exclusão, retenção de backups e registros do proxy. Teste acessibilidade e chamadas em aparelhos reais.

### Credenciais de demonstração das lojas

No servidor, ative somente durante a avaliação. O comando troca as duas credenciais e apaga as conversas de demonstração anteriores.

```sh
cd /var/www/elo.paxa.dev/releases/current
sudo -u nginx env DATA=/var/lib/elo ~nginx/.bun/bin/bun server/index.ts revisao ativar
```

Abra /var/lib/elo/review.txt de forma privada na VPS. Cada linha corresponde a um perfil de teste reutilizável. Forneça os códigos apenas nos campos privados de revisão. Use um por aparelho. Um novo login encerra a sessão anterior daquele perfil. Os dois perfis só podem conversar entre si. Nunca use dados reais. Para encerrar o acesso e limpar a demonstração, execute na mesma pasta

```sh
sudo -u nginx env DATA=/var/lib/elo ~nginx/.bun/bin/bun server/index.ts revisao desativar
```

## Instalar o Elo por APK sem publicar no Google Play

### Baixar pelo GitHub

Cada push na branch `main` dispara a compilação do APK no GitHub Actions. O resumo da execução inclui um link para o ZIP após a verificação da assinatura. A execução manual é opcional. O APK de distribuição requer os Secrets descritos abaixo.

1. Abra [Actions → Elo web](https://github.com/sistematico/elo/actions/workflows/deploy.yml) e escolha uma execução da main com o job **android** aprovado. A compilação Android é independente do deploy web. Para gerar outra, use **Run workflow**.
2. No resumo da execução, abra **Artifacts → Elo-Android**. Entre no GitHub se solicitado. Extraia o ZIP. O artefato fica disponível por até 30 dias.
3. Use **Elo.apk** para distribuir à família. Ele só aparece quando a chave permanente está configurada. **Elo-teste.apk** é uma prévia separada (`br.familia.elo.teste`) com assinatura temporária do servidor de compilação. Para instalar uma nova prévia, pode ser necessário desinstalar a anterior, perder a sessão e pedir outro convite. Não use a prévia para distribuição contínua.
4. No Android 8 ou superior, abra o APK em Arquivos. Se solicitado, abra Configurações → Instalar apps desconhecidos e habilite **Permitir desta fonte** apenas para o aplicativo que abriu o arquivo. Volte, toque em **Instalar** e depois revogue essa autorização. Mantenha o Play Protect ativo. Abra o Elo e cole seu convite. O servidor https://elo.paxa.dev precisa estar acessível para conversar.
5. Instale somente arquivos de origem confiável. Compare o SHA-256 do arquivo com o valor publicado na etapa de verificação da execução confiável. No Linux, na pasta extraída, execute `sha256sum -c SHA256SUMS`.

No Brasil, em aparelhos certificados, a verificação de desenvolvedores do Android pode restringir instalações de pacotes sem registro. Para simplificar a instalação dos familiares, registre o pacote e o certificado da chave permanente no Android Developer Console ou Play Console. Isso não exige publicar o app na loja. Consulte a [verificação do Android](https://developer.android.com/blog/posts/android-developer-verification-building-a-safer-ecosystem-together?hl=pt-BR) e as [instruções de instalação](https://support.google.com/android/answer/9457058?hl=pt-BR).

### Assinatura permanente e geração local

Se já existe uma chave de assinatura para esse aplicativo, reutilize-a. Para a primeira distribuição, com JDK 17, SDK Android 36 e Gradle 8.11.1, crie a chave uma única vez fora do repositório. No exemplo, use a mesma senha para o arquivo e a chave.

```bash
install -d -m 700 "$HOME/.config/elo"
export ELO_KEYSTORE="$HOME/.config/elo/elo.jks"
keytool -genkeypair -keystore "$ELO_KEYSTORE" -storetype JKS -alias elo -keyalg RSA -keysize 3072 -validity 10000
chmod 600 "$ELO_KEYSTORE"
```

Guarde uma cópia segura da chave e da senha. Na raiz do projeto, para cada versão, execute no Bash

```bash
export ELO_KEYSTORE="$HOME/.config/elo/elo.jks"
read -rsp 'Senha da chave: ' ELO_STORE_PASSWORD
export ELO_STORE_PASSWORD
gradle --no-daemon -p android assembleRelease
unset ELO_STORE_PASSWORD
```

Envie o arquivo `android/app/build/outputs/apk/release/app-release.apk`. Para uma prévia local, use `gradle -p android assemblePreview` e abra `android/app/build/outputs/apk/preview/app-preview.apk`. Com um aparelho de teste conectado e autorizado por USB, também é possível executar `adb install -r caminho/do/arquivo.apk`.

Para automatizar a assinatura com GitHub CLI autenticado, rode na raiz do repositório. Os dois comandos com `gh` salvam os Secrets do Actions. Nunca publique o arquivo de chave, sua codificação Base64 ou a senha.

```bash
base64 < "$HOME/.config/elo/elo.jks" | tr -d '\n' | gh secret set ELO_KEYSTORE_BASE64
gh secret set ELO_STORE_PASSWORD
```

Se o alias for diferente de `elo` ou a senha da chave diferir da senha do arquivo, defina também `ELO_KEY_ALIAS` ou `ELO_KEY_PASSWORD`. Execute o workflow novamente. Para atualizar sem apagar dados, mantenha o mesmo applicationId e certificado e aumente versionCode em android/app/build.gradle. Se o Google Play assinar com outra chave, as duas distribuições não poderão atualizar uma à outra diretamente.
