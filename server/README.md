# Servidor (teste de latência)

Primeiro passo do multiplayer: devolve cada mensagem recebida, para medir o tempo de ida e volta.

```bash
cd server
docker compose up -d --build
docker compose logs tunnel | grep trycloudflare.com   # endereço temporário
```

Abra o endereço no celular ou no computador. Para parar e remover só este projeto:

```bash
docker compose down
```

O túnel rápido serve apenas para teste. Um túnel fixo, com domínio próprio e Terraform, vem depois.
O isolamento é entre projetos Docker; o contêiner ainda tem saída para a rede local.
