FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY public ./public
# O banco SQLite fica em /data: monte um volume persistente aqui.
ENV DATABASE_PATH=/data/simulador.db
VOLUME ["/data"]
EXPOSE 3000
CMD ["npm", "start"]
