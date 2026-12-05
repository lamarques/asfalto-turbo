# ADR 0001: multiplayer online
Status: proposto

## Contexto
Corridas online com grid completo, no lugar de tela dividida. GitHub Pages só serve arquivos estáticos.

## Decisão proposta
Servidor autoritativo em Node.js com WebSocket, reutilizando `sim.ts`. Salas por código.
Cliente envia comandos; servidor devolve o estado; cliente faz predição e interpolação.
Lugares vazios são preenchidos pelo computador. Meta inicial: 20 carros por corrida (ajustável).

## Alternativa
P2P com WebRTC: menos custo de servidor, porém mais sujeito a trapaça e ainda exige sinalização.

## Pendente
Escolher a hospedagem do servidor (custo precisa de aprovação do mantenedor).

## Comparativo de hospedagem (consulta em 2026-12-05)

| Opção | Custo | Região no Brasil | Observações |
|---|---|---|---|
| Cloudflare Durable Objects | grátis com limites diários (100 mil requisições, 13 mil GB-s); pago a partir de US$ 5/mês | não confirmada | uma sala por objeto; mensagens recebidas contam 20 para 1; não é um servidor Node.js comum |
| Fly.io | máquina de 256 MB a partir de US$ 2,19/mês (preço de região dos EUA); saída na América do Sul a US$ 0,04/GB | sim (`gru`); preço local não confirmado | Node.js comum; exige cartão para a franquia |
| Render | grátis com restrições; pago a partir de US$ 7/mês; 5 GB de tráfego no plano Hobby | não (EUA, Frankfurt, Singapura) | o grátis dorme após 15 min sem tráfego e leva cerca de 1 min para acordar |

Fontes: https://developers.cloudflare.com/durable-objects/platform/pricing ,
https://docs.fly.io/about/pricing , https://render.com/pricing , https://render.com/docs/free ,
https://render.com/docs/regions

## Estimativa de consumo (cálculo nosso, a validar)
Premissas: 20 pessoas por sala, 20 mensagens por segundo em cada sentido, estado binário de 250 bytes.
- Tráfego de saída: cerca de 0,36 GB por hora de sala.
- Cloudflare: cerca de 72 mil requisições por hora de sala, então o grátis cobre por volta de 1h20 de sala cheia por dia. Com 10 mensagens por segundo, o dobro.

## Recomendação
1. Prototipar no plano grátis da Cloudflare, mantendo o núcleo da sala independente da plataforma.
2. Medir a latência a partir do Brasil antes de decidir. Se for alta, usar Fly.io em `gru`.

Isso altera a decisão proposta acima (servidor Node.js) apenas no protótipo.
Nenhum serviço será contratado ou configurado sem aprovação do mantenedor.

## Opção adicional: Docker em servidor próprio, exposto pela Cloudflare

Contêiner Node.js reutilizando `sim.ts`, acessível por `wss` através da Cloudflare, sem abrir portas
de entrada (por exemplo, com Cloudflare Tunnel).

- A favor: sem mensalidade nova; mantém a decisão original de servidor Node.js; sem cota diária de uma plataforma de funções.
- Contra: disponibilidade depende da energia, da internet e da manutenção do servidor.
- Segurança: contêiner sem privilégios e sem acesso à rede interna; limite de conexões e de mensagens;
  validação de tudo que o cliente envia; nenhum endereço ou segredo no repositório.
- A validar: latência a partir do Brasil, capacidade de upload e autorização de uso do servidor.

Recomendação revista, se a validação passar: usar esta opção no protótipo, no lugar da recomendação anterior.

### Escolhas para o protótipo em servidor próprio

- Linguagem: TypeScript em Node.js, para o servidor usar a mesma simulação (`sim.ts`) do jogo.
- Banco de dados: nenhum no protótipo (salas ficam em memória). PostgreSQL quando houver ranking.
- Provisionamento: Terraform. O estado do Terraform e as variáveis sensíveis ficam fora do repositório.
- Entrega: o GitHub Actions, em runners hospedados pelo GitHub, gera a imagem e publica no GitHub
  Container Registry. O servidor busca a imagem por conta própria.
- **Sem runner auto-hospedado ligado a este repositório público:** um pull request de fork poderia
  executar código no servidor. Se for preciso um runner próprio, ele deve ficar em um repositório
  privado de infraestrutura.
