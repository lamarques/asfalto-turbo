# O contexto do build é a raiz do repositório, para incluir a simulação do jogo.
FROM node:24-alpine
WORKDIR /app/server
RUN echo '{"type":"module"}' > ../package.json
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server/server.ts server/rooms.ts server/static.ts server/latencia.html ./
COPY src/game/sim.ts src/game/tracks.ts ../src/game/
USER node
EXPOSE 8080
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node", "server.ts"]
