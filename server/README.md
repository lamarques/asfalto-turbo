# Servidor das corridas online

Salas em memória com código de convite. O servidor calcula a corrida com `src/game/sim.ts`.
Para jogar, abra o jogo informando o endereço do servidor:

```
https://lamarques.github.io/asfalto-turbo/?servidor=ENDERECO.trycloudflare.com
```

O botão "Copiar convite" gera o link já com o servidor e o código da sala. Sem `?servidor=`, o menu online fica escondido.

```bash
cd server
docker compose up -d --build
docker compose logs tunnel | grep trycloudflare.com   # endereço temporário
```

Abrir o endereço mostra o jogo, já com o menu online; `/latencia` mostra a página de teste de latência. Para atualizar: `git pull` e repita o `up`. Para parar e remover só este projeto:

```bash
docker compose down
```

O túnel rápido serve apenas para teste. Um túnel fixo, com domínio próprio e Terraform, vem depois.
O isolamento é entre projetos Docker; o contêiner ainda tem saída para a rede local.

## Testes

```bash
cd server && npm ci && npm test   # HTTP, WebSocket, limites, desligamento e SIGTERM
```

## Jogo servido pelo próprio servidor

Com o jogo compilado na pasta `dist/` da raiz do repositório, o servidor entrega a página e o WebSocket na mesma origem, sem `?servidor=`:

```bash
VITE_SERVER_URL=mesma-origem npm run build   # na raiz do repositório
cd server && npm ci && node server.ts        # http://localhost:8080
```

- Os arquivos são lidos uma vez, na largada, e servidos da memória (`STATIC_DIR` muda a pasta). Sem a pasta, o servidor só fala WebSocket e a raiz mostra a página de latência.
- `/healthz` (e `/health`) respondem `ok` para a verificação de saúde; `/latencia` é a página de teste de latência.
- A página sai com política de segurança restrita (`Content-Security-Policy`): só carrega recursos da própria origem.
- Com `SIGTERM` (ou `SIGINT`) os jogadores recebem aviso de reinício (código 1001), novas conexões são recusadas e o processo encerra em até 2 s, bem abaixo dos 30 s de tolerância da plataforma.
- Heartbeat: ping a cada 25 s; quem não responde é derrubado.
- Limites: veja `PROTOCOL.md`.

## Jogo hospedado em outro site

Para o servidor aceitar o jogo publicado em outro endereço, crie `server/.env` (fora do Git):

```
ALLOWED_ORIGINS=https://lamarques.github.io,https://www.exemplo.com.br
```

Sem essa variável, o servidor só aceita `https://asfalto-turbo.lamarques.cloud`. O `compose.yaml` de teste amplia a lista para o GitHub Pages e liga `ALLOW_SAME_ORIGIN=1`, que também aceita quem abre a página pelo próprio endereço do servidor (o do túnel de teste, que muda a cada subida). Em produção essa opção fica desligada: comparar Host com Origin não substitui uma lista explícita. Use só protocolo e domínio, sem barra no final nem caminho. Depois rode `docker compose up -d`.

## Publicação da imagem (GHCR)

O workflow `Publicar imagem` (`.github/workflows/publicar.yml`) roda só por disparo manual, em Actions > Publicar imagem > Run workflow:

1. constrói a imagem de `server/Dockerfile` e confere o usuário 65532;
2. escaneia com o Trivy: gera o SBOM CycloneDX e o relatório JSON com todos os pacotes (guardados como artefatos) e falha se houver qualquer vulnerabilidade crítica ou alta, mesmo sem correção disponível (regra da plataforma);
3. publica em `ghcr.io/lamarques/asfalto-turbo` com as tags `sha-<commit>` e, se informada, a versão; o digest aparece no resumo da execução e é ele que vai no pedido de deploy;
4. confere que o pacote continua **privado** (leitura anônima do manifesto deve falhar). Se falhar, o workflow acusa o erro: mude a visibilidade do pacote para privado antes de qualquer deploy.

Só o job de publicação tem `packages: write`, e nenhum segredo além do `GITHUB_TOKEN` da própria execução é usado.
