FROM node:22-alpine

WORKDIR /app

COPY server.js flagsmith-experiment-plugin.js ./
COPY assets ./assets

ENV PORT=3001
EXPOSE 3001

CMD ["node", "server.js"]
