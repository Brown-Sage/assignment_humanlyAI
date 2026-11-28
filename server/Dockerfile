FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY prisma ./prisma
RUN npm run prisma:generate

COPY src ./src

EXPOSE 5000

CMD ["sh", "-c", "npm run prisma:deploy && exec node src/index.js"]
