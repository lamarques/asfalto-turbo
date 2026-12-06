# Protocolo (WebSocket, JSON em `/ws`)

| Do navegador | Campos |
|---|---|
| `create` | `name`, `model` (0 a 3), `manual`, `track` (0 a 3), `npcs` |
| `join` | `code`, `name`, `model`, `manual` |
| `start` | só quem criou, com 2 ou mais jogadores |
| `input` | `left`, `right`, `gas`, `brake`; enviar quando mudar |
| `shift` | `delta`: 1 ou -1 (câmbio manual) |
| `resume` | `token`: devolve a vaga depois de uma queda (conta como `create` e `join` nos limites) |
| `leave` | sai de vez, sem esperar |
| `ping` | `n` |

| Do servidor | Conteúdo |
|---|---|
| `lobby` | `code`, `you`, `host`, `track`, `npcs`, `racing`, `min`, `players` (`name`, `model`, `away`), `token` (segredo só deste jogador, para `resume`) |
| `start` | `track`, `npcs`, `you` (índice em `drivers`), `drivers`; reenviado a quem retoma no meio da corrida |
| `state` (20/s) | `countdown`, `time`, `d`: `[z, x, speed, gear, lapsDone, steer, braking, finished, bestLap]`, `r`: `[z, x]` dos NPCs |
| `results` | `car`, `name`, `position`, `time` |
| `pong`, `error` | `n`; `message` |

## Reconexão

Quando a conexão cai sem `leave`, a vaga espera 20 s (`resumeSeconds`): o carro segue sem comandos e os outros veem o jogador como `away`. Dentro do prazo, o cliente abre outra conexão e envia `resume` com o `token` que recebeu no `lobby`; o servidor responde com `lobby` e, se há corrida, com `start` outra vez. Se a conexão antiga ainda estiver aberta, ela é fechada com 4000. Depois do prazo, ou com `leave`, o `token` deixa de valer e o servidor responde `error` ("Sessão expirada."). O navegador tenta de novo a cada 0,5 s, dobrando até 8 s, e desiste após 25 s ou se o servidor fechou com 1007, 1008 ou 1009.

A corrida termina quando todos chegam, 60 s depois do primeiro ou após 10 minutos.

## Limites e códigos de fechamento

| Limite | Valor | Ao passar |
|---|---|---|
| Clientes simultâneos | 60 | conexão recusada (503) |
| Novas conexões | 20 por segundo, no total | recusada (429) |
| Origem | lista explícita | recusada (403) |
| Tamanho da mensagem | 256 bytes | fecha com 1009 |
| Mensagens por conexão | 60 por segundo | fecha com 1008 |
| `create` e `join` por conexão | 10 por minuto | fecha com 1008 |
| Salas criadas no total | 30 por minuto | `error` |
| Códigos de sala errados | 5 por conexão | fecha com 1008 |
| Salas / jogadores por sala | 10 / 20 | `error` |

Outros códigos: 1007 (JSON inválido) e 1001 (servidor reiniciando). O servidor envia ping WebSocket a cada 25 s e derruba quem não responde.
