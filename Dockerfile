FROM node:22-alpine

WORKDIR /app

# Copy workspace manifests first for efficient Docker layer caching
COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci

# Copy application source & seed dataset
COPY data ./data
COPY server ./server
COPY client ./client

# Build React client and TypeScript server
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

CMD ["npm", "run", "start"]
