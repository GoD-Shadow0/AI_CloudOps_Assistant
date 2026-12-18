FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build && mkdir -p uploads/logs && chown -R node:node uploads
USER node
ENV NODE_ENV=production PORT=3001
EXPOSE 3001
CMD ["node","dist/src/main.js"]
