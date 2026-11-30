# Dawai Saathi: plain Node, no dependencies to install.
FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000

COPY package.json server.js ./
COPY public ./public

EXPOSE 3000
USER node

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/config || exit 1

CMD ["node", "server.js"]
