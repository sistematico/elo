# Manutenção do Elo

Use português brasileiro na interface. Preserve controles grandes, alto contraste, rótulos claros e navegação por teclado. Teste em 360 px e com fonte ampliada.

Mantenha o servidor em Node.js e SQLite e a interface sem dependências externas para uso em rede local. Valide sessão e destinatário no servidor. Nunca confie no remetente informado pelo cliente. Não registre convites, cookies ou mensagens. Não versione data/, certificados ou chaves.

Execute npm test antes de concluir. Para testar manualmente use DATA apontando para uma pasta temporária em todos os comandos. Siga o roteiro do README em dois aparelhos. Documente o que ficou sem validação.
