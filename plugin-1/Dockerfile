FROM node:22-alpine

WORKDIR /app

COPY --chown=node:node server.js flagsmith-experiment-plugin.js ./
COPY --chown=node:node assets ./assets

ENV NODE_ENV=production \
    PORT=3001

EXPOSE 3001

USER node

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:' + (process.env.PORT || 3001) + '/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

CMD ["node", "server.js"]
