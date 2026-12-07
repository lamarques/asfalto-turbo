# Changelog

## Não publicado
### Adicionado
- Gerador e validador do manifesto de release (contrato v1 da Lamarques Cloud) em `server/release/`, com testes; ainda não é usado por nenhum workflow

## 0.11.2 - 2026-12-07
### Corrigido
- `Escanear imagem publicada`: o inventário lia `/etc/os-release`, que é um link simbólico e o `docker cp` recusa; passou a ler `/usr/lib/os-release`

## 0.11.1 - 2026-12-07
### Adicionado
- Workflow `Escanear imagem publicada`: puxa a imagem do GHCR pelo digest, sem reconstruí-la, e gera relatório Trivy (JSON), SBOM CycloneDX e inventário (sistema, Node.js e ws) como artefatos, com barreira em HIGH e CRITICAL; o `Publicar imagem` o chama ao terminar

## 0.11.0 - 2026-12-06
### Adicionado
- ADR 0002 com a decisão de hospedagem na Lamarques Cloud e o diagrama da aplicação
- Ferramenta de teste de carga (`server/carga/carga.ts`) e resultados medidos para 10, 20, 50 e 100 jogadores e para 10 minutos de partidas
- Workflow manual `Publicar imagem`: constrói, escaneia com Trivy (SBOM CycloneDX e relatório JSON), publica no GHCR com digest e confere que o pacote continua privado
- Reconexão automática nas corridas online: quem perde a conexão tem 20 s para voltar à mesma vaga (segredo individual, tentativas com espera crescente, aviso "reconectando" para os outros jogadores)
- Testes do servidor com HTTP e WebSocket reais (limites, heartbeat, desligamento e SIGTERM), executados no CI
- Limites de criação de salas por conexão (10 por minuto) e no total (30 por minuto), e de novas conexões (20 por segundo)
### Alterado
- Imagens base do Dockerfile fixadas por digest, com rótulos OCI de origem e licença; dependabot atualiza imagens base e actions por PR para a `develop`
- Origem do WebSocket validada só por lista explícita (padrão: `https://asfalto-turbo.lamarques.cloud`); a comparação com o Host virou opção de teste (`ALLOW_SAME_ORIGIN=1`)
- Heartbeat do WebSocket de 15 s para 25 s
- Servidor dividido em `app.ts` (testável), `limits.ts` e `server.ts` (entrada)
- Desligamento espera até 2 s o fechamento das conexões em vez de sair em meio segundo

## 0.10.0 - 2026-12-06
### Adicionado
- O servidor online entrega a página do jogo na mesma origem do WebSocket (`VITE_SERVER_URL=mesma-origem`), com cabeçalhos de segurança
- `/healthz` para verificação de saúde e `/latencia` para a página de teste de latência
- Aviso de reinício aos jogadores ao desligar o servidor
### Alterado
- Imagem do servidor em três etapas, com o jogo compilado dentro, base sem shell, usuário 65532 e sistema de arquivos somente leitura; o CI a sobe com os controles da plataforma (sem privilégios, 64 MB, sem rede)
- Origem padrão aceita pelo servidor inclui `https://asfalto-turbo.lamarques.cloud`
### Removido
- Publicação na Locaweb por FTPS (workflow, script e documentação): o endereço definitivo será na plataforma própria

## 0.9.0 - 2026-12-05
### Removido
- Opção de câmbio manual: o jogo agora é sempre automático

## 0.8.0 - 2026-12-05
### Adicionado
- Publicação do jogo na hospedagem própria por FTPS, via GitHub Actions (ver `docs/publicacao-locaweb.md`)
### Alterado
- Controles de toque no estilo videogame: alavanca redonda de direção à esquerda, botões A (acelerar) e B (frear) à direita, deslizando o dedo entre eles
### Corrigido
- Troca de marcha por toque enquanto outro dedo segura o acelerador

## 0.7.0 - 2026-12-05
### Adicionado
- Pista Sertão do Meio-Dia: mais longa, com 5 voltas, cenário próprio e trilha inspirada no xote
- Número de voltas definido por pista
- O servidor pode autorizar o jogo hospedado em outro site (`ALLOWED_ORIGINS`)

## 0.6.0 - 2026-12-05
### Adicionado
- Corrida online (experimental): salas com código, convite, 2 a 20 jogadores, com NPCs ou racha só entre os jogadores
- Aparece apenas quando o jogo é aberto com `?servidor=`; o modo solo não muda
- Servidor autoritativo em Docker (`server/`), com o protocolo documentado

## 0.5.0 - 2026-12-05
### Adicionado
- Três pistas com seleção no menu: Serra do Entardecer, Litoral Norte e Metrópole Noturna
- Relevo com subidas e descidas, que também afetam a velocidade
- Cenários próprios para o litoral e a metrópole
- Uma trilha original por pista
- Servidor mínimo para medir latência (primeiro passo do multiplayer; não faz parte do jogo publicado)

## 0.4.0 - 2026-12-05
### Adicionado
- Riscos de velocidade, mais contraste no chão e na pista e mais placas de curva
- Carro inclina ao virar, acende a luz de freio e levanta poeira
- Cronômetro com centésimos e melhor volta
### Alterado
- Novo painel, com posição em destaque e minimapa reforçado
- Botões sobrepostos no celular deitado

## 0.3.0 - 2026-12-05
### Alterado
- Carros em pixel art, na pista e no menu
- Céu de entardecer e morros com paralaxe
- Palmeiras, arbustos e placas de curva
- Pista com três faixas e linha de chegada quadriculada
- Painel com arco de rotação, velocidade e marcha

## 0.2.0 - 2026-12-05
### Adicionado
- Contagem regressiva antes da largada
- Escolha entre 4 carros
- 5 marchas, com câmbio automático ou manual, e conta-giros
- Minimapa da pista
- Música original, som do motor e bipes de largada, com botão de mudo

## 0.1.0 - 2026-12-05
### Adicionado
- Protótipo de corrida pseudo-3D: 19 adversários, 3 voltas, posição e cronômetro
- Controles por teclado e toque
- CI e publicação no GitHub Pages
