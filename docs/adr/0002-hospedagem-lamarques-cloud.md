# ADR 0002: hospedagem na Lamarques Cloud
Status: aceito para o desenho; publicação aguarda a homologação do perfil público pela plataforma

## Contexto
O ADR 0001 deixou a hospedagem em aberto. A hospedagem compartilhada (Locaweb) foi abandonada, e o GitHub Pages continua servindo só a versão para um jogador. O endereço oficial passa a ser `https://asfalto-turbo.lamarques.cloud`, numa plataforma própria (Lamarques Cloud) que roda a aplicação como contêiner, com regras rígidas de execução.

## Decisão
Uma única aplicação Node.js entrega a página do jogo e o WebSocket (`/ws`) na mesma origem, na porta 8080.

![Arquitetura](0002-arquitetura.svg)

- **Mesma origem:** o jogo compilado com `VITE_SERVER_URL=mesma-origem` usa o endereço da própria página. Não há CORS nem servidor separado para os arquivos estáticos.
- **Origem validada por lista:** o servidor só aceita WebSocket de origens listadas em `ALLOWED_ORIGINS` (padrão: o endereço oficial). Comparar com o `Host` é só opção de teste.
- **Imagem:** três estágios, base `distroless/nodejs24-debian13:nonroot` fixada por digest, sem shell, UID/GID 65532, `package-lock.json` com instalação determinística (`npm ci`).
- **Execução:** sistema de arquivos somente leitura, sem capacidades, sem variáveis de ambiente obrigatórias, sem saída de rede. Os arquivos do jogo são lidos uma vez e servidos da memória.
- **Contrato com a plataforma:** uma réplica, `/healthz`, estratégia Recreate, 30 s para encerrar; CPU 100m/500m e memória 96Mi/192Mi como configuração inicial.
- **Estado:** as salas ficam só na memória. Reiniciar o servidor encerra as partidas; o servidor avisa os jogadores (código 1001) ao receber SIGTERM.
- **Conexões longas:** heartbeat de 25 s, reconexão automática com 20 s de tolerância para voltar à mesma vaga (veja `server/PROTOCOL.md`).
- **Abuso:** limites de conexões, mensagens, tamanho, salas, criação de salas e tentativas de código, no próprio servidor, sem depender de WAF. O IP do cliente não é usado até a plataforma homologar a cadeia de proxies.
- **Entrega:** imagem publicada no GHCR (privado) por um workflow manual, escaneada com Trivy (sem HIGH nem CRITICAL, inclusive sem correção) com SBOM CycloneDX; o deploy usa o digest.

## Alternativas descartadas
- **Página no GitHub Pages e servidor separado:** exigiria CORS, duas origens e dois lugares para publicar. A plataforma confirmou que não é preciso separar.
- **Locaweb:** não roda processo Node.js persistente com WebSocket de forma confiável.
- **Várias réplicas:** as salas vivem na memória de um processo; com duas réplicas os jogadores de uma mesma sala poderiam cair em processos diferentes.

## Consequências
- Cada atualização derruba as partidas em andamento. A plataforma usa Recreate e deve evitar atualizar durante partidas; um aviso de manutenção e o bloqueio de novas salas antes do encerramento ficam como melhoria futura.
- A capacidade é de um processo. O limite de 60 conexões simultâneas protege o contêiner; os números medidos estão em `server/README.md`.
- Qualquer mudança no jogo ou no servidor gera uma nova imagem e um novo pedido de deploy por digest.

## Pendente
- Homologação do perfil público e da cadeia de proxies pela plataforma.
- Teste de aceite da plataforma: WebSocket de pelo menos 15 minutos, troca nos dois sentidos e reconexão.
- Primeira publicação no GHCR e conferência de que o pacote continua privado.
