FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --no-fund
COPY tsconfig.base.json .
COPY server server
RUN npm run build -w server && npm prune --omit=dev -w server
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/server server
USER node
ENV HOST=0.0.0.0 NODE_ENV=production
CMD ["node","server/dist/index.js"]
