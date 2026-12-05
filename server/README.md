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

Abrir o endereço mostra a página de latência. Para atualizar: `git pull` e repita o `up`. Para parar e remover só este projeto:

```bash
docker compose down
```

O túnel rápido serve apenas para teste. Um túnel fixo, com domínio próprio e Terraform, vem depois.
O isolamento é entre projetos Docker; o contêiner ainda tem saída para a rede local.
