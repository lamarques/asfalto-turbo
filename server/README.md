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

## Teste de carga

`server/carga/carga.ts` conecta jogadores falsos (salas de até 20, com corridas completas e NPCs) e mede latência, travadas, recusas e, com `--pid`, CPU e memória do processo do servidor:

```bash
cd server
node server.ts &                      # ou o contêiner
node carga/carga.ts --origin https://asfalto-turbo.lamarques.cloud --jogadores 50 --segundos 60 --pid $!
```

Resultados de 2026-12-06 com o servidor e os jogadores falsos **na mesma máquina**, sem os limites do contêiner (Node 22; o RTT é o de uma conexão local, sem rede):

| Jogadores | Duração | Conectados | Recusas | Quedas | Atualizações/s por jogador | Travadas > 200 ms | RTT p50 / p95 / máx | CPU média / pico | Memória máx |
|---:|---:|---:|---|---:|---:|---:|---|---|---:|
| 10 | 60 s | 10 | 0 | 0 | 19,3 | 0 | 0,6 / 0,8 / 2,4 ms | 2,5% / 3,2% | 89 MB |
| 20 | 60 s | 20 | 0 | 0 | 19,0 | 0 | 0,5 / 0,9 / 6,5 ms | 3,1% / 4,6% | 89 MB |
| 50 | 60 s | 50 | 0 | 0 | 18,5 | 0 | 0,4 / 0,6 / 2,8 ms | 4,9% / 7,0% | 91 MB |
| 100 | 60 s | 60 | 40 (503) | 0 | 18,2 | 0 | 0,4 / 0,6 / 10,9 ms | 5,2% / 7,6% | 91 MB |
| 20 | 10 min | 20 | 0 | 0 | 19,8 | 0 | 0,5 / 0,7 / 47,8 ms | 2,2% / 3,8% | 92 MB |

CPU é percentual de um núcleo (o limite de 500m equivale a 50%).

- **Saturação:** com 100 jogadores o servidor atende 60 (`MAX_CLIENTS`) e recusa os demais com 503, sem afetar quem já está jogando.
- **Estabilidade:** 20 jogadores por 10 minutos, 6 corridas completas, nenhuma queda.
- **Memória:** quase constante em torno de 90 MB, já com o jogo em memória; o limite proposto é 192Mi e o pedido 96Mi.
- **Limites desta medição:** não é o contêiner com `--cpus 0.5 --memory 192m`, a latência não inclui rede, e a conexão mais longa medida foi de 10 minutos (o aceite da plataforma pede 15). Repita com o digest publicado no ambiente real antes de definir a capacidade final.
## Publicação da imagem (GHCR)

O workflow `Publicar imagem` (`.github/workflows/publicar.yml`) roda só por disparo manual, em Actions > Publicar imagem > Run workflow:

1. constrói a imagem de `server/Dockerfile` e confere o usuário 65532;
2. escaneia com o Trivy: gera o SBOM CycloneDX e o relatório JSON com todos os pacotes (guardados como artefatos) e falha se houver qualquer vulnerabilidade crítica ou alta, mesmo sem correção disponível (regra da plataforma);
3. publica em `ghcr.io/lamarques/asfalto-turbo` com as tags `sha-<commit>` e, se informada, a versão; o digest aparece no resumo da execução e é ele que vai no pedido de deploy;
4. confere que o pacote continua **privado** (leitura anônima do manifesto deve falhar). Se falhar, o workflow acusa o erro: mude a visibilidade do pacote para privado antes de qualquer deploy.

5. escaneia de novo a imagem **já publicada**, puxando-a pelo digest do registro (workflow `Escanear imagem publicada`, `.github/workflows/escanear-digest.yml`, só com `packages: read`): gera o relatório Trivy JSON, o SBOM CycloneDX e um inventário (sistema operacional, versões do Node.js e do `ws`) como artefatos `relatorios-imagem-publicada`, e falha com qualquer HIGH ou CRITICAL. Também pode ser disparado à mão, informando o digest, para uma imagem já publicada; nesse caso nada é reconstruído nem republicado.

Só o job de publicação tem `packages: write`, e nenhum segredo além do `GITHUB_TOKEN` da própria execução é usado.
