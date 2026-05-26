FROM node:20-alpine

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

COPY tsconfig.json ./
COPY src ./src

RUN npm run build

EXPOSE 3001

# Run migrations, run ingestion script, and start server
CMD npx prisma migrate deploy && npm run ingest && npm run start
