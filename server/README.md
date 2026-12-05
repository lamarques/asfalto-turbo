# Servidor das corridas online

Salas em memória com código de convite. O servidor calcula a corrida com `src/game/sim.ts`.
O jogo publicado ainda não se conecta a ele (isso vem com o menu online).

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
