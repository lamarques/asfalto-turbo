# O contexto do build é a raiz do repositório, para incluir o jogo e a simulação.

# 1) Compila o jogo; a página é entregue pelo próprio servidor, na mesma origem do WebSocket.
FROM node:24-alpine@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54 AS jogo
WORKDIR /app
COPY package.json package-lock.json tsconfig.json index.html vite.config.js ./
RUN npm ci
COPY src ./src
RUN VITE_SERVER_URL=mesma-origem npx vite build

# 2) Monta a árvore que o servidor espera: /app/server, /app/src/game e /app/dist.
FROM node:24-alpine@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54 AS servidor
WORKDIR /app/server
RUN echo '{"type":"module"}' > ../package.json
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server/*.ts server/latencia.html ./
COPY src/game/sim.ts src/game/tracks.ts ../src/game/
COPY --from=jogo /app/dist ../dist

# 3) Imagem final: sem shell nem gerenciador de pacotes, usuário 65532 e nada gravável.
#    Os arquivos pertencem ao root: o processo não consegue alterar o próprio código.
# Bases fixadas por digest (o dependabot as atualiza por PR); a tag fica só para leitura.
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:205ca5a5517c7c6177471aa27774daa918e87e291796688877eded3b01e3f8b6
LABEL org.opencontainers.image.source="https://github.com/lamarques/asfalto-turbo" \
      org.opencontainers.image.title="Asfalto Turbo" \
      org.opencontainers.image.description="Jogo de corrida retrô e servidor das corridas online" \
      org.opencontainers.image.licenses="MIT"
COPY --from=servidor /app /app
WORKDIR /app/server
USER 65532:65532
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:8080/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["server.ts"]
