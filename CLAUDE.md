# Instruções para agentes de IA
- Gitflow: nunca commitar direto em `main` ou `develop`. Crie `feature/*` a partir de `develop` e abra PR.
- Quem aprova e faz merge é o mantenedor humano.
- Commits no padrão Conventional Commits.
- Antes do PR: `npm test` e `npm run build`.
- Lógica em `src/game/sim.ts` fica pura (sem DOM), pois o servidor online vai reutilizá-la.
- Apenas conteúdo original ou com licença registrada em `CREDITS.md`.
- Nunca commitar segredos.
