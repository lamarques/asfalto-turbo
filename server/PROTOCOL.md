# Protocolo (WebSocket, JSON em `/ws`)

| Do navegador | Campos |
|---|---|
| `create` | `name`, `model` (0 a 3), `manual`, `track` (0 a 3), `npcs` |
| `join` | `code`, `name`, `model`, `manual` |
| `start` | só quem criou, com 2 ou mais jogadores |
| `input` | `left`, `right`, `gas`, `brake`; enviar quando mudar |
| `shift` | `delta`: 1 ou -1 (câmbio manual) |
| `leave` | |
| `ping` | `n` |

| Do servidor | Conteúdo |
|---|---|
| `lobby` | `code`, `you`, `host`, `track`, `npcs`, `racing`, `min`, `players` |
| `start` | `track`, `npcs`, `you` (índice em `drivers`), `drivers` |
| `state` (20/s) | `countdown`, `time`, `d`: `[z, x, speed, gear, lapsDone, steer, braking, finished, bestLap]`, `r`: `[z, x]` dos NPCs |
| `results` | `car`, `name`, `position`, `time` |
| `pong`, `error` | `n`; `message` |

A corrida termina quando todos chegam, 60 s depois do primeiro ou após 10 minutos.
