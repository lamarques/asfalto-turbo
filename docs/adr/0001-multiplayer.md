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
