# Elo

O Elo é um aplicativo de comunicação familiar pensado para pessoas idosas, com botões grandes e alto contraste. Cada família usa seu próprio servidor.

**Esta versão é um protótipo web instalável no iPhone, no Android e no computador.** Os projetos Android e iOS usam a interface web dentro de aplicativos próprios. Ainda não há versões publicadas nas lojas.

## Recursos implementados

- Mensagens de texto e emojis em conversas individuais.
- Gravação e reprodução de recados de áudio.
- Chamadas de áudio e vídeo por WebRTC.
- Convites individuais e revogação de acesso pelo administrador.
- Uso em rede local sem internet, com o servidor da família ligado e configurado.

## Comece no computador

O projeto usa JavaScript, Node.js e SQLite. Use Node.js 24 ou superior. Não há pacotes externos a instalar.

Abra um terminal e inicie o servidor. Se você clonou o projeto em outro local, ajuste o caminho nos dois blocos de comandos.

```sh
cd /home/lucas/code/elo
npm start
```

Mantenha o terminal aberto e acesse http://127.0.0.1:3000 no mesmo computador. Para usar o celular, siga a seção [Celulares e rede](#celulares-e-rede).

## Gerar convites pelo navegador

1. Após iniciar ou reiniciar o servidor atualizado, abra [Administrar convites](http://127.0.0.1:3000/admin) no computador do servidor. Em uma instalação HTTPS, acrescente `/admin` ao endereço do Elo.
2. Abra `data/admin.txt` na pasta do projeto com um editor de texto. Se definiu DATA, procure o arquivo nessa pasta. O servidor cria a chave no primeiro início. Cole a chave no painel e toque em **Entrar**.
3. Escreva o nome da pessoa e toque em **Gerar convite**. Copie o link antes de gerar o próximo. Para celulares, use o painel no endereço HTTPS acessível aos aparelhos. Um link de 127.0.0.1 só funciona no próprio computador.
4. Compartilhe somente o convite individual. No aplicativo, cole o link inteiro no campo de convite. Para entrar você mesmo, gere um convite com seu nome.
5. Use **Cancelar convite** ou **Remover acesso** conforme necessário. Ao terminar, toque em **Sair da administração**.

A chave administrativa permite criar e remover acessos. Nunca a envie aos familiares. Para trocá-la, pare o servidor, remova apenas o arquivo admin.txt e reinicie. A troca não invalida convites ou sessões existentes.

### Alternativa pelo terminal

Em outro terminal, crie os primeiros convites e confira a lista de participantes.

```sh
cd /home/lucas/code/elo
node server.js convidar "Maria"
node server.js convidar "João"
node server.js listar
```

Cole cada convite em um perfil de navegador diferente e toque em Entrar. Para montar um link, acrescente a saída completa ao endereço sem barra final. O convite vale 15 minutos e funciona uma vez. Entregue pessoalmente após confirmar a identidade. Quem receber o código pode assumir aquele nome. Todos veem os nomes dos participantes. Não há busca pública.

Para bloquear um aparelho ou cancelar um convite, confira o número em listar e execute, por exemplo, `node server.js remover 2`. A revogação impede novos acessos. Dados já baixados continuam no dispositivo. Cada convite cria um perfil separado. Um novo perfil não recupera conversas anteriores.

## Celulares e rede

Hospede em um computador que fique ligado. Use certificado TLS confiável nos aparelhos e correspondente ao nome do servidor. Para escutar em todas as interfaces, use

```sh
CERT=/caminho/certificado.pem KEY=/caminho/chave.pem PORT=8443 npm start
```

Acesse https://elo.exemplo.org:8443 substituindo pelo seu domínio. No iPhone use Compartilhar → Adicionar à Tela de Início no Safari. No Android use Instalar aplicativo ou Adicionar à tela inicial no Chrome. Instale antes de colar o convite para manter a sessão no contexto correto.

- Para funcionar sem internet, mantenha o servidor na rede da família, com DNS local apontando o domínio para o IP interno, certificado válido e Wi-Fi sem isolamento de clientes. Não há recursos externos. Teste desligando a conexão WAN do roteador e os dados móveis.
- Para acesso remoto, use VPN familiar com acesso ao mesmo servidor e endereço. Não exponha este protótipo diretamente à internet. Duas instalações independentes não sincronizam.
- Para chamadas, mantenha o Elo aberto nos dois aparelhos e permita microfone e câmera. WebRTC direto depende de rota entre os aparelhos. Redes diferentes podem exigir TURN, ainda ausente. Não há notificações em segundo plano, Bluetooth ou comunicação sem servidor.
- O servidor armazena texto e áudio em SQLite em data/ sem criptografia de ponta a ponta. Proteja o disco, as cópias de segurança e a conta do administrador. Não use para emergências ou conteúdo sensível.

## Aplicativos Android e iOS

Os dois clientes carregam a interface do servidor em WebView e mantêm a sessão por cookie. Antes de compilar, substitua `https://elo.example.invalid` pelo endereço HTTPS confiável da família, sem caminho, nos arquivos abaixo. A origem é fixa para impedir navegação para outros sites dentro do aplicativo. A mudança de servidor exige recompilação. Não coloque chaves ou convites no código.

- **Android** — Edite `android/app/src/main/java/br/familia/elo/MainActivity.java`. Abra a pasta android no Android Studio com SDK 35, JDK 17 e Gradle 8.9 instalado localmente (sem wrapper no repositório). Selecione um dispositivo com Android 8 ou superior e execute Run. Para gerar um APK de teste pelo terminal, use `cd android && gradle assembleDebug`.
- **iOS** — Edite `ios/Elo/Elo.swift`. Em um Mac com Xcode e XcodeGen instalados, execute `cd ios && xcodegen generate && open Elo.xcodeproj`. Em Signing & Capabilities, selecione sua equipe e um identificador disponível. Execute no iPhone com iOS 16 ou superior.

Use um convite por instalação. Abra o app e cole o convite manualmente. Links externos abrem no navegador. Verifique as permissões de câmera, microfone e rede local, além da persistência da sessão após fechar e reabrir. Os projetos ainda não foram compilados ou assinados neste ambiente.

## Validação e próximos passos

Os testes automatizados passaram com um banco SQLite temporário. Eles verificam o bloqueio de acesso sem sessão, a rejeição de convites reutilizados, a privacidade da conversa diante de um terceiro familiar e a revogação de acesso. Para repetir os testes, execute `npm test` na pasta do projeto.

**Validação pendente** — O ambiente de desenvolvimento bloqueou a abertura de portas de rede. As chamadas, o funcionamento sem internet e a compatibilidade entre aparelhos reais ainda precisam de testes.

Em dois aparelhos, confirme envio nos dois sentidos, emojis, gravação e cancelamento, reprodução cruzada, atender, recusar, desligar e reconectar após perder o Wi-Fi. Repita com leitor de tela e fonte ampliada.

Antes de produção, priorize revisão de segurança, criptografia ponta a ponta com biblioteca auditada, paginação do histórico, limites de armazenamento e testes com idosos. Depois, vinculação de vários dispositivos, TURN autenticado, notificações e distribuição móvel. Avalie Bluetooth em um protótipo nativo separado.
